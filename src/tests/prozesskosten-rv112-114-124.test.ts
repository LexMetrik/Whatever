// RV-112 (SZ MwSt.), RV-114 und RV-270 (oberer Einzelrichter SG/AR, AI), RV-124 (Grenze «höchstens %», Rechenweg NE).
// Erwartungswerte von Hand aus dem amtlichen Wortlaut (Abruf 25.12.2026).
import { describe, expect, it } from 'vitest';
import { berechneMwstParteientschaedigung, berechneProzesskosten, prozesskostenBericht, type KantonCode, type PostenErgebnis, type ProzesskostenEingabe } from '../lib/prozesskosten';
import { auswertenTarif, type TarifRegel } from '../lib/tarif/staffel';

const rechne = (kanton: KantonCode, streitwertCHF: number, mehr: Partial<ProzesskostenEingabe> = {}) =>
  berechneProzesskosten({ kanton, streitwertCHF, phase: 'entscheid', materie: 'allgemein', ...mehr });
const rahmen = (p: PostenErgebnis) => (p.ergebnis && !p.ergebnis.deterministisch ? [p.ergebnis.vonChf, p.ergebnis.bisChf] : undefined);

describe('RV-112 · SZ: MwSt. in der pauschalen Parteientschädigung enthalten (§ 2 Abs. 2 GebT, SRSZ 280.411)', () => {
  const FAELLE: [string, number, Partial<ProzesskostenEingabe>, number, number][] = [
    ['§ 8', 100000, {}, 3300, 9250],
    ['§ 8, genau 2000', 2000, {}, 440, 1650],
    ['§ 9 Abs. 1', 0, { nichtVermoegensrechtlich: true }, 1000, 10000],
    ['§ 10', 100000, { verfahren: 'summarisch' }, 300, 4800],
    ['§§ 11 und 12', 100000, { instanz: 'rechtsmittel' }, 180, 5550],
  ];
  it.each(FAELLE)('%s: kein Aufschlag, Karte und Bericht nennen § 2 Abs. 2', (_n, sw, mehr, vonChf, bisChf) => {
    const r = rechne('SZ', sw, mehr);
    const m = berechneMwstParteientschaedigung(r.parteientschaedigung);
    expect(m.betrag).toBeNull();
    expect(m.bruttoSpanne).toEqual({ vonChf, bisChf });
    expect(m.hinweis).toContain('§ 2 Abs. 2 GebT');
    expect(r.hinweise.join(' ')).not.toContain('MwSt. sind nicht enthalten');
    expect(r.hinweise.join(' ')).toContain('die MwSt. ist in der Parteientschädigung inbegriffen (§ 2 Abs. 2 GebT)');
    const bericht = prozesskostenBericht(r, { mwst: m });
    expect(bericht.warnungen.join(' ')).toContain('Bemisst das Gericht das Honorar dagegen nach dem zeitlichen Aufwand, ist sie zusätzlich geschuldet (§ 2 Abs. 2)');
  });
  it('unter 2000 bemisst § 8 Abs. 1 in der Regel nach Zeitaufwand: MwSt. nicht als enthalten ausgewiesen', () => {
    const r = rechne('SZ', 1999);
    expect(r.parteientschaedigung.quelle.mwstInbegriffen).toBeUndefined();
    expect(r.hinweise.join(' ')).toContain('MwSt. sind nicht enthalten');
  });
  it('Schlichtung: ohne Parteientschädigung auch kein Satz, sie enthalte die MwSt.', () => {
    for (const k of ['SZ', 'VS'] as const) {
      const m = berechneMwstParteientschaedigung(rechne(k, 100000, { phase: 'schlichtung' }).parteientschaedigung);
      expect(m).toMatchObject({ betrag: null, bruttoSpanne: null, hinweis: 'Keine Parteientschädigung — kein MwSt-Aufschlag.' });
    }
  });
});

describe('RV-124 · Obergrenze «höchstens %» wird nie aufgerundet', () => {
  it.each([[1503, 330], [1500, 330], [2453, 539]])('ZG %i: Obergrenze %i (§ 11 Abs. 1 KoV OG, BGS 161.7: höchstens 22 Prozent)', (sw, bis) => {
    expect(rahmen(rechne('ZG', sw).gerichtskosten)).toEqual([220, bis]);
  });
  it('Obergrenze ist der grösste ganze Franken unter der Prozentgrenze, auch als Zuschlag (Ganzzahl-Orakel)', () => {
    for (const promille of [5, 10, 12, 35, 38, 160, 220]) for (let sw = 1_000_001; sw < 1_000_400; sw++) {
      const soll = Math.floor((sw * promille) / 1000);
      const band = (b: object): TarifRegel => ({ typ: 'staffel_rahmen', baender: [{ grenzeChf: Infinity, ...b }] });
      expect(auswertenTarif(band({ minChf: 0, maxProzent: promille / 10 }), sw)).toMatchObject({ bisChf: soll });
      expect(auswertenTarif(band({ minChf: 0, maxChf: 500, maxZuschlagProzent: promille / 10 }), sw)).toMatchObject({ bisChf: 500 + soll });
      const gleich = auswertenTarif(band({ minProzent: promille / 10, maxProzent: promille / 10 }), sw);
      expect(gleich).toMatchObject({ vonChf: soll, bisChf: soll }); // nie von > bis
    }
  });
  it('NE: der gezeigte Rechenweg ergibt das gezeigte Ergebnis, auch bei Bruchteilen von Rappen (Art. 12, 13 LTFrais)', () => {
    const chf = (s: string) => Number(s.replace(/[^\d.]/g, ''));
    for (const verfahren of ['ordentlich', 'summarisch'] as const) for (const sw of [22999.9999, 21999.99, 22999.995, 49999.9999, 99999.99999, 150000.01, 160000]) {
      const e = rechne('NE', sw, { verfahren }).gerichtskosten.ergebnis;
      if (!e?.deterministisch) throw new Error('fester Betrag erwartet');
      const sockel = e.schritte.find((s) => s.startsWith('Sockel'));
      const anteil = e.schritte.find((s) => s.includes(' % auf '))!.split(' = ')[1];
      const summe = (sockel ? chf(sockel) : 0) + chf(anteil);
      expect(Math.floor(summe / 10 + 1e-9) * 10, `${verfahren} ${sw}: ${e.schritte.join('; ')}`).toBe(e.betragChf);
    }
  });
});

describe('RV-114 · einzige kantonale Instanz: Rahmen des oberen Einzelrichters steht im Tarifhinweis und im Bericht', () => {
  const FAELLE: [KantonCode, [number, number], string][] = [
    ['SG', [200, 3000], '300–5000 (Art. 10 Ziff. 211)'], // Art. 12 lit. a EG-ZPO, sGS 961.2
    ['AR', [30, 1500], '30–2000 (Art. 16 Abs. 1)'], // Art. 25 Abs. 1 lit. b JG, bGS 145.31
  ];
  it.each(FAELLE)('%s summarisch, erste Instanz', (kanton, gezeigt, satz) => {
    for (const mehr of [{}, { nichtVermoegensrechtlich: true }]) {
      const r = rechne(kanton, 20000, { verfahren: 'summarisch', ...mehr });
      expect(rahmen(r.gerichtskosten)).toEqual(gezeigt);
      expect(r.gerichtskosten.quelle.hinweis).toContain('eine einzige kantonale Instanz');
      expect(r.gerichtskosten.quelle.hinweis).toContain(satz);
      expect(prozesskostenBericht(r).warnungen.join(' ')).toContain(satz);
    }
    for (const verfahren of ['ordentlich', 'vereinfacht'] as const) expect(rechne(kanton, 20000, { verfahren }).gerichtskosten.quelle.hinweis).not.toContain('eine einzige kantonale Instanz');
  });
  it('AI summarisch, erste Instanz: Kantonsgerichtspräsident (Art. 7 Abs. 1 Ziff. 1 EG ZPO, GS 270.000; Art. 12 GGV, GS 173.810)', () => {
    for (const nv of [false, true]) {
      const r = rechne('AI', 20000, { verfahren: 'summarisch', nichtVermoegensrechtlich: nv });
      expect(rahmen(r.gerichtskosten)).toEqual([200, 3000]);
      for (const text of [r.gerichtskosten.quelle.hinweis, prozesskostenBericht(r).warnungen.join(' ')]) {
        expect(text).toContain('Ist das Kantonsgericht einzige kantonale Instanz');
        expect(text).toContain('300–5000 für Endentscheide (Art. 12 lit. a)');
        expect(text).toContain('200–3000 für vorsorgliche Massnahmen (Art. 12 lit. b)');
      }
    }
    for (const verfahren of ['ordentlich', 'vereinfacht'] as const) expect(rechne('AI', 20000, { verfahren }).gerichtskosten.quelle.hinweis).not.toContain('einzige kantonale Instanz');
  });
});
