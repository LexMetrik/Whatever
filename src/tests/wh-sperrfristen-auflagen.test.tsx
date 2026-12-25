// RECHTSLOGIK/warnhinweis-mietrecht-sperrfristen, Nachzug 4 (25.12.2026): Auflagen der vierten Gegenprüfung,
// RV-175 bis RV-178. Normen: Art. 335b, 336c, 266a, 266e, 266k OR (SR 220), Fassung 1.10.2026,
// https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de; BGE 133 III 517 E. 3.3. Soll-Werte von Hand.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { parseHTML } from 'linkedom';
import { LocaleProvider } from '../components/locale';
import { ErgebnisAnzeige } from '../components/ErgebnisAnzeige';
import { MietrechtForm } from '../components/forms/MietrechtForm';
import { berechneMietkuendigung } from '../lib/mietrecht';
import { buildPdfModel } from '../lib/pdf/pdfModel';
import { permalinkKodieren, permalinkLesen } from '../lib/permalink';
import { KSP_LINK_SPEC } from '../lib/rechnerPermalinks';
import { berechneSperrfristen } from '../lib/sperrfristen';
import { KAG_DEFAULTS, kagZusammenstellen, pruefeKagGates, type KagAntworten } from '../lib/vorlagen/kuendigungArbeitgeber';
import { dokumentAlsText } from '../lib/vorlagen/vorlagenText';
import type { BerechnungsStatus, Sperrereignis, SperrfristenInput } from '../types/legal';
import type { MietInput } from '../types/mietrecht';

/** [von, bis] oder [von, bis, Index der gleichen Ursache]. */
const krank = (...z: [string, string, number?][]): Sperrereignis[] =>
  z.map(([von, bis, wie]) => ({ typ: 'krankheit_unfall', von, bis, ...(wie == null ? {} : { gleicheUrsacheWieEreignis: wie }) }));
const kuendigung = (vb: string, zugang: string, sperrereignisse: Sperrereignis[], over: Partial<SperrfristenInput> = {}) => berechneSperrfristen({
  vertragsbeginn: vb, zugangKuendigung: zugang, kuendigendePartei: 'arbeitgeber', probezeitMonate: 1,
  kuendigungsterminMonatsende: true, arbeitstageWoche: [1, 2, 3, 4, 5], sperrereignisse, ...over,
});
type Erg = ReturnType<typeof kuendigung>;
const frage = (r: Erg, anfang: string) => (r.offeneRechtsfragen ?? []).find((t) => t.startsWith(anfang));
const weg = (r: Erg) => r.rechenweg.map((s) => s.zwischenergebnis).join(' ');
const OHNE_LUECKE = 'Neues Dienstjahr unmittelbar nach der kürzeren Sperrfrist';
const RUECKFALL_DJ = 'Rückfall und neues Dienstjahr';

afterEach(() => { vi.unstubAllGlobals(); });

describe('Dienstjahreswechsel ohne Lücke nach der kürzeren Sperrfrist (BGE 133 III 517 E. 3.3, RV-178)', () => {
  // Krank ab 27.12.2015: 30 Tage bis 26.1.2016, Jahrestag 27.1.2016.
  const luecke = () => kuendigung('2015-01-27', '2016-02-04', krank(['2015-12-27', '2016-03-11']));

  it('Art. 336c Abs. 1 lit. b OR: der Rechenweg sagt je nach Fall, ob die Sperrfrist am Jahrestag läuft oder am Vortag endete', () => {
    expect(weg(luecke())).toContain('Dienstjahreswechsel zum 2. DJ am 27.01.2016 unmittelbar nach dem letzten Tag dieser Sperrfrist');
    expect(weg(luecke())).not.toContain('während laufender Sperrfrist');
    // Ein Tag später krank: Die 30 Tage enden am Jahrestag selbst.
    const laufend = kuendigung('2015-01-27', '2016-02-04', krank(['2015-12-28', '2016-03-11']));
    expect(weg(laufend)).toContain('am 27.01.2016 während laufender Sperrfrist');
  });

  it('Art. 336c Abs. 2 OR: das Gegenergebnis steht unter eigener Begründung beim Ergebnis', () => {
    const r = luecke();
    expect(r).toMatchObject({ status: 'nichtig', fruehesteNeueKuendigungISO: '2016-03-12' });
    // Gegenlesart: gültig. 2 Monate auf 30.4.2016, Frist 1.3.–30.4., Stillstand 1.–11.3. = 11 Tage: 11.5. → 31.5.2016.
    expect(frage(r, OHNE_LUECKE)).toMatch(/nichtig und frühestens am 12\.03\.2016.*Gilt die kürzere Sperrfrist als beendet.*endet am 31\.05\.2016\.$/);
    const html = renderToString(<LocaleProvider><MemoryRouter><ErgebnisAnzeige titel="T" ergebnis={r} /></MemoryRouter></LocaleProvider>);
    expect(html).toContain(OHNE_LUECKE);
  });

  it('Art. 336c OR: der Hinweis fehlt, wo er nichts ändert', () => {
    // Ohne Lücke, aber Zugang vor der Krankheit: Der Stillstand ist in beiden Lesarten gleich lang.
    expect(frage(kuendigung('2015-01-27', '2015-12-20', krank(['2015-12-27', '2016-03-11'])), OHNE_LUECKE)).toBeUndefined();
    // Sperrfrist am Jahrestag noch am Laufen bzw. zwei Tage vorher abgelaufen.
    for (const von of ['2015-12-28', '2015-12-26']) {
      expect(frage(kuendigung('2015-01-27', '2016-02-04', krank([von, '2016-03-11'])), OHNE_LUECKE)).toBeUndefined();
    }
  });
});

describe('Rückfall und neues Dienstjahr (Art. 336c Abs. 1 lit. b OR, BGE 133 III 517 E. 3.3, RV-175)', () => {
  // Eintritt 1.1.2024, Zugang 15.12.2024: Frist 1.–31.1.2025. Die 30 Tage sind am 31.10.2024 bezogen; ab 1.1.2025 noch
  // 60 bis 1.3.: 31.1. + 60 = 1.4. → 30.4.2025, gleich wie bei durchgehender Krankheit.
  it('Rückfall über den Jahrestag: gleiches Ende wie bei durchgehender Krankheit, 30.04.2025 (vorher 31.01.2025)', () => {
    const r = kuendigung('2024-01-01', '2024-12-15', krank(['2024-10-01', '2024-11-15'], ['2024-12-01', '2025-04-30', 0]));
    expect(r).toMatchObject({ status: 'ok', gehemmtTage: 60, beendigungISO: '2025-04-30' });
    expect(kuendigung('2024-01-01', '2024-12-15', krank(['2024-10-01', '2025-04-30'])).beendigungISO).toBe('2025-04-30');
    expect(r.sperrtage![1]).toMatchObject({ kontingent: 90, beansprucht: 60, verbleibend: 0, rueckfall: true });
    expect(r.sperrIntervalle).toContainEqual({ von: '2025-01-01', bis: '2025-03-01', typ: 'krankheit_unfall' });
    expect(frage(r, RUECKFALL_DJ)).toMatch(/endet am 30\.04\.2025.*zuerst auftrat, ist die Kündigung gültig und das Arbeitsverhältnis endet am 31\.01\.2025\.$/);
    // Nur Stillstand angerechnet (hier keiner): 90 Tage ab 1.1. bis 31.3.: 31.1. + 90 = 1.5. → 31.5.2025.
    expect(frage(r, 'Anrechnung beim Dienstjahreswechsel')).toContain('endet am 31.05.2025.');
  });

  it('Rückfall im neuen Dienstjahr: 90 Tage abzüglich der bezogenen; Zugang darin ist nichtig', () => {
    // 30 Tage bezogen; Rückfall ab 1.2.2025: 60 Tage bis 1.4.
    const r = kuendigung('2024-01-01', '2025-02-10', krank(['2024-10-01', '2024-11-15'], ['2025-02-01', '2025-06-30', 0]));
    expect(r).toMatchObject({ status: 'nichtig', fruehesteNeueKuendigungISO: '2025-04-02' });
    expect(r.sperrtage![1]).toMatchObject({ kontingent: 90, beansprucht: 60, verbleibend: 0 });
    // Ohne Sperrtage: 2 Monate auf 30.4.2025.
    expect(frage(r, RUECKFALL_DJ)).toContain('endet am 30.04.2025.');
  });

  it('5. auf 6. Dienstjahr: 180 Tage abzüglich der bezogenen', () => {
    // Eintritt 1.1.2020; 1.6.–30.11.2024 krank: 90 Tage bis 30.8. bezogen. Rückfall ab 1.2.2025 (6. DJ): 90 Tage bis 1.5.
    const r = kuendigung('2020-01-01', '2025-02-10', krank(['2024-06-01', '2024-11-30'], ['2025-02-01', '2025-12-31', 0]));
    expect(r).toMatchObject({ status: 'nichtig', fruehesteNeueKuendigungISO: '2025-05-02' });
    // Im 5. Dienstjahr bleibt es bei 90 Tagen: aufgebraucht, kein Schutz.
    const fuenftes = kuendigung('2020-06-15', '2025-02-10', krank(['2024-06-20', '2024-11-30'], ['2025-02-01', '2025-05-31', 0]));
    expect(fuenftes).toMatchObject({ status: 'ok', gehemmtTage: 0 });
    expect(fuenftes.sperrtage![1]).toMatchObject({ kontingent: 90, beansprucht: 0 });
    expect(frage(fuenftes, RUECKFALL_DJ)).toBeUndefined();
  });

  it('5. auf 6. Dienstjahr während des Rückfalls: die restlichen 90 Tage leben am Jahrestag auf', () => {
    // 1.6.–30.8.2024: 90 Tage bezogen. Frist 1.1.–28.2.2025, ab 1.1.2025 (6. DJ) 90 Tage: 28.2. + 90 = 29.5. → 31.5.2025.
    const r = kuendigung('2020-01-01', '2024-12-15', krank(['2024-06-01', '2024-08-30'], ['2024-12-01', '2025-12-31', 0]));
    expect(r).toMatchObject({ gehemmtTage: 90, beendigungISO: '2025-05-31' });
  });

  it('endet der Rückfall am Jahrestag selbst, steht die Frist einen Tag still', () => {
    // Frist 1.–31.1.2025, Stillstand 1.1.: 1.2. → 28.2.2025.
    const r = kuendigung('2024-01-01', '2024-12-15', krank(['2024-10-01', '2024-11-15'], ['2024-12-01', '2025-01-01', 0]));
    expect(r).toMatchObject({ gehemmtTage: 1, beendigungISO: '2025-02-28' });
  });

  it('standen alle früheren Sperrtage in der Kündigungsfrist, sind beide Lesarten der Anrechnung gleich', () => {
    // Beginn 20.12.2023, Frist 1.–30.11.2024 (freies Datum). Krank 1.–21.11. (21 Tage Stillstand), Rückfall ab 1.12.: 10 Tage,
    // ab 20.12. noch 60: zusammen 91, 30.11. + 91 = 1.3.2025.
    const r = kuendigung('2023-12-20', '2024-10-31', krank(['2024-11-01', '2024-11-21'], ['2024-12-01', '2025-04-30', 0]), { kuendigungsterminMonatsende: false });
    expect(r).toMatchObject({ gehemmtTage: 91, beendigungISO: '2025-03-01' });
    expect(frage(r, 'Anrechnung beim Dienstjahreswechsel')).toBeUndefined();
  });

  it('Am Jahrestag schon aufgelebte Tage sind bezogen: kein Mehr gegenüber durchgehender Krankheit', () => {
    // Eintritt 1.2.2024, krank 1.11.2024–10.4.2025: 30 Tage bis 1.12., ab 1.2.2025 weitere 60 bis 1.4. = 90. Der Rückfall hat nichts mehr offen.
    const r = kuendigung('2024-02-01', '2025-06-10', krank(['2024-11-01', '2025-04-10'], ['2025-06-01', '2025-08-31', 0]));
    expect(r).toMatchObject({ status: 'ok', gehemmtTage: 0, beendigungISO: '2025-08-31' });
    // Endet die Krankheit am 2.3.2025, sind 30 + 30 bezogen: Rückfall 30 Tage bis 30.6.
    const rest = kuendigung('2024-02-01', '2025-06-10', krank(['2024-11-01', '2025-03-02'], ['2025-06-01', '2025-08-31', 0]));
    expect(rest).toMatchObject({ status: 'nichtig', fruehesteNeueKuendigungISO: '2025-07-01' });
    expect(frage(rest, RUECKFALL_DJ)).toContain('endet am 31.08.2025.');
  });

  it('Rückfall ohne Lücke am Jahrestag: durchgehende Sperrfrist, Gegenergebnis offen', () => {
    // Eintritt 1.1.2024; krank 1.–11.10. (10 Tage), Rückfall ab 12.12.2024: 20 Tage bis 31.12., ab 1.1.2025 60 weitere bis 1.3.
    const r = kuendigung('2024-01-01', '2025-01-10', krank(['2024-10-01', '2024-10-11'], ['2024-12-12', '2025-04-30', 0]));
    expect(r).toMatchObject({ status: 'nichtig', fruehesteNeueKuendigungISO: '2025-03-02' });
    // Gegenlesart: gültig. 2 Monate auf 31.3., Frist 1.2.–31.3., Stillstand 1.2.–1.3. = 29 Tage: 29.4. → 30.4.2025.
    expect(frage(r, OHNE_LUECKE)).toContain('endet am 30.04.2025.');
  });
});

describe('Sehr lange Krankheit ab der Probezeit (Art. 335b Abs. 3 OR, RV-176)', () => {
  // Krank Fr 10.1.2025–Mi 31.1.2052, Probezeit bis Sa 1.2.2025: 16 Arbeitstage ausgefallen, ab 1.2.2052 nachzuholen.
  // Der Zugang liegt in der verlängerten Probezeit: 7 Tage (Art. 335b Abs. 1 OR), 10.3. → 17.3.2025.
  const brief = (over: Partial<KagAntworten> = {}): KagAntworten => ({
    ...KAG_DEFAULTS, vertragsbeginn: '2025-01-01', zugangKuendigung: '2025-03-10', probezeit: 'gesetzlich',
    sperrereignisse: krank(['2025-01-10', '2052-01-31']), ...over,
  });

  it('der Rechner und die Vorlage «Kündigung durch Arbeitgeber:in» rechnen über 20 Jahre hinaus', () => {
    const r = kuendigung('2025-01-01', '2025-03-10', krank(['2025-01-10', '2052-01-31']));
    expect(r).toMatchObject({ status: 'ok', beendigungISO: '2025-03-17' });
    // Ab Do 1.2.2052: 1., 2., 5.–9., 12.–16., 19.–22. = 16 Arbeitstage.
    expect(weg(r)).toContain('Verlängerte Probezeit bis 22.02.2052');
    expect(dokumentAlsText(kagZusammenstellen(brief()).ergebnis)).toContain('ordentlich per 17.03.2025');
    // Auch das letzte Datum, das ein Datumsfeld annimmt.
    expect(kuendigung('2025-01-01', '2025-03-10', krank(['2025-01-10', '9998-12-31'])).beendigungISO).toBe('2025-03-17');
  });

  it('Art. 110 Abs. 3 BV: auch ein 1. August Jahre nach dem Eintritt zählt nicht als Arbeitstag', () => {
    // Krank bis Do 20.7.2028; 16 Arbeitstage ab Fr 21.7.: 21., 24.–28., 31.7. = 7, ohne Di 1.8.: 2.–4., 7.–11.8. = 8, 14.8. = 16.
    const r = kuendigung('2025-01-01', '2025-03-10', krank(['2025-01-10', '2028-07-20']));
    expect(weg(r)).toContain('Verlängerte Probezeit bis 14.08.2028');
    expect(weg(r)).toContain('der 1. August (Art. 110 Abs. 3 BV)');
  });

  it('die Vorlage zeigt bei nicht rechenbaren Angaben eine Meldung ohne Datum, statt abzustürzen', async () => {
    for (const over of [
      { sperrereignisse: krank(['', '2025-04-30']) },
      { fristQuelle: 'abweichend', abweichendeFristMonate: 1e9, abweichendeFristFormGueltig: true, sperrereignisse: [] },
    ] as Partial<KagAntworten>[]) {
      const z = kagZusammenstellen(brief(over));
      expect(z.engine).toBeNull();
      expect(dokumentAlsText(z.ergebnis)).not.toMatch(/ordentlich per \d/);
      expect(pruefeKagGates(brief(over), z.engine, z.nichtBerechenbar).blocker).toEqual([expect.stringContaining('nicht berechenbar')]);
    }
    // Unvollständige Angaben sind kein Fehler.
    expect(kagZusammenstellen(KAG_DEFAULTS).nichtBerechenbar).toBeUndefined();
    vi.stubGlobal('localStorage', {
      getItem: () => JSON.stringify(brief({ sperrereignisse: krank(['', '2025-04-30']) })), setItem: () => {}, removeItem: () => {},
    });
    const { VorlageKuendigungArbeitgeber } = await import('../pages/VorlageKuendigungArbeitgeber');
    expect(() => renderToString(<MemoryRouter><LocaleProvider><VorlageKuendigungArbeitgeber /></LocaleProvider></MemoryRouter>)).not.toThrow();
  });
});

describe('Offene Fragen: gerechnet ist die vorsichtigere Lesart (Art. 336c Abs. 1 und 2 OR, RV-179)', () => {
  // Beginn Do 31.7.2025, Probezeit bis So 31.8.2025; krank nur ab arbeitsfreien Tagen, darum keine Verlängerung.
  it('Krankheit ab dem letzten Tag der Probezeit: 30 Tage ab 1.9., die Zählung des ersten Tags spielt keine Rolle', () => {
    const r = kuendigung('2025-07-31', '2025-09-30', krank(['2025-08-31', '2025-12-31']));
    expect(r).toMatchObject({ status: 'nichtig', fruehesteNeueKuendigungISO: '2025-10-01' });
    expect(r.offeneRechtsfragen).toBeUndefined();
  });

  it('Rückfall über das Ende der Probezeit hinaus: auch er zählt erst ab dem 1.9.', () => {
    const r = kuendigung('2025-07-31', '2025-09-30', krank(['2025-08-09', '2025-08-10'], ['2025-08-30', '2025-12-31', 0]));
    expect(r).toMatchObject({ status: 'nichtig', fruehesteNeueKuendigungISO: '2025-10-01' });
    expect(r.sperrtage![1]).toMatchObject({ vonISO: '2025-09-01', bisISO: '2025-09-30', beansprucht: 30, verbleibend: 0 });
    expect(frage(r, 'Verhinderung schon in der Probezeit')).toContain('endet am 31.10.2025.');
  });

  it('Rückfall ganz in der Probezeit: kein Schutz, keine bezogenen Tage', () => {
    // Beginn 1.3.2025, drei Monate Probezeit. 10.–14.3. und 24.–28.3. = 10 Arbeitstage; dritte Krankheit ab 1.9.: volle 30 Tage bis 1.10.
    // DEKLARIERTE ÄNDERUNG (RV-241, 25.12.2026, §6.3): Erst der Rückfall löst die Sperrfrist aus, sein Anfangstag zählt nicht mit (Art. 77 OR).
    const r = kuendigung('2025-03-01', '2025-09-20', krank(['2025-03-10', '2025-03-14'], ['2025-03-24', '2025-03-28', 0], ['2025-09-01', '2025-10-31', 0]), { probezeitMonate: 3 });
    expect(r).toMatchObject({ status: 'nichtig', fruehesteNeueKuendigungISO: '2025-10-02' });
    expect(r.sperrtage!.map((s) => [s.beansprucht, s.verbleibend])).toEqual([[0, 30], [0, 30], [30, 0]]);
    expect(weg(r)).toContain('liegt ganz in der Probezeit und verbraucht keine Sperrtage. Bis zum Ende der Probezeit');
  });

  it('die Vorlage Arbeitgeberkündigung sperrt den Export bei Zugang in der auflebenden Sperrfrist', () => {
    const a: KagAntworten = { ...KAG_DEFAULTS, vertragsbeginn: '2025-06-01', zugangKuendigung: '2026-06-15', sperrereignisse: krank(['2026-04-01', '2026-08-31']) };
    const z = kagZusammenstellen(a);
    expect(pruefeKagGates(a, z.engine).blocker).toEqual([expect.stringContaining('31.07.2026')]);
  });
});

const miete = (over: Partial<MietInput>): MietInput => ({
  kuendigungsart: 'ordentlich', objekt: 'wohnung', zugang: '2025-01-10', kanton: 'AG', partei: 'mieter', ...over,
});

describe('Mietrecht: vereinbarte Frist mit Höchstwert (Art. 266a Abs. 1 OR, RV-177)', () => {
  it('jenseits von 9999 Monaten kommt sofort eine Meldung, nie eine endlose Rechnung', () => {
    for (const vereinbarteFristMonate of [10_000, 5_000_000, 1e15]) {
      expect(() => berechneMietkuendigung(miete({ terminQuelle: 'jedes_monatsende', vereinbarteFristMonate }))).toThrow('nicht berechenbar');
    }
  });

  it('das Formular meldet es am Feld und zeigt kein Datum', () => {
    const seite = (fm: string) => {
      vi.stubGlobal('window', { location: { search: `?a=ordentlich&o=wohnung&q=jedes_monatsende&od=0&z=2025-01-10&k=AG&fm=${fm}`, hash: '', pathname: '/', origin: 'https://lexmetrik.ch' } });
      return renderToString(<LocaleProvider><MemoryRouter><MietrechtForm /></MemoryRouter></LocaleProvider>);
    };
    const zuLang = seite('5e6');
    const feld = parseHTML(`<body>${zuLang}</body>`).document.querySelector('[aria-invalid="true"]')!;
    expect(feld.getAttribute('value')).toBe('5e6');
    expect(zuLang).toContain(`id="${feld.getAttribute('aria-describedby')!.split(' ').at(-1)}"`);
    expect(zuLang).toContain('höchstens 9999 Monaten');
    expect(zuLang).not.toContain('Mietverhältnis endet am');
    const gut = seite('6');
    expect(gut).toContain('31.07.2025');
    expect(gut).not.toContain('aria-invalid="true"');
  });
});

describe('Prüflücken der vierten Gegenprüfung (Mutationen, die ein Datum oder den Status ändern)', () => {
  it('Art. 336c Abs. 2 OR: die Krankheit endet am Jahrestag, Zugang am selben Tag → nichtig', () => {
    // Beginn 26.8.2013, krank 26.7.–26.8.2014: 30 Tage bis 25.8., der 26.8. ist Krankheitstag im 2. Dienstjahr.
    expect(kuendigung('2013-08-26', '2014-08-26', krank(['2014-07-26', '2014-08-26']))).toMatchObject({ status: 'nichtig', fruehesteNeueKuendigungISO: '2014-08-27' });
  });

  it('Art. 336c Abs. 1 lit. b OR: die Krankheit endet am Jahrestag, die Sperrfrist war vorher abgelaufen → ein Tag Stillstand', () => {
    // Beginn 7.4.2014, krank 14.12.2014–7.4.2015: 30 Tage bis 13.1.; Frist 1.–30.4., Stillstand 7.4.: 1.5. → 31.5.2015.
    expect(kuendigung('2014-04-07', '2015-03-24', krank(['2014-12-14', '2015-04-07']))).toMatchObject({ gehemmtTage: 1, beendigungISO: '2015-05-31' });
  });

  it('Art. 336c Abs. 2 OR: Beginn der Sperre am letzten Tag der Frist, freies Datum → die Frist ist noch nicht abgelaufen', () => {
    // Beginn 24.8.2022, Zugang 24.7.2023: Frist 25.7.–24.8. Am 24.8. (Jahrestag) leben 60 Tage auf: 24.8. + 60 = 23.10.2023.
    const r = kuendigung('2022-08-24', '2023-07-24', krank(['2023-05-09', '2024-06-14']), { kuendigungsterminMonatsende: false });
    expect(r).toMatchObject({ gehemmtTage: 60, beendigungISO: '2023-10-23' });
  });

  it('BGE 133 III 517 E. 3.3: die Gegenprobe zählt nur Tage in der rückgerechneten Kündigungsfrist als Stillstand', () => {
    // Beginn 1.2.2025, Zugang 10.12.2025: Frist 1.–31.1.2026. Krank ab 12.12.: 30 Tage bis 11.1., davon 11 in der Frist; ab 1.2. noch
    // 60: 31.1. + 71 = 12.4. → 30.4. Nur die 11 angerechnet: 79 Tage, 31.1. + 90 = 1.5. → 31.5.2026.
    const r = kuendigung('2025-02-01', '2025-12-10', krank(['2025-12-12', '2026-12-31']));
    expect(r).toMatchObject({ gehemmtTage: 71, beendigungISO: '2026-04-30' });
    expect(frage(r, 'Anrechnung beim Dienstjahreswechsel')).toContain('endet am 31.05.2026.');
  });

  it('Art. 266k OR: die 30 Tage laufen vor dem Ende der dreimonatigen Mietdauer ab', () => {
    // Mietbeginn 1.1.2025, Zugang 20.3. + 30 Tage = 19.4.: nicht 31.3., sondern 30.6.2025.
    expect(berechneMietkuendigung(miete({ objekt: 'bewegliche_sache', kuendigungsart: 'konsumgueter', mietbeginn: '2025-01-01', zugang: '2025-03-20' })).endtermin).toBe('30.06.2025');
  });

  it('Art. 266e OR: Mietbeginn am 31., der verfehlte Termin im laufenden Mietmonat ist genannt', () => {
    // Mietbeginn 31.12.1995, Zugang 28.2.1996: Für den 29.2. fehlen zwei Wochen; nächster Termin 31.3.1996.
    expect(berechneMietkuendigung(miete({ objekt: 'einstellplatz', mietbeginn: '1995-12-31', zugang: '1996-02-28' })))
      .toMatchObject({ verfehlterTermin: '29.02.1996', endtermin: '31.03.1996' });
  });

  it('Art. 266n OR: ohne Angabe zur separaten Zustellung ist die Gültigkeit nicht als offen ausgewiesen', () => {
    const r = berechneMietkuendigung(miete({ objekt: 'geschaeftsraum', partei: 'vermieter', amtlichesFormular: true, familienwohnung: true, terminQuelle: 'jedes_monatsende' }));
    expect(r.status).toBe('ok');
  });

  it('das PDF färbt «Gültigkeit offen» grau, «nichtig» rot', async () => {
    const { renderPdf } = await import('../lib/pdf/pdfRender');
    const ergebnis = berechneMietkuendigung(miete({ objekt: 'geschaeftsraum', partei: 'vermieter', amtlichesFormular: true, familienwohnung: true, separateZustellung: false, terminQuelle: 'jedes_monatsende' }));
    const pdf = (status: BerechnungsStatus) => renderPdf(buildPdfModel({ title: 'T', domain: 'mietrecht', fileBase: 'T', inputs: {},
      sections: [{ titel: 'S', ergebnis: { ...ergebnis, status } }], disclaimer: 'D' }, new Date(2025, 0, 10))).output();
    const ROT = /^0\.6 0\.11 0\.11 rg$/m; // ROT = [153, 27, 27]
    expect(ergebnis.status).toBe('gueltigkeit_offen');
    expect(pdf('gueltigkeit_offen')).not.toMatch(ROT);
    expect(pdf('nichtig')).toMatch(ROT);
  });

  it('Art. 336c OR: der Teilen-Link trägt bis zu 1000 Ereignisse', () => {
    const form = { vertragsbeginn: '2015-01-01', zugangKuendigung: '2025-04-17', kuendigendePartei: 'arbeitgeber' as const, probezeitMonate: 1,
      kuendigungsterminMonatsende: true, sperrereignisse: Array.from({ length: 1000 }, () => krank(['2025-07-31', '2025-07-31'])[0]) };
    expect(permalinkLesen(KSP_LINK_SPEC, permalinkKodieren(KSP_LINK_SPEC, form)).sperrereignisse).toHaveLength(1000);
  });
});
