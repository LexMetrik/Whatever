// RV-63 und Nachzug (25.12.2026): Fristbeginn, Hemmung ab dem ersten Lauftag und
// offene Zählweisen im SchKG-Fristenrechner (dazu Fristbeginn im ZPO-Rechner).
// SchKG SR 281.1 (1.1.2026): https://www.fedlex.admin.ch/eli/cc/11/529_488_529/de
// ZPO SR 272 (1.7.2026): https://www.fedlex.admin.ch/eli/cc/2010/262/de
import { describe, expect, it } from 'vitest';
import { berechneSchkgFrist } from '../lib/schkgFristen';
import { berechneFrist } from '../lib/zpoFristen';
import { berechneZahlungsbefehlsSpiegel } from '../lib/fristenspiegel/zahlungsbefehl';
import { fristbeginnZusatz } from '../lib/begruendung';
import { bekannteFehlerFuer } from '../lib/bekannteFehler';
import type { SchkgInput } from '../types/schkg';

const rechne = (o: Partial<SchkgInput>) => berechneSchkgFrist({
  ereignis: '2026-04-08', einheit: 'jahre', laenge: 1, modus: 'schkg_betreibungsferien',
  fristnatur: 'verwirkung', kanton: 'ZH', ausloeser: 'Zustellung Zahlungsbefehl', ...o,
});

describe('RV-63 — Fristbeginn ist nie der letzte Ferien- oder Stillstandstag', () => {
  it.each([
    ['Ostern', '2026-04-08', '13.04.2026', '12.04.2027'],
    // Anker 31.7.: Ende in den Ferien → Art. 63 → 4.8.; Anker 1.8.: So → Mo 2.8. (früher = sicher).
    ['Sommer', '2026-07-20', '01.08.2026', '02.08.2027'],
    // Anker 1.1.: Ende in den Ferien → 5.1.; Anker 2.1.: So → Mo 3.1.
    ['Weihnachten', '2026-12-20', '02.01.2027', '03.01.2028'],
  ])('Jahresfrist, Zahlungsbefehl in den Betreibungsferien (%s): Kachel, Satz und Rechenweg gleich', (_, ereignis, beginn, ende) => {
    const r = rechne({ ereignis });
    expect([r.diesAQuo, r.massgeblicherEreignistag, r.diesAdQuem]).toEqual([beginn, beginn, ende]);
    expect(fristbeginnZusatz(r.diesAQuoISO)).toBe(`Der Fristenlauf begann am ${beginn}.`);
    expect(r.rechenweg.some((s) => s.zwischenergebnis.includes(`(dies a quo): ${beginn}`))).toBe(true);
  });

  it('Wartefrist in Tagen nach der Ereignistag-Lesart: Schritt 1a behauptet keinen anderen Beginn als die Kachel', () => {
    const r = rechne({ ereignis: '2026-03-29', einheit: 'tage', laenge: 10, fristnatur: 'wartefrist' });
    expect(r.diesAQuo).toBe('14.04.2026');
    const s = r.rechenweg.find((x) => x.beschreibung.startsWith('Schritt 1a'))!.zwischenergebnis;
    expect(s).toContain('13.04.2026');
    expect(s).not.toContain('beginnen an diesem Tag');
  });

  it('ausserhalb der Ferien bleibt der Ereignistag (Art. 142 Abs. 2 ZPO, BGE 150 III 367 E. 5)', () => {
    expect(rechne({ ereignis: '2026-05-04', einheit: 'monate' }).diesAQuo).toBe('04.05.2026');
  });

  it('ZPO-Stillstand (Art. 146 Abs. 1 ZPO): 20.7.2026 + 1 Monat beginnt am 16.8., in beiden Rechnern; 16.9. nach BGE 138 III 610 offengelegt', () => {
    const s = rechne({ ereignis: '2026-07-20', einheit: 'monate', modus: 'zpo_stillstand', fristnatur: 'klagefrist' });
    const z = berechneFrist({ ereignis: '2026-07-20', einheit: 'monate', laenge: 1, verfahren: 'ordentlich', kanton: 'ZH', fristnatur: 'gesetzlich' });
    for (const r of [s, z]) {
      expect([r.diesAQuo, r.diesAdQuem]).toEqual(['16.08.2026', '15.09.2026']);
      expect(r.warnungen.find((w) => w.includes('BGE 138 III 610') || w.includes('Andere Zählweise'))).toContain('16.09.2026');
    }
  });

  it('der Warnhinweis des Werkzeugs ist entfernt', () => {
    expect(bekannteFehlerFuer(['schkg-fristen'])).toEqual([]);
  });
});

describe('Hemmung (Art. 88 Abs. 2 SchKG) zählt erst ab dem ersten Lauftag', () => {
  it('ZB 8.4.2026, Verfahren 10.4.–30.6.: 79 Tage (13.4.–30.6.) → 30.6.2027, nicht 1.7.2027', () => {
    const r = rechne({ hemmungVon: '2026-04-10', hemmungBis: '2026-06-30' });
    expect(r.diesAdQuem).toBe('30.06.2027');
    expect(r.diesAQuo).toBe('13.04.2026'); // die Hemmung hält an, sie verschiebt den Beginn nicht
  });
});

describe('Jahresfrist im ZPO-Stillstand (Art. 86 SchKG): sicheres Datum, andere Zählweise offengelegt', () => {
  const klage = { ereignis: '2026-02-10', modus: 'zpo_stillstand', ausloeser: 'Zahlung der Nichtschuld' } as const;
  it('Klagefrist: 10.2.2027 ausgewiesen, 29.4.2027 genannt (+63 Tage = 14.4., Ostern 2027 nochmals +15)', () => {
    const r = rechne({ ...klage, fristnatur: 'klagefrist' });
    expect(r.diesAdQuem).toBe('10.02.2027');
    expect(r.warnungen.find((w) => w.includes('umstritten'))).toContain('29.04.2027');
  });
  it('fällt das Ende in den Stillstand, endet die Frist erst danach (20.7.2027 → 16.8.2027)', () => {
    const r = rechne({ ...klage, ereignis: '2026-07-20', fristnatur: 'klagefrist' });
    // Zahlung ist keine Zustellung (Art. 146 Abs. 1 ZPO): sicher ist die Zählung ab dem Zahlungstag;
    // der Beginn nach der anderen Zählweise steht im Hinweis.
    expect([r.diesAQuo, r.diesAdQuem]).toEqual(['20.07.2026', '16.08.2027']);
    expect(r.warnungen.find((w) => w.includes('umstritten'))).toContain('Fristbeginn 16.08.2026');
    expect(r.rechenweg.flatMap((s) => s.normen ?? []).map((n) => n.artikel)).not.toContain('Art. 146 Abs. 1 ZPO');
  });
});

describe('RV-54 — Fristenspiegel: Fortsetzung erst nach dem spätesten Ende der Rechtsvorschlagsfrist', () => {
  // Ferien bis Mo 1.1.2029, 3. Werktag danach: Do 4.1.; zählt der 2.1. als Feiertag: Fr 5.1.
  it('NE, Zustellung 10.12.2028: RV 4.1. (mit 2. Januar als Feiertag 5.1.) → frühestens Mo 8.1.2029', () => {
    const { zeilen } = berechneZahlungsbefehlsSpiegel({ zustellung: '2028-12-10', kanton: 'NE' });
    expect(zeilen.find((z) => z.key === 'rechtsvorschlag')!.endeText).toBe('04.01.2029');
    const f = zeilen.find((z) => z.key === 'fortsetzung_warte')!;
    expect(f.endeText).toBe('08.01.2029');
    expect(f.bedingung).toContain('05.01.2029');
  });
});

describe('RV-64 — Regime ohne Stillstand nennt keine Betreibungsferien', () => {
  it('Rechenweg und Normen ohne Art. 63 SchKG / Art. 145 ZPO', () => {
    const r = rechne({ einheit: 'tage', laenge: 10, modus: 'kein', fristnatur: 'frist' });
    const text = JSON.stringify(r.rechenweg);
    expect(text).not.toMatch(/Betreibungsferien|Art\. 63 SchKG|Art\. 145/);
  });
});
