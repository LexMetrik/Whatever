// RECHTSLOGIK/warnhinweis-mietrecht-sperrfristen, Nachzug 6 (25.12.2026): RV-186, RV-187 und Prüflücken der fünften
// Gegenprüfung. Art. 336c Abs. 1 lit. b OR (SR 220), Fassung 1.10.2026, https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de#art_336_c:
// 30 Tage im ersten, 90 ab zweitem bis und mit fünftem, 180 ab sechstem Dienstjahr. BGE 133 III 517 E. 3.3: Dauert die
// Verhinderung in ein Dienstjahr mit längerer Sperrfrist an, gilt diese; die bezogenen Tage sind angerechnet; «mutatis mutandis»
// auch vom fünften zum sechsten Dienstjahr. Soll-Werte von Hand; Kommentar vor der Zeile = Herleitung.
import { act, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { parseHTML } from 'linkedom';
import { LocaleProvider } from '../components/locale';
import { KombinierteAnsicht } from '../components/forms/KombinierteAnsicht';
import { KuendigungSperrForm } from '../components/forms/KuendigungSperrForm';
import { MietrechtForm } from '../components/forms/MietrechtForm';
import { berechneSperrfristen } from '../lib/sperrfristen';
import { KAG_DEFAULTS, KAG_NICHT_BERECHENBAR, kagZusammenstellen, pruefeKagGates, type KagAntworten } from '../lib/vorlagen/kuendigungArbeitgeber';
import { dokumentAlsText } from '../lib/vorlagen/vorlagenText';
import { VorlageKuendigungArbeitgeber } from '../pages/VorlageKuendigungArbeitgeber';
import type { Sperrereignis, SperrfristenInput } from '../types/legal';

// Der Seitenrahmen wird ersetzt, damit die Verdrahtung der Seite (Meldung, Export-Sperre) direkt prüfbar ist.
type Z = ReturnType<typeof kagZusammenstellen>;
type Config = {
  eingabeInhalt: (ctx: { a: KagAntworten; set: () => void; z: Z }, schritt: number) => ReactNode;
  pruefeGates: (a: KagAntworten, z: Z) => { blocker: string[] };
};
const seite: { config?: Config } = {};
vi.mock('../components/vorlagen/VorlagenSeite', () => ({ VorlagenSeite: (p: { config: Config }) => { seite.config = p.config; return null; } }));
afterEach(() => { vi.unstubAllGlobals(); });

/** [von, bis] oder [von, bis, Index der gleichen Ursache]. */
type Krank = [string, string, number?];
const krank = (...z: Krank[]): Sperrereignis[] =>
  z.map(([von, bis, wie]) => ({ typ: 'krankheit_unfall', von, bis, ...(wie == null ? {} : { gleicheUrsacheWieEreignis: wie }) }));
const kuendigung = (vb: string, zugang: string, sperrereignisse: Sperrereignis[], over: Partial<SperrfristenInput> = {}) => berechneSperrfristen({
  vertragsbeginn: vb, zugangKuendigung: zugang, kuendigendePartei: 'arbeitgeber', probezeitMonate: 1,
  kuendigungsterminMonatsende: true, arbeitstageWoche: [1, 2, 3, 4, 5], sperrereignisse, ...over,
});
type Erg = ReturnType<typeof kuendigung>;
const kurz = (r: Erg) => (r.status === 'nichtig' ? `nichtig, neu ${r.fruehesteNeueKuendigungISO}` : `Ende ${r.beendigungISO}`);
const frage = (r: Erg, anfang: string) => (r.offeneRechtsfragen ?? []).find((t) => t.startsWith(anfang));
const weg = (r: Erg) => r.rechenweg.map((s) => s.zwischenergebnis).join(' ');
const html = (inhalt: ReactNode) => renderToString(<LocaleProvider><MemoryRouter>{inhalt}</MemoryRouter></LocaleProvider>);
const ANRECHNUNG = 'Anrechnung beim Dienstjahreswechsel';

describe('Fünfter Jahrestag: 180 Tage, gleich in welchem Dienstjahr die Krankheit begann (RV-186)', () => {
  // Eintritt 1.3.2020, 6. Dienstjahr ab 1.3.2025. Sind bis dahin 90 Tage bezogen, bleiben 180 − 90 = 90 Tage ab und mit
  // 1.3.2025: März 31 + April 30 + Mai 29 → bis 29.5.2025. Kündigungsfrist im 2.–9. Dienstjahr 2 Monate, Monatsende.
  const VB = '2020-03-01';
  const FAELLE: [string, string, Krank[], string, 'frei'?][] = [
    // Fall der Gegenprüfung: krank ab 28.2.2024 (4. Dienstjahr), 90 Tage bis 28.5.2024; ab 1.3.2025 gesperrt bis 29.5.
    [VB, '2025-04-15', [['2024-02-28', '2025-12-31']], 'nichtig, neu 2025-05-30'],
    // Beginn im 2., 3. und 5. Dienstjahr: gleiches Ergebnis
    [VB, '2025-04-15', [['2021-09-01', '2025-12-31']], 'nichtig, neu 2025-05-30'],
    [VB, '2025-04-15', [['2022-10-10', '2025-12-31']], 'nichtig, neu 2025-05-30'],
    [VB, '2025-04-15', [['2024-03-01', '2025-12-31']], 'nichtig, neu 2025-05-30'],
    // Beginn im 5. Dienstjahr, 90 Tage enden am Vortag (30.11.2024 + 90 = 28.2.2025): durchgehend 180 Tage bis 29.5.
    [VB, '2025-04-15', [['2024-11-30', '2025-12-31']], 'nichtig, neu 2025-05-30'],
    // Zugang am Jahrestag, am letzten Tag der Sperre, am Tag danach (Frist 1.6.–31.7. frei)
    [VB, '2025-03-01', [['2024-02-28', '2025-12-31']], 'nichtig, neu 2025-05-30'],
    [VB, '2025-05-29', [['2024-02-28', '2025-12-31']], 'nichtig, neu 2025-05-30'],
    [VB, '2025-05-30', [['2024-02-28', '2025-12-31']], 'Ende 2025-07-31'],
    // Zugang am Vortag: Frist 1.3.–30.4., Stillstand 90 Tage: 30.4. + 90 = 29.7. → 31.7.
    [VB, '2025-02-28', [['2024-02-28', '2025-12-31']], 'Ende 2025-07-31'],
    [VB, '2025-02-15', [['2023-09-01', '2025-12-31']], 'Ende 2025-07-31'],
    // Zugang 15.1.: Frist 1.2.–31.3., 31.3. + 90 = 29.6. → 30.6.
    [VB, '2025-01-15', [['2022-06-01', '2025-12-31']], 'Ende 2025-06-30'],
    // Zugang 15.12.2024: Die Frist endet am 28.2.2025, vor dem Jahrestag. Kein Stillstand (E. 3.3).
    [VB, '2024-12-15', [['2022-06-01', '2025-12-31']], 'Ende 2025-02-28'],
    // Freies Datum: Frist 16.1.–15.3., 15.3. + 90 = 13.6.
    [VB, '2025-01-15', [['2022-06-01', '2025-12-31']], 'Ende 2025-06-13', 'frei'],
    // Freies Datum: Der letzte Tag der Frist ist der Jahrestag selbst: 1.3. + 90 = 30.5. Endet sie am 28.2.: kein Stillstand.
    [VB, '2025-01-01', [['2022-06-01', '2025-12-31']], 'Ende 2025-05-30', 'frei'],
    [VB, '2024-12-28', [['2022-06-01', '2025-12-31']], 'Ende 2025-02-28', 'frei'],
    // Krankheit endet am Vortag des Jahrestags: nichts lebt auf. Am Jahrestag: ein Tag, 1.5. → 31.5. bzw. nichtig.
    [VB, '2025-02-15', [['2023-09-01', '2025-02-28']], 'Ende 2025-04-30'],
    [VB, '2025-02-15', [['2023-09-01', '2025-03-01']], 'Ende 2025-05-31'],
    [VB, '2025-03-01', [['2023-09-01', '2025-03-01']], 'nichtig, neu 2025-03-02'],
    // Krankheit endet am 10.4.: 41 Tage, 30.4. + 41 = 10.6. → 30.6.; Zugang 5.4.: nichtig bis 10.4.
    [VB, '2025-02-15', [['2023-09-01', '2025-04-10']], 'Ende 2025-06-30'],
    [VB, '2025-04-05', [['2023-09-01', '2025-04-10']], 'nichtig, neu 2025-04-11'],
    // Krankheit endet am 20.3.: 20 Tage, 30.4. + 20 = 20.5. → 31.5.; Zugang 10.3.: nichtig bis 20.3.
    [VB, '2025-02-15', [['2022-10-10', '2025-03-20']], 'Ende 2025-05-31'],
    [VB, '2025-03-10', [['2022-10-10', '2025-03-20']], 'nichtig, neu 2025-03-21'],
    // Beide Jahrestage. Krank ab 1.12.2020: 30 Tage bis 31.12., ab 1.3.2021 weitere 60 bis 29.4.2021, ab 1.3.2025 weitere 90.
    [VB, '2025-04-15', [['2020-12-01', '2025-12-31']], 'nichtig, neu 2025-05-30'],
    [VB, '2025-01-15', [['2020-12-01', '2025-12-31']], 'Ende 2025-06-30'],
    // Krank ab 20.2.2021: Die 30 Tage laufen am 1.3.2021 noch, durchgehend 90 bis 21.5.2021; ab 1.3.2025 weitere 90.
    [VB, '2025-02-15', [['2021-02-20', '2025-12-31']], 'Ende 2025-07-31'],
    // Dieselbe Krankheit, Zugang im 1. Jahr nach dem ersten Jahrestag: nur die 60 Tage bis 29.4.2021.
    [VB, '2021-03-15', [['2020-12-01', '2025-12-31']], 'nichtig, neu 2021-04-30'],
    // Rückfall. 1.9.2021–15.3.2025: 90 + 15 (1.–15.3.) = 105 bezogen, Rückfall ab 1.4. noch 75: April 30, Mai 31, Juni 14.
    [VB, '2025-04-15', [['2021-09-01', '2025-03-15'], ['2025-04-01', '2025-12-31', 0]], 'nichtig, neu 2025-06-15'],
    // 1.6.–31.7.2023: 60 bezogen (Anfangstag nicht gezählt); Rückfall ab 1.2.2025: 28 Tage im Februar, dann 92 bis 31.5.
    [VB, '2025-04-15', [['2023-06-01', '2023-07-31'], ['2025-02-01', '2025-12-31', 0]], 'nichtig, neu 2025-06-01'],
    // Erste Krankheit über den ersten Jahrestag (30 + 60 = 90 bezogen), Rückfall über den fünften: 90 Tage ab 1.3.2025.
    [VB, '2025-01-15', [['2020-12-01', '2021-06-30'], ['2025-01-01', '2025-12-31', 0]], 'Ende 2025-06-30'],
    // Erste Krankheit über beide Jahrestage bis 15.3.2025: 30 + 60 + 15 = 105 bezogen, Rückfall ab 1.4. noch 75 bis 14.6.
    [VB, '2025-04-15', [['2020-12-01', '2025-03-15'], ['2025-04-01', '2025-12-31', 0]], 'nichtig, neu 2025-06-15'],
    // Zwei Ursachen. A bis 20.3. (1.–20.3. = 20 Tage), B 25.3.–30.4. (37). Freies Datum, Frist 16.2.–15.4.: + 57 = 11.6.
    [VB, '2025-02-15', [['2023-09-01', '2025-03-20'], ['2025-03-25', '2025-04-30']], 'Ende 2025-06-11', 'frei'],
    // A bis 10.4., B schliesst mit 11.–20.4. an: gesperrt bis 20.4.
    [VB, '2025-04-05', [['2023-09-01', '2025-04-10'], ['2025-04-11', '2025-04-20']], 'nichtig, neu 2025-04-21'],
    // Eintritt 17.9.2019, Jahrestag 17.9.2024: 90 Tage = Sept. 14, Okt. 31, Nov. 30, Dez. 15. Frist 1.9.–31.10., + 90 = 29.1.
    ['2019-09-17', '2024-08-20', [['2023-05-05', '2025-02-01']], 'Ende 2025-01-31'],
    ['2019-09-17', '2024-12-15', [['2023-05-05', '2025-02-01']], 'nichtig, neu 2024-12-16'],
    // Eintritt 29.2.2020: Der Jahrestag fällt auf den 28.2.2025 (wie Art. 77 Abs. 1 Ziff. 3 OR). 90 Tage bis 28.5.
    ['2020-02-29', '2025-02-28', [['2022-09-01', '2025-12-31']], 'nichtig, neu 2025-05-29'],
  ];
  it.each(FAELLE)('Art. 336c Abs. 1 lit. b OR: Beginn %s, Zugang %s, krank %j → %s', (vb, zugang, zeiten, soll, frei) => {
    expect(kurz(kuendigung(vb, zugang, krank(...zeiten), { kuendigungsterminMonatsende: !frei }))).toBe(soll);
  });
  it('die Tabelle deckt mindestens 25 Fälle', () => { expect(FAELLE.length).toBeGreaterThanOrEqual(25); });

  it('eine Krankheit über beide Jahrestage: Zähler, Zeitstrahl und Rechenweg nennen 180 Tage', () => {
    const r = kuendigung(VB, '2025-01-15', krank(['2020-12-01', '2025-12-31']));
    expect(r.gehemmtTage).toBe(90);
    expect(r.sperrtage![0]).toMatchObject({ kontingent: 180, beansprucht: 180, verbleibend: 0 });
    expect(r.sperrIntervalle).toContainEqual({ von: '2025-03-01', bis: '2025-05-29', typ: 'krankheit_unfall' });
    expect(weg(r)).toContain('Sperrfrist des 6. Dienstjahrs (180 Tage) unter Anrechnung der bezogenen Tage, d. h. bis zu 90 weitere Sperrtage');
  });

  it('Zugang in der auflebenden Sperrfrist: das Gegenergebnis steht wie am ersten Jahrestag dabei', () => {
    // Nur Stillstand: 2 Monate auf 30.6., Frist 1.5.–30.6., Stillstand 1.–29.5. = 29 Tage: 29.7. → 31.7.2025.
    const r = kuendigung(VB, '2025-04-15', krank(['2024-02-28', '2025-12-31']));
    expect(frage(r, 'Kündigung während der am Jahrestag')).toMatch(/nichtig und frühestens am 30\.05\.2025.*endet am 31\.07\.2025\.$/);
    // Nur Stillstand angerechnet: Vor dem Zugang stand keine Frist still, also 180 Tage ab 1.3.2025 bis 27.8.
    expect(frage(r, ANRECHNUNG)).toMatch(/nichtig und frühestens am 30\.05\.2025.*nichtig und frühestens am 28\.08\.2025 zu wiederholen\.$/);
    expect(r.offeneRechtsfragen).toHaveLength(2);
  });

  it('Eintritt am 29. Februar: am Jahrestag selbst gilt schon die längere Sperrfrist, beim ersten Eintritt und beim Rückfall', () => {
    // Eintritt 29.2.2024, krank ab dem Jahrestag 28.2.2025: 90 Tage bis 29.5. (Anfangstag nicht gezählt).
    expect(kurz(kuendigung('2024-02-29', '2025-04-15', krank(['2025-02-28', '2025-12-31'])))).toBe('nichtig, neu 2025-05-30');
    // 30 Tage 2024 bezogen, Rückfall ab dem Jahrestag: 60 Tage bis 28.4., nach der anderen Lesart (Dienstjahr ab 1.3.) bis 29.4.
    // Deklarierte Fachänderung RV-275 (25.12.2026): gerechnet ist die vorsichtigere, neu ab 30.4. statt 29.4.
    const rueckfall = kuendigung('2024-02-29', '2025-04-15', krank(['2024-10-01', '2024-11-30'], ['2025-02-28', '2025-12-31', 0]));
    expect(kurz(rueckfall)).toBe('nichtig, neu 2025-04-30');
    expect(frage(rueckfall, 'Eintritt am 29. Februar')).toContain('Beginnt es schon am 28. Februar, ist die Kündigung nichtig und frühestens am 29.04.2025');
  });

  it('die Vorlage «Kündigung durch Arbeitgeber:in» sperrt den Export (vorher «ordentlich per 30.06.2025»)', () => {
    const a: KagAntworten = { ...KAG_DEFAULTS, vertragsbeginn: VB, zugangKuendigung: '2025-04-15', sperrereignisse: krank(['2024-02-28', '2025-12-31']) };
    const z = kagZusammenstellen(a);
    expect(z.engine).toMatchObject({ status: 'nichtig', fruehesteNeueKuendigungISO: '2025-05-30' });
    expect(pruefeKagGates(a, z.engine, z.nichtBerechenbar).blocker).toEqual([expect.stringContaining('30.05.2025')]);
    expect(dokumentAlsText(z.ergebnis)).not.toContain('30.06.2025');
  });
});

describe('Anrechnung am Jahrestag: Gegenergebnis auch bei Ersteintritt und Rückfall (BGE 133 III 517 E. 3.3, RV-187)', () => {
  // Eintritt 22.6.2019, Zugang 31.5.2020: Frist 1.–30.6. Krank ab 10.4.: 30 Tage bis 10.5., ab 22.6.2020 noch 60 bis 20.8.:
  // 30.6. + 60 = 29.8. → 31.8. Zählt nur Stillstand (vor dem 22.6. keiner), schützen 90 Tage die ganze Krankheit bis
  // 12.9.: 83 Tage, 30.6. + 83 = 21.9. → 30.9.2020.
  it('dieselbe Krankheit am Stück oder als Rückfall erfasst: gleiches Ergebnis, gleiches Gegenergebnis', () => {
    for (const zeiten of [[['2020-04-10', '2020-09-12']], [['2020-04-10', '2020-08-20'], ['2020-08-21', '2020-09-12', 0]]] as Krank[][]) {
      const r = kuendigung('2019-06-22', '2020-05-31', krank(...zeiten));
      expect(kurz(r)).toBe('Ende 2020-08-31');
      expect(frage(r, ANRECHNUNG)).toMatch(/endet am 31\.08\.2020.*will nicht beide Sperrfristen zusammenzählen.*Zählen nur diese, .*endet am 30\.09\.2020\.$/);
    }
  });

  it('der Hinweis fehlt, wo er nichts ändert', () => {
    // Krankheit bis 27.8.: 67 statt 60 Tage, 30.6. + 67 = 5.9. → kippt; bis 22.8.: 62 Tage, 31.8. → kippt nicht.
    const r = (bis: string) => kuendigung('2019-06-22', '2020-05-31', krank(['2020-04-10', '2020-08-20'], ['2020-08-21', bis, 0]));
    expect(frage(r('2020-08-27'), ANRECHNUNG)).toContain('endet am 30.09.2020.');
    expect(frage(r('2020-08-22'), ANRECHNUNG)).toBeUndefined();
  });

  it('läuft die Sperrfrist am Jahrestag noch, ist nichts offen: 180 Tage ab dem ersten Krankheitstag', () => {
    // Eintritt 15.9.2019, Zugang 1.8.2024, Frist 1.9.–31.10. Krank ab 2.8.: 180 Tage bis 29.1.2025, davon ab 1.9. 151 in der
    // Frist: 31.10. + 151 = 31.3.2025. Die Augusttage lagen vor der Frist und sind trotzdem angerechnet (erste Konstellation).
    const r = kuendigung('2019-09-15', '2024-08-01', krank(['2024-08-02', '2025-12-31']));
    expect(r).toMatchObject({ gehemmtTage: 151, beendigungISO: '2025-03-31' });
    expect(frage(r, ANRECHNUNG)).toBeUndefined();
  });

  it('gilt auch am fünften Jahrestag', () => {
    // Eintritt 1.3.2020, krank ab 1.9.2023, Zugang 15.2.2025: 90 Tage → 31.7. Nur Stillstand (keiner vor dem 1.3.): 180 Tage
    // ab 1.3. bis 27.8.: 30.4. + 180 = 27.10. → 31.10.2025.
    expect(frage(kuendigung('2020-03-01', '2025-02-15', krank(['2023-09-01', '2025-12-31'])), ANRECHNUNG)).toMatch(/endet am 31\.07\.2025.*endet am 31\.10\.2025\.$/);
  });
});

describe('Anrechnung: Rückfall am oder nach dem Jahrestag, Zugang in der längeren Sperrfrist (BGE 133 III 517 E. 3.3)', () => {
  /** Eintritt, Zugang, Krankheiten, Ergebnis, Gegenergebnis im Hinweis ('–' = kein Hinweis). */
  const FAELLE: [string, string, Krank[], string, string, 'frei'?][] = [
    // Eintritt 22.6.2019, Zugang 31.5.2020, Frist Juni; 30 Tage bis 10.5. bezogen, keiner davon in der Frist. Gerechnet noch
    // 60 Tage: 30.6. + 60 = 29.8. → 31.8. Hinweis: 90 Tage, bis 12.9. ab 22.6. 83, ab 23.6. 82, ab 25.6. 80: 18.–21.9. → 30.9.
    ['2019-06-22', '2020-05-31', [['2020-04-10', '2020-06-20'], ['2020-06-21', '2020-09-12', 0]], 'Ende 2020-08-31', 'endet am 30.09.2020'],
    ['2019-06-22', '2020-05-31', [['2020-04-10', '2020-06-21'], ['2020-06-22', '2020-09-12', 0]], 'Ende 2020-08-31', 'endet am 30.09.2020'],
    ['2019-06-22', '2020-05-31', [['2020-04-10', '2020-06-22'], ['2020-06-23', '2020-09-12', 0]], 'Ende 2020-08-31', 'endet am 30.09.2020'],
    ['2019-06-22', '2020-05-31', [['2020-04-10', '2020-06-21'], ['2020-06-23', '2020-09-12', 0]], 'Ende 2020-08-31', 'endet am 30.09.2020'],
    ['2019-06-22', '2020-05-31', [['2020-04-10', '2020-06-15'], ['2020-06-25', '2020-09-12', 0]], 'Ende 2020-08-31', 'endet am 30.09.2020'],
    // Fünfter Jahrestag 10.4.2024, Frist 1.4.–31.5.; 90 Tage bis 21.2. bezogen. Gerechnet 90: 29.8. → 31.8. Hinweis: 180 Tage,
    // bis 23.8. ab 10.4. 136, ab 11.4. 135: 31.5. + 136 = 14.10. → 31.10.
    ['2019-04-10', '2024-03-07', [['2023-11-23', '2024-08-23']], 'Ende 2024-08-31', 'endet am 31.10.2024'],
    ['2019-04-10', '2024-03-07', [['2023-11-23', '2024-04-08'], ['2024-04-09', '2024-08-23', 0]], 'Ende 2024-08-31', 'endet am 31.10.2024'],
    ['2019-04-10', '2024-03-07', [['2023-11-23', '2024-04-09'], ['2024-04-10', '2024-08-23', 0]], 'Ende 2024-08-31', 'endet am 31.10.2024'],
    ['2019-04-10', '2024-03-07', [['2023-11-23', '2024-04-09'], ['2024-04-11', '2024-08-23', 0]], 'Ende 2024-08-31', 'endet am 31.10.2024'],
    // Jahrestag 30.10.2024, Frist 1.9.–31.10., Rückfall ab dem letzten Tag der Frist: 90 → 29.1. → 31.1.; 180 → 29.4. → 30.4.
    ['2019-10-30', '2024-08-23', [['2020-11-19', '2021-05-28'], ['2024-10-31', '2025-05-13', 0]], 'Ende 2025-01-31', 'endet am 30.04.2025'],
    // Durchlaufend: Eintritt 2.6.2019, Zugang 1.5.2020, Frist Juni. Krank ab 3.5.: 90 Tage bis 1.8., davon ab 1.6. 62:
    // 30.6. + 62 = 31.8. Bis 1.6. sind 29 Tage bezogen, die Sperrfrist läuft durch: nichts neu zu zählen, auch geteilt nicht.
    ['2019-06-02', '2020-05-01', [['2020-05-03', '2020-12-31']], 'Ende 2020-08-31', '–'],
    ['2019-06-02', '2020-05-01', [['2020-05-03', '2020-06-01'], ['2020-06-02', '2020-12-31', 0]], 'Ende 2020-08-31', '–'],
    ['2019-06-02', '2020-05-01', [['2020-05-03', '2020-06-02'], ['2020-06-03', '2020-12-31', 0]], 'Ende 2020-08-31', '–'],
    // Krank ab 2.5.: Die 30 Tage enden genau am Vortag des Jahrestags. Bis 31.7., ab 1.6. 61 Tage: 30.8. → 31.8.
    ['2019-06-02', '2020-05-01', [['2020-05-02', '2020-06-01'], ['2020-06-02', '2020-12-31', 0]], 'Ende 2020-08-31', '–'],
    // Ein Tag Lücke (1.6.): 28 Tage bezogen, noch 62 ab 2.6.: 31.8. Hinweis: 90 ab 2.6.: 30.6. + 90 = 28.9. → 30.9.
    ['2019-06-02', '2020-05-01', [['2020-05-03', '2020-05-31'], ['2020-06-02', '2020-12-31', 0]], 'Ende 2020-08-31', 'endet am 30.09.2020'],
    // Zugang in der längeren Sperrfrist. 180 Tage ab 1.3.2025 bis 27.8.; Zugang 30.5., am letzten Tag, am Tag danach.
    ['2020-03-01', '2025-05-30', [['2024-02-28', '2025-12-31']], 'Ende 2025-07-31', 'nichtig und frühestens am 28.08.2025'],
    ['2020-03-01', '2025-08-27', [['2024-02-28', '2025-12-31']], 'Ende 2025-10-31', 'nichtig und frühestens am 28.08.2025'],
    ['2020-03-01', '2025-08-28', [['2024-02-28', '2025-12-31']], 'Ende 2025-10-31', '–'],
    // 90 Tage ab 22.6.2020 bis 19.9.
    ['2019-06-22', '2020-08-21', [['2020-04-10', '2020-12-31']], 'Ende 2020-10-31', 'nichtig und frühestens am 20.09.2020'],
    // Rückfall ab 25.6.: gerechnet 60 Tage bis 23.8., Hinweis 90 bis 22.9.
    ['2019-06-22', '2020-08-10', [['2020-04-10', '2020-06-15'], ['2020-06-25', '2020-12-31', 0]], 'nichtig, neu 2020-08-24', 'nichtig und frühestens am 23.09.2020'],
    // Zugang 10.11.2020 in der ersten Krankheit (bis 1.12.); eine andere (1.–31.12.) reicht bis zum Jahrestag 1.1.2021. Ab dann
    // 60 Tage bis 1.3. Hinweis: Die Kündigung ist nichtig, es lief keine Frist, die stillstand: 90 Tage bis 31.3.
    ['2020-01-01', '2020-11-10', [['2020-11-01', '2021-06-30'], ['2020-12-01', '2020-12-31']], 'nichtig, neu 2021-03-02', 'nichtig und frühestens am 01.04.2021', 'frei'],
  ];
  it.each(FAELLE)('Beginn %s, Zugang %s, krank %j → %s, Hinweis %s', (vb, zugang, zeiten, soll, gegen, frei) => {
    const r = kuendigung(vb, zugang, krank(...zeiten), { kuendigungsterminMonatsende: !frei });
    expect(kurz(r)).toBe(soll);
    const hinweis = frage(r, ANRECHNUNG);
    if (gegen === '–') expect(hinweis).toBeUndefined();
    else expect(hinweis?.split('Zählen nur diese, ')[1]).toContain(gegen);
  });
});

describe('Einträge derselben Ursache: Jeder Tag zählt einmal, in zeitlicher Reihenfolge (Art. 336c Abs. 1 lit. b OR)', () => {
  // Eintritt 1.1.2020, 3. Dienstjahr, Zugang 25.5.2022. Krank 1.3.–31.12.2022 am Stück: 90 Tage nach dem 1.3. enden am 30.5.,
  // die Kündigung ist nichtig und ab 31.5. zu wiederholen. Jede Erfassung derselben Tage muss dasselbe ergeben.
  const VB = '2020-01-01';
  const stueck = kuendigung(VB, '2022-05-25', krank(['2022-03-01', '2022-12-31']));
  const rechne = (...z: Krank[]) => kuendigung(VB, '2022-05-25', krank(...z));
  it.each<[string, Krank[]]>([
    ['Rückfall überschneidet', [['2022-03-01', '2022-04-10'], ['2022-04-01', '2022-12-31', 0]]],
    ['Kette über zwei Rückfälle', [['2022-03-01', '2022-03-20'], ['2022-03-10', '2022-04-10', 0], ['2022-04-01', '2022-12-31', 1]]],
    ['Rückfall liegt in der ersten Erkrankung, der nächste überschneidet', [['2022-03-01', '2022-04-10'], ['2022-03-05', '2022-03-08', 0], ['2022-04-01', '2022-12-31', 1]]],
    ['früherer Eintrag als Rückfall erfasst, mit Überschneidung', [['2022-04-01', '2022-12-31'], ['2022-03-01', '2022-04-10', 0]]],
  ])('%s', (_, zeiten) => {
    expect(kurz(stueck)).toBe('nichtig, neu 2022-05-31');
    expect(kurz(rechne(...zeiten))).toBe('nichtig, neu 2022-05-31');
  });

  it('ganz enthaltener Rückfall: verbraucht nichts, Rechenweg sagt es, kein Vorbehalt zum Rückfall', () => {
    const r = rechne(['2022-03-01', '2022-12-31'], ['2022-04-01', '2022-04-10', 0]);
    expect(r.ergebnis).toBe(stueck.ergebnis);
    expect(r.offeneRechtsfragen).toEqual(stueck.offeneRechtsfragen);
    expect(r.sperrtage![1]).toMatchObject({ beansprucht: 0, rueckfall: true });
    expect(weg(r)).toContain('schon erfasst und zählen nur einmal');
  });

  it('früherer Eintrag als Rückfall erfasst, ohne Überschneidung: Er behält seine Schutztage', () => {
    // Krank 1.3.–31.5. und 1.9.–31.12.2022: Die 90 Tage laufen ab 1.3. bis 30.5.; vorher verbrauchte sie der spätere Eintrag.
    const r = rechne(['2022-09-01', '2022-12-31'], ['2022-03-01', '2022-05-31', 0]);
    expect(kurz(r)).toBe('nichtig, neu 2022-05-31');
    expect(weg(r)).toContain('Ereignis 2 beginnt früher und gilt als erste Erkrankung.');
  });

  it('Art. 335b Abs. 3 OR: überschneidende Tage verlängern die Probezeit nur einmal', () => {
    // Mo 12.1.–Di 20.1.2026: 7 Arbeitstage, am Stück oder überschneidend erfasst.
    for (const z of [[['2026-01-12', '2026-01-20']], [['2026-01-12', '2026-01-16'], ['2026-01-14', '2026-01-20', 0]]] as Krank[][]) {
      expect(weg(kuendigung('2026-01-05', '2026-02-10', krank(...z)))).toContain('7 Arbeitstag/e');
    }
  });
});

describe('Prüflücken der fünften Gegenprüfung (Mutationen mit Wirkung)', () => {
  const montags = (probezeitMonate: number) => ({ probezeitMonate, arbeitstageWoche: [1] });

  it('Art. 336c Abs. 1 OR: Krankheit bis genau zum letzten Tag der Probezeit verbraucht keine Sperrtage', () => {
    // Eintritt 4.3.2021, Probezeit bis So 4.4.; krank Do 1.4.–So 4.4. (kein Montag). Rückfall ab 10.4.: volle 30 Tage bis 10.5.
    // DEKLARIERTE ÄNDERUNG (RV-241, 25.12.2026, §6.3): Erst der Rückfall löst die Sperrfrist aus, sein Anfangstag zählt nicht mit (Art. 77 OR).
    const r = kuendigung('2021-03-04', '2021-04-18', krank(['2021-04-01', '2021-04-04'], ['2021-04-10', '2021-05-17', 0]), montags(1));
    expect(kurz(r)).toBe('nichtig, neu 2021-05-11');
    // Zähler: die erfassten Tage, kein Beginn nach dem Ende.
    expect(r.sperrtage![0]).toMatchObject({ vonISO: '2021-04-01', bisISO: '2021-04-04', beansprucht: 0 });
  });

  it('Art. 336c Abs. 1 OR: ein Rückfall ab dem letzten Tag der Probezeit zählt erst ab dem Tag danach', () => {
    // Eintritt 23.5.2020, Probezeit bis So 23.8.; krank Do 20.–Sa 22.8. Rückfall ab 23.8.: 30 Tage ab 24.8. bis 22.9.
    const r = kuendigung('2020-05-23', '2020-09-12', krank(['2020-08-20', '2020-08-22'], ['2020-08-23', '2020-11-12', 0]), montags(3));
    expect(kurz(r)).toBe('nichtig, neu 2020-09-23');
  });

  it('Art. 336d OR: auch wenn nur das Datum der Wiederholung kippt, steht das Gegenergebnis da', () => {
    // Dienst 21.4.–2.5.2013 (12 Tage), Zugang 24.4.: mit vier Wochen gesperrt bis 30.5., sonst bis 2.5.
    const r = kuendigung('2011-04-28', '2013-04-24', [{ typ: 'dienst_vorgesetzter', von: '2013-04-21', bis: '2013-05-02' }], { kuendigendePartei: 'arbeitnehmer' });
    expect(kurz(r)).toBe('nichtig, neu 2013-05-31');
    expect(frage(r, 'Dienst von mehr als elf Tagen')).toMatch(/am 31\.05\.2013.*am 03\.05\.2013 zu wiederholen\.$/);
  });

  it('Art. 336d OR: bei höchstens elf Tagen Dienst ist nirgends von vier Wochen die Rede', () => {
    const r = kuendigung('2011-04-28', '2013-04-24', [{ typ: 'dienst_vorgesetzter', von: '2013-04-21', bis: '2013-05-01' }], { kuendigendePartei: 'arbeitnehmer' });
    expect(kurz(r)).toBe('nichtig, neu 2013-05-02');
    expect(weg(r)).not.toContain('vier Wochen');
    expect(r.ergebnis).toContain('fällt in den Dienst eines Vorgesetzten');
  });

  it('BGE 133 III 517 E. 3.3: der Rechenweg nennt beim Rückfall das zuletzt geltende Kontingent', () => {
    // Eintritt 1.2.2024, krank 1.11.2024–2.3.2025: 30 + 30 (1.2.–2.3.) = 60 von 90 bezogen; beide Rückfälle im 2. Dienstjahr.
    const r = kuendigung('2024-02-01', '2025-08-10', krank(['2024-11-01', '2025-03-02'], ['2025-06-01', '2025-06-10', 0], ['2025-08-01', '2025-12-31', 0]));
    expect(kurz(r)).toBe('nichtig, neu 2025-08-21'); // 60 + 10 bezogen, 20 Tage ab 1.8.
    expect(weg(r)).toContain('Weiter gilt das Kontingent von Ereignis 1 (90 Tage; Ersteintritt im 1. DJ), davon vor diesem Rückfall noch 30 Tage offen.');
    // Erster Rückfall wechselt das Kontingent, der zweite führt es weiter.
    const s = kuendigung('2024-02-01', '2025-08-10', krank(['2024-11-01', '2024-11-20'], ['2025-06-01', '2025-06-10', 0], ['2025-08-01', '2025-12-31', 0]));
    expect(weg(s)).toContain('Weiter gilt das Kontingent von Ereignis 1 (90 Tage; Ersteintritt im 1. DJ), davon vor diesem Rückfall noch 61 Tage offen.');
  });

  it('Vorlage Arbeitgeberkündigung: nicht rechenbare Angaben sperren den Export der Seite und stehen schon beim Erfassen da', () => {
    html(<VorlageKuendigungArbeitgeber />);
    const { eingabeInhalt, pruefeGates } = seite.config!;
    const inhalt = (a: KagAntworten, schritt: number) => html(eingabeInhalt({ a, set: () => {}, z: kagZusammenstellen(a) }, schritt));
    const gut: KagAntworten = { ...KAG_DEFAULTS, vertragsbeginn: '2025-01-01', zugangKuendigung: '2025-06-10', sperrereignisse: krank(['2025-05-01', '2025-05-20']) };
    const leer: KagAntworten = { ...gut, sperrereignisse: krank(['', '2025-05-20']) };
    expect(pruefeGates(leer, kagZusammenstellen(leer)).blocker).toEqual([KAG_NICHT_BERECHENBAR]);
    expect(pruefeGates(gut, kagZusammenstellen(gut)).blocker).toEqual([]);
    for (const schritt of [2, 3]) { // Sperrfristen, Kündigungstermin
      expect(inhalt(leer, schritt)).toContain(KAG_NICHT_BERECHENBAR);
      expect(inhalt(gut, schritt)).not.toContain(KAG_NICHT_BERECHENBAR);
    }
  });

  it('Art. 266a Abs. 1 OR: das Mietformular rechnet bis und mit 9999 Monaten; darüber nennt die Fehlerliste den Höchstwert', async () => {
    const formular = async (fm: string) => {
      const { window, document } = parseHTML('<!doctype html><html><body><div id="w"></div></body></html>');
      Object.defineProperty(window, 'location', { value: { search: `?a=ordentlich&o=wohnung&q=jedes_monatsende&od=0&z=2025-01-10&k=AG&fm=${fm}`, hash: '', pathname: '/', origin: 'https://lexmetrik.ch' }, configurable: true });
      vi.stubGlobal('window', window);
      vi.stubGlobal('document', document);
      vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
      const wurzel = createRoot(document.getElementById('w')!);
      await act(async () => { wurzel.render(<LocaleProvider><MemoryRouter><MietrechtForm /></MemoryRouter></LocaleProvider>); });
      await act(async () => { document.querySelector('input')!.dispatchEvent(new window.Event('input', { bubbles: true })); }); // Fehlerliste erst nach einer Eingabe
      const stand = { text: document.body.textContent!, liste: document.querySelector('[data-fehlerbox]')?.textContent };
      await act(async () => { wurzel.unmount(); });
      return stand;
    };
    const hoechst = await formular('9999');
    expect(hoechst.text).toContain('30.04.2858');
    expect(hoechst.liste).toBeUndefined();
    const zuLang = await formular('1e4');
    expect(zuLang.liste).toContain('höchstens 9999 Monaten');
    expect(zuLang.liste).not.toContain('nicht berechenbar');
  });
});

describe('Nachzug 8: Eintritt am 29. Februar, Krankheit in der Probezeit, unvollständiger Eintrag', () => {
  // Der Jahrestag 28.2. gehört zum neuen Dienstjahr. Erster Krankheitstag = Jahrestag: Alle Tage liegen im neuen Dienstjahr,
  // aus einem früheren ist nichts anzurechnen. 90 Tage bis 29.5.2021 bzw. 180 bis 27.8.2025, für den Rückfall bleibt nichts.
  it.each<[string, string, Krank[], string, number, number]>([
    // Zugang 11.10.: 2 Monate, Frist 1.11.–31.12. bzw. Zugang 30.12.: Frist 1.1.–28.2.
    ['2020-02-29', '2021-10-11', [['2021-02-28', '2021-11-17'], ['2021-12-30', '2022-10-14', 0]], 'Ende 2021-12-31', 90, 2],
    ['2020-02-29', '2021-12-30', [['2021-02-28', '2021-11-17'], ['2021-12-20', '2022-10-14', 0]], 'Ende 2022-02-28', 90, 2],
    ['2020-02-29', '2025-10-11', [['2025-02-28', '2025-11-17'], ['2025-12-30', '2026-10-14', 0]], 'Ende 2025-12-31', 180, 6],
  ])('Art. 336c Abs. 1 lit. b OR: Beginn %s, Zugang %s, krank %j → %s, %i Tage (%i. DJ), kein Hinweis', (vb, zugang, zeiten, soll, tage, dj) => {
    const r = kuendigung(vb, zugang, krank(...zeiten));
    expect(kurz(r)).toBe(soll);
    expect(r.offeneRechtsfragen ?? []).toEqual([]);
    expect(r.sperrtage![0]).toMatchObject({ beansprucht: tage, kontingent: tage, verbleibend: 0 });
    expect(weg(r)).toContain(`Schutz max. ${tage} Tage (${dj}. DJ)`);
    expect(weg(r)).toContain(`(${tage} Tage; Ersteintritt im ${dj}. DJ)`);
  });

  it('Eintritt 29.2.: am Tag vor dem Jahrestag gilt noch das alte Dienstjahr, ein Rückfall am Jahrestag beginnt im neuen', () => {
    // Krank ab 27.2.2021: 30 Tage laufen am 28.2. noch, durchgehend 90 bis 28.5.
    const vortag = kuendigung('2020-02-29', '2021-04-15', krank(['2021-02-27', '2021-12-31']));
    expect(kurz(vortag)).toBe('nichtig, neu 2021-05-29');
    expect(weg(vortag)).toContain('Sperrfrist 30 Tage (1. DJ). Dienstjahreswechsel zum 2. DJ am 28.02.2021');
    expect(weg(kuendigung('2020-02-29', '2021-10-11', krank(['2020-10-01', '2020-11-30'], ['2021-02-28', '2021-04-30', 0]))))
      .toContain('Der Rückfall beginnt im 2. DJ: Es gilt dessen Kontingent von 90 Tagen unter Anrechnung der bezogenen Tage (vgl. BGE 133 III 517 E. 3.3), davon vor diesem Rückfall noch 60 Tage offen.');
  });

  it('Art. 336c Abs. 1 OR: eine Krankheit ganz in der verlängerten Probezeit verbraucht auch über den Jahrestag nichts', () => {
    // Eintritt 22.5.2020, krank 8.6.2020–21.4.2022, Probezeit verlängert bis 6.5.2022. Rückfall ab 21.5.2022 (2. Dienstjahr):
    // 90 Tage: Mai 10, Juni 30, Juli 31, August 19 → bis 19.8.2022.
    // DEKLARIERTE ÄNDERUNG (RV-241, 25.12.2026, §6.3): Erst der Rückfall löst die Sperrfrist aus, sein Anfangstag zählt nicht mit (Art. 77 OR).
    const r = kuendigung('2020-05-22', '2022-05-21', krank(['2020-06-08', '2022-04-21'], ['2022-05-21', '2023-07-08', 0]));
    expect(kurz(r)).toBe('nichtig, neu 2022-08-20');
    expect(r.sperrtage).toMatchObject([{ beansprucht: 0 }, { beansprucht: 90, kontingent: 90, verbleibend: 0 }]);
    // Zählt die Probezeit mit, sind die 90 Tage am Jahrestag bezogen: Frist 1.6.–31.7. ohne Stillstand.
    expect(frage(r, 'Verhinderung schon in der Probezeit')).toMatch(/frühestens am 20\.08\.2022.*Zählen sie, .*endet am 31\.07\.2022\.$/);
  });

  it('Kombinierte Ansicht: «Von» ohne «Bis» gibt dieselbe Meldung wie das Rechner-Formular, die Lohnfortzahlung bleibt', () => {
    // DEKLARIERTE ÄNDERUNG (Zusammenführung mit #1465, 25.12.2026, §6.3): Der Stand kommt aus der Adresse (vor der ersten
    // Eingabe zeigt die Ansicht sonst keine Meldung), und bei leerem «Bis» nennt sie die fehlende Angabe, wie das Rechner-Formular.
    const mitStand = (bis: string, was: ReactNode) => {
      vi.stubGlobal('window', { location: { search: `?se=${encodeURIComponent(JSON.stringify(krank(['2025-04-01', '2025-04-20'], ['2025-05-10', bis, 0])))}`, hash: '', pathname: '/', origin: 'https://lexmetrik.ch' } });
      try { return html(was); } finally { vi.unstubAllGlobals(); }
    };
    const ansicht = (bis: string) => mitStand(bis, <KombinierteAnsicht />);
    for (const [bis, meldung] of [['', 'Sperrereignis 2: Bitte «Von» und «Bis» angeben.'], ['2025-05-01', 'Sperrereignis 2: «Bis» liegt vor «Von».']]) {
      expect(ansicht(bis)).toContain(meldung);
      expect(mitStand(bis, <KuendigungSperrForm />)).toContain(meldung);
    }
    expect(ansicht('')).toContain('A – Lohnfortzahlung');
    expect(ansicht('')).not.toContain('B+C – Kündigung');
    expect(ansicht('2025-06-10')).not.toContain('liegt vor «Von»');
    expect(ansicht('2025-06-10')).toContain('B+C – Kündigung');
  });
});
