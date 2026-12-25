// Grenzwert-Abgleich (ROADMAP Schritt 3 #2): ZPO-Verfahrensart (Art. 243 I)
// strikt getrennt von der BGG-Beschwerde-Schwelle (Art. 74 I lit. a/b).
import { describe, it, expect } from 'vitest';
import { streitwertGrenzwerte } from '../lib/streitwert';

const zpo = (sw: number | null, g: 'miete_arbeit' | 'uebrige' = 'uebrige') =>
  streitwertGrenzwerte(sw, g).find((x) => x.regime === 'zpo-verfahrensart')!;
const bgg = (sw: number | null, g: 'miete_arbeit' | 'uebrige') =>
  streitwertGrenzwerte(sw, g).find((x) => x.regime === 'bgg-beschwerde-zivil')!;

describe('ZPO-Verfahrensart (Art. 243 Abs. 1) — gebietsunabhängig 30 000', () => {
  it('Grenze exakt: 30 000 = vereinfacht (≤), 30 001 = ordentlich', () => {
    expect(zpo(30_000).erfuellt).toBe(true);
    expect(zpo(30_001).erfuellt).toBe(false);
  });
  it('Gebiet ändert die ZPO-Verfahrensgrenze NICHT', () => {
    expect(zpo(20_000, 'miete_arbeit').schwelleCHF).toBe(30_000);
    expect(zpo(20_000, 'uebrige').schwelleCHF).toBe(30_000);
  });
  it('Ermessen (null) → keine Schwellen-Aussage', () => {
    expect(zpo(null).erfuellt).toBeNull();
  });
});

describe('BGG-Beschwerde in Zivilsachen (Art. 74 Abs. 1)', () => {
  it('übrige: Schwelle 30 000, ≥ erreicht', () => {
    expect(bgg(30_000, 'uebrige').schwelleCHF).toBe(30_000);
    expect(bgg(30_000, 'uebrige').erfuellt).toBe(true);
    expect(bgg(29_999, 'uebrige').erfuellt).toBe(false);
  });
  it('Miete/Arbeit: Schwelle 15 000 (lit. a)', () => {
    expect(bgg(15_000, 'miete_arbeit').schwelleCHF).toBe(15_000);
    expect(bgg(15_000, 'miete_arbeit').erfuellt).toBe(true);
    expect(bgg(14_999, 'miete_arbeit').erfuellt).toBe(false);
  });
  it('unter Schwelle → «selbst prüfen» nennt Art. 74 II + Verfassungsbeschwerde', () => {
    const b = bgg(10_000, 'uebrige');
    expect(b.erfuellt).toBe(false);
    expect(b.selbstPruefen.join(' ')).toMatch(/grundsätzlicher Bedeutung/);
    expect(b.selbstPruefen.join(' ')).toMatch(/Art\. 113/);
  });
});

// RV-28 (B1-02/B1-09) — ZPO, Fassung 1.7.2026.
describe('Berufung (Art. 308 Abs. 2 ZPO) — mindestens 10 000', () => {
  const berufung = (sw: number | null, g: 'miete_arbeit' | 'uebrige' = 'uebrige') =>
    streitwertGrenzwerte(sw, g).find((x) => x.regime === 'zpo-berufung')!;
  it('9 000 und 9 999.95 nein, 10 000 ja; gebietsunabhängig', () => {
    expect(berufung(9_000).erfuellt).toBe(false);
    expect(berufung(9_999.95).erfuellt).toBe(false);
    expect(berufung(10_000).erfuellt).toBe(true);
    expect(berufung(10_000, 'miete_arbeit').erfuellt).toBe(true);
  });
  it('darunter bleibt die Beschwerde (Art. 319 lit. a); Ausnahmen Art. 309 offengelegt', () => {
    expect(berufung(9_000).aussage).toContain('Art. 319 lit. a ZPO');
    expect(berufung(50_000).selbstPruefen.join(' ')).toContain('Art. 309 ZPO');
  });
  it('Ermessen (null) → keine Schwellen-Aussage', () => {
    expect(berufung(null).erfuellt).toBeNull();
  });
  it('Verfahrensart nennt Art. 243 Abs. 3: nicht vor einziger Instanz und Handelsgericht', () => {
    expect(zpo(20_000).selbstPruefen.join(' ')).toMatch(/Art\. 243 Abs\. 3 ZPO.*Art\. 5 und 8 ZPO.*Handelsgericht/);
  });
});

describe('Strikte Regime-Trennung (gleiche Zahl, zwei Regimes)', () => {
  it('Miete 20 000: ZPO vereinfacht (≤30k) UND BGG erreicht (≥15k) — getrennt ausgewiesen', () => {
    const z = zpo(20_000, 'miete_arbeit');
    const b = bgg(20_000, 'miete_arbeit');
    expect(z.erfuellt).toBe(true); // vereinfachtes Verfahren
    expect(b.erfuellt).toBe(true); // BGG-Streitwertgrenze erreicht
    expect(z.norm.artikel).toContain('243 ZPO');
    expect(b.norm.artikel).toContain('74 BGG');
  });
  it('immer alle drei Regimes, nie verschmolzen', () => {
    const r = streitwertGrenzwerte(50_000, 'uebrige');
    expect(r.map((x) => x.regime)).toEqual(['zpo-verfahrensart', 'bgg-beschwerde-zivil', 'zpo-berufung']);
  });
  it('BGG-Befund weist auf eigenständige Streitwert-Bestimmung Art. 51–53 BGG hin (§8)', () => {
    expect(bgg(50_000, 'uebrige').selbstPruefen.join(' ')).toMatch(/Art\. 51–53 BGG/);
  });
});
