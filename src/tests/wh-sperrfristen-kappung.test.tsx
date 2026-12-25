// RECHTSLOGIK/warnhinweis-mietrecht-sperrfristen, Nachzug 3 (25.12.2026): RV-160 bis RV-163.
// Normen: Art. 336c OR (SR 220), Fassung 1.10.2026, https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de#art_336_c;
// BGE 133 III 517 E. 3.3 und 3.4. Soll-Werte von Hand bzw. mit einer unabhängigen, tagweisen Rechnung bestimmt.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { addDays, parseISO } from 'date-fns';
import { parseHTML } from 'linkedom';
import { LocaleProvider } from '../components/locale';
import { ErgebnisAnzeige } from '../components/ErgebnisAnzeige';
import { KuendigungSperrForm } from '../components/forms/KuendigungSperrForm';
import { MietrechtForm } from '../components/forms/MietrechtForm';
import { formatISO } from '../lib/datumsUtils';
import { berechneMietkuendigung } from '../lib/mietrecht';
import { buildPdfModel, statusLabel } from '../lib/pdf/pdfModel';
import { permalinkKodieren, permalinkLesen } from '../lib/permalink';
import { KSP_LINK_SPEC } from '../lib/rechnerPermalinks';
import { berechneSperrfristen } from '../lib/sperrfristen';
import { KAG_DEFAULTS, kagZusammenstellen } from '../lib/vorlagen/kuendigungArbeitgeber';
import { dokumentAlsText } from '../lib/vorlagen/vorlagenText';
import type { Sperrereignis, SperrfristenInput } from '../types/legal';
import type { Kuendigungsart, MietInput, Mietobjekt } from '../types/mietrecht';

const krank = (...z: [string, string][]): Sperrereignis[] => z.map(([von, bis]) => ({ typ: 'krankheit_unfall', von, bis }));
const kuendigung = (vb: string, zugang: string, sperrereignisse: Sperrereignis[], over: Partial<SperrfristenInput> = {}) => berechneSperrfristen({
  vertragsbeginn: vb, zugangKuendigung: zugang, kuendigendePartei: 'arbeitgeber', probezeitMonate: 1,
  kuendigungsterminMonatsende: true, arbeitstageWoche: [1, 2, 3, 4, 5], sperrereignisse, ...over,
});

describe('Sperrfristen: der Stillstand wird nicht nach 24 Runden abgeschnitten (RV-160)', () => {
  // 3 Monate auf 31.7.2025. Sperrfrist 180 Tage ab 31.7. (erster Tag nicht gezählt, Art. 77 OR): bis 27.1.2026.
  // Gesperrt sind 31.7. (1) + Aug. 31 + Sept. 30 + Okt. 31 + Nov. 30 + Dez. 31 + Jan. 27 = 181 Tage. Der letzte
  // Tag der Frist läuft am 28.1.2026 ab; Monatsende → 31.1.2026 (Art. 336c Abs. 2 und 3 OR).
  it('Art. 336c Abs. 2 und 3 OR: krank ab dem letzten Tag der Frist → 181 Tage, Ende 31.01.2026 (vorher 31.08.2025)', () => {
    const r = kuendigung('2015-01-01', '2025-04-17', krank(['2025-07-31', '2026-03-31']));
    expect(r).toMatchObject({ status: 'ok', gehemmtTage: 181, beendigungISO: '2026-01-31' });
    expect(kuendigung('2015-01-01', '2025-04-17', krank(['2025-07-31', '2026-03-31']), { kuendigungsterminMonatsende: false }).beendigungISO)
      .toBe('2025-07-17'); // freies Datum: Frist schon am 17.7. abgelaufen
  });

  it('Art. 336c Abs. 2 OR: weitere Fälle mit wenigen Tagen Überschneidung', () => {
    expect(kuendigung('2023-02-17', '2025-09-24', krank(['2025-11-30', '2026-06-01']))).toMatchObject({ gehemmtTage: 91, beendigungISO: '2026-03-31' });
    const r = kuendigung('2015-01-01', '2025-04-17', krank(['2025-07-27', '2026-03-16']));
    expect(r).toMatchObject({ gehemmtTage: 181, beendigungISO: '2026-01-31' });
    // Rechenweg und Ergebnis nennen dieselbe Zahl (vorher 125 gegen 120).
    expect(r.rechenweg.map((s) => s.zwischenergebnis).join(' ')).toMatch(/: 181 Hemmungstage\./);
  });

  it('Art. 336c Abs. 2 OR: das Kündigungsschreiben nennt das richtige Ende', () => {
    const { ergebnis } = kagZusammenstellen({
      ...KAG_DEFAULTS, vertragsbeginn: '2015-01-01', zugangKuendigung: '2025-04-17', probezeit: 'keine',
      sperrereignisse: krank(['2025-07-31', '2026-03-31']),
    });
    expect(dokumentAlsText(ergebnis)).toContain('ordentlich per 31.01.2026');
  });

  // Ereignisse ohne gesetzliche Höchstdauer (Art. 336c Abs. 1 lit. d OR): Beginn am letzten Tag der Frist,
  // Ende am letzten Tag, den ein Datumsfeld annimmt. 31.7.2025–31.12.9998, Fristrest 1 Tag → Januar 9999.
  it('Art. 336c Abs. 1 lit. d OR: auch die längste Eingabe wird ganz gerechnet', () => {
    const r = kuendigung('2015-01-01', '2025-04-17', [{ typ: 'hilfsaktion', von: '2025-07-31', bis: '9998-12-31' }]);
    expect(r.beendigungISO).toBe('9999-01-31');
  });

  // 60 Ereignisse von je einem Tag, jedes am letzten Tag der schon verlängerten Frist (31.7., 1.8., … 28.9.2025):
  // Jedes schiebt das Ende um einen Tag; 31.7. + 60 = 29.9. → 30.9.2025.
  it('Art. 336c Abs. 2 OR: viele Ereignisse hintereinander zählen alle', () => {
    const tage = Array.from({ length: 60 }, (_, i) => formatISO(addDays(parseISO('2025-07-31'), i)));
    const r = kuendigung('2015-01-01', '2025-04-17', tage.map((d) => ({ typ: 'hilfsaktion', von: d, bis: d })));
    expect(r).toMatchObject({ gehemmtTage: 60, beendigungISO: '2025-09-30' });
    // Mit einer Lücke dazwischen läuft die Frist ab: Das spätere Ereignis zählt nicht.
    expect(kuendigung('2015-01-01', '2025-04-17', krank(['2025-07-31', '2025-07-31'], ['2025-08-02', '2025-08-20']))).toMatchObject({ gehemmtTage: 1, beendigungISO: '2025-08-31' });
  });
});

describe('Sperrfristen: nicht rechenbare Angaben', () => {
  // Eine Frist, die über den Bereich gültiger Daten hinausgeht. (Bis 25.12.2026 stand hier eine Krankheit von über
  // 20 Jahren ab der Probezeit; sie ist seit RV-176 rechenbar, siehe wh-sperrfristen-auflagen.test.tsx.)
  it('Art. 335c Abs. 2 OR: das Formular meldet es nach einer Eingabe und zeigt kein Datum', async () => {
    const { window, document } = parseHTML('<!doctype html><html><body><div id="w"></div></body></html>');
    const search = permalinkKodieren(KSP_LINK_SPEC, { vertragsbeginn: '2025-01-01', zugangKuendigung: '2025-03-10', kuendigendePartei: 'arbeitgeber',
      probezeitMonate: 1, kuendigungsterminMonatsende: true, abweichendeFristMonate: 1e9, abweichendeFristFormGueltig: true, sperrereignisse: [] });
    Object.defineProperty(window, 'location', { value: { search, hash: '', pathname: '/', origin: 'https://lexmetrik.ch' }, configurable: true });
    vi.stubGlobal('window', window);
    vi.stubGlobal('document', document);
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const wurzel = createRoot(document.getElementById('w')!);
    await act(async () => { wurzel.render(<LocaleProvider><MemoryRouter><KuendigungSperrForm /></MemoryRouter></LocaleProvider>); });
    await act(async () => { document.querySelector('input')!.dispatchEvent(new window.Event('input', { bubbles: true })); });
    expect(document.body.textContent).toContain('Mit diesen Angaben nicht berechenbar');
    expect(document.body.textContent).not.toContain('Beendigungsdatum');
    await act(async () => { wurzel.unmount(); });
    vi.unstubAllGlobals();
  });

  it('Art. 336c OR: der Teilen-Link überträgt auch mehr als 20 Ereignisse', () => {
    const sperrereignisse = Array.from({ length: 25 }, (_, i) => krank([formatISO(addDays(parseISO('2025-07-31'), i)), formatISO(addDays(parseISO('2025-07-31'), i))])[0]);
    const form = { vertragsbeginn: '2015-01-01', zugangKuendigung: '2025-04-17', kuendigendePartei: 'arbeitgeber' as const, probezeitMonate: 1, kuendigungsterminMonatsende: true, sperrereignisse };
    expect(permalinkLesen(KSP_LINK_SPEC, permalinkKodieren(KSP_LINK_SPEC, form)).sperrereignisse).toEqual(sperrereignisse);
  });
});

describe('Sperrfristen: Wechsel des Dienstjahrs während der Krankheit (BGE 133 III 517, RV-161)', () => {
  // E. 3.3: Läuft die kürzere Sperrfrist am Jahrestag noch, gelten 90 bzw. 180 Tage ab dem ersten Tag. Ist sie
  // abgelaufen, steht die noch laufende Frist (ohne Verlängerung nach Abs. 3) ab dem Jahrestag erneut still,
  // unter Anrechnung der bezogenen Tage. Soll: tagweise Rechnung ausserhalb der Engine, erster Tag nicht gezählt.
  // DEKLARIERTE ÄNDERUNG (RV-179, 25.12.2026, §6.3): Sechs Fälle mit Zugang in der auflebenden Sperrfrist sind neu
  // «nichtig» statt gültig (Art. 336c Abs. 2 OR); das frühere Ergebnis steht als Gegenergebnis beim Ergebnis.
  const FAELLE: [string, string, [string, string][], string][] = [
  // 1. auf 2. Dienstjahr, nichtig, kürzere Sperrfrist am Jahrestag noch am Laufen; bis 25.12.2026 falsch gerechnet
  ['2024-08-28', '2025-08-15', [['2025-07-28', '2025-12-20']], 'nichtig, neu 2025-10-27'],
  ['2023-10-14', '2024-10-26', [['2024-12-16', '2024-12-29'], ['2024-09-13', '2024-10-31']], 'nichtig, neu 2024-11-01'],
  ['2024-09-26', '2025-10-15', [['2025-08-26', '2025-11-07']], 'nichtig, neu 2025-11-08'],
  // 1. auf 2. Dienstjahr, nichtig, kürzere Sperrfrist am Jahrestag noch am Laufen
  ['2024-08-14', '2025-10-04', [['2025-08-13', '2026-06-26']], 'nichtig, neu 2025-11-12'],
  ['2023-03-24', '2024-01-25', [['2024-03-03', '2024-03-11'], ['2024-01-11', '2024-08-13']], 'nichtig, neu 2024-02-11'],
  ['2023-02-17', '2024-02-11', [['2024-01-19', '2024-05-14']], 'nichtig, neu 2024-04-19'],
  // 1. auf 2. Dienstjahr, gültig, kürzere Sperrfrist am Jahrestag abgelaufen, ohne Stillstand; bis 25.12.2026 falsch gerechnet
  ['2023-10-02', '2024-11-26', [['2024-06-12', '2025-03-05'], ['2024-04-22', '2025-01-24']], 'nichtig, neu 2024-12-01'],
  ['2024-01-31', '2025-03-07', [['2024-11-03', '2025-06-07']], 'nichtig, neu 2025-04-01'],
  ['2024-01-31', '2025-03-10', [['2024-12-10', '2025-09-01']], 'nichtig, neu 2025-04-01'],
  // 1. auf 2. Dienstjahr, gültig, kürzere Sperrfrist am Jahrestag abgelaufen; bis 25.12.2026 falsch gerechnet
  ['2024-10-02', '2025-07-29', [['2025-08-31', '2025-12-15']], 'Ende 2025-10-31'],
  ['2025-04-20', '2026-02-19', [['2026-03-19', '2026-10-27'], ['2026-04-04', '2026-04-13']], 'Ende 2026-06-30'],
  // 1. auf 2. Dienstjahr, gültig, kürzere Sperrfrist am Jahrestag abgelaufen, ohne Stillstand
  ['2025-04-09', '2025-08-13', [['2026-01-07', '2026-05-07']], 'Ende 2025-09-30'],
  ['2025-06-12', '2026-03-31', [['2026-05-11', '2026-07-13']], 'Ende 2026-04-30'],
  ['2025-06-03', '2025-11-06', [['2026-03-04', '2026-03-11'], ['2026-02-05', '2026-12-07']], 'Ende 2025-12-31'],
  // 1. auf 2. Dienstjahr, gültig, kürzere Sperrfrist am Jahrestag abgelaufen
  ['2024-09-30', '2025-05-08', [['2025-06-29', '2026-02-18']], 'Ende 2025-07-31'],
  ['2023-05-19', '2024-05-27', [['2024-04-17', '2024-09-29']], 'nichtig, neu 2024-07-18'],
  ['2025-03-01', '2025-12-10', [['2025-12-27', '2026-03-28'], ['2026-01-28', '2026-05-05']], 'Ende 2026-05-31'],
  // 1. auf 2. Dienstjahr, gültig, kürzere Sperrfrist am Jahrestag noch am Laufen oder Kündigungsfrist vorher zu Ende; bis 25.12.2026 falsch gerechnet
  ['2024-03-01', '2025-01-15', [['2025-03-24', '2025-05-31'], ['2025-02-28', '2025-10-13']], 'Ende 2025-06-30'],
  ['2024-12-29', '2025-10-26', [['2025-11-28', '2026-06-28']], 'Ende 2026-03-31'],
  ['2024-01-01', '2024-11-15', [['2024-12-31', '2025-02-21'], ['2024-08-20', '2024-12-03']], 'Ende 2025-02-28'],
  // 1. auf 2. Dienstjahr, gültig, kürzere Sperrfrist am Jahrestag noch am Laufen oder Kündigungsfrist vorher zu Ende, ohne Stillstand
  ['2025-03-19', '2025-09-18', [['2026-02-16', '2026-06-08']], 'Ende 2025-10-31'],
  ['2024-02-05', '2024-11-02', [['2025-01-05', '2025-08-19']], 'Ende 2024-12-31'],
  // 1. auf 2. Dienstjahr, gültig, kürzere Sperrfrist am Jahrestag noch am Laufen oder Kündigungsfrist vorher zu Ende
  ['2025-05-04', '2026-03-21', [['2026-04-28', '2026-07-21']], 'Ende 2026-07-31'],
  ['2024-12-28', '2025-11-26', [['2025-11-28', '2026-08-19'], ['2025-09-28', '2025-10-11']], 'Ende 2026-03-31'],
  ['2024-01-23', '2024-12-12', [['2025-01-22', '2025-03-30'], ['2024-10-29', '2024-11-17']], 'Ende 2025-04-30'],
  // 5. auf 6. Dienstjahr, nichtig, kürzere Sperrfrist am Jahrestag noch am Laufen; bis 25.12.2026 falsch gerechnet
  ['2020-03-26', '2025-03-07', [['2024-12-25', '2025-04-10']], 'nichtig, neu 2025-04-11'],
  ['2020-07-18', '2025-07-02', [['2025-04-18', '2025-08-08']], 'nichtig, neu 2025-08-09'],
  ['2020-10-07', '2025-11-29', [['2025-07-08', '2026-03-25'], ['2025-08-28', '2025-12-14']], 'nichtig, neu 2026-01-05'],
  // 5. auf 6. Dienstjahr, nichtig, kürzere Sperrfrist am Jahrestag noch am Laufen
  ['2019-11-14', '2024-12-30', [['2024-09-25', '2025-01-15']], 'nichtig, neu 2025-01-16'],
  ['2021-01-14', '2026-01-31', [['2025-12-09', '2026-10-03']], 'nichtig, neu 2026-06-08'],
  ['2019-07-31', '2024-08-12', [['2024-05-02', '2025-02-06'], ['2024-05-03', '2024-08-18']], 'nichtig, neu 2024-10-30'],
  // 5. auf 6. Dienstjahr, gültig, kürzere Sperrfrist am Jahrestag abgelaufen; bis 25.12.2026 falsch gerechnet
  ['2021-07-07', '2026-01-07', [['2026-03-31', '2026-08-27']], 'Ende 2026-06-30'],
  ['2019-12-30', '2024-08-10', [['2024-09-29', '2025-07-07']], 'Ende 2025-04-30'],
  // 5. auf 6. Dienstjahr, gültig, kürzere Sperrfrist am Jahrestag abgelaufen, ohne Stillstand
  ['2019-07-18', '2024-01-24', [['2024-04-17', '2024-08-09']], 'Ende 2024-03-31'],
  ['2021-11-17', '2026-04-03', [['2026-07-01', '2027-04-06']], 'Ende 2026-06-30'],
  ['2019-12-01', '2024-12-29', [['2024-06-10', '2024-12-01']], 'Ende 2025-02-28'],
  // 5. auf 6. Dienstjahr, gültig, kürzere Sperrfrist am Jahrestag abgelaufen
  ['2020-04-03', '2025-04-30', [['2024-10-10', '2025-06-24']], 'nichtig, neu 2025-06-25'],
  ['2020-04-07', '2025-05-12', [['2024-12-21', '2025-06-29']], 'nichtig, neu 2025-06-30'],
  ['2020-05-09', '2025-04-16', [['2024-11-25', '2025-08-01']], 'Ende 2025-09-30'],
  // 5. auf 6. Dienstjahr, gültig, kürzere Sperrfrist am Jahrestag noch am Laufen oder Kündigungsfrist vorher zu Ende; bis 25.12.2026 falsch gerechnet
  ['2019-10-26', '2024-06-17', [['2024-08-30', '2024-12-14']], 'Ende 2024-12-31'],
  ['2019-11-20', '2024-07-10', [['2024-09-29', '2025-02-19']], 'Ende 2025-02-28'],
  ['2021-03-14', '2025-10-29', [['2026-02-10', '2026-06-03'], ['2025-12-13', '2026-09-05']], 'Ende 2026-06-30'],
  // 5. auf 6. Dienstjahr, gültig, kürzere Sperrfrist am Jahrestag noch am Laufen oder Kündigungsfrist vorher zu Ende, ohne Stillstand
  ['2019-10-10', '2024-06-17', [['2024-09-11', '2024-12-13'], ['2024-05-10', '2024-05-28']], 'Ende 2024-08-31'],
  ['2021-12-22', '2026-06-11', [['2026-11-21', '2027-06-11'], ['2026-09-21', '2026-09-28']], 'Ende 2026-08-31'],
  // 5. auf 6. Dienstjahr, gültig, kürzere Sperrfrist am Jahrestag noch am Laufen oder Kündigungsfrist vorher zu Ende
  ['2021-06-14', '2026-03-06', [['2026-05-13', '2026-12-12'], ['2026-03-18', '2026-03-27']], 'Ende 2026-11-30'],
  ['2019-08-09', '2024-06-01', [['2024-07-10', '2024-09-29']], 'Ende 2024-11-30'],
  ['2021-04-04', '2025-12-18', [['2026-02-16', '2026-04-25']], 'Ende 2026-05-31'],
  ];
  it.each(FAELLE)('Art. 336c Abs. 1 lit. b OR: Beginn %s, Zugang %s, krank %j → %s', (vb, zugang, zeiten, soll) => {
    const r = kuendigung(vb, zugang, krank(...zeiten));
    expect(r.status === 'nichtig' ? `nichtig, neu ${r.fruehesteNeueKuendigungISO}` : `Ende ${r.beendigungISO}`).toBe(soll);
  });
  it('die Tabelle deckt mindestens 30 Fälle', () => { expect(FAELLE.length).toBeGreaterThanOrEqual(30); });

  // Sachverhalt des Entscheids: Beginn 5.5.2003, Zugang 7.4.2004, krank 24.4.–31.7.2004. Sperrfrist 90 statt 30 Tage;
  // das Gericht zählt den ersten Tag mit (bis 22.7.), der Rechner nicht (bis 23.7., offengelegt mit RV-147).
  it('BGE 133 III 517 E. 3.4 (Art. 336c Abs. 1 lit. b OR): 90 Tage ab dem ersten Krankheitstag', () => {
    const r = kuendigung('2003-05-05', '2004-04-07', krank(['2004-04-24', '2004-07-31']), { kuendigungsterminMonatsende: false });
    expect(r.sperrtage![0]).toMatchObject({ vonISO: '2004-04-24', bisISO: '2004-07-23', beansprucht: 90, kontingent: 90 });
  });

  // Beginn 1.6.2025, krank ab 1.4.2026: 30 Tage bis 1.5.; Jahrestag 1.6. + noch 60 Tage = 30.7.2026, zusammen 90.
  it('Art. 336c Abs. 1 lit. b OR: am Jahrestag leben nur die restlichen Tage auf, zusammen 90', () => {
    const r = kuendigung('2025-06-01', '2026-05-15', krank(['2026-04-01', '2026-08-31']));
    expect(r.sperrIntervalle).toContainEqual({ von: '2026-06-01', bis: '2026-07-30', typ: 'krankheit_unfall' });
    expect(r).toMatchObject({ gehemmtTage: 60 });
    expect(r.sperrtage![0]).toMatchObject({ kontingent: 90, beansprucht: 90, verbleibend: 0 });
  });

  it('Art. 336c Abs. 1 lit. b OR: endet die Krankheit am Vortag des Jahrestags, bleibt es bei 30 Tagen', () => {
    const r = kuendigung('2025-06-01', '2026-04-10', krank(['2026-05-20', '2026-05-31']));
    expect(r.sperrtage![0]).toMatchObject({ kontingent: 30, beansprucht: 11, bisISO: '2026-05-31' });
  });

  // Dieselbe Eingabe: Die ersten 31 Sperrtage (1.4.–1.5.) lagen vor der Frist 1.–30.6. Zählt nur der Stillstand,
  // bleiben 90 Tage ab 1.6. (bis 29.8.): 30.6. + 90 = 28.9. → 30.9.2026.
  it('Art. 336c Abs. 1 lit. b OR: die zweite Lesart der Anrechnung steht mit Gegenergebnis offen da', () => {
    const r = kuendigung('2025-06-01', '2026-05-15', krank(['2026-04-01', '2026-08-31']));
    const frage = r.offeneRechtsfragen!.find((t) => t.startsWith('Anrechnung beim Dienstjahreswechsel'))!;
    expect(r.beendigungISO).toBe('2026-08-31');
    expect(frage).toContain('endet am 31.08.2026');
    expect(frage).toContain('Zählen nur diese, ist die Kündigung gültig und das Arbeitsverhältnis endet am 30.09.2026.');
    // Taggenau bei freiem Datum: Frist 16.5.–15.6., + 60 Tage = 14.8., + 90 Tage = 13.9.2026.
    const frei = kuendigung('2025-06-01', '2026-05-15', krank(['2026-04-01', '2026-12-31']), { kuendigungsterminMonatsende: false });
    expect(frei.offeneRechtsfragen!.find((t) => t.startsWith('Anrechnung'))).toMatch(/endet am 14\.08\.2026.*endet am 13\.09\.2026/);
    // Lag die erste Sperrfrist ganz in der Kündigungsfrist, sind beide Lesarten gleich.
    const ohne = kuendigung('2024-10-02', '2025-07-29', krank(['2025-08-31', '2025-12-15']));
    expect((ohne.offeneRechtsfragen ?? []).some((t) => t.startsWith('Anrechnung'))).toBe(false);
  });

  it('Art. 336c Abs. 2 OR: Zugang in der auflebenden Sperrfrist → beide Ergebnisse offen beim Ergebnis', () => {
    const r = kuendigung('2025-06-01', '2026-06-15', krank(['2026-04-01', '2026-08-31']));
    const frage = r.offeneRechtsfragen!.find((t) => t.startsWith('Kündigung während der am Jahrestag'))!;
    // DEKLARIERTE ÄNDERUNG (RV-179, §6.3): gerechnet ist neu «nichtig». Krank ab 1.4.2026: 30 Tage bis 1.5., ab dem
    // Jahrestag 1.6. noch 60 bis 30.7. Gegenlesart: 2 Monate auf 31.8., Frist ab 1.7., 30 Tage Stillstand: 30.9.2026.
    expect(r).toMatchObject({ status: 'nichtig', fruehesteNeueKuendigungISO: '2026-07-31' });
    expect(frage).toMatch(/nichtig und frühestens am 31\.07\.2026.*Steht nur eine laufende Kündigungsfrist still, .*endet am 30\.09\.2026\.$/);
    expect(r.sperrIntervalle).toContainEqual({ von: '2026-06-01', bis: '2026-07-30', typ: 'krankheit_unfall' });
    expect(r.sperrtage![0]).toMatchObject({ kontingent: 90, beansprucht: 90, verbleibend: 0 });
    expect(r.rechenweg.some((s) => s.beschreibung.startsWith('C2a'))).toBe(true);
    // Der Tag nach der auflebenden Sperrfrist und die freien Tage vor dem Jahrestag sind nicht gesperrt.
    for (const frei of ['2026-05-31', '2026-07-31']) expect(kuendigung('2025-06-01', frei, krank(['2026-04-01', '2026-08-31'])).status).toBe('ok');
  });

  // Rückfall über den Jahrestag 1.3.2026 hinweg: 90 Tage des 2. Dienstjahrs, die andere Lesart steht mit Ergebnis da
  // (deklarierte Änderung RV-175; vorher 30 Tage und nur ein allgemeiner Hinweis).
  it('Art. 336c Abs. 1 lit. b OR: ein Rückfall über den Jahrestag hinweg nennt das andere Kontingent', () => {
    const r = kuendigung('2025-03-01', '2026-01-10', [...krank(['2025-08-20', '2025-08-29']),
      { typ: 'krankheit_unfall', von: '2026-02-20', bis: '2026-04-30', gleicheUrsacheWieEreignis: 0 }]);
    // Frist 1.–28.2.; Sperrfrist 20.2.–30.4. = 70 Tage: 28.2. + 70 = 9.5. → 31.5. Mit 30 Tagen: bis 12.3. = 21 Tage: 21.3. → 31.3.
    expect(r).toMatchObject({ gehemmtTage: 70, beendigungISO: '2026-05-31' });
    expect(r.offeneRechtsfragen!.find((t) => t.startsWith('Rückfall und neues Dienstjahr'))).toMatch(/endet am 31\.05\.2026.*endet am 31\.03\.2026/);
  });
});

const miete = (over: Partial<MietInput>): MietInput => ({
  kuendigungsart: 'ordentlich', objekt: 'wohnung', zugang: '2025-01-10', kanton: 'AG', partei: 'mieter', ...over,
});

describe('Mietrecht: die Terminsuche bricht nicht ab (RV-162)', () => {
  // Zwei Wochen auf Ende eines Mietmonats: Beginn 1.4.1970, Zugang 10.1.2025 + 14 Tage = 24.1. → 31.1.2025 (658. Monat).
  it('Art. 266e OR: Einstellplatz seit mehr als 50 Jahren → 31.01.2025 (vorher kein Ergebnis)', () => {
    expect(berechneMietkuendigung(miete({ objekt: 'einstellplatz', mietbeginn: '1970-04-01' })).endtermin).toBe('31.01.2025');
    expect(berechneMietkuendigung(miete({ objekt: 'einstellplatz', mietbeginn: '0001-01-01' })).endtermin).toBe('31.01.2025');
  });

  // Dreimonatige Mietdauern ab 1.4.1800 enden am 31.3., 30.6., …; Zugang 10.1. + 30 Tage = 9.2. → 31.3.2025.
  it('Art. 266k OR: Mietbeginn vor mehr als 150 Jahren rechnet nicht mit einem leeren Datum', () => {
    expect(berechneMietkuendigung(miete({ objekt: 'bewegliche_sache', kuendigungsart: 'konsumgueter', mietbeginn: '1800-04-01' })).endtermin).toBe('31.03.2025');
  });

  // Zugang 10.1.2025: Die Frist läuft vom Monatsende an, 36 Monate Feb. 2025–Jan. 2028; 9999 Monate = 833 Jahre 3 Monate → 30.4.2858.
  it.each([[36, '31.01.2028'], [72, '31.01.2031'], [9999, '30.04.2858']])(
    'Art. 266a Abs. 1 OR: vereinbarte Frist von %i Monaten → %s', (vereinbarteFristMonate, ende) => {
      expect(berechneMietkuendigung(miete({ terminQuelle: 'jedes_monatsende', vereinbarteFristMonate })).endtermin).toBe(ende);
    });

  it('Art. 266a Abs. 1 OR: ein einziger Vertragstermin im Jahr mit der längsten Frist des Formulars ist rechenbar', () => {
    expect(berechneMietkuendigung(miete({ terminQuelle: 'vertraglich_monate', vertragsTermineMonate: [3], vereinbarteFristMonate: 9999 })).endtermin).toBe('31.03.2859');
  });

  it('Art. 266a OR: nicht rechenbare Angaben ergeben eine Meldung, nie ein Datum', () => {
    expect(() => berechneMietkuendigung(miete({ terminQuelle: 'jedes_monatsende', vereinbarteFristMonate: 1e6 }))).toThrow('nicht berechenbar');
    expect(() => berechneMietkuendigung(miete({ terminQuelle: 'gesetzlich', mietbeginn: '2025-02-30' }))).toThrow('nicht berechenbar');
    expect(() => berechneMietkuendigung(miete({ terminQuelle: 'jedes_monatsende', vereinbarteFristMonate: 4.5 }))).toThrow('in ganzen Monaten');
  });
});

describe('Mietrecht: eigener Status «Gültigkeit offen» (Art. 266n, 266o OR, RV-163)', () => {
  const offen = miete({ objekt: 'geschaeftsraum', partei: 'vermieter', amtlichesFormular: true, familienwohnung: true,
    separateZustellung: false, terminQuelle: 'jedes_monatsende' });
  const seite = (search: string) => {
    vi.stubGlobal('window', { location: { search, hash: '', pathname: '/', origin: 'https://lexmetrik.ch' } });
    return renderToString(<LocaleProvider><MemoryRouter><MietrechtForm /></MemoryRouter></LocaleProvider>);
  };
  const LINK = '?a=ordentlich&o=geschaeftsraum&q=jedes_monatsende&od=0&z=2025-01-10&k=AG&pa=vermieter&fo=1&fw=1&se=0';
  afterEach(() => { vi.unstubAllGlobals(); });

  it('Art. 266n OR: das Etikett steht als Wort da, neutral, ohne «Unzulässig» und ohne Rot oder Grün', () => {
    const html = renderToString(<LocaleProvider><MemoryRouter><ErgebnisAnzeige titel="T" ergebnis={berechneMietkuendigung(offen)} /></MemoryRouter></LocaleProvider>);
    expect(html).toMatch(/<span class="lc-badge lc-badge-soft"[^>]*>Gültigkeit offen<\/span>/);
    expect(html).not.toContain('Unzulässig');
    expect(html).not.toMatch(/lc-badge-danger|lc-badge-ok|text-danger/);
    expect(html).toContain('Gültigkeit offen: Die Kündigung wurde');
  });

  it('Art. 266n OR: Teilen-Link führt zum selben Status; kein Mietende, kein Kalendereintrag', () => {
    const html = seite(LINK);
    expect(html).toContain('Gültigkeit offen (Art. 266n, 266o OR)');
    expect(html).not.toContain('Unzulässig');
    expect(html).not.toMatch(/Kalender \(\.ics\)|Vertragsende/);
    const gueltig = seite(LINK.replace('se=0', 'se=1'));
    expect(gueltig).toContain('Vertragsende'); // Gegenprobe: mit separater Zustellung erscheint es
    expect((gueltig.match(/\.ics/g) ?? []).length).toBeGreaterThan((html.match(/\.ics/g) ?? []).length);
  });

  it('Art. 266n OR: das PDF trägt den Status und den Satz, kein eigenes Enddatum', () => {
    const ergebnis = berechneMietkuendigung(offen);
    const modell = buildPdfModel({ title: 'T', domain: 'mietrecht', fileBase: 'T', inputs: {}, sections: [{ titel: 'S', ergebnis }], disclaimer: 'D' }, new Date(2025, 0, 10));
    expect(modell.blocks).toContainEqual(expect.objectContaining({ art: 'ergebnisbox', status: 'gueltigkeit_offen', text: expect.stringMatching(/^Gültigkeit offen: /) }));
    expect(statusLabel('gueltigkeit_offen')).toBe('GÜLTIGKEIT OFFEN');
  });

  it('Art. 266n OR: genau dieser Fall bekommt den Status, und er hat nie ein Enddatum als Feld', () => {
    const objekte: Mietobjekt[] = ['wohnung', 'geschaeftsraum', 'unbewegliche_sache', 'moebliertes_zimmer', 'einstellplatz', 'bewegliche_sache'];
    const arten: Kuendigungsart[] = ['ordentlich', 'zahlungsverzug', 'pflichtverletzung', 'wichtige_gruende', 'tod_mieter', 'eigenbedarf'];
    let n = 0;
    for (const objekt of objekte) for (const kuendigungsart of arten) for (const partei of ['mieter', 'vermieter'] as const) {
      for (const familienwohnung of [true, false]) for (const separateZustellung of [true, false]) for (const amtlichesFormular of [true, false]) {
        const r = berechneMietkuendigung(miete({ objekt, kuendigungsart, partei, familienwohnung, separateZustellung, amtlichesFormular, mietbeginn: '2020-01-01', zustimmungEhegatte: false }));
        const wer = kuendigungsart === 'tod_mieter' ? 'mieter' : ['ordentlich', 'wichtige_gruende'].includes(kuendigungsart) ? partei : 'vermieter';
        const soll = objekt === 'geschaeftsraum' && wer === 'vermieter' && familienwohnung && !separateZustellung && amtlichesFormular;
        expect(r.status === 'gueltigkeit_offen', `${objekt} ${kuendigungsart} ${partei}`).toBe(soll);
        if (soll) { n++; expect([r.endtermin, r.endterminISO, r.spaetesterZugang]).toEqual([undefined, undefined, undefined]); }
      }
    }
    expect(n).toBe(8); // 5 Arten; «ordentlich» und «wichtige Gründe» nur mit Partei Vermieter
  });

  it('Art. 266l, 266n OR: fehlt auch das amtliche Formular, nennt der Hinweis die fehlende Zustellung', () => {
    const r = berechneMietkuendigung({ ...offen, amtlichesFormular: false });
    expect(r.status).toBe('nichtig');
    expect(r.warnungen.join(' ')).toContain('Ausserdem fehlt die separate Zustellung');
  });
});
