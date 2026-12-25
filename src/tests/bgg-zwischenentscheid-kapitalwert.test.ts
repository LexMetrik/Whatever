import { describe, it, expect } from 'vitest';
import { berechneBgerRechtsweg, type BgerInput, type BgerWiederkehrend } from '../lib/bgerRechtsweg';
import { bestimmeRechtsmittel, bgerObjektFuer, rechtsmittelBericht, type ZustaendigkeitInput } from '../lib/zustaendigkeit';
import { berechneStreitwert, streitwertGrenzwerte } from '../lib/streitwert';

// Soll: BGG (SR 173.110), Fassung 1.4.2026, und ZPO (SR 272), Fassung 1.7.2026, Fedlex, abgerufen 25.12.2026.

describe('RV-79 — BGer-Rechner: Zwischenentscheide nach Art. 92/93 BGG', () => {
  const zivil = (extra: Partial<BgerInput> = {}): BgerInput => ({ weg: 'zivil', zivilGebiet: 'schuldrecht', streitwertCHF: 50_000, objekt: 'zwischen_anderer', ...extra });

  it('ohne Angabe zu Art. 93 Abs. 1 nie «zulässig», auf keinem Beschwerdeweg', () => {
    for (const fall of [zivil(), zivil({ vermoegensrechtlich: false }), zivil({ einzigeKantonaleInstanz: true }),
      { weg: 'straf', objekt: 'zwischen_anderer' }, { weg: 'verwaltung', objekt: 'zwischen_anderer' },
      { weg: 'schkg_aufsicht', objekt: 'zwischen_anderer' }] as BgerInput[]) {
      const r = berechneBgerRechtsweg(fall);
      expect([r.zulaessigkeit, r.status]).toEqual(['voraussetzung', 'bedingt']);
      expect(r.ergebnis).toContain('nur unter den Voraussetzungen von Art. 93 BGG zulässig');
      expect(r.rechenweg.map((s) => s.zwischenergebnis).join(' ')).not.toContain('Beschwerde in Zivilsachen zulässig');
    }
  });
  it('lit. a oder lit. b angegeben: zulässig, Angabe als ungeprüft ausgewiesen', () => {
    const a = berechneBgerRechtsweg(zivil({ art93: 'nachteil' }));
    expect(a.zulaessigkeit).toBe('zulaessig');
    expect(a.ergebnis).toContain('lit. a BGG angegeben, nicht geprüft');
    expect(berechneBgerRechtsweg(zivil({ art93: 'ersparnis' })).ergebnis).toContain('lit. b BGG angegeben, nicht geprüft');
  });
  it('keine Voraussetzung: jetzt unzulässig, ohne Frist; Abs. 3 genannt', () => {
    const r = berechneBgerRechtsweg(zivil({ art93: 'keine', eroeffnung: '2026-03-02', kanton: 'ZH' }));
    expect([r.zulaessigkeit, r.status, r.fristTage, r.fristende]).toEqual(['unzulaessig', 'unzulaessig', null, null]);
    expect(r.ergebnis).toContain('Art. 93 Abs. 3 BGG');
  });
  it('unter der Streitwertgrenze: Grenze und Art. 93 beide genannt, auch für die Verfassungsbeschwerde (Art. 117)', () => {
    const r = berechneBgerRechtsweg(zivil({ streitwertCHF: 10_000 }));
    expect(r.zulaessigkeit).toBe('schwelle_verfehlt');
    expect(r.ergebnis).toContain('zudem nur unter den Voraussetzungen von Art. 93 BGG');
    expect(r.rechenweg.some((s) => s.zwischenergebnis.includes('auch hier (Art. 117 BGG)'))).toBe(true);
  });
  it('Rechtshilfe in Strafsachen: die Angabe zu Abs. 1 genügt nicht (Art. 93 Abs. 2)', () => {
    const r = berechneBgerRechtsweg({ weg: 'verwaltung', verwaltungSonderfall: 'rechtshilfe_amtshilfe', objekt: 'zwischen_anderer', art93: 'nachteil' });
    expect(r.zulaessigkeit).toBe('voraussetzung');
    expect(r.warnungen.some((w) => w.includes('Auslieferungshaft'))).toBe(true);
  });
  it('Zuständigkeit/Ausstand: jetzt anzufechten (Art. 92 Abs. 2)', () => {
    const r = berechneBgerRechtsweg(zivil({ objekt: 'zwischen_zustaendigkeit_ausstand' }));
    expect(r.zulaessigkeit).toBe('zulaessig');
    expect(r.ergebnis).toContain('jetzt anzufechten, später ausgeschlossen (Art. 92 BGG)');
  });
  it('Schiedsentscheid: Art. 90–98 gelten nicht (Art. 77 Abs. 2)', () => {
    expect(berechneBgerRechtsweg(zivil({ schiedsgericht: true })).zulaessigkeit).toBe('zulaessig_ausnahme');
  });
});

describe('RV-79 — Zuständigkeitsrechner: Weiterzug von Zwischenentscheiden', () => {
  const rm = (extra: Partial<ZustaendigkeitInput>) => bestimmeRechtsmittel({ streitsache: 'geldforderung', vermoegensrechtlich: true, streitwertCHF: 50_000, ...extra });
  const objekte = ['zwischenentscheid', 'vorsorgliche_massnahme', 'prozessleitende_verfuegung'] as const;

  it('ohne Einordnung nie «zulässig» — auch nicht im Bericht oder ohne Streitwertgrenze', () => {
    for (const rmObjekt of objekte) {
      for (const extra of [{}, { rmVorinstanz: 'handelsgericht' as const }, { vermoegensrechtlich: false, streitwertCHF: null }]) {
        const r = rm({ rmObjekt, ...extra });
        expect(r.bger).toBe('voraussetzung');
        expect(r.bgerText).not.toMatch(/Bundesgericht (streitwertUNABHÄNGIG )?zulässig|grundsätzlich zulässig/);
        expect(rechtsmittelBericht(r).status).toBe('bedingt');
        expect(rechtsmittelBericht(r).ergebnis).toContain('nur unter den Voraussetzungen von Art. 92/93 BGG');
      }
    }
  });
  it('Einordnung bestimmt den Status', () => {
    expect(rm({ rmObjekt: 'zwischenentscheid', rmZwischen: 'zustaendigkeit' }).bger).toBe('zulaessig');
    expect(rm({ rmObjekt: 'zwischenentscheid', rmZwischen: 'zustaendigkeit' }).weichen.join()).toContain('Art. 92 Abs. 2 BGG');
    expect(rm({ rmObjekt: 'vorsorgliche_massnahme', rmZwischen: 'endentscheid' }).bger).toBe('zulaessig');
    expect(rm({ rmObjekt: 'prozessleitende_verfuegung', rmZwischen: 'nachteil' }).bger).toBe('zulaessig');
    const keine = rm({ rmObjekt: 'zwischenentscheid', rmZwischen: 'keine' });
    expect(keine.bger).toBe('unzulaessig_jetzt');
    expect(rechtsmittelBericht(keine).rechenweg.some((s) => s.beschreibung === 'Frist (Bundesgericht)')).toBe(false);
    expect(rm({ rmObjekt: 'zwischenentscheid', rmZwischen: 'zustaendigkeit', streitwertCHF: 20_000 }).bger).toBe('schwelle_verfehlt');
  });
  it('unpassende Einordnungen gelten als offen', () => {
    expect(rm({ rmObjekt: 'prozessleitende_verfuegung', rmZwischen: 'endentscheid' }).bger).toBe('voraussetzung');
    expect(rm({ rmObjekt: 'vorsorgliche_massnahme', rmZwischen: 'ausstand' }).bger).toBe('voraussetzung');
    expect(rm({ rmZwischen: 'keine' }).bger).toBe('zulaessig'); // Endentscheid
  });
  it('Ausstand: kantonal Beschwerde innert 10 Tagen, nie Berufung (Art. 50 Abs. 2, 321 Abs. 2 ZPO)', () => {
    const r = rm({ rmObjekt: 'zwischenentscheid', rmZwischen: 'ausstand' });
    expect([r.kantonal, r.kantonalFrist!.tage, r.kantonalFrist!.stillstand]).toEqual(['beschwerde', 10, false]);
    expect(r.kantonalFrist!.stillstandText).toContain('vorsichtige Lesart');
  });
  it('Zwischenentscheid ohne Angabe: Vorbehalt zum Ausstand schon für das kantonale Rechtsmittel, auch unter der Grenze', () => {
    expect(rm({ rmObjekt: 'zwischenentscheid' }).weichen.join()).toContain('Art. 50 Abs. 2 und Art. 321 Abs. 2 ZPO');
    expect(rm({ rmObjekt: 'zwischenentscheid', streitwertCHF: 5000 }).weichen.join()).toContain('Art. 92 Abs. 2 und Art. 117 BGG');
  });
  it('Brücke in den BGer-Rechner führt zum selben Status', () => {
    for (const rmObjekt of ['endentscheid', ...objekte] as const) {
      for (const rmZwischen of ['offen', 'endentscheid', 'zustaendigkeit', 'ausstand', 'nachteil', 'ersparnis', 'keine'] as const) {
        const hier = rm({ rmObjekt, rmZwischen }).bger;
        const dort = berechneBgerRechtsweg({ weg: 'zivil', zivilGebiet: 'schuldrecht', streitwertCHF: 50_000, ...bgerObjektFuer(rmObjekt, rmZwischen) }).zulaessigkeit;
        expect(dort, `${rmObjekt}/${rmZwischen}`).toBe(hier === 'unzulaessig_jetzt' ? 'unzulaessig' : hier);
      }
    }
  });
});

describe('RV-26 — Kapitalwert wiederkehrender Leistungen (Art. 51 Abs. 4 BGG; W-17)', () => {
  const fall = (w: BgerWiederkehrend, extra: Partial<BgerInput> = {}) =>
    berechneBgerRechtsweg({ weg: 'zivil', zivilGebiet: 'familienrecht', wiederkehrend: w, ...extra });
  const text = (r: ReturnType<typeof fall>) => r.rechenweg.map((s) => s.zwischenergebnis).join(' ');

  it('Unterhalt CHF 1000 pro Monat, ungewisse Dauer: × 20 = CHF 240 000', () => {
    const r = fall({ betragCHF: 1000, periode: 'monat', dauer: 'unbestimmt' });
    expect(text(r)).toMatch(/× 20 = CHF 240.000/);
    expect(r.zulaessigkeit).toBe('zulaessig');
  });
  it('Miete CHF 2000 pro Monat, 5 Jahre: CHF 120 000, Abzinsungs-Vorbehalt', () => {
    const r = fall({ betragCHF: 2000, periode: 'monat', dauer: 'bestimmt', jahre: 5 }, { zivilGebiet: 'miete' });
    expect(text(r)).toMatch(/× 5 Jahre = CHF 120.000/);
    expect(r.warnungen.some((w) => w.includes('ohne Abzinsung'))).toBe(true);
  });
  it('Grenze: CHF 1500 pro Jahr × 20 = 30 000 erreicht, 1499 verfehlt', () => {
    expect(fall({ betragCHF: 1500, periode: 'jahr', dauer: 'unbestimmt' }).zulaessigkeit).toBe('zulaessig');
    expect(fall({ betragCHF: 1499, periode: 'jahr', dauer: 'unbestimmt' }).zulaessigkeit).toBe('schwelle_verfehlt');
  });
  it('Leibrente: Barwert nicht berechnet, Zulässigkeit offen; ein erreichender Einmalbetrag genügt (Art. 52)', () => {
    const r = fall({ betragCHF: 10_000, periode: 'jahr', dauer: 'leibrente' });
    expect(r.zulaessigkeit).toBe('offen');
    expect(text(r)).toContain('NICHT berechnet');
    expect(fall({ betragCHF: null, periode: 'jahr', dauer: 'leibrente' }, { streitwertCHF: 20_000 }).zulaessigkeit).toBe('offen');
    expect(fall({ betragCHF: null, periode: 'jahr', dauer: 'leibrente' }, { streitwertCHF: 30_000 }).zulaessigkeit).toBe('zulaessig');
  });
  it('einmalige Begehren werden dazugezählt (Art. 52)', () => {
    expect(fall({ betragCHF: 1000, periode: 'jahr', dauer: 'unbestimmt' }, { streitwertCHF: 10_000 }).zulaessigkeit).toBe('zulaessig');
  });
  it('Rechtsöffnung: keine Kapitalisierung, massgebend bleibt der betriebene Betrag', () => {
    const r = fall({ betragCHF: 1000, periode: 'monat', dauer: 'unbestimmt' }, { zivilGebiet: 'rechtsoeffnung', streitwertCHF: 6000 });
    expect(r.zulaessigkeit).toBe('schwelle_verfehlt');
    expect(text(r)).toContain('keine Kapitalisierung');
  });
  it('fehlende Angaben bleiben offen, unmögliche werfen', () => {
    expect(fall({ betragCHF: 5000, periode: 'monat', dauer: 'bestimmt' }).zulaessigkeit).toBe('offen');
    expect(() => fall({ betragCHF: -1, periode: 'monat', dauer: 'unbestimmt' })).toThrow();
    expect(() => fall({ betragCHF: 1, periode: 'monat', dauer: 'bestimmt', jahre: 0 })).toThrow();
  });
});

describe('RV-26 — Streitwert-Rechner: BGG-Grenze je Klage (Art. 53 BGG)', () => {
  const bgg = (haupt: number, wk: number, schliesstAus: boolean) => {
    const e = berechneStreitwert({ begehren: [{ typ: 'einmalig', betragCHF: haupt }], widerklage: { betragCHF: wk, schliesstAus } });
    return streitwertGrenzwerte(e.streitwertVerfahrenCHF, 'uebrige', { hauptklageCHF: e.hauptklageCHF, widerklageCHF: wk, schliesstAus })
      .filter((g) => g.regime === 'bgg-beschwerde-zivil');
  };
  it('Abs. 1: 20 000 und 40 000 — nur die Widerklage erreicht die Grenze', () => {
    expect(bgg(20_000, 40_000, false).map((g) => g.erfuellt)).toEqual([false, true]);
  });
  it('Abs. 1: 20 000 und 20 000 — keine Zusammenrechnung', () => {
    expect(bgg(20_000, 20_000, false).map((g) => g.erfuellt)).toEqual([false, false]);
  });
  it('Abs. 2: bei Ausschluss gilt die Grenze bedingt auch für die kleinere Klage', () => {
    const [h, w] = bgg(20_000, 40_000, true);
    expect([h.erfuellt, w.erfuellt]).toEqual([null, true]);
    expect(h.aussage).toContain('Art. 53 Abs. 2 BGG');
  });
  it('Abs. 2: nicht bezifferte Gegenklage lässt die Grenze offen statt «nicht erreicht»', () => {
    const g = streitwertGrenzwerte(null, 'uebrige', { hauptklageCHF: null, widerklageCHF: 10_000, schliesstAus: true })
      .filter((x) => x.regime === 'bgg-beschwerde-zivil');
    expect(g.map((x) => x.erfuellt)).toEqual([null, null]);
    expect(g[1].aussage).toContain('offen');
    expect(streitwertGrenzwerte(null, 'uebrige', { hauptklageCHF: null, widerklageCHF: 10_000, schliesstAus: false })[2].erfuellt).toBe(false);
  });
});
