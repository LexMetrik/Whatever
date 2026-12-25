// ─── RV-22 · eigene Tarife je Verfahrensart und Rechtsmittel: FR, TI, VD, NE, GE, JU ───
// Soll-Werte von Hand aus dem amtlichen Wortlaut (Abruf 25.12.2026), je Bandgrenze ± 1.
// Zeile: [Streitwert oder 'nv' (ohne Vermögensinteresse), von, bis].
import { describe, it, expect } from 'vitest';
import {
  KANTONE, berechneInstanzenzug, berechneKostenrisiko, berechneKostenvorschuss, berechneMwstParteientschaedigung, berechneProzesskosten, postenText,
  prozesskostenBericht, rahmenVermerke, vergleichAlleKantone,
  type KantonCode, type Materie, type PostenErgebnis, type Verfahrensart,
} from '../lib/prozesskosten';
import { auswertenTarif, type TarifRegel } from '../lib/tarif/staffel';
import { EIGENE_TARIFE } from '../data/tarif/verfahrensart-tarife';
import { EIGENE_TARIFE_DEUTSCHSCHWEIZ } from '../data/tarif/verfahrensart-tarife-deutschschweiz';
import { EIGENE_TARIFE_ROMANDIE } from '../data/tarif/verfahrensart-tarife-romandie';
import { MODIFIKATOREN } from '../data/tarif/modifikatoren';
import { ZUSTAENDIGKEIT_KOSTEN } from '../data/zustaendigkeitKosten';

type Wert = number | 'nv';
type Zeile = [Wert, number, number];
type Instanz = 'erstinstanz' | 'rechtsmittel';
const MEINE = ['FR', 'TI', 'VD', 'NE', 'GE', 'JU'] as const;
const ORD = ['ordentlich', 'vereinfacht'] as const;
const SUMM = ['summarisch'] as const;
const ARTEN = [...ORD, ...SUMM];
const INSTANZEN = ['erstinstanz', 'rechtsmittel'] as const;
const MATERIEN = ['allgemein', 'miete_pacht', 'arbeit'] as const;

const rechne = (kanton: KantonCode, sw: Wert, instanz: Instanz, verfahren: Verfahrensart, materie: Materie = 'allgemein') =>
  berechneProzesskosten({ kanton, streitwertCHF: sw === 'nv' ? 0 : sw, nichtVermoegensrechtlich: sw === 'nv', phase: 'entscheid', materie, instanz, verfahren });
const paar = (p: PostenErgebnis): [number | undefined, number | undefined] => {
  const e = p.ergebnis;
  if (!e) throw new Error('kein Ergebnis');
  return e.deterministisch ? [e.betragChf, e.betragChf] : [e.vonChf, e.bisChf];
};
const pruefer = (kanton: KantonCode, posten: 'gerichtskosten' | 'parteientschaedigung') =>
  (instanz: Instanz, arten: readonly Verfahrensart[], zeilen: Zeile[], materie: Materie = 'allgemein') => {
    for (const vf of arten) for (const [sw, von, bis] of zeilen) expect(paar(rechne(kanton, sw, instanz, vf, materie)[posten]), `${kanton} ${posten} ${materie} ${instanz} ${vf} ${sw}`).toEqual([von, bis]);
  };
const schlichtung = (kanton: KantonCode, sw: Wert, materie: Materie = 'arbeit') =>
  berechneProzesskosten({ kanton, streitwertCHF: sw === 'nv' ? 0 : sw, nichtVermoegensrechtlich: sw === 'nv', phase: 'schlichtung', materie });
const kostenlos = (p: PostenErgebnis) => [p.kostenlos, p.kostenlosGrund] as const;

describe('FR: Tarif des Kantonsgerichts (SGF 130.16), Justizreglement (SGF 130.11)', () => {
  const gk = pruefer('FR', 'gerichtskosten'); const pe = pruefer('FR', 'parteientschaedigung');
  it('erste Instanz, Gebühr: Stufen des Art. 2 für jede Verfahrensart; ohne Streitwert Art. 20 JR', () => {
    gk('erstinstanz', ARTEN, [['nv', 100, 500000], [1000, 100, 500], [1001, 100, 1000], [5000, 100, 1000], [5001, 500, 2500], [10000, 500, 2500], [10001, 1000, 5000], [30000, 1000, 5000], [30001, 2500, 20000],
      [100000, 2500, 20000], [100001, 5000, 30000], [200001, 10000, 40000], [500001, 20000, 50000], [1000001, 30000, 250000], [5000001, 50000, 400000], [10000001, 100000, 500000]]);
  });
  it('Rechtsmittel, Gebühr: Art. 3; ohne Streitwert Art. 19 JR', () => {
    gk('rechtsmittel', ARTEN, [['nv', 100, 200000], [10000, 100, 2000], [10001, 500, 5000], [30000, 500, 5000], [30001, 1000, 20000], [100000, 1000, 20000], [100001, 5000, 100000], [1000000, 5000, 100000], [1000001, 20000, 150000], [10000001, 100000, 200000]]);
  });
  it('Honorar: Höchstbeträge des Art. 64 JR, sonst Zeitaufwand', () => {
    pe('erstinstanz', ['vereinfacht', 'summarisch'], [['nv', 0, 6000], [30000, 0, 6000], [500000, 0, 6000]]);
    pe('rechtsmittel', ['vereinfacht'], [['nv', 0, 6000], [50000, 0, 6000]]);
    pe('rechtsmittel', SUMM, [['nv', 0, 3000], [50000, 0, 3000]]);
    for (const i of INSTANZEN) expect(paar(rechne('FR', 50000, i, 'ordentlich').parteientschaedigung)).toEqual([undefined, undefined]);
  });
  it('Miet- und Arbeitsgericht, vereinfacht: Höchstbetrag nur bis 30 000 (Art. 64 Abs. 1 lit. b), darüber Zeitaufwand', () => {
    for (const m of ['miete_pacht', 'arbeit'] as const) for (const i of INSTANZEN) {
      expect(paar(rechne('FR', 30000, i, 'vereinfacht', m).parteientschaedigung)).toEqual([0, 6000]);
      expect(paar(rechne('FR', 30001, i, 'vereinfacht', m).parteientschaedigung)).toEqual([undefined, undefined]);
    }
  });
  it('Arbeitsgericht: 50–3000 über 30 000 bis 100 000 (Art. 22 JR), nur vor erster Instanz; der allgemeine Ansatz steht dabei', () => {
    gk('erstinstanz', ARTEN, [[30001, 50, 3000], [100000, 50, 3000], [100001, 5000, 30000]], 'arbeit');
    gk('rechtsmittel', ARTEN, [[50000, 1000, 20000]], 'arbeit');
    expect(rechne('FR', 50000, 'erstinstanz', 'ordentlich', 'arbeit').gerichtskosten.vermerk).toContain('bei diesem Streitwert 2500–20 000');
  });
  it('Schlichtung: Stufen des Art. 1', () => {
    const s = (sw: number) => paar(berechneProzesskosten({ kanton: 'FR', streitwertCHF: sw, phase: 'schlichtung', materie: 'allgemein' }).gerichtskosten);
    expect([1000, 1001, 5001, 30001, 100001, 1000001].map(s)).toEqual([[50, 250], [100, 500], [250, 1500], [500, 3000], [1000, 5000], [3000, 10000]]);
  });
});

describe('TI: LTG (RL 178.200), Regolamento (RL 178.310)', () => {
  const gk = pruefer('TI', 'gerichtskosten'); const pe = pruefer('TI', 'parteientschaedigung');
  it('erste Instanz: Friedensrichter bis 5000 (Art. 6), darüber Art. 7; vereinfacht gleich (Art. 8 Abs. 1)', () => {
    gk('erstinstanz', ORD, [['nv', 250, 20000], [5000, 50, 300], [5001, 500, 4000], [30000, 500, 4000], [30001, 2500, 5000], [50001, 3000, 8000]]);
  });
  it('summarisch: die Hälfte (Art. 9 Abs. 1), ohne Streitwert 100–20 000 (Abs. 2); Honorar 20–70 %', () => {
    gk('erstinstanz', SUMM, [['nv', 100, 20000], [5000, 50, 300], [5001, 250, 2000], [30001, 1250, 2500], [50001, 1500, 4000], [20000000, 37500, 100000]]); // 0,5 % von 20 Mio
    pe('erstinstanz', SUMM, [[50000, 1000, 7000]]); // 10–20 % von 50 000, davon 20–70 %
  });
  it('Rechtsmittel: Berufung nach dem Tarif des Pretore (Art. 13) und Beschwerde 100–10 000 (Art. 14) zusammen; Honorar 30–60 %', () => {
    gk('rechtsmittel', ORD, [['nv', 100, 20000], [50000, 100, 10000], [100000, 100, 10000], [100001, 100, 12000], [200001, 100, 20000], [500001, 100, 40000], [1000001, 100, 60000], [2000001, 100, 80000], [5000001, 100, 100000], [20000000, 100, 200000]]);
    gk('rechtsmittel', SUMM, [['nv', 100, 20000], [500000, 100, 10000], [500001, 100, 20000], [1000001, 100, 30000], [2000001, 100, 40000], [5000001, 100, 50000]]);
    pe('rechtsmittel', ORD, [[50000, 1500, 6000]]);
    // DEKLARIERTE ÄNDERUNG (25.12.2026, §6.3): Nach summarischem Verfahren gelten Art. 11 Abs. 2 lit. a und b zusammen
    // (Appellationsgericht 12.2016.90, 12.2024.121), nicht lit. a allein: 30–60 % von 20–70 % = 6–42 %.
    pe('rechtsmittel', SUMM, [[50000, 300, 4200], [100000, 480, 6300]]); // 5000–10 000; 8000–15 000
    expect(rechne('TI', 50000, 'rechtsmittel', 'ordentlich').gerichtskosten.vermerk).toContain('Berufung 2500–5000, Beschwerde 100–10 000');
  });
  it('Miete und Pacht: 100–200 bis 30 000 (Art. 8 Abs. 2), summarisch ohne Grenze (Art. 9 Abs. 3)', () => {
    gk('erstinstanz', ORD, [[5000, 100, 200], [30000, 100, 200], [30001, 2500, 5000]], 'miete_pacht');
    gk('erstinstanz', SUMM, [['nv', 100, 200], [30001, 100, 200], [3000000, 100, 200]], 'miete_pacht');
    expect(rechne('TI', 20000, 'rechtsmittel', 'vereinfacht', 'miete_pacht').gerichtskosten.vermerk).toContain('Berufung 100–200, Beschwerde 100–10 000');
  });
  // DEKLARIERTE ÄNDERUNG (25.12.2026, §6.3): Der Tarifbetrag ist ohne MwSt. und Auslagen; Art. 14 Abs. 1 meint den zugesprochenen
  // Gesamtbetrag (Appellationsgericht 11.2022.168: 1200, «cui andavano aggiunte» 10 % Spesen und 7,7 % IVA).
  it('MwSt. und Auslagen kommen zum Tarifbetrag dazu', () => {
    for (const sw of [50000, 'nv'] as const) {
      const r = rechne('TI', sw, 'erstinstanz', 'ordentlich');
      expect(r.hinweise.join(' ')).toContain('und MwSt. sind nicht enthalten');
      expect(r.parteientschaedigung.quelle.hinweis).toContain('Auslagen (pauschal 4–10 % des Honorars, Art. 6 Abs. 1) und MwSt. kommen dazu');
    }
    expect(berechneMwstParteientschaedigung(rechne('TI', 50000, 'erstinstanz', 'ordentlich').parteientschaedigung).bruttoSpanne).toEqual({ vonChf: 5405, bisChf: 10810 });
  });
  it('Rechtsmittel unter 10 000: nur die Beschwerde (Art. 308 Abs. 2 ZPO), Rahmen unverändert', () => {
    gk('rechtsmittel', ARTEN, [[5000, 100, 10000], [9999, 100, 10000]]);
    for (const vf of ARTEN) {
      const v = rechne('TI', 9999, 'rechtsmittel', vf).gerichtskosten.vermerk;
      expect(v).toContain('Ausgewiesen ist die Beschwerde, 100–10 000');
      expect(v).not.toContain('Berufung 500');
      expect(rechne('TI', 10000, 'rechtsmittel', vf).gerichtskosten.vermerk).toContain('Beschwerde 100–10 000');
    }
  });
});

describe('VD: TFJC (BLV 270.11.5), TDC (BLV 270.11.6)', () => {
  const gk = pruefer('VD', 'gerichtskosten'); const pe = pruefer('VD', 'parteientschaedigung');
  it('vereinfacht: feste Beträge des Art. 23, Honorar nach Art. 5', () => {
    gk('erstinstanz', ['vereinfacht'], [['nv', 360, 200000], [2000, 360, 360], [2001, 750, 750], [5001, 900, 900], [10001, 2100, 2100], [30001, 5000, 5000], [100001, 7000, 7000], [250001, 8500, 8500], [1000000, 19000, 19000], [20000000, 200000, 200000]]);
    pe('erstinstanz', ['vereinfacht'], [['nv', 600, 50000], [2000, 500, 1000], [2001, 800, 1800], [5001, 1000, 3000], [10001, 1500, 5000], [30001, 2000, 10000], [100001, 4000, 12000], [250001, 6000, 13000], [500001, 9000, 15000], [2000000, 12000, 30000]]);
  });
  it('summarisch: je Gericht 150–800, 300–1600, 900–3000 (Art. 28), Honorar nach Art. 6', () => {
    gk('erstinstanz', SUMM, [['nv', 300, 1600], [9999, 150, 800], [10000, 300, 1600], [100000, 300, 1600], [100001, 900, 3000]]);
    pe('erstinstanz', SUMM, [[2000, 100, 600], [2001, 400, 1000], [5001, 800, 2000], [10001, 1000, 3000], [30001, 1500, 6000], [100001, 3000, 8000], [250001, 4000, 9000], [500001, 5000, 10000], [2000000, 6000, 20000]]);
  });
  it('Rechtsmittel: Berufung (Art. 62) und Beschwerde (Art. 69) zusammen, auf Franken abgerundet', () => {
    // DEKLARIERTE ÄNDERUNG (25.12.2026, §6.3): unter 10 000 keine Berufung (Art. 308 Abs. 2 ZPO), also nur Art. 69: 2000: 100, 5000: 200, 9999: 400.
    // 10 000: 700 / 400; 30 000: 900 / 600; 30 001: 1300 / 600; 5 Mio: 50 000 / 20 000
    gk('rechtsmittel', ARTEN, [['nv', 800, 6000], [2000, 100, 100], [2001, 200, 200], [5000, 200, 200], [5001, 400, 400], [9999, 400, 400], [10000, 400, 700], [30000, 600, 900], [30001, 600, 1300], [5000000, 20000, 50000]]);
    expect(rechne('VD', 50000, 'rechtsmittel', 'ordentlich').gerichtskosten.vermerk).toContain('Berufung 1500, Beschwerde 800');
    const klein = rechne('VD', 5000, 'rechtsmittel', 'vereinfacht').gerichtskosten;
    expect(postenText(klein)).toBe('CHF 200');
    expect(klein.vermerk).toContain('unter 10 000 Streitwert steht die Berufung nicht offen (Art. 308 Abs. 2 ZPO)');
    expect(klein.vermerk).toContain('kostet die Berufung bei diesem Betrag 650 (Art. 62 TFJC)');
    expect(rechne('VD', 5000, 'rechtsmittel', 'summarisch').gerichtskosten.vermerk).toContain('gegen vorsorgliche Massnahmen 800 (Art. 65 TFJC)');
    expect(klein.quelle.hinweis).toContain('Art. 62 Abs. 3 und Art. 70 Abs. 4');
  });
  it('Rechtsmittel, Honorar: Art. 7 und 8 TDC zusammen; unter 10 000 nur die Beschwerde', () => {
    pe('rechtsmittel', ARTEN, [['nv', 100, 25000], [2000, 100, 500], [2001, 200, 800], [9999, 400, 1500], [10000, 400, 4500], [10001, 600, 4500], [30001, 1000, 7500], [100001, 1200, 12500], [250001, 1500, 20000], [500001, 1500, 30000], [1000001, 1500, 40000], [2000001, 1500, 50000], [10000000, 1500, 100000]]);
    expect(rechne('VD', 9999, 'rechtsmittel', 'ordentlich').parteientschaedigung.vermerk).toContain('unter 10 000 Streitwert keinen Ansatz');
  });
  it('Arbeit bis 100 000: die Hälfte im ordentlichen Verfahren (Art. 22 Abs. 9) und vor zweiter Instanz (Art. 67, 76)', () => {
    gk('erstinstanz', ['ordentlich'], [[30001, 3500, 3500], [100000, 3500, 3500], [100001, 9500, 9500]], 'arbeit');
    gk('erstinstanz', ['vereinfacht'], [[50000, 5000, 5000]], 'arbeit');
    gk('rechtsmittel', ARTEN, [[50000, 400, 750], [100000, 650, 1000], [100001, 1300, 2000]], 'arbeit');
  });
  it('Schlichtung in Arbeitssachen über 30 000 bis 100 000: die Hälfte (Art. 17 Abs. 2), auch im Instanzenzug', () => {
    expect(schlichtung('VD', 30000).gerichtskosten.kostenlos).toBe(true); // Art. 113 Abs. 2 lit. d ZPO
    for (const [sw, chf] of [[30001, 450], [100000, 450], [100001, 1200], [1000000, 2450]] as const) expect(paar(schlichtung('VD', sw).gerichtskosten), `${sw}`).toEqual([chf, chf]);
    expect(paar(schlichtung('VD', 50000, 'allgemein').gerichtskosten)).toEqual([900, 900]);
    expect(paar(schlichtung('VD', 'nv').gerichtskosten)).toEqual([150, 5000]);
    const zug = berechneInstanzenzug('VD', 50000, 'arbeit', 'ordentlich', { schlichtung: true, erstinstanz: true, rechtsmittel: false, bundesgericht: false });
    expect(zug.stufen[0].gk).toEqual({ vonChf: 450, bisChf: 450 });
    expect(zug.gesamtGk).toEqual({ vonChf: 3950, bisChf: 3950 });
  });
  it('Mietgericht, Geschäftsräume: Art. 20 und 25; Wohnräume kostenlos im Vermerk', () => {
    gk('erstinstanz', ['ordentlich'], [[29999, 1500, 1500], [30000, 4000, 4000], [100001, 7500, 7500], [250001, 8000, 8000], [1000000, 15500, 15500], [20000000, 150000, 150000]], 'miete_pacht');
    gk('erstinstanz', ['vereinfacht'], [[2000, 300, 300], [2001, 600, 600], [5001, 800, 800], [10001, 1500, 1500], [30001, 3000, 3000], [100001, 5000, 5000], [250001, 6000, 6000], [1000000, 13500, 13500]], 'miete_pacht');
    gk('erstinstanz', SUMM, [[5000, 300, 1600], [500000, 300, 1600]], 'miete_pacht');
    for (const vf of ARTEN) expect(rechne('VD', 50000, 'erstinstanz', vf, 'miete_pacht').hinweise.join(' ')).toContain('Bei Wohnräumen ist das Verfahren vor dem Mietgericht kostenlos');
  });
});

describe('NE: LTFrais (RSN 164.1)', () => {
  const gk = pruefer('NE', 'gerichtskosten'); const pe = pruefer('NE', 'parteientschaedigung');
  it('summarisch: Art. 13, höchstens 12 000, auf Zehner abgerundet; vor beiden Instanzen (Art. 34)', () => {
    // 10 001 × 6,5 % = 650,07; 2000 + 1,5 % × 70 000 = 3050; 3500 + 1,5 % × 400 000 = 9500; 1 Mio: 17 000 → 12 000
    for (const i of INSTANZEN) gk(i, SUMM, [['nv', 250, 12000], [2000, 250, 250], [2001, 450, 450], [5001, 500, 500], [8001, 600, 600], [10001, 650, 650], [30000, 1950, 1950], [30001, 2000, 2000], [100000, 3050, 3050], [100001, 3500, 3500], [500000, 9500, 9500], [1000000, 12000, 12000]]);
  });
  it('ordentlich und vereinfacht: Art. 12, vor beiden Instanzen gleich', () => {
    for (const i of INSTANZEN) gk(i, ORD, [['nv', 500, 50000], [30000, 3900, 3900], [30001, 4000, 4000], [50000, 4600, 4600], [100001, 6500, 6500], [10000000, 300000, 300000]]);
  });
  it('Honorar: ein Höchstbetrag für jedes Verfahren (Art. 59)', () => {
    for (const i of INSTANZEN) { pe(i, ARTEN, [['nv', 0, 60000]]); for (const vf of ARTEN) expect(paar(rechne('NE', 50000, i, vf).parteientschaedigung)[1]).toBe(10000); }
  });
  it('Miete: Wohnräume kostenlos (Art. 56) steht auf der Karte, in beiden Instanzen', () => {
    for (const i of INSTANZEN) expect(rechne('NE', 50000, i, 'vereinfacht', 'miete_pacht').gerichtskosten.vermerk).toContain('Bei Wohnräumen fallen keine an (Art. 56 LTFrais)');
  });
});

describe('GE: RTFMC (E 1 05.10), LaCC (E 1 05)', () => {
  const gk = pruefer('GE', 'gerichtskosten'); const pe = pruefer('GE', 'parteientschaedigung');
  it('Gebühr: summarisch 150–10 000 (Art. 26), Rechtsmittel wie erste Instanz (Art. 35, 38)', () => {
    for (const i of INSTANZEN) {
      gk(i, SUMM, [['nv', 150, 10000], [3000, 150, 10000], [3000000, 150, 10000]]);
      gk(i, ORD, [['nv', 200, 50000], [10000, 200, 2000], [10001, 1000, 3000], [50000, 2000, 8000]]);
    }
  });
  it('Schlichtung in Arbeitssachen: immer kostenlos (Art. 24 Abs. 1 LTPH), sonst Art. 15 und 16 RTFMC', () => {
    for (const sw of [30001, 500000, 'nv'] as const) {
      expect(kostenlos(schlichtung('GE', sw).gerichtskosten), `${sw}`).toEqual([true, expect.stringContaining('Art. 24 Abs. 1')]);
    }
    expect(postenText(schlichtung('GE', 50000, 'allgemein').gerichtskosten)).toBe('CHF 200');
    const zug = berechneInstanzenzug('GE', 50000, 'arbeit', 'ordentlich', { schlichtung: true, erstinstanz: true, rechtsmittel: false, bundesgericht: false });
    expect(zug.schlichtung).toEqual({ status: 'kostenlos', text: expect.stringContaining('Art. 24 Abs. 1') });
  });
  it('Honorar: Anteile von Art. 85 (50 000: 7000); ohne Vermögenswert ungekürzt (Art. 86)', () => {
    pe('erstinstanz', ORD, [[50000, 7000, 7000]]);
    pe('erstinstanz', SUMM, [[50000, 1400, 4667]]); // 1/5–2/3 (Art. 88)
    pe('rechtsmittel', ORD, [[50000, 2333, 4667]]); // 1/3–2/3 (Art. 90)
    pe('rechtsmittel', SUMM, [[50000, 467, 4667]]); // Art. 88 und 90 zusammen: ab 1/15; Art. 90 allein: bis 2/3
    for (const i of INSTANZEN) pe(i, ARTEN, [['nv', 600, 18000]]);
  });
  it('Honorar ohne MwSt. und Auslagen (Art. 85 RTFMC; Art. 25 und 26 Abs. 1 LaCC)', () => {
    for (const i of INSTANZEN) for (const vf of ARTEN) for (const sw of [50000, 'nv'] as const) {
      const r = rechne('GE', sw, i, vf);
      expect(r.hinweise.join(' ')).toContain('und MwSt. sind nicht enthalten');
      expect(r.parteientschaedigung.quelle.hinweis).toContain('Auslagen (in der Regel 3 %, Art. 25 LaCC, E 1 05) und MwSt. kommen dazu');
    }
    // 7000 × 1,081
    expect(berechneMwstParteientschaedigung(rechne('GE', 50000, 'erstinstanz', 'ordentlich').parteientschaedigung).bruttoSpanne).toEqual({ vonChf: 7567, bisChf: 7567 });
  });
  it('Miete: weder Gerichtskosten noch Parteientschädigung (Art. 22 Abs. 1 LaCC), in beiden Instanzen, ohne Vorschuss nach Art. 114 ZPO', () => {
    for (const i of INSTANZEN) for (const vf of ARTEN) for (const sw of [3000, 500000, 'nv'] as const) {
      const r = rechne('GE', sw, i, vf, 'miete_pacht');
      for (const p of [r.gerichtskosten, r.parteientschaedigung]) expect(kostenlos(p)).toEqual([true, expect.stringContaining('Art. 22 Abs. 1 LaCC')]);
      expect(r.hinweise[1]).toContain('Kein Kostenvorschuss, weil keine Gerichtskosten anfallen (Art. 116 ZPO');
    }
    const r = rechne('GE', 50000, 'erstinstanz', 'ordentlich', 'miete_pacht');
    expect(berechneKostenrisiko(r.gerichtskosten, r.parteientschaedigung, 0).hinweise.join(' ')).toContain('Die eigenen Anwaltskosten sind darum nicht beziffert');
  });
  it('Arbeit: Gebühr erst über 75 000 (Art. 69), vor zweiter Instanz über 50 000 (Art. 71); keine Parteientschädigung (Art. 22 Abs. 2 LaCC)', () => {
    for (const vf of ARTEN) {
      expect(kostenlos(rechne('GE', 30000, 'erstinstanz', vf, 'arbeit').gerichtskosten)[1]).toContain('Art. 114 lit. c ZPO'); // Bundesrecht geht vor
      expect(kostenlos(rechne('GE', 75000, 'erstinstanz', vf, 'arbeit').gerichtskosten)).toEqual([true, expect.stringContaining('Art. 19 Abs. 3 lit. c LaCC')]);
      expect(rechne('GE', 50000, 'rechtsmittel', vf, 'arbeit').gerichtskosten.kostenlos).toBe(true);
      for (const i of INSTANZEN) expect(rechne('GE', 200000, i, vf, 'arbeit').parteientschaedigung.kostenlos).toBe(true);
    }
    const stufen: Zeile[] = [[100000, 200, 2000], [100001, 1000, 3000], [300001, 2000, 8000], [1000001, 10000, 10000]];
    gk('erstinstanz', ARTEN, [[75001, 200, 2000], ...stufen], 'arbeit');
    gk('rechtsmittel', ARTEN, [[50001, 200, 2000], ...stufen], 'arbeit');
    expect(rechne('GE', 50000, 'erstinstanz', 'ordentlich', 'arbeit').parteientschaedigung.vermerk).toContain('Gerichtskosten 2000–8000, Parteientschädigung 7000');
    expect(postenText(rechne('GE', 1000001, 'erstinstanz', 'ordentlich', 'arbeit').gerichtskosten)).toMatch(/^CHF 10.000$/); // ein Betrag, keine Spanne
  });
  it('Arbeit ohne Streitwert: die Hälfte von Art. 18 (Art. 68 RTFMC), höchstens 10 000 (Art. 19 Abs. 3 lit. c LaCC)', () => {
    for (const i of INSTANZEN) gk(i, ARTEN, [['nv', 100, 10000]], 'arbeit');
    expect(rechne('GE', 'nv', 'erstinstanz', 'ordentlich', 'arbeit').gerichtskosten.quelle.hinweis).toContain('also 100–25 000');
  });
});

describe('JU: Décret (RSJU 176.511, Punktwert 1,05), Ordonnance (RSJU 188.61)', () => {
  const gk = pruefer('JU', 'gerichtskosten'); const pe = pruefer('JU', 'parteientschaedigung');
  it('summarisch: 200–4000 Punkte (Art. 21 Abs. 1 lit. a), Honorar 30–60 %', () => {
    gk('erstinstanz', SUMM, [['nv', 210, 4200], [3000, 210, 4200], [3000000, 210, 4200]]);
    pe('erstinstanz', SUMM, [[50000, 870, 9180]]); // 2900–15 300
  });
  it('Rechtsmittel: 30–150 % des Tarifs erster Instanz (Art. 22), Honorar 30–50 %; ohne neue Rechtsschriften höchstens 20 %', () => {
    gk('rechtsmittel', ORD, [['nv', 95, 9450], [50000, 945, 31500]]); // 315–6300; 3150–21 000
    gk('rechtsmittel', SUMM, [['nv', 63, 6300], [50000, 63, 6300]]);
    pe('rechtsmittel', ORD, [[50000, 870, 7650]]);
    pe('rechtsmittel', SUMM, [[50000, 261, 4590]]); // 870–9180
    expect(rechne('JU', 50000, 'rechtsmittel', 'ordentlich').parteientschaedigung.vermerk).toContain('höchstens 3060');
  });
  it('Honorar über 2 Mio: höchstens 3,8 %, ohne Untergrenze (Art. 13 Abs. 1 lit. a)', () => {
    pe('erstinstanz', ORD, [[2000001, 0, 76000], [3000000, 0, 114000]]);
    expect(rechne('JU', 2000000, 'erstinstanz', 'ordentlich').parteientschaedigung.vermerk).toBeUndefined();
  });
  it('Schlichtung in Arbeitssachen: auch über 30 000 kostenlos (Art. 39 Abs. 3 RSJU 182.34), Ausnahme im Vermerk', () => {
    expect(kostenlos(schlichtung('JU', 30000).gerichtskosten)[1]).toContain('Art. 113 Abs. 2 lit. d ZPO'); // Bundesrecht geht vor
    for (const sw of [30001, 500000, 'nv'] as const) {
      const r = schlichtung('JU', sw);
      expect(kostenlos(r.gerichtskosten), `${sw}`).toEqual([true, expect.stringContaining('Art. 39 Abs. 3')]);
      expect(r.hinweise).toContain(r.gerichtskosten.vermerk);
      expect(r.gerichtskosten.vermerk!.includes('Ausnahmsweise ist über 30 000')).toBe(sw !== 'nv');
      expect(berechneKostenvorschuss(r.gerichtskosten, 'schlichtung', 'erstinstanz', 'ordentlich').spanne).toEqual({ vonChf: 0, bisChf: 0 });
    }
    expect(paar(schlichtung('JU', 50000, 'allgemein').gerichtskosten)).toEqual([210, 1050]);
    const zug = berechneInstanzenzug('JU', 50000, 'arbeit', 'ordentlich', { schlichtung: true, erstinstanz: true, rechtsmittel: false, bundesgericht: false });
    expect(zug.schlichtung).toEqual({ status: 'kostenlos', text: expect.stringContaining('Art. 39 Abs. 3') });
    expect(zug.gesamtGk).toEqual({ vonChf: 1575, bisChf: 10500 });
    expect(zug.hinweise.join(' ')).toContain('Gebühr von 210–1050 möglich');
  });
  it('Mietgericht (Art. 19 Abs. 2) und Arbeitsgericht (Abs. 3); summarisch auch dort Art. 21', () => {
    gk('erstinstanz', ORD, [['nv', 126, 2310], [3000, 168, 462], [3001, 231, 2310], [10001, 1155, 4620], [20001, 2310, 11550]], 'miete_pacht');
    gk('erstinstanz', ORD, [['nv', 126, 2310], [30001, 1575, 10500], [50001, 2100, 15750], [100001, 2625, 26250], [500001, 5250, 42000], [1000001, 7875, 78750]], 'arbeit');
    gk('erstinstanz', SUMM, [[50000, 210, 4200]], 'miete_pacht');
    gk('rechtsmittel', ORD, [[50000, 693, 17325]], 'miete_pacht');
    gk('rechtsmittel', ORD, [[100000, 630, 23625]], 'arbeit');
    expect(rechne('JU', 50000, 'erstinstanz', 'ordentlich', 'arbeit').gerichtskosten.vermerk).toContain('bei diesem Streitwert 3150–21 000');
  });
});

describe('Regeltyp «huelle»: zwei Ansätze, tiefste Unter- bis höchste Obergrenze', () => {
  it('feste Beträge und Rahmen; fehlt einem Teil eine Grenze, fehlt sie auch im Ergebnis', () => {
    const fest = (chf: number): TarifRegel => ({ typ: 'staffel_sockel_prozent', baender: [{ bisChf: Infinity, sockelChf: chf, abChf: 0, prozent: 0 }] });
    const huelle = (a: TarifRegel, b: TarifRegel) => { const e = auswertenTarif({ typ: 'huelle', teile: [a, b] }, 1000); return e.deterministisch ? null : [e.vonChf, e.bisChf]; };
    expect(huelle(fest(700), fest(300))).toEqual([300, 700]);
    expect(auswertenTarif({ typ: 'huelle', teile: [fest(700), fest(700)] }, 1000)).toMatchObject({ deterministisch: true, betragChf: 700 });
    expect(huelle(fest(700), { typ: 'rahmen', vonChf: 100, bisChf: 400 })).toEqual([100, 700]);
    expect(huelle(fest(700), { typ: 'formel_extern', hinweis: 'x' })).toEqual([undefined, undefined]);
  });
});

describe('Querschnitt FR, TI, VD, NE, GE, JU', () => {
  it('jeder Kanton steht in genau einer Tabelle, zusammen alle 26; keiner der sechs hat noch einen Faktor', () => {
    const alle = [EIGENE_TARIFE, EIGENE_TARIFE_DEUTSCHSCHWEIZ, EIGENE_TARIFE_ROMANDIE].flatMap((t) => Object.keys(t));
    expect([...alle].sort()).toEqual([...KANTONE].sort());
    for (const k of MEINE) expect(MODIFIKATOREN[k]).toBeUndefined();
  });
  it('Nutzertexte ohne Kürzel, Faktor-Jargon oder leere Zahlen; Bericht trägt den Hinweis der Karte', () => {
    for (const k of MEINE) for (const m of MATERIEN) for (const i of INSTANZEN) for (const vf of ARTEN) for (const sw of [1500, 50000, 90000, 3000000, 'nv'] as const) {
      const r = rechne(k, sw, i, vf, m);
      const wo = `${k} ${m} ${i} ${vf} ${sw}`;
      const text = JSON.stringify([r.gerichtskosten.quelle.hinweis, r.parteientschaedigung.quelle.hinweis, r.gerichtskosten.vermerk, r.parteientschaedigung.vermerk, r.hinweise.slice(3)]);
      // DEKLARIERTE ÄNDERUNG (25.12.2026, §6.3): Tessiner Geschäftsnummern (12.2016.90) sind keine ungerundeten Beträge.
      expect(text, wo).not.toMatch(/n\.-verm|QS-GP|Re-Verifikation|korrigiert|Verfallskandidat|cpv\.|\bal\. |émolument|dépens|Modifikator|Faktor|undefined|NaN|Infinity|§|(?<![\d.])\d+\.\d{4,}(?!\d*\.\d)| {2}/i);
      const { warnungen } = prozesskostenBericht(r);
      for (const [titel, p] of [['Gerichtskosten', r.gerichtskosten], ['Parteientschädigung', r.parteientschaedigung]] as const) {
        if (p.kostenlos) continue;
        expect(p.quelle.hinweis, `${wo} ${titel}`).toBeTruthy();
        expect(warnungen, `${wo} ${titel}`).toContain(`Tarif ${titel}: ${p.quelle.hinweis}`);
      }
    }
  });
  it('ohne Vermögensinteresse wirkt der Streitwert nicht', () => {
    for (const kanton of MEINE) for (const materie of MATERIEN) for (const instanz of INSTANZEN) for (const verfahren of ARTEN) {
      const [a, b] = [0, 5000000].map((streitwertCHF) => berechneProzesskosten({ kanton, streitwertCHF, nichtVermoegensrechtlich: true, phase: 'entscheid', materie, instanz, verfahren }));
      expect([a.gerichtskosten, a.parteientschaedigung], `${kanton} ${materie} ${instanz} ${verfahren}`).toEqual([b.gerichtskosten, b.parteientschaedigung]);
    }
  });
  it('Kantonsvergleich, Instanzenzug und Kostenrisiko zeigen dieselben Beträge und Vermerke', () => {
    for (const m of MATERIEN) {
      const liste = vergleichAlleKantone(90000, 'entscheid', m, 'rechtsmittel', 'summarisch');
      for (const k of MEINE) {
        const einzeln = rechne(k, 90000, 'rechtsmittel', 'summarisch', m);
        expect(liste[KANTONE.indexOf(k)]).toEqual(einzeln);
        const zug = berechneInstanzenzug(k, 90000, m, 'summarisch', { schlichtung: false, erstinstanz: true, rechtsmittel: true, bundesgericht: false });
        expect(zug.stufen[1].ergebnis).toEqual(einzeln);
        for (const v of rahmenVermerke([einzeln])) expect(zug.hinweise).toContain(v);
        const risiko = berechneKostenrisiko(einzeln.gerichtskosten, einzeln.parteientschaedigung, 0.5).hinweise.join(' ');
        for (const p of [einzeln.gerichtskosten, einzeln.parteientschaedigung]) if (p.vermerk) expect(risiko, `${k} ${m}`).toContain(p.vermerk);
      }
    }
  });
  it('Zuständigkeits-Rechner: keine internen Vermerke und unübersetzten Fachwörter', () => {
    for (const k of MEINE) expect(JSON.stringify(ZUSTAENDIGKEIT_KOSTEN[k])).not.toMatch(/état|cpv\.|Tribunal|Cour|zwingend|datierte|BDLF|SW \d|vermögensr\./);
  });
});
