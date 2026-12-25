// ─── Prozesskosten: Erhöhung nach Streitwert SG/AI/AR, Handelsgericht BE/SG, VS erste Instanz und summarische Berufung ───
// Soll-Werte von Hand aus dem Amtstext (Abruf 25.12.2026, je geltende Fassung): SG GKV sGS 941.12 (1.7.2026) Art. 10, 11 und
// HonO sGS 963.75 (1.1.2019) Art. 14, 15; AI GGV GS 173.810 (1.1.2024) Art. 10, 12, 13, 15; AR GebO bGS 233.3 (1.12.2017)
// Art. 14, 16, 19, 20; BE VKD BSG 161.12 (1.5.2026) Art. 42; VS LTar RS 173.8 (1.1.2025) Art. 16–18, 27, 32–35.
import { describe, expect, it } from 'vitest';
import {
  berechneInstanzenzug, berechneKostenrisiko, berechneMwstParteientschaedigung, berechneProzesskosten, prozesskostenBericht,
  type KantonCode, type PostenErgebnis, type ProzesskostenEingabe,
} from '../lib/prozesskosten';

type Mehr = Partial<ProzesskostenEingabe>;
const rechne = (kanton: KantonCode, streitwertCHF: number, mehr: Mehr = {}) =>
  berechneProzesskosten({ kanton, streitwertCHF, phase: 'entscheid', materie: 'allgemein', ...mehr });
const rahmen = (p: PostenErgebnis) => { const e = p.ergebnis!; return e.deterministisch ? [e.betragChf, e.betragChf] : [e.vonChf, e.bisChf]; };
const nv: Mehr = { nichtVermoegensrechtlich: true };
const RM = (verfahren: ProzesskostenEingabe['verfahren']): Mehr => ({ instanz: 'rechtsmittel', verfahren });
const satzNichtEnthalten = (hinweise: string[]) => hinweise.find((h) => h.startsWith('Beträge sind die Grund-/Entscheidgebühr'))!;

describe('Erhöhung der Gerichtsgebühr nach Streitwert ausserhalb des ordentlichen Verfahrens erster Instanz', () => {
  // Streitwert → Faktor auf die Obergrenze: 50 000 ×1, bis 100 000 ×2, bis 250 000 ×3, je weitere (angefangene) 250 000 +1
  const STUFEN: [number, number][] = [[50000, 1], [50001, 2], [100000, 2], [100001, 3], [250000, 3], [250001, 4], [500000, 4], [500001, 5], [750000, 5], [750001, 6], [1000000, 6], [1000001, 7]];
  const FAELLE: [KantonCode, string, Mehr, number, number][] = [
    ['SG', 'vereinfacht, Ziff. 111', { verfahren: 'vereinfacht' }, 500, 5000],
    ['SG', 'Rechtsmittel ordentlich, Ziff. 221 und 211', RM('ordentlich'), 300, 8000],
    ['SG', 'Rechtsmittel vereinfacht, Ziff. 221 und 211', RM('vereinfacht'), 300, 8000],
    ['SG', 'Rechtsmittel summarisch, Ziff. 211', RM('summarisch'), 300, 5000],
    ['AI', 'vereinfacht, Art. 10 lit. a', { verfahren: 'vereinfacht' }, 300, 5000],
    ['AI', 'Rechtsmittel ordentlich, Art. 13 lit. a', RM('ordentlich'), 800, 8000],
    ['AI', 'Rechtsmittel vereinfacht, Art. 12 lit. a', RM('vereinfacht'), 300, 5000],
    ['AI', 'Rechtsmittel summarisch, Art. 12 lit. a', RM('summarisch'), 300, 5000],
    ['AR', 'vereinfacht, Art. 14', { verfahren: 'vereinfacht' }, 30, 1500],
    ['AR', 'summarisch, Art. 14', { verfahren: 'summarisch' }, 30, 1500],
    ['AR', 'Rechtsmittel ordentlich, Art. 19', RM('ordentlich'), 100, 5000],
    ['AR', 'Rechtsmittel vereinfacht, Art. 16', RM('vereinfacht'), 30, 2000],
    ['AR', 'Rechtsmittel summarisch, Art. 16', RM('summarisch'), 30, 2000],
  ];
  it('jede Stufe ± 1: die Obergrenze steigt, die Untergrenze bleibt; ohne Vermögensinteresse nie', () => {
    for (const [k, name, mehr, von, bis] of FAELLE) {
      for (const [sw, faktor] of STUFEN) expect(rahmen(rechne(k, sw, mehr).gerichtskosten), `${k} ${name} ${sw}`).toEqual([von, bis * faktor]);
      expect(rahmen(rechne(k, 1_000_000, { ...mehr, ...nv }).gerichtskosten), `${k} ${name} ohne Vermögensinteresse`).toEqual([von, bis]);
      expect(rechne(k, 1_000_000, { ...mehr, ...nv }).gerichtskosten.quelle.hinweis).not.toContain('Nach Streitwert');
    }
    expect(rahmen(rechne('SG', 750_000, RM('ordentlich')).gerichtskosten)).toEqual([300, 40000]);
  });
  it('AI: Deckel 360 000 je Höchstansatz; der Satz nennt den Streitwert, ab dem beide Zählungen ihn erreichen', () => {
    // 8000: 45-fach ab 250 000 + 42 Stufen = 10 750 000; 5000: 72-fach ab 250 000 + 69 Stufen = 17 500 000
    const soll: [Mehr, number, number, number][] = [[RM('ordentlich'), 800, 8000, 10_750_000], [RM('vereinfacht'), 300, 5000, 17_500_000], [{ verfahren: 'vereinfacht' }, 300, 5000, 17_500_000]];
    for (const [mehr, von, h, grenze] of soll) {
      expect(rahmen(rechne('AI', grenze - 250_000, mehr).gerichtskosten)).toEqual([von, 360000 - h]); // 44 × 8000 = 352 000, 71 × 5000 = 355 000
      for (const sw of [grenze - 249_999, grenze, grenze + 1, grenze + 5_000_000]) expect(rahmen(rechne('AI', sw, mehr).gerichtskosten), String(sw)).toEqual([von, 360000]);
      const text = String(grenze).replace(/\B(?=(\d{3})+$)/g, ' ');
      expect(rechne('AI', 300_000, mehr).gerichtskosten.quelle.hinweis).toContain(`Über ${text} ergeben beide Lesarten denselben Höchstbetrag von 360 000.`);
    }
  });
  it('Hinweis, Vermerk, Standardsatz und PDF sagen «eingerechnet» und nennen die offene Zählung', () => {
    const stufe = 'Eine angefangene Stufe von 250 000 zählt dabei als ganze; ob nur volle Stufen zählen, lässt der Wortlaut offen';
    for (const [k, name, mehr] of FAELLE) {
      const r = rechne(k, 300_000, mehr);
      expect(r.gerichtskosten.quelle.hinweis, `${k} ${name}`).toContain(stufe);
      expect(r.gerichtskosten.vermerk, `${k} ${name}`).toContain(stufe);
      expect(satzNichtEnthalten(r.hinweise), `${k} ${name}`).toContain(`(ausser der Erhöhung der Gerichtsgebühr nach Streitwert${k === 'AR' ? ', die das Gericht vornehmen kann' : ''})`);
      expect(satzNichtEnthalten(rechne(k, 50_000, mehr).hinweise)).toContain('Erhöhungen/Ermässigungen, Auslagen');
      expect(prozesskostenBericht(r).warnungen.join(' '), `${k} ${name}`).not.toMatch(/das ist nicht eingerechnet\.? .*Obergrenze steigen|ist das nicht eingerechnet/);
    }
    expect(rechne('SG', 300_000, RM('ordentlich')).gerichtskosten.quelle.hinweis).toContain('Für die Beschwerde gilt dieselbe Erhöhung, ausgehend von 5000.');
  });
  it('SG und AI summarisch erster Instanz: ohne Erhöhung, ab 50 001 mit der möglichen Obergrenze auf Karte, im PDF und im Instanzenzug', () => {
    for (const [k, norm] of [['SG', 'Art. 11 GKV'], ['AI', 'Art. 15 GGV']] as const) {
      const mehr: Mehr = { verfahren: 'summarisch' };
      for (const sw of [50_000, 50_001, 1_000_000]) expect(rahmen(rechne(k, sw, mehr).gerichtskosten)).toEqual([200, 3000]);
      expect(rechne(k, 50_000, mehr).gerichtskosten.vermerk).toBeUndefined();
      expect(rechne(k, 80_000, { ...mehr, ...nv }).gerichtskosten.vermerk).toBeUndefined();
      for (const [sw, bis] of [[50_001, '6000'], [100_001, '9000'], [250_001, '12 000'], [1_000_000, '18 000']] as const) {
        const r = rechne(k, sw, mehr);
        const v = r.gerichtskosten.vermerk!;
        expect(v).toContain(`Ob die Erhöhung nach Streitwert (${norm}) auch für Summarentscheide gilt, sagt der Tarif nicht ausdrücklich; sie ist nicht eingerechnet. Gälte sie, läge die Obergrenze hier bei ${bis} statt bei 3000.`);
        expect(v.includes('Eine angefangene Stufe von 250 000 ist dabei als ganze gezählt.')).toBe(sw > 250_000);
        expect(r.hinweise).toContain(v);
        expect(prozesskostenBericht(r).warnungen.filter((w) => w === v)).toHaveLength(1);
        expect(satzNichtEnthalten(r.hinweise)).toContain('Erhöhungen/Ermässigungen, Auslagen');
        expect(berechneInstanzenzug(k, sw, 'allgemein', 'summarisch', { schlichtung: false, erstinstanz: true, rechtsmittel: false, bundesgericht: false }).hinweise).toContain(v);
      }
    }
  });
});

describe('Handelsgericht: eigener Tarif in BE und SG', () => {
  const HG: Mehr = { instanz: 'handelsgericht' };
  it('BE Art. 42 VKD an jeder Stufe ± 1; Grenzbetrag ab 100 000 nach der tieferen Stufe; Honorar unverändert', () => {
    const soll: [number, number, number][] = [
      [0, 1000, 15000], [49999, 1000, 15000], [50000, 2000, 22000], [80000, 2000, 22000], [100000, 2000, 22000], [100001, 5000, 40000],
      [500000, 5000, 40000], [500001, 9000, 70000], [1000000, 9000, 70000], [1000001, 13000, 140000], [2000000, 13000, 140000],
      [3000000, 18000, 240000], // 0,6 und 8 %
    ];
    for (const [sw, von, bis] of soll) {
      const r = rechne('BE', sw, HG);
      expect(rahmen(r.gerichtskosten), String(sw)).toEqual([von, bis]);
      expect(r.parteientschaedigung).toEqual(rechne('BE', sw).parteientschaedigung);
    }
    const h = rechne('BE', 80000, HG).gerichtskosten.quelle.hinweis!;
    expect(h).toContain('ausgewiesen ist dort die tiefere. Ist der Streitwert nicht schätzbar, gilt 2000–50 000 (Art. 42 Abs. 1 lit. g)');
    expect(h).toContain('(Art. 42 Abs. 2)');
    const ohne = rechne('BE', 0, { ...HG, ...nv });
    expect(rahmen(ohne.gerichtskosten)).toEqual([2000, 50000]); // lit. g
    expect(ohne.gerichtskosten.quelle.hinweis).toContain('Das ist eine Auslegung; vor den Regionalgerichten gilt 200–10 000 (Art. 37).');
  });
  it('SG Ziff. 321 mit Art. 11 GKV; Honorar 20 % höher (Art. 15 HonO)', () => {
    for (const [sw, bis] of [[50000, 15000], [50001, 30000], [100001, 45000], [250000, 45000], [250001, 60000], [750000, 75000], [750001, 90000]] as const)
      expect(rahmen(rechne('SG', sw, HG).gerichtskosten), String(sw)).toEqual([1000, bis]);
    expect(rahmen(rechne('SG', 750000, { ...HG, ...nv }).gerichtskosten)).toEqual([1000, 15000]);
    // 1,2 × (fester Betrag + Prozentsatz × Streitwert)
    for (const [sw, honorar] of [[10000, 4080], [10001, 4080.17], [30000, 7440], [80000, 12840], [100000, 15000], [100001, 15000.04], [500000, 30840], [1000000, 46440], [2000000, 74040], [3000000, 86040]] as const)
      expect(rahmen(rechne('SG', sw, HG).parteientschaedigung)[0], String(sw)).toBeCloseTo(honorar, 2);
    expect(rechne('SG', 80000, HG).parteientschaedigung.quelle.hinweis).toMatch(/^Ausgewiesen ist das um 20 % erhöhte mittlere Honorar\./);
    expect(rechne('SG', 0, { ...HG, ...nv }).parteientschaedigung.quelle.hinweis).toContain('für das Honorar nach Zeitaufwand nennt er keine');
    expect(satzNichtEnthalten(rechne('SG', 80000, HG).hinweise)).toContain('(ausser der Erhöhung der Gerichtsgebühr nach Streitwert)');
  });
  it('ZH und AG: ordentlicher Tarif, weil der Erlass keinen eigenen nennt; ohne Handelsgericht bleibt der Vergleich', () => {
    for (const k of ['ZH', 'AG'] as const) for (const mehr of [{}, nv]) {
      const [hg, erste] = [rechne(k, 80000, { ...HG, ...mehr }), rechne(k, 80000, mehr)];
      // Beträge gleich; die Hinweise zu Scheidung und Miete entfallen vor Handelsgericht.
      expect([hg.gerichtskosten.ergebnis, hg.parteientschaedigung.ergebnis]).toEqual([erste.gerichtskosten.ergebnis, erste.parteientschaedigung.ergebnis]);
      expect(JSON.stringify([hg.gerichtskosten, hg.parteientschaedigung])).not.toMatch(/Scheidung|Miete/);
      expect(hg.hinweise.join(' ')).toContain('Eigene Ansätze für das Handelsgericht nennt der Tarif nicht; es gelten die ordentlichen erstinstanzlichen');
    }
    expect(rechne('LU', 80000, HG).hinweise.join(' ')).toContain('angezeigt ist zum Vergleich der ordentliche erstinstanzliche Tarif');
  });
});

describe('VS erste Instanz', () => {
  const S: Mehr = { verfahren: 'summarisch' };
  it('ohne Streitwert summarisch 90–4800 (Art. 18), sonst 280–9600 (Art. 17)', () => {
    expect(rahmen(rechne('VS', 0, { ...S, ...nv }).gerichtskosten)).toEqual([90, 4800]);
    for (const verfahren of ['ordentlich', 'vereinfacht'] as const) expect(rahmen(rechne('VS', 0, { verfahren, ...nv }).gerichtskosten)).toEqual([280, 9600]);
  });
  it('Honorar ohne Streitwert: MwSt. inbegriffen, kein Aufschlag (Art. 27 Abs. 5); Güterrecht (Art. 34 Abs. 3)', () => {
    for (const verfahren of ['ordentlich', 'vereinfacht', 'summarisch'] as const) {
      const r = rechne('VS', 0, { verfahren, ...nv });
      expect(rahmen(r.parteientschaedigung)).toEqual([1100, 11000]);
      expect(berechneMwstParteientschaedigung(r.parteientschaedigung)).toMatchObject({ betrag: null, bruttoSpanne: { vonChf: 1100, bisChf: 11000 } });
      expect(r.parteientschaedigung.quelle.hinweis).toContain('kommt ein Ansatz nach Streitwert dazu (Art. 34 Abs. 3).');
    }
  });
  it('summarisch mit Streitwert: gemeinsamer Rahmen mit Endurteil, ohne Endurteil und in SchKG-Sachen (Art. 16, 18, 32–34); jeder Ansatz einzeln auf Karte, im PDF und im Kostenrisiko', () => {
    const r = rechne('VS', 20000, S);
    expect([rahmen(r.gerichtskosten), rahmen(r.parteientschaedigung)]).toEqual([[90, 4800], [250, 11000]]);
    const m = rechne('VS', 1_000_000, S);
    expect([rahmen(m.gerichtskosten), rahmen(m.parteientschaedigung)]).toEqual([[90, 60000], [250, 41200]]);
    expect(berechneMwstParteientschaedigung(m.parteientschaedigung).betrag).toBeNull();
    const [gk, pe] = [r.gerichtskosten.vermerk!, r.parteientschaedigung.vermerk!];
    expect(gk).toContain('gilt bei diesem Streitwert 900–3600 (Art. 16 LTar), sonst 90–4800 (Art. 18 LTar).');
    expect(pe).toContain('gilt bei diesem Streitwert 2900–4000 (Art. 32 LTar), sonst 1100–11 000 (Art. 34 LTar); in Betreibungs- und Konkurssachen gilt 250–3300 (Art. 33 LTar).');
    const kostenrisiko = berechneKostenrisiko(r.gerichtskosten, r.parteientschaedigung, 0.5);
    for (const v of [gk, pe]) {
      expect(r.hinweise).toContain(v);
      expect(kostenrisiko.hinweise).toContain(v);
      expect(prozesskostenBericht(r, { kostenrisiko }).warnungen.filter((w) => w === v)).toHaveLength(1);
    }
    const ohne = rechne('VS', 0, { ...S, ...nv });
    expect(ohne.gerichtskosten.vermerk).toBeUndefined();
    expect(ohne.parteientschaedigung.vermerk).toContain('250–3300');
    expect(ohne.parteientschaedigung.vermerk).not.toContain('Endurteil');
    expect(rechne('VS', 1_500_000, S).parteientschaedigung.vermerk).toContain('das sind hier 49 500.');
    for (const verfahren of ['ordentlich', 'vereinfacht'] as const) for (const mehr of [{}, nv]) expect(rechne('VS', 20000, { verfahren, ...mehr }).parteientschaedigung.quelle.hinweis).toContain('In Betreibungs- und Konkurssachen gilt 250–3300, unabhängig vom Streitwert (Art. 33)');
  });
});

describe('Standardsatz zur MwSt. folgt dem Tarif', () => {
  it('nie «MwSt. nicht enthalten» neben «inbegriffen», in keinem Kanton', () => {
    for (const kanton of ['ZH', 'BE', 'SG', 'VS', 'GE'] as const) for (const instanz of ['erstinstanz', 'rechtsmittel', 'handelsgericht'] as const) for (const mehr of [{}, nv]) {
      const r = rechne(kanton, 50000, { instanz, ...mehr });
      const satz = satzNichtEnthalten(r.hinweise);
      // DEKLARIERTE ÄNDERUNG (RV-22, 25.12.2026, §6.3): GE ist nicht inbegriffen. Art. 26 Abs. 1 LaCC (E 1 05) meint die
      // zugesprochene Summe; zum Tarifbetrag kommen Auslagen und MwSt. dazu (Cour de justice, C/22624/2022 vom 29.1.2026).
      const inbegriffen = kanton === 'VS';
      expect(satz.includes('und MwSt. sind nicht enthalten'), `${kanton} ${instanz}`).toBe(!inbegriffen);
      expect(satz.includes('die MwSt. ist in der Parteientschädigung inbegriffen'), `${kanton} ${instanz}`).toBe(inbegriffen);
    }
    // Schlichtung: keine Parteientschädigung, also auch keine MwSt. darin (Art. 113 Abs. 1 ZPO)
    expect(satzNichtEnthalten(rechne('VS', 50000, { phase: 'schlichtung' }).hinweise)).toContain('und MwSt. sind nicht enthalten');
    expect(rechne('ZH', 50000, { instanz: 'bundesgericht' }).hinweise.join(' ')).not.toContain('MwSt');
  });
});

describe('VS Rechtsmittel nach summarischem Verfahren: Honorar', () => {
  it('Rahmen aus Berufung mit und ohne Endurteil und Beschwerde; alle drei einzeln genannt', () => {
    // Art. 32 × 40 %; Art. 34 × 40 % = 440–4400; Art. 35 Abs. 2 lit. a = 550–8880
    const soll: [number, number, number, string][] = [
      [2000, 220, 8880, '220–560'], [2001, 440, 8880, '600–1000'], [20000, 440, 8880, '1160–1600'],
      [350000, 440, 9960, '7080–9960'], [1000000, 440, 16480, '13 240–16 480'], [1000001, 440, 56000, '13 200–56 000'],
    ];
    for (const [sw, von, bis, tabelle] of soll) {
      const p = rechne('VS', sw, RM('summarisch')).parteientschaedigung;
      expect(rahmen(p), String(sw)).toEqual([von, bis]);
      expect(p.vermerk).toContain(`Berufung mit Endurteil ${tabelle}, Berufung ohne Endurteil 440–4400, Beschwerde 550–8880.`);
      expect(p.quelle.hinweis).toContain('(Art. 32 Abs. 2), sonst gilt 440–4400, also 40 % von 1100–11 000 (Art. 34). Beschwerde: 550–8800');
      expect(rahmen(rechne('VS', sw, RM('ordentlich')).parteientschaedigung)[0]).toBe(sw === 2000 ? 220 : 550);
    }
  });
  it('Berufung in SchKG-Sachen 100–1320 und dass der Rahmen dafür zu eng ist', () => {
    for (const vf of ['ordentlich', 'vereinfacht', 'summarisch'] as const) for (const mehr of [{}, nv]) {
      const p = rechne('VS', 20000, { ...RM(vf), ...mehr }).parteientschaedigung;
      expect(p.quelle.hinweis).toContain('gilt 100–1320, also 40 % von 250–3300 (Art. 35 Abs. 1 lit. a mit Art. 33). Dafür ist der ausgewiesene Rahmen zu eng');
      expect(p.vermerk!.includes('gilt 100–1320 (Art. 33 und 35 LTar); der ausgewiesene Rahmen beginnt höher.')).toBe(vf === 'summarisch');
    }
  });
});
