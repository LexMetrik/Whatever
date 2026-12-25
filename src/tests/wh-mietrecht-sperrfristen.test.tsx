// RECHTSLOGIK/warnhinweis-mietrecht-sperrfristen (25.12.2026): RV-06, RV-33, RV-40,
// RV-41, RV-44, RV-68; Nachzug RV-141 bis RV-148, RV-151, RV-152. Soll-Werte von Hand gerechnet, Rechenweg je Test.
// Normen: OR (SR 220), Fassung 1.10.2026, AKN von Fedlex, abgerufen 25.12.2026,
// https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { addDays, differenceInCalendarDays, endOfMonth, startOfMonth } from 'date-fns';
import { parseHTML } from 'linkedom';
import { LocaleProvider } from '../components/locale';
import { KuendigungSperrForm } from '../components/forms/KuendigungSperrForm';
import { KombinierteAnsicht } from '../components/forms/KombinierteAnsicht';
import { kuendigungAusAdresse } from '../components/forms/kuendigungEingaben';
import { MietrechtForm } from '../components/forms/MietrechtForm';
import { berechneAgKuendigungsSpiegel } from '../lib/fristenspiegel/agKuendigung';
import { formatDatum, formatISO } from '../lib/datumsUtils';
import { berechneMietkuendigung } from '../lib/mietrecht';
import { berechneSperrfristen } from '../lib/sperrfristen';
import { statusLabel } from '../lib/pdf/pdfModel';
import { KM_DEFAULTS, kmBrauchtMietbeginn, kmZusammenstellen, pruefeKmGates, type KmAntworten } from '../lib/vorlagen/kuendigungMieter';
import { dokumentAlsText } from '../lib/vorlagen/vorlagenText';
import type { SperrfristenInput } from '../types/legal';
import type { MietInput } from '../types/mietrecht';

const text = (html: string) =>
  html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const mitAdresse = (search: string) =>
  vi.stubGlobal('window', { location: { search, hash: '', pathname: '/', origin: 'https://lexmetrik.ch' } });
const mietSeite = (search: string) => {
  mitAdresse(search);
  return text(renderToString(<LocaleProvider><MemoryRouter><MietrechtForm /></MemoryRouter></LocaleProvider>));
};
afterEach(() => { vi.unstubAllGlobals(); });

const miete = (over: Partial<MietInput>): MietInput => ({
  kuendigungsart: 'ordentlich', objekt: 'wohnung', zugang: '2025-01-10', kanton: 'AG', partei: 'mieter', ...over,
});
const weg = (r: { rechenweg: { beschreibung: string; zwischenergebnis: string }[] }) =>
  r.rechenweg.map((s) => `${s.beschreibung} ${s.zwischenergebnis}`).join('\n');

describe('Mietrecht-Formular: verlassene Felder wirken nicht weiter (RV-06)', () => {
  // Mietbeginn 15.11.2024 → Mietmonate enden am 14.; Zugang 2.1.2025. Für den 14.1.
  // müsste die Kündigung am 31.12.2024 zugehen (2 Wochen) → Ende 14.2.2025.
  it('Art. 266e OR: möbliertes Zimmer mit stehen gebliebener Quelle «jedes Monatsende» → 14.02.2025', () => {
    const t = mietSeite('?a=ordentlich&o=moebliertes_zimmer&q=jedes_monatsende&od=0&mb=2024-11-15&z=2025-01-02&k=AG&pa=mieter');
    expect(t).toContain('Das Mietverhältnis endet am 14.02.2025.');
    expect(t).not.toContain('nicht auf den 31. Dezember');
  });

  // Unbewegliche Sache: 3 Monate (Art. 266b), Zugang 10.1.2025 → Februar, März, April → 30.4.2025.
  it('Art. 266b OR: vereinbarte Frist von 6 Monaten aus dem Wohnungs-Zweig zählt bei einer unbeweglichen Sache nicht → 30.04.2025', () => {
    expect(mietSeite('?a=ordentlich&o=unbewegliche_sache&q=jedes_monatsende&od=0&fm=6&z=2025-01-10&k=AG&pa=mieter'))
      .toContain('Das Mietverhältnis endet am 30.04.2025.');
  });

  it('Art. 266a OR: bei Wohnräumen gilt die vereinbarte längere Frist weiterhin (6 Monate → 31.07.2025)', () => {
    expect(mietSeite('?a=ordentlich&o=wohnung&q=jedes_monatsende&od=0&fm=6&z=2025-01-10&k=AG&pa=mieter'))
      .toContain('Das Mietverhältnis endet am 31.07.2025.');
  });

  // GE hat keine ortsüblichen Termine → Ende einer dreimonatigen Mietdauer: 1.4.2020 → 31.3./30.6. …
  // Zugang 10.1.2025 + 3 Monate → 30.6.2025. Vorher: kein Ergebnis und kein Feld für den Mietbeginn.
  it('Art. 266i OR: Tod des Mieters in GE fragt den Mietbeginn ab und rechnet → 30.06.2025', () => {
    expect(mietSeite('?a=tod_mieter&o=wohnung&z=2025-01-10&k=GE&pa=mieter')).toContain('Mietbeginn Für die gesetzliche Auffangregel');
    expect(mietSeite('?a=tod_mieter&o=wohnung&z=2025-01-10&k=GE&pa=mieter&mb=2020-04-01')).toContain('Das Mietverhältnis endet am 30.06.2025.');
  });
});

describe('Mietrecht: Schutz der Wohnung der Familie (RV-33)', () => {
  // Art. 266m/266n OR: «Dient die gemietete Sache als Wohnung der Familie». BGE 137 III 208
  // E. 2.3: auch Geschäftsräume, in denen die Familie wohnt; Einstellplatz und Land nie.
  it.each([['wohnung', 'nichtig'], ['geschaeftsraum', 'nichtig'], ['moebliertes_zimmer', 'nichtig'],
    ['einstellplatz', 'ok'], ['unbewegliche_sache', 'ok']] as const)(
    'Art. 266m/266n OR: %s als Familienwohnung angegeben, ohne Zustellung bzw. Zustimmung → %s', (objekt, status) => {
      const e = { objekt, familienwohnung: true, mietbeginn: '2024-01-01', terminQuelle: 'gesetzlich' } as const;
      // Geschäftsräume, Vermieter: Nichtigkeit nur unter Vorbehalt (BGE 137 III 208 E. 2.4/2.5; RV-151).
      expect(berechneMietkuendigung(miete({ ...e, partei: 'vermieter', amtlichesFormular: true, separateZustellung: false })).status)
        .toBe(objekt === 'geschaeftsraum' ? 'gueltigkeit_offen' : status);
      expect(berechneMietkuendigung(miete({ ...e, partei: 'mieter', zustimmungEhegatte: false })).status).toBe(status);
    });

  it('Art. 266m OR: ein Geschäftsraum ohne Angabe zur Familie braucht keine Zustimmung', () => {
    expect(berechneMietkuendigung(miete({ objekt: 'geschaeftsraum', zustimmungEhegatte: false })).status).toBe('ok');
  });

  it('Art. 266m/266n OR: das Formular fragt bei Geschäftsräumen nach der Familie in den Räumen, bei Land gar nicht', () => {
    const q = '?a=ordentlich&q=jedes_monatsende&od=0&z=2025-01-10&k=AG&pa=mieter&fw=1&zu=0&o=';
    expect(mietSeite(q + 'geschaeftsraum')).toContain('Die Familie wohnt auch in den Geschäftsräumen');
    expect(mietSeite(q + 'geschaeftsraum')).toContain('Ausdrückliche Zustimmung des Ehegatten/Partners');
    expect(mietSeite(q + 'wohnung')).toContain('Familienwohnung (Sonderschutz');
    const land = mietSeite(q + 'unbewegliche_sache');
    expect(land).not.toContain('Sonderschutz');
    expect(land).not.toContain('Ausdrückliche Zustimmung');
    expect(land).toContain('Das Mietverhältnis endet am 30.04.2025.');
  });

  // BGE 137 III 208 E. 2.4/2.5: Einzug der Familie nicht angezeigt → Nichtigkeit verneint.
  // Zugang 10.1.2025 + 30 Tage = So 9.2. → Mo 10.2.2025 (Art. 78 OR); 6 Monate, Monatsende → 31.7.2025.
  it('Art. 266n, 266o, 273 OR: Geschäftsraum mit Familie ohne separate Zustellung → weder sicher nichtig noch sicheres Ende (RV-151)', () => {
    const e = { objekt: 'geschaeftsraum', partei: 'vermieter', amtlichesFormular: true, familienwohnung: true, terminQuelle: 'jedes_monatsende' } as const;
    const r = berechneMietkuendigung(miete({ ...e, separateZustellung: false }));
    expect(r).toMatchObject({ status: 'gueltigkeit_offen', anfechtungBis: '10.02.2025' });
    expect([r.endtermin, r.endterminISO, r.spaetesterZugang, r.verfehlterTermin]).toEqual([undefined, undefined, undefined, undefined]);
    expect(r.ergebnis).toContain('hat der Mieter das nicht angezeigt, kann es rechtsmissbräuchlich sein');
    expect(r.ergebnis).toContain('vorsorglich bis 10.02.2025 anfechten (Art. 273 OR)');
    expect(r.ergebnis).toContain('Ist sie gültig, endet das Mietverhältnis am 31.07.2025.');
    expect(r.ergebnis).not.toContain('nicht geprüft');
    expect(berechneMietkuendigung(miete({ ...e, separateZustellung: false, kuendigungsart: 'zahlungsverzug' })).ergebnis).toContain('ohne Zugang der Zahlungsaufforderung ist das nicht geprüft');
    expect(weg(r)).toContain('Die separate Zustellung an beide Ehegatten/Partner fehlt');
    expect(berechneMietkuendigung(miete({ ...e, separateZustellung: true }))).toMatchObject({ status: 'ok', endtermin: '31.07.2025' });
    // Fehlt auch das amtliche Formular, ist sie ohne Vorbehalt nichtig; verfrüht nach Art. 257d OR bleibt unwirksam.
    expect(berechneMietkuendigung(miete({ ...e, separateZustellung: false, amtlichesFormular: false })).status).toBe('nichtig');
    expect(berechneMietkuendigung(miete({ ...e, separateZustellung: false, kuendigungsart: 'zahlungsverzug', zahlungsaufforderungZugang: '2025-01-02' })).status).toBe('unwirksam');
  });

  it('Art. 266n OR: das Formular zeigt dafür «Gültigkeit offen» und die Anfechtungsfrist, kein Mietende', () => {
    const t = mietSeite('?a=ordentlich&o=geschaeftsraum&q=jedes_monatsende&od=0&z=2025-01-10&k=AG&pa=vermieter&fo=1&fw=1&se=0');
    expect(t).toContain('Gültigkeit offen (Art. 266n, 266o OR)');
    expect(t).toMatch(/Anfechtung\/Erstreckung bis\s+10\.02\.2025/);
    expect(t).not.toContain('NICHTIG');
    expect(t).toMatch(/Kündigung\s+Gültigkeit offen/); // Kachel ohne Mietende
  });

  it('Art. 266n OR: bei der Wohnung bleibt es bei «nichtig», mit Rat zur Anfechtungsfrist bei nicht angezeigtem Einzug', () => {
    const r = berechneMietkuendigung(miete({ partei: 'vermieter', amtlichesFormular: true, familienwohnung: true, separateZustellung: false }));
    expect(r.status).toBe('nichtig');
    expect(r.warnungen.join(' ')).toContain('Vorsorglich die Kündigung bis 10.02.2025 anfechten');
    expect(berechneMietkuendigung(miete({ partei: 'vermieter', amtlichesFormular: false })).warnungen.join(' ')).not.toContain('Vorsorglich');
  });

  it('Art. 273a OR: bei Familienwohnung und Vermieterkündigung nennt der Rechenweg das Recht des Ehegatten (RV-41)', () => {
    const e = { partei: 'vermieter', amtlichesFormular: true, separateZustellung: true } as const;
    const mit = berechneMietkuendigung(miete({ ...e, familienwohnung: true }));
    expect(weg(mit)).toContain('Art. 273a OR');
    expect(mit.normverweise.map((n) => n.artikel)).toContain('Art. 273a OR');
    expect(mit.rechenweg.at(-1)!.normen.map((n) => n.artikel)).toContain('Art. 273a OR');
    expect(weg(berechneMietkuendigung(miete(e)))).not.toContain('Art. 273a OR');
  });

  // Vorlage Mieterkündigung: das Häkchen aus dem Wohnungs-Zweig darf bei anderen Sachen nicht wirken.
  it('Art. 266m OR, Vorlage: bewegliche Sache ohne Zustimmungssatz und ohne Sperre, Geschäftsraum mit Familie gesperrt', () => {
    const a = (over: Partial<KmAntworten>): KmAntworten => ({
      ...KM_DEFAULTS, absenderName: 'A', adressatName: 'B', kanton: 'ZH', zugang: '2025-05-20',
      familienwohnung: true, ehegatteName: 'Beat Muster', ...over,
    });
    const text = (x: KmAntworten) => dokumentAlsText(kmZusammenstellen(x).ergebnis);
    expect(text(a({ objekt: 'bewegliche_sache', zustimmungEhegatte: true }))).not.toContain('Wohnung der Familie');
    expect(text(a({ objekt: 'wohnung', zustimmungEhegatte: true }))).toContain('Wohnung der Familie');
    const blocker = (x: KmAntworten) => pruefeKmGates(x, kmZusammenstellen(x).engine).blocker.length;
    expect(blocker(a({ objekt: 'bewegliche_sache' }))).toBe(0);
    expect(blocker(a({ objekt: 'geschaeftsraum' }))).toBe(1);
    expect(blocker(a({ objekt: 'geschaeftsraum', familienwohnung: false }))).toBe(0);
  });

  it('Art. 266e OR, Vorlage: Zimmer und Einstellplatz verlangen den Mietbeginn, die Wohnung nicht', () => {
    const a = (objekt: KmAntworten['objekt']) => kmBrauchtMietbeginn({ ...KM_DEFAULTS, terminQuelle: 'ortsueblich', objekt });
    expect([a('moebliertes_zimmer'), a('einstellplatz'), a('wohnung')]).toEqual([true, true, false]);
  });
});

describe('Mietrecht: Zahlungsverzug (Art. 257d OR, RV-141)', () => {
  const verzug = (zz: string, z: string, over: Partial<MietInput> = {}) => berechneMietkuendigung(miete({
    kuendigungsart: 'zahlungsverzug', partei: 'vermieter', amtlichesFormular: true, kanton: 'ZH',
    zahlungsaufforderungZugang: zz, zugang: z, ...over,
  }));

  // 1.6. + 30 Tage = Di 1.7.2025. Bis und mit diesem Tag kann der Mieter zahlen (BGE 119 II 147 E. 3).
  it.each(['2025-06-10', '2025-07-01'])('Art. 257d Abs. 2 OR: Zugang %s vor Ablauf der Zahlungsfrist → unwirksam, kein Enddatum', (z) => {
    const r = verzug('2025-06-01', z);
    expect(r.status).toBe('unwirksam');
    expect(r.endterminISO).toBeUndefined();
    expect(r.zahlungsfristEnde).toBe('01.07.2025');
    expect(r.ergebnis).toContain('eine neue Kündigung ist ab dem 02.07.2025 möglich');
    expect(weg(r)).toContain('ohne Anfechtung innert 30 Tagen');
  });

  it('Art. 257d OR: die Annahmen widersprechen dem Ergebnis «unwirksam» nicht (RV-152)', () => {
    const verfrueht = verzug('2025-06-01', '2025-06-10').annahmen.join(' ');
    expect(verfrueht).toContain('vor Ablauf der Zahlungsfrist ausgesprochen');
    expect(verfrueht).not.toContain('erst nach ihrem Ablauf');
    expect(verzug('2025-06-01', '2025-07-02').annahmen.join(' ')).toContain('erst nach ihrem Ablauf ausgesprochen');
  });

  it('Art. 2 ZGB (BGer 4A_333/2022 E. 4.3): der Missbrauchsvorbehalt steht nur bei der verfrühten Kündigung', () => {
    expect(verzug('2025-06-01', '2025-06-10').warnungen.join(' ')).toContain('rechtsmissbräuchlich sein, sich auf die verfrühte Kündigung zu berufen');
    expect(verzug('2025-06-01', '2025-07-02').warnungen.join(' ')).not.toContain('verfrühte');
  });

  it('Art. 266n OR: die separate Zustellung steht im Schritt Zahlungsfrist nur bei Wohn- und Geschäftsräumen', () => {
    expect(weg(verzug('2025-03-01', '2025-04-10'))).toContain('Art. 266n OR');
    expect(weg(verzug('2025-03-01', '2025-04-10', { objekt: 'einstellplatz' }))).not.toContain('Art. 266n OR');
  });

  // Tag nach Ablauf: 2.7. + 30 Tage = 1.8. → Ende August.
  it('Art. 257d Abs. 2 OR: Zugang am Tag nach Ablauf → 30 Tage auf Monatsende, 31.08.2025', () => {
    expect(verzug('2025-06-01', '2025-07-02')).toMatchObject({ status: 'ok', endtermin: '31.08.2025' });
  });

  // 2.5. + 30 = So 1.6.2025 → Mo 2.6. (Art. 78 OR); der Montag gehört noch zur Frist.
  it('Art. 78 OR: endet die Zahlungsfrist am Sonntag, ist auch die Kündigung vom Montag verfrüht', () => {
    expect(verzug('2025-05-02', '2025-06-02').status).toBe('unwirksam');
    expect(verzug('2025-05-02', '2025-06-03').endtermin).toBe('31.07.2025');
  });

  it('Art. 257d OR: bewegliche Sache: 10 Tage Zahlungsfrist, danach fristlos (Ende mit dem Zugang)', () => {
    const sache = { objekt: 'bewegliche_sache' } as const;
    expect(verzug('2025-03-01', '2025-03-11', sache).status).toBe('unwirksam');
    expect(verzug('2025-03-01', '2025-03-12', sache).endtermin).toBe('12.03.2025');
  });

  it('Art. 257d OR: ohne Zugang der Zahlungsaufforderung sagt das Ergebnis, dass der Ablauf nicht geprüft ist', () => {
    const r = berechneMietkuendigung(miete({ kuendigungsart: 'zahlungsverzug', partei: 'vermieter', zugang: '2025-07-02' }));
    expect(r.ergebnis).toContain('ohne Zugang der Zahlungsaufforderung ist das nicht geprüft');
    expect(verzug('2025-06-01', '2025-07-02').ergebnis).not.toContain('nicht geprüft');
  });

  it('Art. 257d, 266i OR: kündigt nach Gesetz nur eine Partei, gilt sie auch bei anderer Eingabe', () => {
    expect(verzug('2025-06-01', '2025-07-02', { partei: 'mieter' }).anfechtungBis).toBe('04.08.2025');
    expect(berechneMietkuendigung(miete({ kuendigungsart: 'tod_mieter', partei: 'vermieter' })).anfechtungBis).toBeUndefined();
  });

  it('Art. 257d OR: das Formular zeigt «UNWIRKSAM» statt eines Mietendes und rechnet immer für den Vermieter', () => {
    const t = mietSeite('?a=zahlungsverzug&o=wohnung&zz=2025-06-01&z=2025-06-10&k=ZH&pa=mieter');
    expect(t).toContain('UNWIRKSAM (Art. 257d OR)');
    expect(t).toMatch(/UNWIRKSAM\s+Die Kündigung ist UNWIRKSAM/); // Status-Etikett vor dem Ergebnissatz
    expect(statusLabel('unwirksam')).toBe('UNWIRKSAM'); // PDF
    expect(t).not.toContain('Mietverhältnis endet am');
    expect(t).toContain('Amtlich genehmigtes Kündigungsformular');
  });
});

describe('Mietrecht: möbliertes Zimmer ist Wohnraum, Einstellplatz nicht (RV-142)', () => {
  const kuendigung = (over: Partial<MietInput>) => berechneMietkuendigung(miete({
    partei: 'vermieter', amtlichesFormular: true, kanton: 'ZH', mietbeginn: '2024-01-01', ...over,
  }));

  // Zugang 2.7.2025: + 30 Tage = 1.8. (Bundesfeiertag, Freitag) → Mo 4.8.2025.
  it('Art. 257d, 273 OR: Zimmer mit 30 Tagen Zahlungsfrist, Monatsende und Anfechtungsfrist', () => {
    const r = kuendigung({ objekt: 'moebliertes_zimmer', kuendigungsart: 'zahlungsverzug', zahlungsaufforderungZugang: '2025-06-01', zugang: '2025-07-02' });
    expect(r).toMatchObject({ zahlungsfristEnde: '01.07.2025', endtermin: '31.08.2025', anfechtungBis: '04.08.2025' });
    expect(r.annahmen.join(' ')).toContain('Art. 253a Abs. 2 OR');
  });

  it('Art. 257d OR: Einstellplatz mit 10 Tagen Zahlungsfrist, fristlos, ohne Anfechtungsfrist', () => {
    const r = kuendigung({ objekt: 'einstellplatz', kuendigungsart: 'zahlungsverzug', zahlungsaufforderungZugang: '2025-06-01', zugang: '2025-07-02' });
    expect(r).toMatchObject({ zahlungsfristEnde: '11.06.2025', endtermin: '02.07.2025' });
    expect(r.anfechtungBis).toBeUndefined();
    expect(r.annahmen.join(' ')).toContain('Art. 253a Abs. 1 OR');
  });

  it('Art. 266l Abs. 2, 266o OR: Zimmer ohne amtliches Formular nichtig, Einstellplatz nicht', () => {
    expect(kuendigung({ objekt: 'moebliertes_zimmer', amtlichesFormular: false }).status).toBe('nichtig');
    expect(kuendigung({ objekt: 'einstellplatz', amtlichesFormular: false }).status).toBe('ok');
  });

  // Zugang 10.1.2025 + 14 Tage = 24.1. → Ende des Mietmonats 31.1.2025, auch beim Einstellplatz.
  it('Art. 266e OR: Frist und Termin bleiben für beide zwei Wochen auf Ende eines Mietmonats', () => {
    expect(kuendigung({ objekt: 'moebliertes_zimmer' }).endtermin).toBe('31.01.2025');
    expect(kuendigung({ objekt: 'einstellplatz' }).endtermin).toBe('31.01.2025');
  });

  it.each(['tod_mieter', 'eigenbedarf'])('Art. 266e OR: %s beim Zimmer fragt den Mietbeginn auch im Kanton mit Ortsgebrauch ab', (a) => {
    const q = `?a=${a}&o=moebliertes_zimmer&z=2025-01-10&k=AG`;
    expect(mietSeite(q)).toContain('Mietbeginn Für die gesetzliche Auffangregel');
    expect(mietSeite(q + '&mb=2024-11-15')).toContain('Das Mietverhältnis endet am 14.02.2025.');
  });
});

describe('Mietrecht: Konsumgütermiete nur für bewegliche Sachen (RV-143)', () => {
  it('Art. 266k OR: die Engine rechnet nicht für Wohnungen und andere unbewegliche Sachen', () => {
    for (const objekt of ['wohnung', 'geschaeftsraum', 'unbewegliche_sache', 'moebliertes_zimmer', 'einstellplatz'] as const) {
      expect(() => berechneMietkuendigung(miete({ kuendigungsart: 'konsumgueter', objekt, mietbeginn: '2024-01-01' })), objekt).toThrow('Art. 266k OR');
    }
  });

  // 10.1. + 3 Monate → 9.4.2025; Zugang 1.2. + 30 Tage = 3.3. ist rechtzeitig.
  it('Art. 266k OR: das Formular bietet dafür nur die bewegliche Sache und nur den Mieter an', () => {
    const t = mietSeite('?a=konsumgueter&o=wohnung&pa=vermieter&z=2025-02-01&mb=2025-01-10&k=ZH');
    expect(t).toContain('Das Mietverhältnis endet am 09.04.2025.');
    expect(t).not.toContain('Wohnräume (3 Monate');
    expect(t).toMatch(/Kündigende Partei\s+Mieter\s+Zugang der Kündigung/);
  });
});

describe('Mietrecht: Mietdauer und Monatsfrist am Monatsende (RV-144, RV-145)', () => {
  const ende = (objekt: MietInput['objekt'], mietbeginn: string, zugang: string) =>
    berechneMietkuendigung(miete({ objekt, mietbeginn, zugang, terminQuelle: 'gesetzlich' }));

  // BGE 131 III 566 E. 3.3: Beginn 1.11. → 31.1., 30.4., 31.7., 31.10. (Tag vor dem gleichen Tag).
  it.each([
    ['1976-11-01', '2001-09-05', 'wohnung', '31.01.2002'],
    ['2025-02-28', '2025-03-01', 'moebliertes_zimmer', '27.03.2025'], // vorher 31.03.
    ['2025-04-30', '2025-05-01', 'moebliertes_zimmer', '29.05.2025'], // vorher 31.05.
    ['2025-01-31', '2025-01-31', 'moebliertes_zimmer', '28.02.2025'],
  ] as const)('Art. 266c/266e OR: Mietbeginn %s, Zugang %s (%s) → %s', (mb, z, objekt, soll) => {
    expect(ende(objekt, mb, z).endtermin).toBe(soll);
  });

  it('Art. 266e OR: bei Mietbeginn am Monatsende steht die Annahme im Ergebnis, sonst nicht', () => {
    const hat = (mb: string) => ende('moebliertes_zimmer', mb, '2025-05-01').annahmen.some((a) => a.includes('am Monatsende'));
    expect(['2025-02-28', '2025-04-30', '2025-01-31', '2025-01-29'].map(hat)).toEqual([true, true, true, true]);
    expect(['2025-02-27', '2025-04-15', '2025-01-01'].map(hat)).toEqual([false, false, false]);
  });

  // Mietbeginn 30.8.2024 → Termin 29.5.2025. 28.2. + 3 Monate = 28.5. (Art. 77 Abs. 1 Ziff. 3) → rechtzeitig;
  // 1.3. + 3 Monate = 1.6. → zu spät. Vorher galt der 27.2. als letzter Tag.
  it('Art. 77 Abs. 1 Ziff. 3 OR: Zugang 28.2.2025 wahrt drei Monate auf den 29.5.2025', () => {
    expect(ende('wohnung', '2024-08-30', '2025-02-28')).toMatchObject({ endtermin: '29.05.2025', spaetesterZugang: '28.02.2025' });
    expect(ende('wohnung', '2024-08-30', '2025-03-01').endtermin).toBe('29.08.2025');
  });
});

describe('Mietrecht: verpasster Termin (RV-40)', () => {
  // Zugang 23.6.2025, Wohnung, 3 Monate, jedes Monatsende: 30.9. ist erreichbar (Zugang
  // bis 30.6.). Knapp verpasst ist der 31.8. (Zugang bis 31.5.), nicht der 30.6.
  it('Art. 266a Abs. 2 OR: genannt wird der Termin unmittelbar vor dem Ersatztermin (31.08., nicht 30.06.)', () => {
    const r = berechneMietkuendigung(miete({ zugang: '2025-06-23', terminQuelle: 'jedes_monatsende' }));
    expect(r.endtermin).toBe('30.09.2025');
    expect(r.verfehlterTermin).toBe('31.08.2025');
    expect(r.ergebnis).toBe(
      'Das Mietverhältnis endet am 30.09.2025. Spätester rechtzeitiger Zugang für diesen Termin: 30.06.2025. ' +
      'Für den vorangehenden Termin 31.08.2025 ging die Kündigung zu spät zu (Art. 266a Abs. 2 OR).');
    expect(weg(r)).toContain('Für den vorangehenden Termin 31.08.2025 wäre der Zugang spätestens am 31.05.2025 nötig gewesen');
  });
});

const sperr = (over: Partial<SperrfristenInput>): SperrfristenInput => ({
  vertragsbeginn: '2025-03-01', zugangKuendigung: '2025-08-12', kuendigendePartei: 'arbeitgeber',
  probezeitMonate: 1, kuendigungsterminMonatsende: true, sperrereignisse: [], ...over,
});
const krank = (von: string, bis: string) => ({ typ: 'krankheit_unfall' as const, von, bis });

describe('Sperrfristen: Beginn der zurückgerechneten Kündigungsfrist (RV-44)', () => {
  // 1. Dienstjahr, 1 Monat auf Ende September: Frist = 1.–30.9. Krankheit 20.–31.8. liegt davor.
  it('Art. 336c Abs. 2 OR: Krankheit bis 31.8. berührt die Frist 1.–30.9. nicht → Ende bleibt 30.09.2025', () => {
    const r = berechneSperrfristen(sperr({ sperrereignisse: [krank('2025-08-20', '2025-08-31')] }));
    expect(r.gehemmtTage).toBe(0);
    expect(r.beendigungISO).toBe('2025-09-30');
    expect(weg(r)).toContain('hemmbares Fenster 01.09.2025 – 30.09.2025');
  });

  // 3. Dienstjahr, 2 Monate auf Ende Februar: Frist = 1.1.–28.2. Krankheit 22.–31.12. liegt davor.
  it('Art. 336c Abs. 2 OR: Krankheit bis 31.12. berührt die Frist 1.1.–28.2. nicht → Ende bleibt 28.02.2026', () => {
    const r = berechneSperrfristen(sperr({
      vertragsbeginn: '2023-01-01', zugangKuendigung: '2025-12-10', sperrereignisse: [krank('2025-12-22', '2025-12-31')],
    }));
    expect(r.gehemmtTage).toBe(0);
    expect(r.beendigungISO).toBe('2026-02-28');
  });

  // 20.8.–5.9.: in die Frist fallen 1.–5.9. = 5 Tage → 30.9. + 5 = 5.10. → 31.10.2025.
  it('Art. 336c Abs. 2 und 3 OR: von 20.8.–5.9. zählen nur 5 Tage, Ende 31.10.2025', () => {
    const r = berechneSperrfristen(sperr({ sperrereignisse: [krank('2025-08-20', '2025-09-05')] }));
    expect(r.gehemmtTage).toBe(5);
    expect(r.beendigungISO).toBe('2025-10-31');
  });

  // E. 2b: «le délai de résiliation courait du 1er avril au 30 juin 1992», unterbrochen
  // 13.4.–15.6. = 64 Tage → 30.6. + 64 = 2.9. → 30.9.1992. Vorher begann das Fenster am 30.3.
  it('BGE 119 II 449 (Art. 336c Abs. 2 und 3 OR): Frist 1.4.–30.6.1992, Ende 30.09.1992', () => {
    const r = berechneSperrfristen(sperr({
      vertragsbeginn: '1986-02-03', zugangKuendigung: '1992-03-26',
      abweichendeFristMonate: 3, abweichendeFristFormGueltig: true,
      sperrereignisse: [krank('1992-04-13', '1992-06-15')],
    }));
    expect(weg(r)).toContain('hemmbares Fenster 01.04.1992 – 30.06.1992');
    expect(r.gehemmtTage).toBe(64);
    expect(r.beendigungISO).toBe('1992-09-30');
  });

  // Gleiche Frist 1.4.–30.6.1992, aber krank nur 27.–31.3.: alles vor Fristbeginn → Ende bleibt
  // 30.6. Vorher begann das Fenster am 30.3., zwei Tage hemmten, Ende 31.7.1992.
  it('BGE 119 II 449 E. 2b (Art. 336c Abs. 2 OR): Krankheit bis zum 31.3. berührt die Frist ab 1.4. nicht → 30.06.1992', () => {
    const r = berechneSperrfristen(sperr({
      vertragsbeginn: '1986-02-03', zugangKuendigung: '1992-03-26',
      abweichendeFristMonate: 3, abweichendeFristFormGueltig: true,
      sperrereignisse: [krank('1992-03-27', '1992-03-31')],
    }));
    expect(r.beendigungISO).toBe('1992-06-30');
  });

  // Sachverhalt B: Frist 1.10.–31.12.2006, Schwangerschaft ab 10.11.2006, Geburt 2.8.2007 →
  // Sperrfrist bis 22.11.2007; 52 Tage fehlen → 13.1.2008 → 31.1.2008.
  it('BGE 134 III 354 (Art. 336c Abs. 2 und 3 OR): Frist 1.10.–31.12.2006, Ende 31.01.2008', () => {
    const r = berechneSperrfristen(sperr({
      vertragsbeginn: '1992-10-05', zugangKuendigung: '2006-09-02',
      sperrereignisse: [{ typ: 'schwangerschaft', von: '2006-11-10', bis: '2007-11-22', niederkunft: '2007-08-02' }],
    }));
    expect(weg(r)).toContain('hemmbares Fenster 01.10.2006 – 31.12.2006');
    expect(weg(r)).toContain('Nach Hemmung: 13.01.2008');
    expect(r.beendigungISO).toBe('2008-01-31');
  });

  // Freies Datum: Zugang 31.1.2025 + 1 Monat → 28.2. (Art. 77 Abs. 1 Ziff. 3); Frist ab 1.2.
  it('Art. 336c Abs. 2 OR, freies Datum: Frist läuft ab dem Tag nach dem Zugang (1.2.–28.2.2025)', () => {
    const r = berechneSperrfristen(sperr({
      vertragsbeginn: '2024-06-01', zugangKuendigung: '2025-01-31', kuendigungsterminMonatsende: false,
      sperrereignisse: [krank('2025-02-01', '2025-02-03')],
    }));
    expect(weg(r)).toContain('hemmbares Fenster 01.02.2025 – 28.02.2025');
    expect(r.beendigungISO).toBe('2025-03-03');
  });

  // Jeder Zugangstag 2027/2028, 1–3 Monate: der Tag vor Fristbeginn hemmt nie, der erste Tag genau einmal.
  it('Art. 336c Abs. 2 OR: Monatsende-Frist beginnt für jeden Zugangstag am Monatsersten nach dem Zugang', () => {
    const start = new Date(2027, 0, 1);
    for (let i = 0; i < 731; i++) {
      const zugang = addDays(start, i);
      for (const monate of [1, 2, 3]) {
        const beginn = addDays(endOfMonth(zugang), 1);
        const tag = (d: Date) => berechneSperrfristen(sperr({
          vertragsbeginn: '2010-01-01', zugangKuendigung: formatISO(zugang),
          abweichendeFristMonate: monate, abweichendeFristFormGueltig: true,
          sperrereignisse: [krank(formatISO(d), formatISO(d))],
        }));
        const wo = `${formatDatum(zugang)}, ${monate} Mt.`;
        expect(tag(startOfMonth(beginn)).gehemmtTage, wo).toBe(1);
        const vortag = addDays(startOfMonth(beginn), -1);
        if (differenceInCalendarDays(vortag, zugang) > 0) expect(tag(vortag).gehemmtTage, wo).toBe(0);
      }
    }
  });
});

describe('Sperrfristen: Krankheit in der Probezeit (RV-68)', () => {
  it('Art. 336c Abs. 1 OR: der Rechenweg sagt, dass in der Probezeit kein Kündigungsschutz besteht', () => {
    // Probezeit 1.3.–1.4.2025 (Verlängerung um 5 Arbeitstage bis 8.4.), Krankheit 10.–14.3.
    const r = berechneSperrfristen(sperr({ sperrereignisse: [krank('2025-03-10', '2025-03-14')] }));
    expect(weg(r)).toContain('Bis zum Ende der Probezeit (08.04.2025) besteht kein Kündigungsschutz (Art. 336c Abs. 1 OR).');
    const nachher = berechneSperrfristen(sperr({ sperrereignisse: [krank('2025-09-10', '2025-09-14')] }));
    expect(weg(nachher)).not.toContain('Bis zum Ende der Probezeit');
  });

  // Antritt 31.7. + 1 Monat → So 31.8.2025 (kein Arbeitstag, keine Verlängerung).
  it('Art. 336c Abs. 1 OR: der Satz gilt auch für den letzten Tag der Probezeit und für einen Rückfall', () => {
    const am = (von: string) => weg(berechneSperrfristen(sperr({
      vertragsbeginn: '2025-07-31', zugangKuendigung: '2025-11-12', sperrereignisse: [krank(von, '2025-09-02')],
    })));
    expect(am('2025-08-31')).toContain('Bis zum Ende der Probezeit (31.08.2025)');
    expect(am('2025-09-01')).not.toContain('Bis zum Ende der Probezeit');
    const rueckfall = berechneSperrfristen(sperr({ sperrereignisse: [
      krank('2025-03-10', '2025-03-10'), { ...krank('2025-03-12', '2025-03-12'), gleicheUrsacheWieEreignis: 0 },
    ] }));
    expect(rueckfall.rechenweg.filter((x) => x.zwischenergebnis.includes('Bis zum Ende der Probezeit'))).toHaveLength(2);
  });

  // Krank ab Sa 30.8. (arbeitsfrei), Probezeit bis 31.8.: 30 Tage ab 1.9. → bis 30.9.; ab Krankheitsbeginn → 29.9.
  // DEKLARIERTE ÄNDERUNG (RV-179, 25.12.2026, §6.3): gerechnet ist neu ab Ablauf der Probezeit (vorher 31.10.2025). Die
  // frühere Gegenrechnung zählte 31 Tage (neu ab 2.10.); der Tag des Ablaufs ist nach Art. 77 OR nicht mitgezählt, der 1.9. schon.
  it('Art. 336c Abs. 1 lit. b OR: Krankheit ab dem letzten Wochenende der Probezeit → Gegenergebnis im Hinweis (RV-147)', () => {
    const r = berechneSperrfristen(sperr({
      vertragsbeginn: '2025-07-31', zugangKuendigung: '2025-09-30', sperrereignisse: [krank('2025-08-30', '2025-12-31')],
    }));
    expect(r).toMatchObject({ status: 'nichtig', fruehesteNeueKuendigungISO: '2025-10-01' });
    expect(r.sperrtage![0]).toMatchObject({ vonISO: '2025-09-01', bisISO: '2025-09-30', beansprucht: 30, verbleibend: 0 });
    expect(weg(r)).toContain('gezählt ab dem Tag nach Ablauf der Probezeit');
    expect(r.offeneRechtsfragen!.join(' ')).toContain('Zählen sie, ist die Kündigung gültig und das Arbeitsverhältnis endet am 31.10.2025.');
  });
});

describe('Sperrfristen: zählt der erste Tag der Krankheit mit? (RV-147)', () => {
  // Frist 1.–31.8.2025, krank 1.–31.8.: ohne ersten Tag 31 Hemmungstage → 31.8. + 31 = 1.10. → 31.10.;
  // mit erstem Tag 30 Tage (1.–30.8.) → 30.9.2025 (BGE 133 III 517: 24.4.–22.7.2004 = 90 Tage).
  it('Art. 336c Abs. 1 lit. b OR: kippt die Zählung das Ende, steht das Gegenergebnis im Hinweis', () => {
    const r = berechneSperrfristen(sperr({ zugangKuendigung: '2025-07-10', sperrereignisse: [krank('2025-08-01', '2025-08-31')] }));
    expect(r.beendigungISO).toBe('2025-10-31');
    expect(r.warnungen.join(' ')).toContain('Zählt er mit, ist die Kündigung gültig und das Arbeitsverhältnis endet am 30.09.2025.');
    const kurz = berechneSperrfristen(sperr({ zugangKuendigung: '2025-07-10', sperrereignisse: [krank('2025-08-01', '2025-08-05')] }));
    expect(kurz.warnungen.join(' ')).not.toContain('Zählt er mit');
    expect(kurz.offeneRechtsfragen).toBeUndefined();
  });

  // Gültig gegen nichtig: krank ab 1.8. im 1. Dienstjahr, Zugang 31.8. = letzter Sperrtag ohne den ersten Tag
  // (BGer 4A_517/2010 E. 4.2: 2.1. + 30 = 1.2.); zählt er mit, endet die Sperre am 30.8. → Ende 30.9.2025.
  it('Art. 336c Abs. 1 lit. b OR: beide Ansichten zeigen beide Ergebnisse und Fundstellen offen beim Ergebnis', () => {
    const se = [krank('2025-08-01', '2025-12-31')];
    const formular = (z: string) => {
      mitAdresse(`?vb=2025-03-01&z=${z}&kp=arbeitgeber&pm=1&se=` + encodeURIComponent(JSON.stringify(se)));
      return renderToString(<LocaleProvider><MemoryRouter><KuendigungSperrForm /></MemoryRouter></LocaleProvider>);
    };
    const kombi = renderToString(<LocaleProvider><MemoryRouter><KombinierteAnsicht startwerte={{
      vertragsbeginn: '2025-03-01', zugangKuendigung: '2025-08-31', kuendigendePartei: 'arbeitgeber', probezeitMonate: 1, sperrereignisse: se,
    }} /></MemoryRouter></LocaleProvider>);
    for (const html of [formular('2025-08-31'), kombi]) {
      const t = text(html);
      expect(html.match(/data-offene-rechtsfragen/g)).toHaveLength(1);
      expect(t).toContain('Danach ist die Kündigung nichtig und frühestens am 01.09.2025 zu wiederholen. Zählt er mit, ist die Kündigung gültig und das Arbeitsverhältnis endet am 30.09.2025.');
      expect(t).toContain('4A_517/2010');
      expect(t).toContain('133 III 517');
      expect(t.split('Zählt er mit')).toHaveLength(2); // nicht nochmals unter «Hinweise / Vorbehalte»
    }
    // Status «gültig» (die übrigen Hinweise sind zugeklappt): Zugang 10.7. → 31.10. gegen 30.9.2025.
    const gueltig = formular('2025-07-10');
    expect(text(gueltig)).toContain('Zählt er mit, ist die Kündigung gültig');
    expect(text(gueltig)).not.toContain('voneinander unabhängig. Eine Sperrfrist');
  });

  // Probezeit bis 1.6. (verlängert); krank 10.–24.3. verbraucht 14 von 30 Tagen. Rückfall ab 1.9.: Rest 16 → bis 16.9.,
  // Zugang 20.9. gültig. Zählen Tage der Probezeit nicht (gerechnet, RV-179), bleiben 30 → bis 30.9. → nichtig, neu ab 1.10.
  it('Art. 336c Abs. 1 lit. b OR: Gegenergebnis auch, wenn Krankheitstage der Probezeit das Kontingent des Rückfalls mindern', () => {
    const r = berechneSperrfristen(sperr({ probezeitMonate: 3, zugangKuendigung: '2025-09-20', sperrereignisse: [
      krank('2025-03-10', '2025-03-24'), { ...krank('2025-09-01', '2025-10-31'), gleicheUrsacheWieEreignis: 0 },
    ] }));
    // DEKLARIERTE ÄNDERUNG (RV-241, 25.12.2026, §6.3): Erst der Rückfall löst die Sperrfrist aus, sein Anfangstag zählt nicht mit (Art. 77 OR): 30 Tage bis 1.10.
    expect(r).toMatchObject({ status: 'nichtig', fruehesteNeueKuendigungISO: '2025-10-02' });
    expect((r.offeneRechtsfragen ?? []).join(' ')).toContain('Zählen sie, ist die Kündigung gültig und das Arbeitsverhältnis endet am 31.10.2025.');
  });

  // Krank ab 10.2.2025 im 1. Dienstjahr: Sperre bis 12.3. bzw. (erster Tag zählt) 11.3.
  it('Art. 336c Abs. 2 OR: auch der früheste Tag der neuen Kündigung wird doppelt ausgewiesen', () => {
    const r = berechneSperrfristen(sperr({ vertragsbeginn: '2024-06-01', zugangKuendigung: '2025-02-20', sperrereignisse: [krank('2025-02-10', '2025-05-31')] }));
    expect(r.fruehesteNeueKuendigungISO).toBe('2025-03-13');
    expect(r.warnungen.join(' ')).toContain('frühestens am 12.03.2025 zu wiederholen');
  });
});

describe('Kündigung durch den Arbeitnehmer: Ereignisse sind nicht bedeutungslos (RV-146)', () => {
  const an = (over: Partial<SperrfristenInput>) => berechneSperrfristen(sperr({ kuendigendePartei: 'arbeitnehmer', ...over }));
  const dienst = (von: string, bis: string) => ({ typ: 'dienst_vorgesetzter' as const, von, bis });

  // Probezeit bis 1.4.; krank Mo–Fr 10.–14.3. = 5 Arbeitstage → verlängert bis 8.4. Zugang 5.4. + 7 Tage.
  it('Art. 335b Abs. 3 OR: Krankheit in der Probezeit verlängert sie auch hier → 12.04. statt 31.05.2025', () => {
    expect(an({ zugangKuendigung: '2025-04-05' }).beendigungISO).toBe('2025-05-31');
    expect(an({ zugangKuendigung: '2025-04-05', sperrereignisse: [krank('2025-03-10', '2025-03-14')] }).beendigungISO).toBe('2025-04-12');
  });

  it('Art. 336c OR: eigene Krankheit gibt bei eigener Kündigung keine Sperrfrist', () => {
    const r = an({ sperrereignisse: [krank('2025-08-10', '2025-10-31')] });
    expect(r).toMatchObject({ status: 'ok', beendigungISO: '2025-09-30' });
  });

  // 2. Dienstjahr, Zugang 10.6. → Frist 1.7.–31.8.2025. Dienst 7.–11.7. = 5 Tage → 5.9. → 30.9.
  const dj2 = { vertragsbeginn: '2024-01-01', zugangKuendigung: '2025-06-10' };
  it('Art. 336d Abs. 2 OR: Dienst des Vorgesetzten in der Kündigungsfrist unterbricht sie → 30.09.2025', () => {
    const r = an({ ...dj2, sperrereignisse: [dienst('2025-07-07', '2025-07-11')] });
    expect(r).toMatchObject({ status: 'ok', gehemmtTage: 5, beendigungISO: '2025-09-30' });
    expect(r.warnungen.join(' ')).not.toContain('vier Wochen');
    expect(r.annahmen.join(' ')).toContain('muss dessen Tätigkeit während des Dienstes übernehmen (Art. 336d Abs. 1 OR)');
    expect(an(dj2).beendigungISO).toBe('2025-08-31');
    expect(berechneSperrfristen(sperr({ ...dj2, sperrereignisse: [dienst('2025-07-07', '2025-07-11')] })).beendigungISO).toBe('2025-08-31');
  });

  // 28.8.–3.9. = 7 Tage: vier im August, drei in der dadurch verlängerten Frist → 7.9. → 30.9.
  it('Art. 336d Abs. 2 OR: Dienst vor Fristbeginn zählt nicht, Dienst über das Fristende hinaus ganz', () => {
    expect(an({ ...dj2, sperrereignisse: [dienst('2025-06-26', '2025-06-30')] })).toMatchObject({ gehemmtTage: 0, beendigungISO: '2025-08-31' });
    expect(an({ ...dj2, sperrereignisse: [dienst('2025-08-28', '2025-09-03')] })).toMatchObject({ gehemmtTage: 7, beendigungISO: '2025-09-30' });
  });

  it('Art. 336d Abs. 2 OR: freies Datum ohne Verlängerung auf das Monatsende → 15.08.2025', () => {
    // Zugang 10.6. + 2 Monate = 10.8.; 5 Tage Unterbruch → 15.8.
    expect(an({ ...dj2, kuendigungsterminMonatsende: false, sperrereignisse: [dienst('2025-07-07', '2025-07-11')] }).beendigungISO).toBe('2025-08-15');
  });

  it('Art. 336d Abs. 1 und 2 OR: Kündigung während des Dienstes ist nichtig, in der Probezeit nicht', () => {
    const r = an({ ...dj2, zugangKuendigung: '2025-07-10', sperrereignisse: [dienst('2025-07-07', '2025-07-11')] });
    expect(r).toMatchObject({ status: 'nichtig', fruehesteNeueKuendigungISO: '2025-07-12' });
    expect(r.beendigungISO).toBeUndefined();
    expect(an({ zugangKuendigung: '2025-03-20', sperrereignisse: [dienst('2025-03-17', '2025-03-21')] })).toMatchObject({ status: 'ok', beendigungISO: '2025-03-27' });
  });

  // 7.–25.7. = 19 Tage (über elf): mit vier Wochen davor ist der 10.6. gesperrt (ab 9.6., bis 22.8.).
  // DEKLARIERTE ÄNDERUNG (RV-179, 25.12.2026, §6.3): vorher nur die Dienstzeit gerechnet, die vier Wochen als Gegenergebnis.
  it('Art. 336d Abs. 1 OR: bei mehr als elf Tagen steht die offene Frage der vier Wochen mit Gegenergebnis', () => {
    const r = an({ ...dj2, sperrereignisse: [dienst('2025-07-07', '2025-07-25')] });
    expect(r).toMatchObject({ status: 'nichtig', fruehesteNeueKuendigungISO: '2025-08-23' });
    expect(r.ergebnis).toContain('in die Sperrfrist wegen des Dienstes eines Vorgesetzten');
    expect(weg(r)).toContain('Sperrfrist: 09.06.2025 – 22.08.2025 (bei mehr als elf Tagen Dienst samt vier Wochen vorher und nachher');
    expect(r.offeneRechtsfragen?.join(' ')).toMatch(/nichtig und frühestens am 23\.08\.2025.*Ist nur sie gesperrt, endet das Arbeitsverhältnis am 30\.09\.2025\./);
    // genau elf Tage: keine vier Wochen (Art. 336c Abs. 1 lit. a OR: «mehr als elf»)
    expect(an({ ...dj2, sperrereignisse: [dienst('2025-07-07', '2025-07-17')] }).warnungen.join(' ')).not.toContain('vier Wochen');
    expect(an({ ...dj2, sperrereignisse: [dienst('2025-07-07', '2025-07-18')] }).warnungen.join(' ')).toContain('vier Wochen');
  });

  it('Art. 335b Abs. 3, 336d OR: beide Ansichten sagen, wie Ereignisse bei der eigenen Kündigung wirken', () => {
    const se = [krank('2025-03-10', '2025-03-14')];
    mitAdresse('?vb=2025-03-01&z=2025-04-05&kp=arbeitnehmer&se=' + encodeURIComponent(JSON.stringify(se)));
    const form = text(renderToString(<LocaleProvider><MemoryRouter><KuendigungSperrForm /></MemoryRouter></LocaleProvider>));
    const kombi = (kuendigendePartei: 'arbeitgeber' | 'arbeitnehmer') => text(renderToString(
      <LocaleProvider><MemoryRouter><KombinierteAnsicht startwerte={{ kuendigendePartei, sperrereignisse: se }} /></MemoryRouter></LocaleProvider>));
    for (const t of [form, kombi('arbeitnehmer')]) {
      expect(t).not.toContain('nur bei Arbeitgeberkündigung relevant');
      expect(t).toContain('können die Probezeit verlängern');
      expect(t).toContain('Dienst des Vorgesetzten oder Arbeitgebers mit Vertretungspflicht');
    }
    expect(form).toContain('12.04.2025');
    expect(kombi('arbeitgeber')).not.toContain('Vertretungspflicht');
  });
});

it('Art. 336d OR: der geteilte Link übernimmt den Dienst des Vorgesetzten, Titel und Ergebnis nennen Art. 336d', () => {
  const se = [{ typ: 'dienst_vorgesetzter', von: '2025-07-07', bis: '2025-07-11' }];
  mitAdresse('?vb=2024-01-01&z=2025-06-10&kp=arbeitnehmer&se=' + encodeURIComponent(JSON.stringify(se)));
  const t = text(renderToString(<LocaleProvider><MemoryRouter><KuendigungSperrForm /></MemoryRouter></LocaleProvider>));
  expect(t).toContain('gehemmt um 5 Tage (Art. 336d OR)');
  expect(t).toContain('Kündigung & Sperrfristen (Art. 335c / 336d OR)'.replace('&', '&amp;'));
});

describe('Fristen bei missbräuchlicher Kündigung für beide Parteien (RV-33)', () => {
  // Zugang 12.8.2025, 1. Dienstjahr → Ende 30.9.2025 = letzter Tag der Einsprache; + 180 Tage = 29.3.2026.
  const q = '?vb=2025-03-01&z=2025-08-12&kp=arbeitnehmer';

  // DEKLARIERTE ÄNDERUNG (Zusammenführung mit #1465, 25.12.2026, §6.3): Das Ende meldet nicht mehr das Formular
  // (`onBeendigung`), die Seite leitet es aus der Adresse her. Soll unverändert 30.09.2025.
  it('Art. 336a Abs. 1 und Art. 336b OR: auch die Kündigung durch den Arbeitnehmer führt zu den 336b-Fristen', async () => {
    const { window, document } = parseHTML('<!doctype html><html><body><div id="w"></div></body></html>');
    Object.defineProperty(window, 'location', { value: { search: q, hash: '', pathname: '/', origin: 'https://lexmetrik.ch' }, configurable: true });
    vi.stubGlobal('window', window);
    vi.stubGlobal('document', document);
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const wurzel = createRoot(document.getElementById('w')!);
    await act(async () => {
      wurzel.render(<LocaleProvider><MemoryRouter><KuendigungSperrForm /></MemoryRouter></LocaleProvider>);
    });
    expect(kuendigungAusAdresse(q).ende).toBe('2025-09-30');
    expect(document.querySelector('a[href="#ereignis-336b"]')).not.toBeNull();
    await act(async () => { wurzel.unmount(); });
  });

  it('Art. 336b OR: Einsprache bis 30.09.2025, Klage bis 29.03.2026; Texte ohne Einschränkung auf den Arbeitgeber', () => {
    const e = berechneAgKuendigungsSpiegel({ beendigung: '2025-09-30' });
    expect(e.zeilen.map((z) => z.endeISO)).toEqual(['2025-09-30', '2026-03-29']);
    expect(e.ereignisLabel).not.toContain('Arbeitgeber');
    expect(e.annahmen.join(' ')).not.toContain('durch die Arbeitgeberin');
  });
});
