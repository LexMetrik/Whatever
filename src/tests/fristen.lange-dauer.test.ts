// RV-166/RV-167/RV-168 (25.12.2026): Die Fristen-Engine brach lange Fristen still ab
// (50 Stillstandsperioden, 4000 Tage der Erstreckung, 400 Tage Suche nach dem GL-2.1.).
// Norm: ZPO, SR 272, Art. 142, 144–146: https://www.fedlex.admin.ch/eli/cc/2010/262/de#art_145
import { describe, expect, it } from 'vitest';
import { addDays, addMonths, addYears, differenceInCalendarDays, parseISO } from 'date-fns';
import { istArbeitsfreierTag, stillstandsperiodeFuer } from '../data/zpoFeiertage';
import { berechneAllgemeineFrist } from '../lib/allgemeineFrist';
import { berechneBggVwvgFrist } from '../lib/bggVwvgFristen';
import { formatDatum, formatISO } from '../lib/datumsUtils';
import { berechneSchkgFrist } from '../lib/schkgFristen';
import { berechneFrist } from '../lib/zpoFristen';
import type { ZpoInput } from '../types/zpo';

const basis: ZpoInput = {
  ereignis: '2026-01-15', einheit: 'tage', laenge: 10, verfahren: 'ordentlich', kanton: 'ZH', fristnatur: 'gerichtlich',
};

/** Unabhängige Kontrolle: jeden Tag einzeln zählen, Stillstandstage überspringen; dann Endverschiebung. */
function zaehle(nach: Date, tage: number, kontext: 'zpo' | 'schkg' | 'bgg' = 'zpo'): Date {
  let t = nach;
  for (let rest = tage; rest > 0;) { t = addDays(t, 1); if (!stillstandsperiodeFuer(t)) rest -= 1; }
  while (stillstandsperiodeFuer(t) || istArbeitsfreierTag(t, 'ZH', kontext)) t = addDays(t, 1);
  return t;
}
const start = parseISO('2026-01-15');
const bisNaiv = (naiv: Date) => differenceInCalendarDays(naiv, start);

describe('ZPO-Stillstand ohne Rundendeckel (Art. 145/146 ZPO, RV-166)', () => {
  it('15.1.2026 + 15 Jahre, ZH: 23.02.2044 statt 07.12.2043 (ZPO-Fristen- und Tagerechner)', () => {
    // Von Hand: naives Ende 15.1.2041. Je Kalenderjahr 15 + 32 + 16 = 63 Stillstandstage.
    // 2026–2040: 45 Perioden = 945 Tage → 18.8.2043; dazu 2041 bis Sommer 2043: 8 Perioden
    // (3 × Ostern, 3 × Sommer, 2 × Weihnachten) = 173 Tage → 7.2.2044; dazu Weihnachten 2043
    // (18.12.2043 liegt davor) = 16 Tage → 23.2.2044, ein Dienstag, vor Ostern (17.4.2044).
    for (const fristnatur of ['gerichtlich', 'gesetzlich'] as const) {
      const r = berechneFrist({ ...basis, einheit: 'jahre', laenge: 15, fristnatur });
      expect(r.diesAdQuem).toBe('23.02.2044');
      expect(r.diesAdQuemISO).toBe(formatISO(zaehle(start, bisNaiv(addYears(start, 15)))));
    }
  });

  it('gleich der Zählung Tag für Tag, 1 bis 40 Jahre', () => {
    for (const jahre of [1, 5, 11, 12, 13, 14, 20, 30, 40]) {
      expect(berechneFrist({ ...basis, einheit: 'jahre', laenge: jahre }).diesAdQuemISO, `${jahre} Jahre`)
        .toBe(formatISO(zaehle(start, bisNaiv(addYears(start, jahre)))));
      expect(berechneFrist({ ...basis, einheit: 'monate', laenge: 12 * jahre + 7 }).diesAdQuemISO, `${12 * jahre + 7} Monate`)
        .toBe(formatISO(zaehle(start, bisNaiv(addMonths(start, 12 * jahre + 7)))));
      expect(berechneFrist({ ...basis, einheit: 'wochen', laenge: 52 * jahre }).diesAdQuemISO, `${52 * jahre} Wochen`)
        .toBe(formatISO(zaehle(start, 7 * 52 * jahre)));
    }
  });

  // Seit 25.12.2026 ist bei Jahresfristen das Ende ohne Stillstandstage ausgewiesen
  // (umstritten); das hier geprüfte Ende mit Stillstand steht im Hinweis.
  it('SchKG-Fristenrechner, Modus ZPO-Stillstand, 20 Jahre', () => {
    const r = berechneSchkgFrist({ ereignis: '2026-01-15', einheit: 'jahre', laenge: 20, modus: 'zpo_stillstand', fristnatur: 'frist', kanton: 'ZH' });
    expect(r.diesAdQuem).toBe('15.01.2046');
    expect(r.warnungen.join(' ')).toContain(formatDatum(zaehle(start, bisNaiv(addYears(start, 20)), 'schkg')));
  });
});

describe('Tagesfristen über 4000 Kalendertage: Datum statt Fehler (RV-166)', () => {
  it('ZPO- und Tagerechner, BGG/VwVG, allgemeine Frist', () => {
    expect(berechneFrist({ ...basis, laenge: 5000, fristnatur: 'gesetzlich' }).diesAdQuemISO).toBe(formatISO(zaehle(start, 5000)));
    expect(berechneBggVwvgFrist({ regime: 'bgg', ereignis: '2026-01-15', einheit: 'tage', laenge: 5000, kanton: 'ZH' }).diesAdQuemISO)
      .toBe(formatISO(zaehle(start, 5000, 'bgg')));
    expect(berechneAllgemeineFrist({ start: '2026-01-15', einheit: 'tage', laenge: 5000, wochenendeVerschieben: false, feiertageVerschieben: false, kanton: 'ZH' }).endDatumISO)
      .toBe(formatISO(addDays(start, 5000)));
  });

  it('technische Sicherung: 120 Jahre werden gerechnet, unsinnige Längen geben eine Meldung ohne Datum', () => {
    expect(berechneFrist({ ...basis, einheit: 'jahre', laenge: 120 }).diesAdQuemISO)
      .toBe(formatISO(zaehle(start, bisNaiv(addYears(start, 120)))));
    // 73 000 Tage liegen ohne Stillstand noch unter 200 Jahren, mit Stillstand darüber.
    for (const f of [{ einheit: 'tage', laenge: 73_000 }, { einheit: 'tage', laenge: 80_000 }, { einheit: 'jahre', laenge: 190 }, { einheit: 'jahre', laenge: 200_000 },
      { erstreckung: { einheit: 'tage', laenge: 80_000 } }] as const) {
      expect(() => berechneFrist({ ...basis, ...f }), JSON.stringify(f)).toThrow(/länger als 200 Jahre/);
    }
  });
});

describe('Erstreckung ohne Abschneiden (Art. 144 Abs. 2 ZPO, RV-167)', () => {
  it('15.1.2026 + 10 Tage, Erstreckung 520 Wochen: 08.02.2038 statt 08.01.2037', () => {
    expect(berechneFrist({ ...basis, erstreckung: { einheit: 'wochen', laenge: 520 } }).erstrecktBis).toBe('08.02.2038');
  });
  it('gleich der Zählung Tag für Tag, 1 Tag bis 30 Jahre, mit und ohne Stillstand', () => {
    const ende = parseISO(berechneFrist(basis).diesAdQuemISO);
    for (const tage of [1, 10, 20, 90, 365, 3307, 3308, 4001, 10_950]) {
      expect(berechneFrist({ ...basis, erstreckung: { einheit: 'tage', laenge: tage } }).erstrecktBis, `${tage} Tage`)
        .toBe(formatDatum(zaehle(ende, tage)));
    }
    let ohne = addDays(ende, 5000);
    while (istArbeitsfreierTag(ohne, 'ZH', 'zpo')) ohne = addDays(ohne, 1);
    expect(berechneFrist({ ...basis, verfahren: 'summarisch', erstreckung: { einheit: 'tage', laenge: 5000 } }).erstrecktBis).toBe(formatDatum(ohne));
  });
  it('leere oder unmögliche Erstreckung gibt eine Meldung, kein Datum', () => {
    for (const laenge of [0, -3, 1.5, NaN]) {
      expect(() => berechneFrist({ ...basis, erstreckung: { einheit: 'tage', laenge } })).toThrow(/Erstreckung muss eine ganze Zahl/);
    }
  });
});

describe('Warnsatz zum 2. Januar in Glarus bei Erstreckungen (RV-168)', () => {
  // Ruhetagsgesetz GL (GS IX B/21/1) Art. 2 Abs. 1 nennt den 2.1. nicht; Belege: zpoFeiertage.ts Ziff. (3).
  const gl = (i: Partial<ZpoInput>) => berechneFrist({ ...basis, verfahren: 'summarisch', kanton: 'GL', ...i });
  const saetze = (r: { warnungen: string[] }) => r.warnungen.filter((w) => w.includes('Berchtoldstag im Kanton Glarus'));

  it('Erstreckung 1069 Tage: Ende 03.01.2029, gewarnt wird mit dem 02.01.2029', () => {
    const r = gl({ erstreckung: { einheit: 'tage', laenge: 1069 } });
    expect(r.erstrecktBis).toBe('03.01.2029');
    expect(saetze(r)).toHaveLength(1);
    // genannt ist nur der Tag, der das Ende verschiebt, nicht 2.1.2027 und 2.1.2028 dazwischen
    expect(saetze(r)[0]).toContain('Der 02.01.2029 ist');
    expect(saetze(r)[0]).toContain('Sicherheitshalber bis 02.01.2029 handeln');
  });
  it('verschiebt der 2.1. die Grundfrist, nennt die Warnung auch das frühere Erstreckungsende', () => {
    // 23.12.2025 + 10 T → Fr 2.1. → Mo 5.1.2026; + 10 T → 15.1.; ohne den Tag ab 2.1. → 12.1.2026.
    const r = gl({ ereignis: '2025-12-23', erstreckung: { einheit: 'tage', laenge: 10 } });
    expect(r.erstrecktBis).toBe('15.01.2026');
    expect(saetze(r).some((w) => w.includes('bereits am 12.01.2026'))).toBe(true);
  });
  it('verschiebt der 2.1. nur die Zustellung (Art. 142 Abs. 1bis ZPO), nennt die Warnung ihn auch bei der Erstreckung', () => {
    // Fr 2.1.2026 → Mo 5.1.; + 10 T → 15.1.; + 10 T → So 25.1. → Mo 26.1. Ohne den Tag ab 2.1.: 12.1., dann Do 22.1.2026.
    const r = gl({ ereignis: '2026-01-02', zustellart: 'gewoehnliche_post', erstreckung: { einheit: 'tage', laenge: 10 } });
    expect(r.erstrecktBis).toBe('26.01.2026');
    expect(saetze(r).some((w) => w.includes('Der 02.01.2026 ist') && w.includes('bereits am 22.01.2026'))).toBe(true);
  });
  it('ohne Einfluss auf das Ende: kein Warnsatz', () => {
    expect(saetze(gl({ erstreckung: { einheit: 'tage', laenge: 1100 } }))).toHaveLength(0);
  });
});
