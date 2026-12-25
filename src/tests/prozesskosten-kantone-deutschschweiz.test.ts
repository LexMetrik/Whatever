// ─── RV-22 · eigene Tarife je Verfahrensart und Rechtsmittel: ZH, NW, GL, ZG, SO, BS, BL, SH, AG, TG ───
// Soll-Werte von Hand aus dem amtlichen Wortlaut (Abruf 25.12.2026), je Bandgrenze ± 1.
// Zeile: [Streitwert oder 'nv' (ohne Vermögensinteresse), von, bis]; '?' = nach Aufwand, kein Betrag.
import { describe, it, expect } from 'vitest';
import {
  KANTONE, berechneInstanzenzug, berechneKostenrisiko, berechneProzesskosten, prozesskostenBericht, rahmenVermerke, vergleichAlleKantone,
  type KantonCode, type Materie, type PostenErgebnis, type Verfahrensart,
} from '../lib/prozesskosten';
import { auswertenTarif, type TarifRegel } from '../lib/tarif/staffel';
import { chfGanz } from '../lib/format';
import { EIGENE_TARIFE } from '../data/tarif/verfahrensart-tarife';
import { EIGENE_TARIFE_DEUTSCHSCHWEIZ } from '../data/tarif/verfahrensart-tarife-deutschschweiz';
import { PARTEIENTSCHAEDIGUNG } from '../data/tarif/parteientschaedigung';
import { ZUSTAENDIGKEIT_KOSTEN } from '../data/zustaendigkeitKosten';

type Wert = number | 'nv';
type Zeile = [Wert, number, number];
type Instanz = 'erstinstanz' | 'rechtsmittel';
const MEINE = ['ZH', 'NW', 'GL', 'ZG', 'SO', 'BS', 'BL', 'SH', 'AG', 'TG'] as const;
const ARTEN = ['ordentlich', 'vereinfacht', 'summarisch'] as const;
const INSTANZEN = ['erstinstanz', 'rechtsmittel'] as const;

const rechne = (kanton: KantonCode, sw: Wert, instanz: Instanz, verfahren: Verfahrensart, materie: Materie = 'allgemein') =>
  berechneProzesskosten({ kanton, streitwertCHF: sw === 'nv' ? 0 : sw, nichtVermoegensrechtlich: sw === 'nv', phase: 'entscheid', materie, instanz, verfahren });
const paar = (p: PostenErgebnis): [number | undefined, number | undefined] => {
  const e = p.ergebnis;
  if (!e) throw new Error('kein Ergebnis');
  return e.deterministisch ? [e.betragChf, e.betragChf] : [e.vonChf, e.bisChf];
};
const pruefer = (kanton: KantonCode, posten: 'gerichtskosten' | 'parteientschaedigung') =>
  (instanz: Instanz, arten: readonly Verfahrensart[], zeilen: Zeile[]) => {
    for (const vf of arten) for (const [sw, von, bis] of zeilen) expect(paar(rechne(kanton, sw, instanz, vf)[posten]), `${kanton} ${posten} ${instanz} ${vf} ${sw}`).toEqual([von, bis]);
  };
const ORD = ['ordentlich', 'vereinfacht'] as const;
const SUMM = ['summarisch'] as const;

describe('BS, Mietsachen: § 2a Gesetz über die Gerichtsgebühren (SG 154.800)', () => {
  it('ausser im summarischen Verfahren keine Parteientschädigung; Gebühr 200–500 bei tiefer Miete steht auf der Karte und im Bericht', () => {
    for (const inst of INSTANZEN) for (const vf of ORD) {
      const e = rechne('BS', 50000, inst, vf, 'miete_pacht');
      expect(e.parteientschaedigung.kostenlos).toBe(true);
      expect(e.hinweise.join(' ')).toContain('gilt statt des ausgewiesenen Rahmens 200–500');
      expect(JSON.stringify(prozesskostenBericht(e))).toContain('Staatlichen Schlichtungsstelle für Mietstreitigkeiten');
      const risiko = berechneKostenrisiko(e.gerichtskosten, e.parteientschaedigung, 0.5);
      expect(risiko.berechenbar).toBe(false);
      expect(risiko.hinweise).toContain(e.parteientschaedigung.vermerk);
      const gk = e.gerichtskosten.ergebnis as { bisChf: number };
      expect(risiko.hinweise.at(-1)).toContain(chfGanz(gk.bisChf / 2));
      expect(berechneKostenrisiko(e.gerichtskosten, e.parteientschaedigung, 0.5, true).nettoBelastung).toEqual({ vonChf: 0, bisChf: 0 });
    }
    for (const inst of INSTANZEN) expect(rechne('BS', 50000, inst, 'summarisch', 'miete_pacht').parteientschaedigung.kostenlos).toBe(false);
    expect(rechne('BS', 50000, 'erstinstanz', 'ordentlich').parteientschaedigung.kostenlos).toBe(false);
    expect(rechne('BL', 50000, 'erstinstanz', 'ordentlich', 'miete_pacht').parteientschaedigung.kostenlos).toBe(false);
  });
});

describe('ZH: GebV OG (LS 211.11), AnwGebV (LS 215.3)', () => {
  const gk = pruefer('ZH', 'gerichtskosten'); const pe = pruefer('ZH', 'parteientschaedigung');
  it('summarisch: Gebühr ½–¾ (§ 8), Honorar 1/5–2/3 (§ 9)', () => {
    gk('erstinstanz', SUMM, [['nv', 150, 9750], [50000, 2775, 4163], [1000000, 15375, 23063]]); // 5550; 30 750
    pe('erstinstanz', SUMM, [['nv', 280, 10667], [50000, 1400, 4667], [600000, 5080, 16933]]); // 7000; 25 400
  });
  it('Rechtsmittel: Gebühr wie vor der Vorinstanz (§ 12), Honorar 1/3–2/3 (§ 13 Abs. 2)', () => {
    gk('rechtsmittel', ORD, [['nv', 300, 13000], [20000, 3150, 3150], [50000, 5550, 5550]]);
    pe('rechtsmittel', ORD, [['nv', 467, 10667], [50000, 2333, 4667], [600000, 8467, 16933]]);
  });
  it('Rechtsmittel nach summarischem Verfahren: ½–¾ der Gebühr; Honorar 1/3–2/3 von 1/5–2/3', () => {
    gk('rechtsmittel', SUMM, [['nv', 150, 9750], [50000, 2775, 4163]]);
    pe('rechtsmittel', SUMM, [['nv', 93, 7111], [50000, 467, 3111]]); // 1400/15, 16 000 × 4/9; 7000/15, 7000 × 4/9
    const r = rechne('ZH', 50000, 'rechtsmittel', 'summarisch');
    expect(r.hinweise).toContain('Gerichtskosten, Rechtsmittelinstanz: 50–75 % der ordentlichen Gebühr nach § 4 (§ 12 mit § 8 Abs. 1, LS 211.11), nicht abschliessend verifiziert.');
    expect(r.hinweise).toContain('Parteientschädigung, Rechtsmittelinstanz: 1/15–4/9 der vollen Gebühr nach § 4 (§ 13 Abs. 2 mit § 9, LS 215.3), nicht abschliessend verifiziert.');
    expect(r.parteientschaedigung.quelle.hinweis).toContain('Das ist eine Auslegung');
  });
});

describe('NW: PKoG (NG 261.2)', () => {
  const gk = pruefer('NW', 'gerichtskosten'); const pe = pruefer('NW', 'parteientschaedigung');
  it('erste Instanz: ein Tarif für alle Verfahrensarten (Art. 7, 42)', () => {
    gk('erstinstanz', ARTEN, [['nv', 300, 10000], [5000, 200, 1500], [5001, 600, 2400], [300000, 3000, 9000], [300001, 6000, 10500]]);
    pe('erstinstanz', ARTEN, [['nv', 300, 10000], [2000, 200, 1300], [2001, 800, 2600], [40000, 2000, 8000], [40001, 4000, 13000]]);
  });
  // Berufung: Art. 7 minus ein Drittel, mindestens 500; Beschwerde: 300–4000 (Art. 8). Ausgewiesen sind beide zusammen.
  it('Rechtsmittel, Gebühr: Berufung und Beschwerde zusammen (Art. 8 Abs. 1)', () => {
    gk('rechtsmittel', ARTEN, [['nv', 300, 6667], [5000, 300, 4000], [150000, 300, 4000], [150001, 300, 6000], [300000, 300, 6000], [300001, 300, 7000], [3000000, 300, 70000]]);
  });
  // Berufung: 20–60 % von Art. 42, mindestens 500 (Art. 43); Beschwerde: 400–4000, über 40 000 volle Ansätze (Art. 44).
  it('Rechtsmittel, Honorar: Berufung und Beschwerde zusammen (Art. 43, 44)', () => {
    pe('rechtsmittel', ARTEN, [['nv', 400, 6000], [2000, 400, 4000], [10000, 400, 4000], [10001, 400, 4800], [40000, 400, 4800], [40001, 800, 13000], [100000, 800, 13000], [100001, 1300, 21000], [1500000, 3000, 60000], [3000000, 12000, 120000]]);
  });
  it('Vermerk nennt beide Rahmen zum Streitwert, von Hand', () => {
    const v = (sw: number) => rahmenVermerke([rechne('NW', sw, 'rechtsmittel', 'ordentlich')]).join(' ');
    expect(v(5000)).toContain('Berufung 500–1000, Beschwerde 300–4000.');
    expect(v(50000)).toContain('Berufung 1000–2667, Beschwerde 300–4000.');
    expect(v(50000)).toContain('Berufung 800–7800, Beschwerde 4000–13 000.');
    expect(v(40000)).toContain('Berufung 500–4800, Beschwerde 400–4000.');
    expect(rahmenVermerke([rechne('NW', 'nv', 'rechtsmittel', 'ordentlich')]).join(' ')).not.toContain('Bei diesem Streitwert');
  });
});

describe('GL: Kostenverordnung (GS III A/5), EG ZPO (GS III C/1)', () => {
  const gk = pruefer('GL', 'gerichtskosten');
  it('Art. 3: vor jeder Instanz gleich; summarisch höchstens die Hälfte von Abs. 1, nicht von Abs. 2', () => {
    for (const i of INSTANZEN) {
      gk(i, ORD, [['nv', 0, 20000], [30000, 200, 5000], [30001, 500, 10000], [1000000, 2000, 40000], [1000001, 4000, 40000], [3000000, 4000, 120000]]);
      gk(i, SUMM, [['nv', 0, 20000], [30000, 0, 2500], [30001, 0, 5000], [100000, 0, 5000], [100001, 0, 12500], [500001, 0, 20000], [3000000, 0, 60000]]);
    }
  });
  it('Arbeit bis 30 000: keine Parteientschädigung (Art. 20 Abs. 3), in beiden Instanzen; eigene Anwaltskosten nicht beziffert', () => {
    for (const i of INSTANZEN) {
      const r = rechne('GL', 30000, i, 'vereinfacht', 'arbeit');
      expect(r.parteientschaedigung.kostenlos).toBe(true);
      expect(r.parteientschaedigung.kostenlosGrund).toContain('Art. 20 Abs. 3 EG ZPO');
      expect(r.hinweise.join(' ')).toContain('Die eigenen Anwaltskosten sind darum nicht beziffert.');
      expect(berechneKostenrisiko(r.gerichtskosten, r.parteientschaedigung, 0).hinweise.join(' ')).toContain('Die eigenen Anwaltskosten sind darum nicht beziffert.');
      const risiko = berechneKostenrisiko(r.gerichtskosten, r.parteientschaedigung, 0);
      expect([risiko.berechenbar, risiko.nettoBelastung]).toEqual([false, undefined]);
    }
    for (const r of [rechne('GL', 30001, 'erstinstanz', 'ordentlich', 'arbeit'), rechne('GL', 'nv', 'erstinstanz', 'ordentlich', 'arbeit'), rechne('GL', 30000, 'erstinstanz', 'vereinfacht'), rechne('SO', 30000, 'erstinstanz', 'vereinfacht', 'arbeit')]) {
      expect(r.parteientschaedigung.kostenlos).toBe(false);
    }
    expect(berechneProzesskosten({ kanton: 'GL', streitwertCHF: 20000, phase: 'entscheid', materie: 'arbeit', instanz: 'bundesgericht' }).parteientschaedigung.kostenlos).toBe(false);
  });
});

describe('ZG: KoV OG (BGS 161.7), AnwT (BGS 163.4)', () => {
  const gk = pruefer('ZG', 'gerichtskosten'); const pe = pruefer('ZG', 'parteientschaedigung');
  it('summarisch: Gebühr 1/3–3/4 (§ 12), Honorar 1/5–1/2 (§ 6)', () => {
    // 1001: höchstens 16,5 % = 165; 50 000: 2400–4000; 5 000 001: 60 000 bis 1,2 %
    gk('erstinstanz', SUMM, [['nv', 50, 9000], [1000, 33, 150], [1001, 73, 165], [3000, 73, 405], [50000, 800, 3000], [50001, 1333, 3000], [100000, 1333, 4500], [10000000, 20000, 90000]]);
    pe('erstinstanz', SUMM, [['nv', 200, 9000], [50000, 1400, 3500]]);
  });
  it('Rechtsmittel: Gebühr wie vor der Vorinstanz (§ 15), Honorar 1/3–2/3 (§ 8)', () => {
    gk('rechtsmittel', ORD, [['nv', 150, 12000], [50000, 2400, 4000], [50001, 4000, 4000]]);
    pe('rechtsmittel', ORD, [['nv', 333, 12000], [50000, 2333, 4667]]);
    gk('rechtsmittel', SUMM, [['nv', 50, 9000], [50000, 800, 3000]]);
    pe('rechtsmittel', SUMM, [['nv', 67, 6000], [50000, 467, 2333]]); // 1/3 × 1/5 und 2/3 × 1/2 von 7000
  });
});

describe('SO: GT (BGS 615.11)', () => {
  it('§ 145: ein Tarif für jede Instanz und Verfahrensart; über 1 Mio 50 000 plus 1 % des Streitwerts', () => {
    for (const i of INSTANZEN) pruefer('SO', 'gerichtskosten')(i, ARTEN, [['nv', 200, 20000], [30000, 200, 4000], [30001, 600, 5500], [1000000, 2500, 50000], [1000001, 2500, 60000], [2000000, 2500, 70000], [10000000, 2500, 150000]]);
  });
});

describe('BS: GGR (SG 154.810), HoR (SG 291.400)', () => {
  const gk = pruefer('BS', 'gerichtskosten'); const pe = pruefer('BS', 'parteientschaedigung');
  it('vereinfacht: Honorar bis 30 000 voll, darüber um einen Drittel reduziert (§ 5 Abs. 2 HoR)', () => {
    gk('erstinstanz', ORD, [['nv', 200, 250000], [30000, 1000, 3000], [30001, 3000, 6000]]);
    pe('erstinstanz', ['vereinfacht'], [[1000, 100, 500], [30000, 2000, 3000], [30001, 3000, 6667], [100000, 3000, 6667], [100001, 6667, 20000], [5000000, 33333, 66667], [6000000, 40000, 120000]]);
    pe('erstinstanz', ['ordentlich'], [[30001, 4500, 10000], [6000000, 60000, 180000]]);
  });
  it('summarisch: Gebühr 200–20 000 (§ 10 GGR), Honorar 1/5–2/3 (§ 7 HoR); betreibungsrechtlich eigene Beträge im Vermerk (§ 6 HoR)', () => {
    gk('erstinstanz', SUMM, [['nv', 200, 20000], [1000, 200, 20000], [6000000, 200, 20000]]);
    pe('erstinstanz', SUMM, [[1000, 20, 333], [30000, 400, 2000], [30001, 900, 6667], [100000, 900, 6667], [6000000, 12000, 120000]]);
    const v = (sw: number) => rechne('BS', sw, 'erstinstanz', 'summarisch').parteientschaedigung.vermerk;
    for (const [sw, text] of [[1000, '100–250'], [1001, '250–750'], [10000, '250–750'], [10001, '750–2000'], [100001, '2000–3000'], [1000001, '3000–5000']] as const) expect(v(sw), String(sw)).toContain(`stattdessen ${text} (§ 6 HoR)`);
  });
  it('Rechtsmittel: Gebühr ein- bis anderthalbfach (§§ 12, 13 GGR), Honorar ½–⅔ der Ansätze der Vorinstanz (§ 12 HoR)', () => {
    gk('rechtsmittel', ORD, [['nv', 200, 375000], [10000, 200, 1500], [10001, 1000, 4500], [5000000, 30000, 90000], [6000000, 60000, 135000]]);
    gk('rechtsmittel', SUMM, [['nv', 200, 30000], [50000, 200, 30000]]);
    pe('rechtsmittel', ['ordentlich'], [[30000, 1000, 2000], [30001, 2250, 6667]]);
    pe('rechtsmittel', ['vereinfacht'], [[30000, 1000, 2000], [30001, 1500, 4444]]); // 10 000 × 2/3 × 2/3
    pe('rechtsmittel', SUMM, [[30000, 200, 1333], [30001, 450, 4444]]);
    expect(rechne('BS', 50000, 'rechtsmittel', 'ordentlich').gerichtskosten.vermerk).toContain('Berufung 3000–6000, Beschwerde 3000–9000.');
  });
  it('Mietrecht: Hinweis auf § 2a des Gesetzes über die Gerichtsgebühren (SG 154.800)', () => {
    for (const i of INSTANZEN) for (const vf of ORD) {
      const r = rechne('BS', 50000, i, vf);
      expect(r.gerichtskosten.quelle.hinweis).toContain('beträgt die Gebühr 200–500');
      expect(r.parteientschaedigung.quelle.hinweis).toContain('wird keine Parteientschädigung gesprochen');
    }
  });
});

describe('BL: GebT (SGS 170.31), Tarifordnung (SGS 178.112)', () => {
  const gk = pruefer('BL', 'gerichtskosten'); const pe = pruefer('BL', 'parteientschaedigung');
  it('§ 7 Abs. 1 Tarifordnung: über 2 Mio 75 000 plus höchstens 2 % des Streitwerts', () => {
    pe('erstinstanz', ARTEN, [[2000, 350, 750], [2000000, 52500, 82500], [2000001, 75000, 115000], [3000000, 75000, 135000]]);
    // DEKLARIERTE ÄNDERUNG (25.12.2026, §6.3): unter 10 000 steht nur die Beschwerde offen, sie wird nach Zeitaufwand entschädigt (§ 2 Abs. 1).
    pe('rechtsmittel', ARTEN, [[10000, 750, 2400], [2000000, 26250, 82500], [3000000, 37500, 135000]]); // § 10: 50–100 %
  });
  it('Rechtsmittel unter 10 000: nur die Beschwerde, Honorar nach Zeitaufwand, Gebühr ab 200', () => {
    for (const vf of ['vereinfacht', 'summarisch'] as const) {
      const r = rechne('BL', 9999, 'rechtsmittel', vf);
      expect(r.gerichtskosten.ergebnis).toMatchObject({ vonChf: 200, bisChf: 10000 });
      expect(r.parteientschaedigung.ergebnis).not.toHaveProperty('vonChf');
      expect(r.parteientschaedigung.vermerk).toContain('nur die Beschwerde offen (Art. 308 Abs. 2 ZPO)');
      expect(berechneKostenrisiko(r.gerichtskosten, r.parteientschaedigung, 0.5).berechenbar).toBe(false);
    }
    expect(rechne('BL', 5000, 'rechtsmittel', 'vereinfacht').parteientschaedigung.vermerk).toContain('für die Berufung bei diesem Betrag 338–1500');
    expect(rechne('BL', 5000, 'rechtsmittel', 'summarisch').parteientschaedigung.vermerk).toContain('bei vorsorglichen Massnahmen und in betreibungsrechtlichen Verfahren gilt auch dort Zeitaufwand');
    expect(rechne('BL', 5000, 'rechtsmittel', 'summarisch').gerichtskosten.vermerk).toContain('kostet die Berufung bei diesem Betrag 100–5000 (§ 9 Abs. 1 GebT)');
    expect(rechne('NW', 5000, 'rechtsmittel', 'vereinfacht').gerichtskosten.vermerk).toContain('Die Berufung steht nur offen, wenn vor erster Instanz zuletzt mindestens 10 000 verlangt waren');
  });
  it('summarisch: 100–5000 (§ 8 Abs. 1 lit. a, b GebT)', () => {
    gk('erstinstanz', SUMM, [['nv', 100, 5000], [1000, 100, 5000], [3000000, 100, 5000]]);
  });
  it('Rechtsmittel: Berufung wie § 8, Beschwerde 200–10 000 (§ 9), beide zusammen', () => {
    gk('rechtsmittel', ORD, [['nv', 200, 30000], [10000, 200, 10000], [30000, 200, 10000], [100000, 200, 10000], [100001, 200, 30000]]);
    gk('rechtsmittel', SUMM, [['nv', 100, 10000], [50000, 100, 10000]]);
    expect(rechne('BL', 20000, 'rechtsmittel', 'vereinfacht').gerichtskosten.vermerk).toContain('Berufung 500–3000, Beschwerde 200–10 000.');
  });
});

describe('SH: JG (SHR 173.200)', () => {
  const gk = pruefer('SH', 'gerichtskosten');
  it('Art. 83: in jeder Instanz gleich, summarisch höchstens die Hälfte', () => {
    for (const i of INSTANZEN) {
      gk(i, ORD, [[2000, 100, 1000], [2001, 200, 10000], [2000001, 10000, 100000]]);
      gk(i, SUMM, [[2000, 0, 500], [2001, 0, 5000], [30001, 0, 12500], [3000000, 0, 75000]]);
    }
  });
  it('ohne Vermögensinteresse kein Rahmen (Art. 81 Abs. 2); Parteientschädigung überall nach Art. 86 JG', () => {
    for (const i of INSTANZEN) for (const vf of ARTEN) {
      const r = rechne('SH', 'nv', i, vf);
      expect(paar(r.gerichtskosten)).toEqual([undefined, undefined]);
      expect(r.gerichtskosten.quelle.hinweis!.includes('höchstens die Hälfte')).toBe(vf === 'summarisch');
      expect([r.parteientschaedigung.quelle.erlassNr, r.parteientschaedigung.quelle.artikel]).toEqual(['SHR 173.200', 'Art. 86']);
    }
  });
});

describe('AG: GebührD (SAR 662.110), AnwT (SAR 291.150)', () => {
  const gk = pruefer('AG', 'gerichtskosten'); const pe = pruefer('AG', 'parteientschaedigung');
  it('summarisch: Gebühr 500–12 000 (§ 8), Honorar 25–100 % (§ 3 Abs. 2)', () => {
    gk('erstinstanz', SUMM, [['nv', 500, 12000], [1000, 500, 12000], [5000000, 500, 12000]]);
    pe('erstinstanz', SUMM, [['nv', 303, 14740], [50000, 2143, 8570]]); // 4070 + 9 % = 8570
  });
  it('ohne Vermögensinteresse: Honorar 1210–14 740 (§ 3 Abs. 1 lit. b)', () => {
    pe('erstinstanz', ORD, [['nv', 1210, 14740]]);
    pe('rechtsmittel', ORD, [['nv', 605, 14740]]);
  });
  it('Rechtsmittel: Gebühr wie erste Instanz (§ 10 Abs. 1), Honorar 50–100 % (§ 8)', () => {
    gk('rechtsmittel', ORD, [['nv', 500, 10000], [50000, 4290, 4290]]); // 1290 + 6 %
    gk('rechtsmittel', SUMM, [['nv', 500, 12000], [50000, 500, 12000]]);
    pe('rechtsmittel', ORD, [[50000, 4285, 8570]]);
    pe('rechtsmittel', SUMM, [['nv', 151, 14740], [50000, 1071, 8570]]); // 50 % von 25 %
    expect(rechne('AG', 50000, 'rechtsmittel', 'summarisch').hinweise.join(' ')).toContain('Parteientschädigung, Rechtsmittelinstanz: 12,5–100 % der Grundentschädigung');
  });
});

describe('TG: VGG (RB 638.1), AnwT (RB 176.31)', () => {
  const gk = pruefer('TG', 'gerichtskosten'); const pe = pruefer('TG', 'parteientschaedigung');
  it('vereinfacht und summarisch: Einzelrichter (§ 8 Ziff. 1 und 2), ohne Streitwertstufen', () => {
    gk('erstinstanz', ['vereinfacht'], [['nv', 200, 3000], [1000, 200, 3000], [30001, 200, 3000], [2000000, 200, 3000]]);
    gk('erstinstanz', SUMM, [['nv', 100, 5000], [1000, 100, 5000], [2000000, 100, 5000]]);
    gk('erstinstanz', ['ordentlich'], [['nv', 300, 20000], [30000, 200, 3000], [30001, 1000, 4000]]);
  });
  it('Obergericht: eigene Stufen (§ 13 Abs. 1 Ziff. 1, 2, 4), unter 2000 kein Ansatz', () => {
    gk('rechtsmittel', ORD, [['nv', 500, 20000], [2000, 500, 1500], [8000, 500, 1500], [8001, 1000, 3000], [30000, 1000, 3000], [30001, 1500, 4500], [100000, 1500, 4500], [100001, 3000, 12000], [500000, 3000, 12000], [500001, 10000, 20000], [1000000, 10000, 20000], [2000000, 30000, 90000]]);
    gk('rechtsmittel', SUMM, [['nv', 100, 20000], [1999, 100, 20000], [2000000, 100, 20000]]);
    const r = rechne('TG', 1999, 'rechtsmittel', 'vereinfacht');
    expect(paar(r.gerichtskosten)).toEqual([undefined, undefined]);
    expect(r.gerichtskosten.vermerk).toContain('Unter 2000 Streitwert nennt der Tarif des Obergerichts keinen Ansatz');
    expect(berechneKostenrisiko(r.gerichtskosten, r.parteientschaedigung, 0).berechenbar).toBe(false);
    expect(rechne('TG', 2000, 'rechtsmittel', 'vereinfacht').gerichtskosten.vermerk).toBeUndefined();
  });
  it('Honorar: summarisch 10–60 % (§ 6), Rechtsmittel 1/3–2/3 (§ 11 Abs. 2), nach summarischem Verfahren wie erste Instanz (Abs. 4)', () => {
    pe('erstinstanz', SUMM, [[2000, 20, 600], [50000, 500, 6000], [3000000, 6000, 54000]]);
    pe('rechtsmittel', SUMM, [[2000, 20, 600], [50000, 500, 6000], [3000000, 6000, 54000]]);
    pe('rechtsmittel', ORD, [[2000, 67, 667], [2001, 333, 1333], [50000, 1667, 6667], [3000000, 20000, 60000]]);
  });
  it('Vermerk: Beträge nach dem interpolierten Grundhonorar (§ 5 Abs. 2), auch auf der Karte und im Kostenrisiko', () => {
    // 50 000: 5000 + 20 000/70 000 × 5000 = 6428.57
    const s = rechne('TG', 50000, 'erstinstanz', 'summarisch');
    expect(s.parteientschaedigung.vermerk).toContain('sind bei diesem Streitwert 643–3857.');
    const r = rechne('TG', 50000, 'rechtsmittel', 'ordentlich');
    expect(r.parteientschaedigung.vermerk).toContain('3214 (Berufung mit einfachem Schriftenwechsel), 4286 (Berufung mit doppeltem Schriftenwechsel oder Verhandlung) oder 2143–3214 (Beschwerde)');
    for (const x of [s, r]) {
      expect(x.hinweise).toContain(x.parteientschaedigung.vermerk);
      expect(berechneKostenrisiko(x.gerichtskosten, x.parteientschaedigung, 0.5).hinweise).toContain(x.parteientschaedigung.vermerk);
      expect(prozesskostenBericht(x, { kostenrisiko: berechneKostenrisiko(x.gerichtskosten, x.parteientschaedigung, 0.5) }).warnungen.filter((w) => w === x.parteientschaedigung.vermerk)).toHaveLength(1);
    }
    for (const sw of [2000001, 'nv'] as const) expect(rechne('TG', sw, 'rechtsmittel', 'ordentlich').parteientschaedigung.vermerk).toBeUndefined();
  });
  it('Schlichtung ohne Klage: höchstens 50 % des Grundhonorars (§ 5 Abs. 4)', () => {
    expect(PARTEIENTSCHAEDIGUNG.TG.hinweis).toContain('Wird nach der Schlichtung keine Klage eingereicht, höchstens 50 % des Grundhonorars (§ 5 Abs. 4).');
  });
});

describe('Festbetrag plus Prozent im Staffel-Primitiv (RV-18)', () => {
  const regel: TarifRegel = { typ: 'staffel_rahmen', baender: [{ grenzeChf: 100, minChf: 1, maxChf: 5 }, { grenzeChf: Infinity, minChf: 10, maxChf: 20, maxZuschlagProzent: 1.5 }] };
  it('nur die Obergrenze des Bands steigt, um den Prozentsatz des ganzen Streitwerts', () => {
    expect(auswertenTarif(regel, 100)).toMatchObject({ vonChf: 1, bisChf: 5 });
    expect(auswertenTarif(regel, 1000)).toMatchObject({ vonChf: 10, bisChf: 35, hinweis: expect.stringContaining('(Obergrenze CHF 20 plus 1.5 % des Streitwerts)') });
  });
});

describe('Zusammenspiel: Texte, Vergleich, Instanzenzug', () => {
  it('kein Kanton steht in beiden Tabellen, alle zehn sind erfasst', () => {
    expect(Object.keys(EIGENE_TARIFE_DEUTSCHSCHWEIZ).sort()).toEqual([...MEINE].sort());
    expect(Object.keys(EIGENE_TARIFE).filter((k) => k in EIGENE_TARIFE_DEUTSCHSCHWEIZ)).toEqual([]);
  });
  it('Nutzertexte ohne Kürzel, Faktor-Jargon oder leere Zahlen; Bericht trägt den Hinweis der Karte', () => {
    for (const k of MEINE) for (const i of INSTANZEN) for (const vf of ARTEN) for (const sw of [1500, 50000, 3000000, 'nv'] as const) {
      const r = rechne(k, sw, i, vf);
      const wo = `${k} ${i} ${vf} ${sw}`;
      const text = JSON.stringify([r.gerichtskosten.quelle.hinweis, r.parteientschaedigung.quelle.hinweis, r.gerichtskosten.vermerk, r.parteientschaedigung.vermerk, r.hinweise.slice(3)]);
      expect(text, wo).not.toMatch(/n\.-verm|QS-GP|Re-Verifikation|korrigiert|Modifikator|Faktor|undefined|NaN|Infinity|\d\.\d{4,}/);
      const { warnungen } = prozesskostenBericht(r);
      for (const [titel, p] of [['Gerichtskosten', r.gerichtskosten], ['Parteientschädigung', r.parteientschaedigung]] as const) {
        expect(p.quelle.hinweis, `${wo} ${titel}`).toBeTruthy();
        expect(warnungen, `${wo} ${titel}`).toContain(`Tarif ${titel}: ${p.quelle.hinweis}`);
      }
    }
  });
  it('ohne Vermögensinteresse wirkt der Streitwert nicht', () => {
    for (const kanton of MEINE) for (const instanz of INSTANZEN) for (const verfahren of ARTEN) {
      const [a, b] = [0, 5000000].map((streitwertCHF) => berechneProzesskosten({ kanton, streitwertCHF, nichtVermoegensrechtlich: true, phase: 'entscheid', materie: 'allgemein', instanz, verfahren }));
      expect([a.gerichtskosten, a.parteientschaedigung], `${kanton} ${instanz} ${verfahren}`).toEqual([b.gerichtskosten, b.parteientschaedigung]);
    }
  });
  it('Kantonsvergleich und Instanzenzug zeigen dieselben Beträge und Vermerke', () => {
    const liste = vergleichAlleKantone(50000, 'entscheid', 'allgemein', 'rechtsmittel', 'summarisch');
    for (const k of MEINE) {
      const einzeln = rechne(k, 50000, 'rechtsmittel', 'summarisch');
      expect(liste[KANTONE.indexOf(k)]).toEqual(einzeln);
      const zug = berechneInstanzenzug(k, 50000, 'allgemein', 'summarisch', { schlichtung: false, erstinstanz: true, rechtsmittel: true, bundesgericht: false });
      expect(zug.stufen[1].ergebnis).toEqual(einzeln);
      for (const v of rahmenVermerke([einzeln])) expect(zug.hinweise).toContain(v);
    }
  });
  it('Zuständigkeits-Rechner: keine internen Vermerke bei SH, GL, AG', () => {
    for (const k of ['SH', 'GL', 'AG'] as const) expect(JSON.stringify(ZUSTAENDIGKEIT_KOSTEN[k])).not.toMatch(/Korrektur|Tiefenerfassung|Fehlzuordnung|aufgehobene|summarisch höchstens/);
  });
});
