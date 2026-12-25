// RV-63: Fristbeginn und Fristende gegen ein unabhängiges Tages-Orakel
// (schkgOrakel.helfer.ts). Raster rund um Ostern, Sommer und Weihnachten.
import { describe, expect, it } from 'vitest';
import { berechneSchkgFrist } from '../lib/schkgFristen';
import type { SchkgInput } from '../types/schkg';
import { orakel, raster, type Fall } from './schkgOrakel.helfer';

const eingabe = (f: Fall): SchkgInput => ({
  ereignis: f.ereignis, einheit: f.einheit, laenge: f.laenge, modus: f.modus, fristnatur: f.fristnatur, kanton: 'ZH',
  ausloeser: f.urkunde ? 'Zustellung Zahlungsbefehl' : undefined, hemmungVon: f.hemmung?.[0], hemmungBis: f.hemmung?.[1],
});

describe('SchKG-Fristen gegen das Tages-Orakel', () => {
  it.each([
    ['Ostern 2026', '2026-03-20', '2026-04-20'], ['Sommer 2026', '2026-07-08', '2026-08-22'],
    ['Weihnachten 2026/27', '2026-12-10', '2027-01-08'], ['Ostern 2027', '2027-03-15', '2027-04-10'],
  ])('%s: Beginn, Ende und offengelegte Zählweisen stimmen (jeder zweite Zustelltag)', (_, von, bis) => {
    const falsch: string[] = [];
    let n = 0;
    for (const f of raster(von, bis, 2)) {
      n++;
      const soll = orakel(f);
      const ist = berechneSchkgFrist(eingabe(f));
      const text = ist.warnungen.join(' ');
      const offen = soll.andere.every((a) => text.includes(a.split('-').reverse().join('.')));
      // Rechenweg und Kachel nennen denselben Fristbeginn.
      const gleich = ist.rechenweg.some((s) => s.beschreibung.startsWith('Schritt 2 ') && s.zwischenergebnis.includes(`(dies a quo): ${ist.diesAQuo}`));
      if (!gleich || ist.diesAQuoISO !== soll.beginn || ist.diesAdQuemISO !== soll.ende || !offen) {
        falsch.push(`${JSON.stringify(f)} ist ${ist.diesAQuoISO}/${ist.diesAdQuemISO} soll ${soll.beginn}/${soll.ende} offen=${offen} gleich=${gleich}`);
      }
    }
    expect(n).toBeGreaterThan(1200);
    expect(falsch.slice(0, 8)).toEqual([]);
  }, 120_000);
});
