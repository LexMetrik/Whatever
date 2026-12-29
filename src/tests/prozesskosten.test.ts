// ─── Prozesskosten-Engine (Art. 95/96/113/114 ZPO) ─────────────────────────
import { describe, expect, it } from 'vitest';
import { berechneProzesskosten, berechneKostenrisiko, berechneKostenvorschuss, berechneMwstParteientschaedigung, berechneInstanzenzug, berechneSicherheitsleistung, verfahrensausgang, prozesskostenBericht, verfahrensartVorgabe, verfahrensartHinweis, verfahrensartWarnt, vergleichAlleKantone, rahmenVermerke, postenText, WEITERE_KOSTENPOSTEN, KOSTENVERTEILUNG_SONDERFAELLE, schlichtungsbefund, verfahrensausgaenge, kostenverteilungSonderfaelle, weitereKostenposten, VERFAHRENSAUSGAENGE, KANTONE, type KantonCode, type PostenErgebnis, type ProzesskostenEingabe, type ProzesskostenErgebnis } from '../lib/prozesskosten';
import { GERICHTSKOSTEN } from '../data/tarif/gerichtskosten';
import { PARTEIENTSCHAEDIGUNG } from '../data/tarif/parteientschaedigung';
import { SCHLICHTUNG } from '../data/tarif/schlichtung';
import { GERICHTSKOSTEN_NV, PARTEIENTSCHAEDIGUNG_NV, SCHLICHTUNG_NV } from '../data/tarif/nicht-vermoegensrechtlich';

const betrag = (p: PostenErgebnis): number => {
  const e = p.ergebnis;
  if (p.kostenlos || !e || !e.deterministisch) throw new Error('kein deterministischer Betrag');
  return e.betragChf;
};

describe('berechneProzesskosten – deterministische Tarife (amtliche Stützstellen)', () => {
  it('ZH: Gerichtsgebühr und Anwaltshonorar bei Streitwert 50 000', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
    expect(betrag(r.gerichtskosten)).toBe(5550);        // GebV OG § 4: 3150 + 8 % von 30 000
    expect(betrag(r.parteientschaedigung)).toBe(7000);  // AnwGebV § 4: 6100 + 9 % von 10 000
  });
  it('AG: Gerichtsgebühr (Fix + % vom Gesamtwert) bei 50 000', () => {
    const r = berechneProzesskosten({ kanton: 'AG', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
    expect(betrag(r.gerichtskosten)).toBe(4290);        // 1290 + 6 % von 50 000
  });
  it('VD: feste Gerichtsgebühr je Stufe bei 50 000', () => {
    const r = berechneProzesskosten({ kanton: 'VD', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
    expect(betrag(r.gerichtskosten)).toBe(7000);        // TFJC Art. 17: Stufe 30k–100k
  });
  it('NE: gemischter Tarif (4000 + 3 % über 30 000) bei 50 000', () => {
    const r = berechneProzesskosten({ kanton: 'NE', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
    expect(betrag(r.gerichtskosten)).toBe(4600);
  });
});

describe('berechneProzesskosten – Ermessensrahmen liefern Spanne, keinen Punkt (§2/§8)', () => {
  it('BS: Gerichtsgebühr 50 000 ist eine Spanne, kein fester Betrag', () => {
    const r = berechneProzesskosten({ kanton: 'BS', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
    const e = r.gerichtskosten.ergebnis;
    expect(e?.deterministisch).toBe(false);
    if (e && !e.deterministisch) { expect(e.vonChf).toBe(3000); expect(e.bisChf).toBe(6000); }
    expect(postenText(r.gerichtskosten)).toMatch(/3.000.*6.000/);
  });
});

describe('kostenlose Verfahren (Art. 113/114 ZPO)', () => {
  it('Arbeit bis 30 000: im Entscheidverfahren keine Gerichtskosten (Art. 114 lit. c)', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 25000, phase: 'entscheid', materie: 'arbeit' });
    expect(r.gerichtskosten.kostenlos).toBe(true);
    expect(r.gerichtskosten.kostenlosGrund).toContain('Art. 114 lit. c');
  });
  it('Arbeit über 30 000: Gerichtskosten fallen an', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'arbeit' });
    expect(r.gerichtskosten.kostenlos).toBe(false);
  });
  it('Miete/Pacht: in der Schlichtung kostenlos (Art. 113 II lit. c), im Entscheidverfahren NICHT', () => {
    const schlichtung = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 40000, phase: 'schlichtung', materie: 'miete_pacht' });
    const entscheid = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 40000, phase: 'entscheid', materie: 'miete_pacht' });
    expect(schlichtung.gerichtskosten.kostenlos).toBe(true);
    expect(entscheid.gerichtskosten.kostenlos).toBe(false); // Schlüssel-Unterscheidung
  });
  it('Gleichstellung: in beiden Phasen kostenlos', () => {
    expect(berechneProzesskosten({ kanton: 'BE', streitwertCHF: 100000, phase: 'schlichtung', materie: 'gleichstellung' }).gerichtskosten.kostenlos).toBe(true);
    expect(berechneProzesskosten({ kanton: 'BE', streitwertCHF: 100000, phase: 'entscheid', materie: 'gleichstellung' }).gerichtskosten.kostenlos).toBe(true);
  });
  it('Schlichtung: eigener kantonaler Schlichtungstarif, NICHT die Entscheidgebühr', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'schlichtung', materie: 'allgemein' });
    const entscheid = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
    expect(r.gerichtskosten.kostenlos).toBe(false);
    expect(r.gerichtskosten.quelle.artikel).toBe('§ 3');           // GebV OG § 3 (Schlichtung)
    expect(entscheid.gerichtskosten.quelle.artikel).toBe('§ 4 Abs. 1'); // § 4 (Entscheidgebühr)
    // ZH SCHLICHTUNG Band 10k–100k = 420–615 (deutlich tiefer als die Entscheidgebühr 5550)
    const e = r.gerichtskosten.ergebnis;
    expect(e?.deterministisch).toBe(false);
    if (e && !e.deterministisch) { expect(e.vonChf).toBe(420); expect(e.bisChf).toBe(615); }
  });
  it('Parteientschädigung: in der Schlichtung immer keine (Art. 113 Abs. 1)', () => {
    const r = berechneProzesskosten({ kanton: 'GE', streitwertCHF: 200000, phase: 'schlichtung', materie: 'allgemein' });
    expect(r.parteientschaedigung.kostenlos).toBe(true);
    expect(r.parteientschaedigung.kostenlosGrund).toContain('Art. 113 Abs. 1');
  });
});

const spanne = (p: PostenErgebnis): [number | undefined, number | undefined] => {
  const e = p.ergebnis;
  if (!e || e.deterministisch) throw new Error('keine Spanne');
  return [e.vonChf, e.bisChf];
};

describe('Verfahrensart-/Instanz-Modifikatoren (Cockpit I2/I3)', () => {
  it('ZH summarisch: GK ×½–¾, PE ×⅕–⅔ auf den Basistarif', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein', verfahren: 'summarisch' });
    expect(spanne(r.gerichtskosten)).toEqual([2775, 4163]);   // 5550 × [0.5, 0.75]
    expect(spanne(r.parteientschaedigung)).toEqual([1400, 4667]); // 7000 × [0.2, 0.6667]
  });
  // DEKLARIERTE ÄNDERUNG (RV-22, 25.12.2026, §6.3): Gebühr wie vor der Vorinstanz (§ 12 GebV OG) statt 0,33–1;
  // Honorar 1/3–2/3 (§ 13 Abs. 2 AnwGebV) statt 0,2–1.
  it('ZH Rechtsmittel: GK wie Vorinstanz, PE ×1/3–2/3', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein', instanz: 'rechtsmittel' });
    expect(r.gerichtskosten.ergebnis).toMatchObject({ deterministisch: true, betragChf: 5550 });
    expect(spanne(r.parteientschaedigung)).toEqual([2333, 4667]);
  });
  it('ordentlich/erstinstanz: kein Modifikator (unverändert deterministisch)', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
    expect(r.gerichtskosten.ergebnis?.deterministisch).toBe(true);
  });
  it('nicht abschliessend verifizierter Modifikator wird offengelegt (§8)', () => {
    const r = berechneProzesskosten({ kanton: 'SG', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein', verfahren: 'summarisch' });
    expect(r.hinweise.some((h) => h.includes('nicht abschliessend verifiziert'))).toBe(true);
  });
});

describe('Instanz Bundesgericht (Art. 65/68 BGG)', () => {
  it('vermögensrechtlich: BGer-Staffel statt kantonalem Tarif (SW 60 000)', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 60000, phase: 'entscheid', materie: 'allgemein', instanz: 'bundesgericht' });
    expect(spanne(r.gerichtskosten)).toEqual([1500, 5000]);   // Tarif Ziff. 1, Band 50k–100k
    expect(spanne(r.parteientschaedigung)).toEqual([3000, 10000]); // Reglement Art. 4
    expect(r.gerichtskosten.quelle.erlassNr).toContain('173.110.210.1');
  });
  it('reduzierter Ansatz Art. 65 IV bei Arbeit ≤ 30 000', () => {
    const r = berechneProzesskosten({ kanton: 'BE', streitwertCHF: 25000, phase: 'entscheid', materie: 'arbeit', instanz: 'bundesgericht' });
    expect(spanne(r.gerichtskosten)).toEqual([200, 1000]);
    expect(r.gerichtskosten.quelle.artikel).toContain('Art. 65 Abs. 4');
  });
  it('Mietrecht ist am BGer NICHT reduziert (ordentlicher Tarif)', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 25000, phase: 'entscheid', materie: 'miete_pacht', instanz: 'bundesgericht' });
    expect(spanne(r.gerichtskosten)).toEqual([1000, 5000]); // Band 20k–50k, nicht 200–1000
  });
});

describe('Kostenrisiko nach Obsiegensquote (Art. 106/111 ZPO)', () => {
  const zh = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
  it('ZH 50 000, hälftiges Obsiegen: Gerichtskosten-Anteil + Netto handgerechnet', () => {
    const r = berechneKostenrisiko(zh.gerichtskosten, zh.parteientschaedigung, 0.5);
    expect(r.berechenbar).toBe(true);
    // GK 5550, PE 7000. q=0,5 → GK-Anteil 0,5×5550=2775; Saldo 0; Netto 0,5×(5550+2×7000)=9775
    expect(r.gerichtskostenZuLasten).toEqual({ vonChf: 2775, bisChf: 2775 });
    expect(r.parteientschaedigungSaldo).toEqual({ vonChf: 0, bisChf: 0 });
    expect(r.nettoBelastung).toEqual({ vonChf: 9775, bisChf: 9775 });
  });
  it('volles Obsiegen → Netto 0, Parteientschädigung wird zugesprochen', () => {
    const r = berechneKostenrisiko(zh.gerichtskosten, zh.parteientschaedigung, 1);
    expect(r.nettoBelastung).toEqual({ vonChf: 0, bisChf: 0 });
    expect(r.parteientschaedigungSaldo).toEqual({ vonChf: 7000, bisChf: 7000 }); // Sie erhalten
  });
  it('volles Unterliegen → Gerichtskosten + beide Parteientschädigungen', () => {
    const r = berechneKostenrisiko(zh.gerichtskosten, zh.parteientschaedigung, 0);
    // Netto 1×(5550+2×7000)=19550; Saldo −7000 (Sie zahlen)
    expect(r.nettoBelastung).toEqual({ vonChf: 19550, bisChf: 19550 });
    expect(r.parteientschaedigungSaldo).toEqual({ vonChf: -7000, bisChf: -7000 });
  });
  it('Ermessensrahmen (BS) → Spannen', () => {
    const bs = berechneProzesskosten({ kanton: 'BS', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
    const r = berechneKostenrisiko(bs.gerichtskosten, bs.parteientschaedigung, 0.5);
    // GK [3000,6000], PE [4500,10000]; Netto 0,5×(GK+2PE) = [6000,13000]
    expect(r.nettoBelastung).toEqual({ vonChf: 6000, bisChf: 13000 });
  });
  it('unentgeltliche Rechtspflege (Art. 118): GK befreit, nur Gegenpartei-PE bleibt', () => {
    const zh = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
    // q=0 (volles Unterliegen): ohne UR Netto 19'550; mit UR nur die gegnerische PE = 7'000, GK befreit
    const r = berechneKostenrisiko(zh.gerichtskosten, zh.parteientschaedigung, 0, true);
    expect(r.gerichtskostenZuLasten).toEqual({ vonChf: 0, bisChf: 0 });
    expect(r.nettoBelastung).toEqual({ vonChf: 7000, bisChf: 7000 }); // nur Gegenpartei-Entschädigung
    expect(r.unentgeltlich).toBe(true);
    expect(r.hinweise.some((h) => h.includes('Art. 118 Abs. 3'))).toBe(true);
    expect(r.hinweise.some((h) => h.includes('Art. 123'))).toBe(true);
  });
  it('UR bei vollem Obsiegen: keine Eigenbelastung', () => {
    const zh = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
    expect(berechneKostenrisiko(zh.gerichtskosten, zh.parteientschaedigung, 1, true).nettoBelastung).toEqual({ vonChf: 0, bisChf: 0 });
  });
  it('Schlichtung: keine Parteientschädigung, der eigene Anwalt bleibt geschuldet; darum nicht beziffert, Quote genannt', () => {
    const e = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'schlichtung', materie: 'allgemein', instanz: 'erstinstanz', verfahren: 'ordentlich' });
    const k = berechneKostenrisiko(e.gerichtskosten, e.parteientschaedigung, 0.5);
    expect([k.berechenbar, k.nettoBelastung]).toEqual([false, undefined]);
    expect(k.hinweise.at(-1)).toContain('eigenen Anwaltskosten offen sind');
    expect(k.hinweise.at(-1)).toContain('bei 50 % Obsiegen CHF');
    expect(prozesskostenBericht(e, { kostenrisiko: k }).warnungen).toContain(k.hinweise.at(-1));
    expect(berechneKostenrisiko(e.gerichtskosten, e.parteientschaedigung, 0.5, true).nettoBelastung).toEqual({ vonChf: 0, bisChf: 0 });
    const zug = berechneInstanzenzug('ZH', 50000, 'allgemein', 'ordentlich', { schlichtung: true, erstinstanz: true, rechtsmittel: false, bundesgericht: false });
    expect(zug.hinweise).toContain('Die eigenen Anwaltskosten sind in dieser Summe nicht enthalten; sie kommen auf jeder Stufe dazu.');
  });

  it('aufwandbasierter Tarif (GR Parteientschädigung) → nicht beziffert', () => {
    const gr = berechneProzesskosten({ kanton: 'GR', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
    const r = berechneKostenrisiko(gr.gerichtskosten, gr.parteientschaedigung, 0.5);
    expect(r.berechenbar).toBe(false);
  });
});

describe('Kostenvorschuss (I6 — Art. 98 ZPO / Art. 62 BGG)', () => {
  it('ordentlich erstinstanz: höchstens die Hälfte der mutmasslichen Gerichtskosten', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
    const v = berechneKostenvorschuss(r.gerichtskosten, 'entscheid', 'erstinstanz', 'ordentlich');
    expect(v.voll).toBe(false);
    expect(v.faktor).toBe(0.5);
    expect(v.spanne).toEqual({ vonChf: 2775, bisChf: 2775 }); // ½ × 5550
    expect(v.norm).toContain('Art. 98 Abs. 1');
  });
  it('summarisches Verfahren: voller Vorschuss (Art. 98 Abs. 2)', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein', verfahren: 'summarisch' });
    const v = berechneKostenvorschuss(r.gerichtskosten, 'entscheid', 'erstinstanz', 'summarisch');
    expect(v.voll).toBe(true);
    expect(v.faktor).toBe(1);
    expect(v.spanne).toEqual({ vonChf: 2775, bisChf: 4163 }); // voller Betrag der (skalierten) GK-Spanne
  });
  it('Rechtsmittelverfahren: voller Vorschuss', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein', instanz: 'rechtsmittel' });
    const v = berechneKostenvorschuss(r.gerichtskosten, 'entscheid', 'rechtsmittel', 'ordentlich');
    expect(v.voll).toBe(true);
    expect(v.spanne).toEqual({ vonChf: 5550, bisChf: 5550 }); // DEKLARIERTE ÄNDERUNG (RV-22, 25.12.2026, §6.3): § 12 GebV OG
  });
  it('Bundesgericht: voller Vorschuss nach Art. 62 BGG', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 60000, phase: 'entscheid', materie: 'allgemein', instanz: 'bundesgericht' });
    const v = berechneKostenvorschuss(r.gerichtskosten, 'entscheid', 'bundesgericht', 'ordentlich');
    expect(v.voll).toBe(true);
    expect(v.norm).toBe('Art. 62 BGG');
    expect(v.spanne).toEqual({ vonChf: 1500, bisChf: 5000 });
  });
  it('Schlichtung: voller Vorschuss auf den (jetzt bezifferten) Schlichtungstarif', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'schlichtung', materie: 'allgemein' });
    const v = berechneKostenvorschuss(r.gerichtskosten, 'schlichtung', 'erstinstanz', 'ordentlich');
    expect(v.voll).toBe(true);
    expect(v.spanne).toEqual({ vonChf: 420, bisChf: 615 }); // voll = der ganze Schlichtungstarif
  });
  it('kostenloses Verfahren: kein Vorschuss', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 25000, phase: 'entscheid', materie: 'arbeit' });
    const v = berechneKostenvorschuss(r.gerichtskosten, 'entscheid', 'erstinstanz', 'ordentlich');
    expect(v.spanne).toEqual({ vonChf: 0, bisChf: 0 });
  });
});

describe('MwSt auf Parteientschädigung (I6 — Art. 95 III lit. b / MWSTG 8,1 %)', () => {
  it('deterministischer Tarif: 8,1 % Aufschlag + Brutto handgerechnet', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
    const m = berechneMwstParteientschaedigung(r.parteientschaedigung);
    expect(m.satzProzent).toBe(8.1);
    expect(m.betrag).toEqual({ vonChf: 567, bisChf: 567 });       // 7000 × 8,1 %
    expect(m.bruttoSpanne).toEqual({ vonChf: 7567, bisChf: 7567 });
  });
  it('Rahmen-Tarif (BS): MwSt auf die Spanne', () => {
    const r = berechneProzesskosten({ kanton: 'BS', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
    const m = berechneMwstParteientschaedigung(r.parteientschaedigung);
    expect(m.bruttoSpanne?.vonChf).toBe(Math.round(4500 * 1.081));
    expect(m.bruttoSpanne?.bisChf).toBe(Math.round(10000 * 1.081));
  });
  it('Bundesgericht (PE inkl. MwSt): KEIN Aufschlag — keine Doppelzählung', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 60000, phase: 'entscheid', materie: 'allgemein', instanz: 'bundesgericht' });
    const m = berechneMwstParteientschaedigung(r.parteientschaedigung);
    expect(m.betrag).toBeNull();
    expect(m.hinweis).toContain('enthält die MwSt bereits');
    expect(m.bruttoSpanne).toEqual({ vonChf: 3000, bisChf: 10000 }); // = PE unverändert (Band ≤100k)
  });
  it('VS (PE inkl. MwSt): KEIN Aufschlag', () => {
    const r = berechneProzesskosten({ kanton: 'VS', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
    expect(berechneMwstParteientschaedigung(r.parteientschaedigung).betrag).toBeNull();
  });
  it('Schlichtung (keine Parteientschädigung): nicht beziffert', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'schlichtung', materie: 'allgemein' });
    const m = berechneMwstParteientschaedigung(r.parteientschaedigung);
    expect(m.betrag).toBeNull();
    expect(m.hinweis).toContain('Keine Parteientschädigung');
  });
  it('weitere Kostenposten sind als Hinweis vorhanden (Art. 95 II c–e / 117 ff.)', () => {
    expect(WEITERE_KOSTENPOSTEN.length).toBeGreaterThanOrEqual(3);
    expect(WEITERE_KOSTENPOSTEN.some((h) => h.includes('Art. 117'))).toBe(true);
  });
});

describe('Instanz-Akkumulation (I7 — Gesamtkostenrisiko über den Instanzenzug)', () => {
  it('Erstinstanz + Rechtsmittel: GK und PE je Stufe summiert (handgerechnet)', () => {
    const z = berechneInstanzenzug('ZH', 50000, 'allgemein', 'ordentlich',
      { schlichtung: false, erstinstanz: true, rechtsmittel: true, bundesgericht: false });
    expect(z.stufen).toHaveLength(2);
    // DEKLARIERTE ÄNDERUNG (RV-22, 25.12.2026, §6.3): rechtsmittel GK 5550 (§ 12 GebV OG) statt [1832,5550],
    // PE [2333,4667] (§ 13 Abs. 2 AnwGebV) statt [1400,7000]; erstinstanz unverändert GK 5550 / PE 7000
    expect(z.gesamtGk).toEqual({ vonChf: 11100, bisChf: 11100 });
    expect(z.gesamtPe).toEqual({ vonChf: 9333, bisChf: 11667 });
    expect(z.gesamt).toEqual({ vonChf: 20433, bisChf: 22767 });
    expect(z.unbeziffert).toBe(false);
  });
  it('mit Schlichtung: bezifferter Schlichtungstarif fliesst in die Summe ein', () => {
    const z = berechneInstanzenzug('ZH', 50000, 'allgemein', 'ordentlich',
      { schlichtung: true, erstinstanz: true, rechtsmittel: false, bundesgericht: false });
    expect(z.stufen).toHaveLength(2);
    // Schlichtung GK 420–615 + Erstinstanz GK 5550 = 5970–6165
    expect(z.gesamtGk).toEqual({ vonChf: 5970, bisChf: 6165 });
    expect(z.gesamtPe).toEqual({ vonChf: 7000, bisChf: 7000 }); // Schlichtung-PE = 0 (Art. 113 I)
    expect(z.unbeziffert).toBe(false);
  });
  it('aufwandbasierte Parteientschädigung (GR) macht die Stufe unbeziffert', () => {
    const z = berechneInstanzenzug('GR', 50000, 'allgemein', 'ordentlich',
      { schlichtung: false, erstinstanz: true, rechtsmittel: false, bundesgericht: false });
    expect(z.unbeziffert).toBe(true);
  });
});

// RV-170 — Soll aus Art. 197–199 und 113 Abs. 2 ZPO (Fassung 1.7.2026, Fedlex 25.12.2026).
describe('RV-170: Schlichtung im Instanzenzug', () => {
  const alle = { schlichtung: true, erstinstanz: true, rechtsmittel: true, bundesgericht: true };
  const ohne = { ...alle, schlichtung: false };
  type M = ProzesskostenEingabe['materie']; type V = NonNullable<ProzesskostenEingabe['verfahren']>;
  it.each<[M, V, number, boolean, string, RegExp]>([
    ['allgemein', 'summarisch', 50_000, false, 'entfaellt', /Art\. 198 lit\. a ZPO/],
    ['miete_pacht', 'summarisch', 50_000, false, 'entfaellt', /Art\. 198 lit\. a ZPO/],
    ['allgemein', 'summarisch', 0, true, 'entfaellt', /Art\. 198 lit\. a ZPO/],
    ['gewaltschutz', 'vereinfacht', 50_000, false, 'entfaellt', /Art\. 198 lit\. abis ZPO/],
    ['gewaltschutz', 'vereinfacht', 0, true, 'entfaellt', /Art\. 198 lit\. abis ZPO/],
    ['gleichstellung', 'vereinfacht', 50_000, false, 'kostenlos', /Art\. 113 Abs\. 2 lit\. a ZPO/],
    ['behindertengleichstellung', 'ordentlich', 50_000, false, 'kostenlos', /lit\. b ZPO/],
    ['miete_pacht', 'ordentlich', 150_000, false, 'kostenlos', /lit\. c ZPO/],
    ['arbeit', 'vereinfacht', 30_000, false, 'kostenlos', /lit\. d ZPO/],
    ['mitwirkung', 'vereinfacht', 50_000, false, 'kostenlos', /lit\. e ZPO/],
    ['zusatzversicherung_kvg', 'vereinfacht', 50_000, false, 'kostenlos', /lit\. f ZPO/],
    ['datenschutz', 'ordentlich', 50_000, false, 'kostenlos', /lit\. g ZPO/],
    ['arbeit', 'ordentlich', 30_001, false, 'offen', /Art\. 197 ZPO.*Kollokationsklage/],
    ['arbeit', 'ordentlich', 0, true, 'offen', /Art\. 199 Abs\. 2 ZPO/],
    ['allgemein', 'vereinfacht', 20_000, false, 'offen', /Art\. 197 ZPO.*Kinderbelangen, in der Scheidung.*Aberkennungsklage.*Art\. 199 Abs\. 2 ZPO.*Art\. 5 (oder 6 )?ZPO/],
    ['allgemein', 'ordentlich', 100_000, false, 'offen', /gemeinsam darauf verzichten \(Art\. 199 Abs\. 1 ZPO\).*Art\. 5(, 6)? oder 8 ZPO/],
    ['allgemein', 'ordentlich', 0, true, 'offen', /Art\. 198 ZPO/],
  ])('%s, %s, %i, nv=%s: %s', (materie, verfahren, sw, nv, bund, bundText) => {
    for (const kanton of KANTONE) {
      // DEKLARIERTE ÄNDERUNG (25.12.2026, §6.3): JU erlässt die Schlichtung in Arbeitssachen auch über 30 000 (Art. 39 Abs. 3 RSJU 182.34).
      // Ebenso GE (Art. 24 Abs. 1 rsGE E 3 10).
      const frei = { JU: /Art\. 39 Abs\. 3/, GE: /Art\. 24 Abs\. 1/ }[kanton as string];
      const [status, text] = frei && materie === 'arbeit' && bund === 'offen' ? ['kostenlos', frei] : [bund, bundText];
      const b = schlichtungsbefund({ kanton, streitwertCHF: sw, materie, verfahren, nichtVermoegensrechtlich: nv });
      expect(b.status).toBe(status);
      expect(b.text).toMatch(text);
      const z = berechneInstanzenzug(kanton, sw, materie, verfahren, alle, nv);
      const o = berechneInstanzenzug(kanton, sw, materie, verfahren, ohne, nv);
      expect(z.stufen.some((s) => s.schluessel === 'schlichtung')).toBe(status !== 'entfaellt');
      if (status === 'offen') {
        expect(z.gesamtTitel).toMatch(/^mit Schlichtung/);
        expect(z.weitereSummen[0]).toMatchObject({ gesamtGk: o.gesamtGk, gesamtPe: o.gesamtPe, gesamt: o.gesamt, unbeziffert: o.unbeziffert });
        expect(z.weitereSummen[0].titel).toMatch(/^ohne Schlichtung/);
        expect(z.gesamt).not.toEqual(o.gesamt);
      } else {
        expect([z.gesamtTitel, ...z.weitereSummen.map((s) => s.titel)].join()).not.toContain('Schlichtung');
        expect(z.gesamt).toEqual(o.gesamt);
      }
      expect(o.schlichtung).toBeUndefined();
    }
  });
  it('gemeinsamer Verzicht erst ab 100 000 und nur vermögensrechtlich (Art. 199 Abs. 1 ZPO)', () => {
    const t = (streitwertCHF: number, nv = false) => schlichtungsbefund({ kanton: 'ZH', streitwertCHF, materie: 'allgemein', verfahren: 'ordentlich', nichtVermoegensrechtlich: nv }).text;
    expect(t(100_000)).toContain('Art. 199 Abs. 1 ZPO');
    expect(t(99_999)).not.toContain('Art. 199 Abs. 1 ZPO');
    expect(t(100_000, true)).not.toContain('Art. 199 Abs. 1 ZPO');
  });
  it('ZH 50 000: Schlichtung 420–615 nur mit, nicht ohne; im Bericht stehen beide Summen', () => {
    const z = berechneInstanzenzug('ZH', 50_000, 'allgemein', 'ordentlich', alle);
    expect(z.gesamt!.vonChf - z.weitereSummen[0].gesamt!.vonChf).toBe(420);
    expect(z.gesamt!.bisChf - z.weitereSummen[0].gesamt!.bisChf).toBe(615);
    const b = prozesskostenBericht(berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50_000, phase: 'entscheid', materie: 'allgemein' }), { instanzenzug: z });
    expect(b.rechenweg.at(-1)!.zwischenergebnis).toMatch(/^Mit Schlichtung, zwei kantonale Instanzen: Gerichtskosten .*\. Ohne Schlichtung, zwei kantonale Instanzen: Gerichtskosten .*Mit Schlichtung, eine kantonale Instanz: .*Ohne Schlichtung, eine kantonale Instanz: /);
    expect(b.warnungen).toContain(z.schlichtung!.text);
    const s = berechneInstanzenzug('ZH', 50_000, 'gewaltschutz', 'vereinfacht', alle);
    expect(prozesskostenBericht(berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50_000, phase: 'entscheid', materie: 'gewaltschutz' }), { instanzenzug: s }).rechenweg.at(-1)!.beschreibung).not.toContain('Schlichtung');
  });
  it('einzige kantonale Instanz: Hinweis auf die Stufe Rechtsmittel, je nach Materie und Streitwert (Art. 5–8 ZPO, 75 Abs. 2 BGG)', () => {
    const h = (materie: M, sw: number, v: V = 'ordentlich', nv = false) => berechneInstanzenzug('ZH', sw, materie, v, alle, nv).einzigeInstanz;
    expect(h('allgemein', 50_000)).toContain('(Art. 5 oder 6 ZPO)');
    expect(h('allgemein', 100_000)).toContain('(Art. 5, 6 oder 8 ZPO)');
    expect(h('zusatzversicherung_kvg', 50_000)).toMatch(/\(Art\. 7 ZPO\).*Art\. 198 lit\. f ZPO/);
    expect(h('miete_pacht', 100_000)).toContain('(Art. 8 ZPO)');
    expect(h('miete_pacht', 99_999)).toBeUndefined();
    expect(h('gewaltschutz', 100_000)).toBeUndefined();
    expect(h('arbeit', 200_000, 'summarisch')).toBeUndefined();
  });
  it('Art. 6 ZPO nur in Kantonen mit Handelsgericht', () => {
    const t = (k: KantonCode) => { const z = berechneInstanzenzug(k, 100_000, 'allgemein', 'ordentlich', alle); return z.einzigeInstanz + z.schlichtung!.text; };
    for (const k of KANTONE) expect(/Art\. 5, 6 oder 8 ZPO.*Art\. 5, 6 oder 8 ZPO/.test(t(k)), k).toBe(['ZH', 'BE', 'AG', 'SG'].includes(k));
    expect(t('LU')).toMatch(/Art\. 5 oder 8 ZPO.*Art\. 5 oder 8 ZPO/);
  });
  it('RV-188: vor der einzigen Instanz nach Art. 5, 6, 8 ZPO kein vereinfachtes Verfahren (Art. 243 Abs. 3 ZPO), vor jener nach Art. 7 schon', () => {
    const lu = berechneInstanzenzug('LU', 20_000, 'allgemein', 'vereinfacht', alle);
    expect(lu.weitereSummen.slice(1).map((s) => [s.titel, s.gesamt])).toEqual([
      ['mit Schlichtung, eine kantonale Instanz', { vonChf: 3925, bisChf: 21900 }],
      ['ohne Schlichtung, eine kantonale Instanz', { vonChf: 3725, bisChf: 21500 }],
    ]);
    expect(lu.verfahrensart).toMatch(/Vereinfachtes Verfahren \(Art\. 243 ZPO\); vor der einzigen Instanz nach Art\. 5 ZPO: Ordentliches Verfahren\.$/);
    expect(berechneInstanzenzug('LU', 20_000, 'zusatzversicherung_kvg', 'vereinfacht', alle).verfahrensart).toMatch(/Rechnung: Vereinfachtes Verfahren \(Art\. 243 ZPO\)\.$/);
    expect(lu.einzigeInstanz).toContain('Art. 5 ZPO gilt das vereinfachte Verfahren nicht (Art. 243 Abs. 3 ZPO)');
    for (const kanton of KANTONE) {
      const summe = (materie: M, v: V, sw: number) => berechneInstanzenzug(kanton, sw, materie, v, { ...alle, rechtsmittel: false }).gesamt;
      const eine = (materie: M, sw: number) => berechneInstanzenzug(kanton, sw, materie, 'vereinfacht', alle).weitereSummen.filter((s) => s.titel.includes('eine kantonale Instanz')).map((s) => [s.titel, s.gesamt]);
      expect(eine('zusatzversicherung_kvg', 50_000)).toEqual([['eine kantonale Instanz', summe('zusatzversicherung_kvg', 'vereinfacht', 50_000)]]);
      expect(eine('zusatzversicherung_kvg', 200_000)).toEqual([
        ['eine kantonale Instanz nach Art. 7 ZPO', summe('zusatzversicherung_kvg', 'vereinfacht', 200_000)],
        ['eine kantonale Instanz nach Art. 8 ZPO', summe('zusatzversicherung_kvg', 'ordentlich', 200_000)],
      ]);
      expect(eine('gleichstellung', 200_000)).toEqual([['eine kantonale Instanz', summe('gleichstellung', 'ordentlich', 200_000)]]);
    }
  });
  it('RV-188: einzige kantonale Instanz: eigene Summe ohne die Stufe Rechtsmittel, in jedem Kanton', () => {
    for (const kanton of KANTONE) for (const [materie, v, sw, nv, titel] of [
      ['allgemein', 'ordentlich', 100_000, false, ['mit Schlichtung, eine kantonale Instanz', 'ohne Schlichtung, eine kantonale Instanz']],
      ['allgemein', 'ordentlich', 0, true, ['mit Schlichtung, eine kantonale Instanz', 'ohne Schlichtung, eine kantonale Instanz']],
      ['allgemein', 'summarisch', 50_000, false, ['eine kantonale Instanz']],
      ['zusatzversicherung_kvg', 'vereinfacht', 50_000, false, ['eine kantonale Instanz']],
      ['miete_pacht', 'ordentlich', 100_000, false, ['eine kantonale Instanz']],
    ] as [M, V, number, boolean, string[]][]) {
      // DEKLARIERTE ÄNDERUNG (25.12.2026, §6.3, RV-271): SG, AR und AI kennen für summarische Sachen vor der einzigen Instanz eigene
      // Gebühren (SG Art. 10 Ziff. 211 und 312 GKV, AR Art. 16 Gebührenordnung, AI Art. 12 GGV); Beträge in prozesskosten-rv271.test.ts.
      if (v === 'summarisch' && ['SG', 'AR', 'AI'].includes(kanton)) continue;
      const z = berechneInstanzenzug(kanton, sw, materie, v, alle, nv);
      expect(z.gesamtTitel).toMatch(/zwei kantonale Instanzen$/);
      expect(z.weitereSummen.filter((s) => s.titel.endsWith('eine kantonale Instanz')).map((s) => s.titel)).toEqual(titel);
      for (const t of titel) {
        const soll = berechneInstanzenzug(kanton, sw, materie, v, { ...alle, rechtsmittel: false, schlichtung: !t.startsWith('ohne') }, nv);
        expect(z.weitereSummen.find((s) => s.titel === t), `${kanton} ${materie} ${t}`).toEqual({ titel: t, gesamtGk: soll.gesamtGk, gesamtPe: soll.gesamtPe, gesamt: soll.gesamt, unbeziffert: soll.unbeziffert });
      }
    }
    expect(berechneInstanzenzug('ZH', 50_000, 'gewaltschutz', 'vereinfacht', alle)).toMatchObject({ gesamtTitel: '', weitereSummen: [] });
  });
});

// RV-171 — Soll aus Art. 62–68 BGG (Fassung 1.4.2026, Fedlex 25.12.2026).
describe('RV-171: vor Bundesgericht BGG statt ZPO', () => {
  const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50_000, phase: 'entscheid', materie: 'allgemein', instanz: 'bundesgericht' });
  const k = berechneKostenrisiko(r.gerichtskosten, r.parteientschaedigung, 0.5, true);
  it('Kostenrisiko mit unentgeltlicher Rechtspflege: Art. 64, 66, 68 BGG, keine Zehnjahresfrist', () => {
    const t = k.hinweise.join(' ');
    for (const n of ['Art. 66 Abs. 1 BGG', 'Art. 66 Abs. 3 BGG', 'Art. 68 Abs. 2 BGG', 'Art. 64 Abs. 1 BGG', 'Art. 64 Abs. 2 BGG', 'Art. 64 Abs. 4 BGG']) expect(t).toContain(n);
    expect(t).toContain('Eine Frist nennt das BGG dafür nicht');
    expect(t).not.toMatch(/ZPO|10 Jahre|Kanton/);
  });
  it('Bericht mit allen Zusatzposten nennt keine ZPO', () => {
    const e: ProzesskostenEingabe = { kanton: 'ZH', streitwertCHF: 50_000, phase: 'entscheid', materie: 'allgemein', instanz: 'bundesgericht' };
    const b = prozesskostenBericht(r, {
      kostenrisiko: k, vorschuss: berechneKostenvorschuss(r.gerichtskosten, 'entscheid', 'bundesgericht', 'ordentlich'),
      mwst: berechneMwstParteientschaedigung(r.parteientschaedigung), sicherheit: berechneSicherheitsleistung(r.parteientschaedigung, e),
    });
    expect(JSON.stringify(b)).not.toMatch(/ZPO|10 Jahre/);
    expect(b.normverweise.map((n) => n.artikel)).toEqual(expect.arrayContaining(['Art. 65 BGG', 'Art. 68 BGG', 'Art. 62 BGG']));
    expect(b.rechenweg.find((s) => s.beschreibung.startsWith('Kostenrisiko'))!.normen.map((n) => n.artikel)).toEqual(['Art. 66 BGG', 'Art. 68 BGG']);
  });
  it('Verfahrensausgang, Auswahl, Sonderfälle und weitere Posten: BGG; Quoten wie bisher', () => {
    for (const { wert } of VERFAHRENSAUSGAENGE) {
      const a = verfahrensausgang(wert, 0.4, 'bundesgericht');
      expect(a.quote).toBe(verfahrensausgang(wert, 0.4).quote);
      expect(a.norm).toContain('BGG');
      expect(a.hinweis).not.toMatch(/ZPO|Art\. 10[6-9]/);
    }
    expect(verfahrensausgaenge('bundesgericht').map((a) => a.wert)).toEqual(VERFAHRENSAUSGAENGE.map((a) => a.wert));
    const texte = [...verfahrensausgaenge('bundesgericht').map((a) => a.label), ...kostenverteilungSonderfaelle('bundesgericht'), ...weitereKostenposten('bundesgericht')].join(' ');
    expect(texte).not.toMatch(/ZPO|10 Jahre|Art\. 10[6-9]/);
    expect(texte).toContain('Art. 66 Abs. 5 BGG');
  });
  it('kantonale Instanz bleibt bei der ZPO', () => {
    const zh = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50_000, phase: 'entscheid', materie: 'allgemein', instanz: 'rechtsmittel' });
    const b = prozesskostenBericht(zh, { kostenrisiko: berechneKostenrisiko(zh.gerichtskosten, zh.parteientschaedigung, 0.5, true) });
    expect(JSON.stringify(b)).toContain('Art. 123 ZPO');
    expect(JSON.stringify(b)).not.toContain('BGG');
  });
});

// RV-172 — Art. 2 und 99 Abs. 1 lit. a ZPO, Art. 62 Abs. 2 BGG; SR 0.274.133 Art. 14, SR 0.274.12 Art. 17.
describe('RV-172: Sicherheit und Staatsverträge', () => {
  const sicherheit = (x: Partial<ProzesskostenEingabe>) => {
    const e: ProzesskostenEingabe = { kanton: 'ZH', streitwertCHF: 50_000, phase: 'entscheid', materie: 'allgemein', ...x };
    const p = berechneProzesskosten(e);
    return { p, s: berechneSicherheitsleistung(p.parteientschaedigung, e) };
  };
  it.each([['erstinstanz', 'Art. 2 ZPO', 'lit. b–d'], ['bundesgericht', 'Art. 62 Abs. 2 BGG', 'Zahlungsunfähigkeit']] as const)('%s: Vorbehalt mit beiden Verträgen auf Karte und im Bericht', (instanz, norm, rest) => {
    const { p, s } = sicherheit({ instanz });
    if (instanz === 'bundesgericht') expect(s.vertragsHinweis).toContain('Verfügung 4A_396/2017 vom 23. November 2017');
    for (const t of [norm, rest, 'SR 0.274.133', 'SR 0.274.12', 'Geltungsbereich']) expect(s.vertragsHinweis).toContain(t);
    expect(s.hinweise).toContain(s.vertragsHinweis);
    const b = prozesskostenBericht(p, { sicherheit: s });
    expect(b.warnungen).toContain(s.vertragsHinweis);
    expect(b.rechenweg.at(-1)!.normen.map((n) => n.url).filter(Boolean)).toEqual(s.staatsvertraege.map((v) => v.url));
    expect(s.staatsvertraege).toHaveLength(2);
  });
  it('wo keine Sicherheit verlangt werden kann, kein Vertragshinweis', () => {
    const { s } = sicherheit({ verfahren: 'summarisch' });
    expect(s.vertragsHinweis).toBeUndefined();
    expect(s.staatsvertraege).toEqual([]);
  });
});

describe('Schlichtungstarif (Art. 95 II lit. a ZPO — eigene kantonale Datenschicht)', () => {
  it('alle 26 Kantone haben einen bezifferbaren Schlichtungstarif mit Quelle', () => {
    for (const k of KANTONE) {
      const r = berechneProzesskosten({ kanton: k, streitwertCHF: 25000, phase: 'schlichtung', materie: 'allgemein' });
      expect(r.gerichtskosten.kostenlos, `${k} schlichtung kostenlos?`).toBe(false);
      expect(r.gerichtskosten.ergebnis, `${k} schlichtung ergebnis`).toBeDefined();
      expect(r.gerichtskosten.quelle.quelleUrl.startsWith('https://'), `${k} url`).toBe(true);
      expect(postenText(r.gerichtskosten).length).toBeGreaterThan(0);
    }
  });
  it('VD/NE sind forfaitaire (deterministischer Festbetrag)', () => {
    const vd = berechneProzesskosten({ kanton: 'VD', streitwertCHF: 50000, phase: 'schlichtung', materie: 'allgemein' });
    expect(vd.gerichtskosten.ergebnis?.deterministisch).toBe(true);
    if (vd.gerichtskosten.ergebnis?.deterministisch) expect(vd.gerichtskosten.ergebnis.betragChf).toBe(900); // Band 30k–100k
    const ne = berechneProzesskosten({ kanton: 'NE', streitwertCHF: 50000, phase: 'schlichtung', materie: 'allgemein' });
    if (ne.gerichtskosten.ergebnis?.deterministisch) expect(ne.gerichtskosten.ergebnis.betragChf).toBe(1300); // Band 30k–100k
  });
  it('Schlichtung bleibt kostenlos in den Art.-113-Materien (Tarif tritt zurück)', () => {
    expect(berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 40000, phase: 'schlichtung', materie: 'miete_pacht' }).gerichtskosten.kostenlos).toBe(true);
    expect(berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 20000, phase: 'schlichtung', materie: 'arbeit' }).gerichtskosten.kostenlos).toBe(true);
  });
});

describe('Verfahrensausgang & Verteilungs-Sonderfälle (Art. 106–109 ZPO)', () => {
  it('Anerkennung → Kläger obsiegt voll (Quote 1); Rückzug → Quote 0', () => {
    expect(verfahrensausgang('anerkennung', 0.3).quote).toBe(1);
    expect(verfahrensausgang('rueckzug', 0.7).quote).toBe(0);
  });
  it('Vergleich und Billigkeit → kein bezifferter Wert (Ermessen)', () => {
    expect(verfahrensausgang('vergleich', 0.5).quote).toBeNull();
    expect(verfahrensausgang('vergleich', 0.5).norm).toContain('Art. 109');
    expect(verfahrensausgang('billigkeit', 0.5).quote).toBeNull();
    expect(verfahrensausgang('billigkeit', 0.5).norm).toContain('Art. 107');
  });
  it('Quote-Modus reicht die manuelle Quote (geklemmt) durch', () => {
    expect(verfahrensausgang('quote', 0.4).quote).toBe(0.4);
    expect(verfahrensausgang('quote', 1.5).quote).toBe(1); // geklemmt
    expect(verfahrensausgang('quote', -0.2).quote).toBe(0);
  });
  it('Anerkennung speist die deterministische Quote ins Kostenrisiko (volles Obsiegen)', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
    const a = verfahrensausgang('anerkennung', 0);
    const k = berechneKostenrisiko(r.gerichtskosten, r.parteientschaedigung, a.quote!);
    expect(k.nettoBelastung).toEqual({ vonChf: 0, bisChf: 0 }); // volles Obsiegen
  });
  it('Sonderfälle nennen Art. 106 III, 107, 108, 109', () => {
    const txt = KOSTENVERTEILUNG_SONDERFAELLE.join(' ');
    for (const n of ['Art. 106 Abs. 3', 'Art. 107', 'Art. 108', 'Art. 109']) expect(txt).toContain(n);
  });
});

describe('Handelsgericht (Art. 6 ZPO — einzige kantonale Instanz, ZH/BE/AG/SG)', () => {
  it('ZH Handelsgericht: ordentlicher erstinstanzlicher Tarif, kein Modifikator', () => {
    const hg = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein', instanz: 'handelsgericht' });
    const erst = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein', instanz: 'erstinstanz' });
    expect(hg.gerichtskosten.ergebnis).toEqual(erst.gerichtskosten.ergebnis); // = Basistarif
    expect(hg.hinweise.some((h) => h.includes('Art. 6 ZPO'))).toBe(true);
    expect(hg.hinweise.some((h) => h.includes('Art. 198 lit. f'))).toBe(true);
  });
  it('Handelsgericht ignoriert die Verfahrensart (kein summarisch-Modifikator)', () => {
    const hg = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein', instanz: 'handelsgericht', verfahren: 'summarisch' });
    expect(hg.gerichtskosten.ergebnis?.deterministisch).toBe(true); // unverändert, keine Spanne
  });
  it('Kanton ohne Handelsgericht (LU): ehrlicher Hinweis', () => {
    const hg = berechneProzesskosten({ kanton: 'LU', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein', instanz: 'handelsgericht' });
    expect(hg.hinweise.some((h) => h.includes('kein Handelsgericht'))).toBe(true);
  });
});

describe('Sicherheit für die Parteientschädigung (Art. 99 ZPO)', () => {
  const zh = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein' });
  const kautionZh = (x: Partial<ProzesskostenEingabe>) => berechneSicherheitsleistung(zh.parteientschaedigung, { kanton: 'ZH', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein', ...x });
  it('ordentliches Verfahren: möglich, Höhe = mutmassliche Parteientschädigung', () => {
    const s = kautionZh({ verfahren: 'ordentlich', materie: 'allgemein', nichtVermoegensrechtlich: false });
    expect(s.moeglich).toBe(true);
    expect(s.spanne).toEqual({ vonChf: 7000, bisChf: 7000 }); // = PE
    expect(s.hinweise.some((h) => h.includes('Art. 99 Abs. 1'))).toBe(true);
  });
  it('summarisches Verfahren: ausgeschlossen (Art. 99 III lit. c, ausser Art. 257)', () => {
    const s = kautionZh({ verfahren: 'summarisch', materie: 'allgemein', nichtVermoegensrechtlich: false });
    expect(s.moeglich).toBe(false);
    expect(s.ausschluss).toContain('Art. 99 Abs. 3 lit. c');
    expect(s.spanne).toBeNull();
  });
  it('Datenschutz: ausgeschlossen (Art. 99 III lit. d)', () => {
    const s = kautionZh({ verfahren: 'ordentlich', materie: 'datenschutz', nichtVermoegensrechtlich: false });
    expect(s.moeglich).toBe(false);
    expect(s.ausschluss).toContain('lit. d');
  });
  it('vereinfachtes Verfahren nicht vermögensrechtlich: ausgeschlossen (lit. a); vermögensrechtlich: möglich', () => {
    expect(kautionZh({ verfahren: 'vereinfacht', materie: 'allgemein', nichtVermoegensrechtlich: true }).moeglich).toBe(false);
    expect(kautionZh({ verfahren: 'vereinfacht', materie: 'allgemein', nichtVermoegensrechtlich: false }).moeglich).toBe(true);
  });
  it('Schlichtung: keine Sicherheit (keine Parteientschädigung, Art. 113 I)', () => {
    const sch = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50000, phase: 'schlichtung', materie: 'allgemein' });
    const s = berechneSicherheitsleistung(sch.parteientschaedigung, { kanton: 'ZH', streitwertCHF: 50000, phase: 'schlichtung', materie: 'allgemein' });
    expect(s.moeglich).toBe(false);
  });
});

// RV-28 — Soll aus ZPO (Fassung 1.7.2026), GebV SchKG (1.1.2026), BGG (1.4.2026).
describe('RV-28: Sicherheit im vereinfachten Verfahren (Art. 99 Abs. 3 lit. a, 243 ZPO)', () => {
  const kaution = (materie: ProzesskostenEingabe['materie'], streitwertCHF: number, nv = false) => {
    const eingabe: ProzesskostenEingabe = { kanton: 'ZH', streitwertCHF, phase: 'entscheid', materie, verfahren: 'vereinfacht', nichtVermoegensrechtlich: nv };
    const e = berechneProzesskosten(eingabe);
    return { e, s: berechneSicherheitsleistung(e.parteientschaedigung, eingabe) };
  };
  it.each([['miete_pacht', 50_000], ['miete_pacht', 30_001], ['zusatzversicherung_kvg', 80_000], ['gleichstellung', 100_000], ['mitwirkung', 40_000], ['gewaltschutz', 40_000]] as const)(
    '%s %i: ausgeschlossen, weil über 30 000 nur Art. 243 Abs. 2 trägt', (m, sw) => {
      const { e, s } = kaution(m, sw);
      expect(s.moeglich).toBe(false);
      expect(s.spanne).toBeNull();
      expect(s.ausschluss).toContain('Art. 99 Abs. 3 lit. a ZPO');
      expect(prozesskostenBericht(e, { sicherheit: s }).rechenweg.at(-1)!.zwischenergebnis).toBe(s.ausschluss);
    });
  // Beide Entscheide betrafen Abs.-1-Mietforderungen: der Hinweis darf nicht als Verweigerung lesbar sein.
  const UNSICHER = /Bis CHF 30 000 ist das nicht abschliessend geklärt.*gewöhnlichen Mietforderungen, in denen die Sicherheit möglich blieb.*BE\.2017\.42.*MJ220072.*ein Entscheid zu .* ist nicht bekannt\.$/;
  // Art. 243 Abs. 2 gilt «ohne Rücksicht auf den Streitwert»; Abgrenzung wie KGer SG BE.2017.42, MGer ZH MJ220072.
  it.each([['gleichstellung', 'a'], ['gewaltschutz', 'b'], ['mitwirkung', 'e'], ['zusatzversicherung_kvg', 'f']] as const)(
    '%s bis 30 000: ausgeschlossen (Abs. 2 lit. %s), Lesart mit Entscheiden offengelegt', (m, lit) => {
      for (const sw of [0, 8_000, 30_000]) {
        const { e, s } = kaution(m, sw);
        expect(s.moeglich).toBe(false);
        expect(s.spanne).toBeNull();
        expect(s.ausschluss).toContain(`Art. 243 Abs. 2 lit. ${lit} ZPO`);
        expect(s.ausschluss).toMatch(/unabhängig vom Streitwert im vereinfachten Verfahren.*nur möglich, wenn/);
        expect(s.ausschluss).toMatch(UNSICHER);
        expect(prozesskostenBericht(e, { sicherheit: s }).rechenweg.at(-1)!.zwischenergebnis).toBe(s.ausschluss);
      }
      expect(kaution(m, 30_001).s.ausschluss).not.toContain('nicht abschliessend geklärt');
    });
  const VIER_FAELLE = /Hinterlegung.*missbräuchlichen Miet- und Pachtzinsen.*Kündigungsschutz.*Erstreckung des Miet- oder Pachtverhältnisses.*Art\. 243 Abs\. 2 lit\. c ZPO/;
  it('Miete bis 30 000: möglich, Vorbehalt der vier Fälle von lit. c auf Karte und im Bericht', () => {
    const { e, s } = kaution('miete_pacht', 30_000);
    expect(s.moeglich).toBe(true);
    expect(s.vorbehalt).toMatch(VIER_FAELLE);
    expect(s.vorbehalt).toMatch(/^Bei gewöhnlichen Forderungen.*kann Sicherheit verlangt werden.*Keine Sicherheit ist zu leisten/);
    expect(s.vorbehalt).toMatch(UNSICHER);
    expect(s.hinweise).toContain(s.vorbehalt);
    expect(prozesskostenBericht(e, { sicherheit: s }).rechenweg.at(-1)!.zwischenergebnis).toContain(s.vorbehalt!);
  });
  it('Miete über 30 000: Ausschluss nennt die vier Fälle; andere Forderungen ordentlich, dort möglich', () => {
    const { s } = kaution('miete_pacht', 50_000);
    expect(s.ausschluss).toMatch(VIER_FAELLE);
    expect(s.ausschluss).not.toContain('nicht abschliessend geklärt');
    expect(s.ausschluss).toMatch(/Andere Forderungen.*ordentlichen Verfahren.*kann Sicherheit verlangt werden/);
  });
  it('allgemeine Forderung bis 30 000 (Abs. 1): möglich, einziger Vorbehalt Kinderbelange', () => {
    const { s } = kaution('allgemein', 20_000);
    expect(s.moeglich).toBe(true);
    expect(s.vorbehalt).toMatch(/^Bei selbstständigen Klagen über Kinderunterhalt.*abschliessend geklärt ist das nicht\.$/);
  });
  it.each(['allgemein', 'arbeit', 'behindertengleichstellung'] as const)(
    '%s 50 000 fällt nicht unter Abs. 2: ordentliches Verfahren, Sicherheit möglich', (m) => {
      const { s } = kaution(m, 50_000);
      expect(s.moeglich).toBe(true);
      expect(s.vorbehalt).toContain('ordentliche');
    });
  it('Datenschutz bleibt nach lit. d ausgeschlossen, nicht vermögensrechtlich nach lit. a', () => {
    expect(kaution('datenschutz', 50_000).s.ausschluss).toContain('lit. d');
    expect(kaution('miete_pacht', 0, true).s.moeglich).toBe(false);
  });
});

// UI-01 — Soll aus Art. 243, 295 ZPO (Fassung 1.7.2026).
describe('RV-28: Vorgabe der Verfahrensart (Art. 243 ZPO)', () => {
  const vor = (materie: ProzesskostenEingabe['materie'], streitwertCHF: number, x: Partial<ProzesskostenEingabe> = {}) => verfahrensartVorgabe({ materie, streitwertCHF, ...x });
  it.each(['allgemein', 'arbeit', 'behindertengleichstellung', 'miete_pacht', 'datenschutz'] as const)('%s: «bis zu» 30 000 vereinfacht (Abs. 1), darüber ordentlich', (m) => {
    for (const sw of [0, 29_999.95, 30_000]) expect(vor(m, sw).verfahren).toBe('vereinfacht');
    for (const sw of [30_000.05, 30_001, 1_000_000]) expect(vor(m, sw).verfahren).toBe('ordentlich');
    expect(vor(m, 0, { nichtVermoegensrechtlich: true }).verfahren).toBe('ordentlich'); // Abs. 1: nur «vermögensrechtliche»
  });
  it.each([['gleichstellung', 'a'], ['gewaltschutz', 'b'], ['mitwirkung', 'e'], ['zusatzversicherung_kvg', 'f']] as const)('%s: ohne Rücksicht auf den Streitwert vereinfacht (Abs. 2 lit. %s)', (m, lit) => {
    for (const v of [vor(m, 0), vor(m, 30_001), vor(m, 1_000_000), vor(m, 0, { nichtVermoegensrechtlich: true })]) {
      expect(v.verfahren).toBe('vereinfacht');
      expect(v.grund).toContain(`Art. 243 Abs. 2 lit. ${lit} ZPO`);
    }
  });
  it('Miete über 30 000: ordentlich, der Grund nennt die vier Fälle von lit. c; bis 30 000 nicht nötig', () => {
    expect(vor('miete_pacht', 30_001).grund).toMatch(/Hinterlegung.*missbräuchlichen.*Kündigungsschutz.*Erstreckung.*Art\. 243 Abs\. 2 lit\. c ZPO/);
    expect(vor('miete_pacht', 30_000).grund).not.toContain('lit. c');
    // Was zu tun ist, schliesst an den Satz mit den Fällen an, auch im Rechtsmittel.
    for (const x of [vor('miete_pacht', 30_001, { instanz: 'rechtsmittel' }), vor('datenschutz', 30_001), vor('miete_pacht', 0, { nichtVermoegensrechtlich: true })]) {
      expect(verfahrensartHinweis(x, 'ordentlich')).toMatch(/Art\. 243 Abs\. 2 lit\. [cd] ZPO\)\. Dann bitte «Vereinfachtes Verfahren» wählen\./);
      expect(verfahrensartHinweis(x, 'vereinfacht')).not.toContain('bitte');
    }
    for (const x of [vor('miete_pacht', 30_000), vor('allgemein', 50_000)]) expect(verfahrensartHinweis(x, x.verfahren)).not.toContain('Dann bitte');
  });
  it('Miete und Datenschutz über 30 000: «vereinfacht» folgt dem Rat und warnt nicht; andere Abweichungen warnen', () => {
    const miete = vor('miete_pacht', 30_001), dsg = vor('datenschutz', 0, { nichtVermoegensrechtlich: true });
    expect(verfahrensartHinweis(miete, 'vereinfacht')).toBe('Gewählt ist das vereinfachte Verfahren. Es gilt hier nur, wenn der Streit die Hinterlegung von Miet- und Pachtzinsen, den Schutz vor missbräuchlichen Miet- und Pachtzinsen, den Kündigungsschutz oder die Erstreckung des Miet- oder Pachtverhältnisses betrifft (Art. 243 Abs. 2 lit. c ZPO); sonst gilt das ordentliche Verfahren.');
    expect(verfahrensartHinweis(dsg, 'vereinfacht', true)).toBe('Für den Instanzenzug gewählt ist das vereinfachte Verfahren. Es gilt hier nur, wenn es um die Durchsetzung des Auskunftsrechts nach Art. 25 DSG geht (Art. 243 Abs. 2 lit. d ZPO); sonst gilt das ordentliche Verfahren.');
    for (const x of [miete, dsg]) expect(verfahrensartWarnt(x, 'vereinfacht')).toBe(false);
    for (const [x, v] of [[miete, 'summarisch'], [dsg, 'summarisch'], [vor('miete_pacht', 30_000), 'ordentlich'], [vor('allgemein', 50_000), 'vereinfacht'], [vor('gleichstellung', 50_000), 'ordentlich']] as const) {
      expect(verfahrensartWarnt(x, v)).toBe(true);
      expect(verfahrensartHinweis(x, v)).toContain('die Vorgabe wäre «');
      expect(verfahrensartWarnt(x, x.verfahren)).toBe(false);
    }
  });
  it('Datenschutz über 30 000: nur das Auskunftsrecht läuft vereinfacht (lit. d); allgemein: Kinderbelange (Art. 295)', () => {
    expect(vor('datenschutz', 30_001).grund).toMatch(/Auskunftsrechts nach Art\. 25 DSG.*lit\. d ZPO/);
    expect(vor('allgemein', 30_001).grund).toContain('Art. 295 ZPO');
  });
  it('Handelsgericht nie vereinfacht (Abs. 3), auch bei Abs. 2 und tiefem Streitwert', () => {
    for (const m of ['allgemein', 'zusatzversicherung_kvg'] as const) expect(vor(m, 10_000, { instanz: 'handelsgericht' })).toMatchObject({ verfahren: 'ordentlich', grund: expect.stringContaining('Art. 243 Abs. 3 ZPO') });
    expect(vor('allgemein', 10_000).grund).toMatch(/einzigen kantonalen Instanz nach Art\. 5 ZPO.*Abs\. 3/);
  });
  it('negativer Streitwert ist ein Eingabefehler', () => expect(() => vor('allgemein', -1)).toThrow(RangeError));
  it('Hinweis: bei Übereinstimmung die Vorgabe, bei Abweichung beide Verfahren; derselbe Satz im Bericht', () => {
    const v = vor('allgemein', 50_000);
    expect(verfahrensartHinweis(v, 'ordentlich')).toMatch(/^Vorgabe nach Streitwert und Materie: Über CHF 30 000/);
    const ab = verfahrensartHinweis(v, 'vereinfacht');
    expect(ab).toMatch(/^Gewählt ist «Vereinfachtes Verfahren.*Vorgabe wäre «Ordentliches Verfahren»/);
    expect(verfahrensartHinweis(v, 'summarisch')).toContain('nur in den Fällen von Art. 248 ZPO');
    const e = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50_000, phase: 'entscheid', materie: 'allgemein', verfahren: 'vereinfacht' });
    expect(prozesskostenBericht(e, { verfahrensart: ab }).warnungen[0]).toBe(ab);
  });
});

describe('RV-28: Sicherheit, wenn «ordentlich» gewählt ist', () => {
  const s = (materie: ProzesskostenEingabe['materie'], streitwertCHF: number, x: Partial<ProzesskostenEingabe> = {}) => {
    const e: ProzesskostenEingabe = { kanton: 'ZH', streitwertCHF, phase: 'entscheid', materie, ...x };
    return berechneSicherheitsleistung(berechneProzesskosten(e).parteientschaedigung, e);
  };
  it.each([['gleichstellung', 'a'], ['gewaltschutz', 'b'], ['mitwirkung', 'e'], ['zusatzversicherung_kvg', 'f'], ['miete_pacht', 'c']] as const)('%s: Vorbehalt Art. 243 Abs. 2 lit. %s', (m, lit) => {
    for (const x of [s(m, 50_000), s(m, 0, { nichtVermoegensrechtlich: true })]) {
      expect(x.moeglich).toBe(true);
      expect(x.vorbehalt).toContain(`Art. 243 Abs. 2 lit. ${lit} ZPO`);
      expect(x.vorbehalt).toMatch(/[Kk]eine Sicherheit (ist )?zu leisten/);
      expect(x.vorbehalt).not.toContain('Bis CHF 30 000');
    }
    expect(s(m, 20_000).vorbehalt).toContain('Bis CHF 30 000 ist das nicht abschliessend geklärt');
  });
  // Art. 295 ZPO: Kinderbelange vereinfacht ohne Rücksicht auf Abs. 1, darum Art. 99 Abs. 3 lit. a ZPO.
  it('allgemein über 30 000 oder ohne Vermögenswert: Ausnahme Kinderbelange, in beiden Verfahren, Karte = Bericht', () => {
    const satz = /Kinderbelange laufen im vereinfachten Verfahren \(Art\. 295 ZPO\); dort ist keine Sicherheit zu leisten \(Art\. 99 Abs\. 3 lit\. a ZPO\)\.$/;
    for (const x of [s('allgemein', 50_000), s('allgemein', 0, { nichtVermoegensrechtlich: true }), s('allgemein', 50_000, { verfahren: 'vereinfacht' })]) {
      expect(x.moeglich).toBe(true);
      expect(x.vorbehalt).toMatch(satz);
      expect(x.hinweise).toContain(x.vorbehalt);
      const e = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50_000, phase: 'entscheid', materie: 'allgemein' });
      expect(prozesskostenBericht(e, { sicherheit: x }).rechenweg.at(-1)!.zwischenergebnis).toContain(x.vorbehalt!);
    }
    expect(s('allgemein', 50_000, { verfahren: 'vereinfacht' }).vorbehalt).toMatch(/^Über CHF 30 000 kann Sicherheit verlangt werden/);
    for (const verfahren of ['ordentlich', 'vereinfacht'] as const) expect(s('arbeit', 50_000, { verfahren }).vorbehalt ?? '').not.toContain('Art. 295');
  });
  // Art. 295 ohne Streitwertbezug, Art. 99 Abs. 3 lit. a nimmt nur Art. 243 Abs. 1 aus: bis 30 000 ungeklärt, Status bleibt «möglich».
  it('allgemein bis 30 000: Vorbehalt Kinderbelange als offen, in beiden Verfahren, Karte = Bericht', () => {
    for (const verfahren of ['ordentlich', 'vereinfacht'] as const) for (const instanz of ['erstinstanz', 'rechtsmittel'] as const) for (const sw of [1, 30_000]) {
      const x = s('allgemein', sw, { verfahren, instanz });
      expect(x.moeglich).toBe(true);
      expect(x.spanne).not.toBeNull();
      expect(x.vorbehalt).toMatch(/\(Art\. 295 ZPO\) dürfte auch bis CHF 30 000 keine Sicherheit zu leisten sein \(Art\. 99 Abs\. 3 lit\. a ZPO\); abschliessend geklärt ist das nicht\.$/);
      expect(x.hinweise).toContain(x.vorbehalt);
      const e = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: sw, phase: 'entscheid', materie: 'allgemein', verfahren, instanz });
      expect(prozesskostenBericht(e, { sicherheit: x }).rechenweg.at(-1)!.zwischenergebnis).toContain(x.vorbehalt!);
      expect(s('allgemein', 30_001, { verfahren, instanz }).vorbehalt).not.toContain('dürfte');
      expect(s('arbeit', sw, { verfahren, instanz }).vorbehalt).toBeUndefined();
    }
  });
  it('Handelsgericht: kein Vorbehalt, rechnet immer ordentlich', () => {
    expect(s('allgemein', 20_000, { instanz: 'handelsgericht' }).vorbehalt).toBeUndefined();
    expect(s('allgemein', 50_000, { instanz: 'handelsgericht', verfahren: 'vereinfacht' })).toMatchObject({ moeglich: true, vorbehalt: undefined });
  });
});

// Soll aus Art. 62 Abs. 2 und 3 BGG (Fassung 1.4.2026).
describe('RV-149: Sicherheit vor Bundesgericht (Art. 62 Abs. 2 BGG)', () => {
  it.each(['allgemein', 'datenschutz', 'gleichstellung'] as const)('%s: möglich, Gründe des BGG statt Art. 99 ZPO, auch im Bericht', (materie) => {
    const eingabe: ProzesskostenEingabe = { kanton: 'ZH', streitwertCHF: 50_000, phase: 'entscheid', materie, instanz: 'bundesgericht' };
    const e = berechneProzesskosten(eingabe);
    for (const verfahren of ['ordentlich', 'vereinfacht', 'summarisch'] as const) {
      const s = berechneSicherheitsleistung(e.parteientschaedigung, { ...eingabe, verfahren });
      expect(s.moeglich).toBe(true);
      expect(s.spanne).not.toBeNull();
      expect(s.norm).toBe('Art. 62 Abs. 2 BGG');
      const text = [...s.hinweise, s.voraussetzung].join(' ');
      expect(text).toMatch(/keinen festen Wohnsitz hat oder nachweislich zahlungsunfähig ist/);
      expect(text).not.toContain('ZPO');
      const schritt = prozesskostenBericht(e, { sicherheit: s }).rechenweg.at(-1)!;
      expect(schritt.zwischenergebnis).not.toContain('Art. 99');
      expect(schritt.normen).toEqual(['Art. 62 Abs. 2 BGG', 'Art. 14 SR 0.274.133', 'Art. 17 SR 0.274.12'].map((artikel) => expect.objectContaining({ artikel })));
    }
  });
});

describe('RV-28: Vorschuss-Hinweis je Verfahren (Art. 98 ZPO)', () => {
  const satz = (x: Partial<ProzesskostenEingabe>) =>
    berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50_000, phase: 'entscheid', materie: 'allgemein', ...x }).hinweise.filter((h) => h.includes('ostenvorschuss'));
  it.each([
    ['Schlichtung', 'lit. b', { phase: 'schlichtung' }],
    ['summarisch', 'lit. c', { verfahren: 'summarisch' }],
    ['Rechtsmittel', 'lit. d', { instanz: 'rechtsmittel' }],
  ] as const)('%s: gesamte Gerichtskosten (Abs. 2 %s), nicht «in der Regel bis zur Hälfte»', (_n, lit, x) => {
    const s = satz(x);
    expect(s).toHaveLength(1);
    expect(s[0]).toContain('gesamten mutmasslichen Gerichtskosten');
    expect(s[0]).toContain(`Art. 98 Abs. 2 ${lit} ZPO`);
    expect(s[0]).not.toContain('in der Regel');
  });
  it('summarisch: Ausnahmen (vorsorgliche Massnahmen, Art. 271, 276, 302, 305) genannt', () => {
    expect(satz({ verfahren: 'summarisch' })[0]).toMatch(/vorsorglichen Massnahmen.*271, 276, 302 und 305 ZPO höchstens bis zur Hälfte/);
  });
  it('ordentlich und vereinfacht erster Instanz: Hälfte', () => {
    for (const verfahren of ['ordentlich', 'vereinfacht'] as const) expect(satz({ verfahren })[0]).toMatch(/höchstens bis zur Hälfte.*Art\. 98 Abs\. 1 ZPO/);
  });
  it('Handelsgericht: Hälfte, voll nur nach Art. 6 Abs. 4 lit. c (Abs. 2 lit. a)', () => {
    expect(satz({ instanz: 'handelsgericht' })[0]).toMatch(/Hälfte.*Art\. 6 Abs\. 4 lit\. c ZPO.*Kanton.*mindestens CHF 100 000.*Ausland.*Art\. 98 Abs\. 2 lit\. a ZPO/);
  });
  it('kostenlos: kein Vorschuss', () => {
    expect(satz({ materie: 'arbeit', streitwertCHF: 25_000 })[0]).toMatch(/Kein Kostenvorschuss.*Art\. 114 ZPO; Vorbehalt Art\. 115 ZPO/);
    expect(satz({ materie: 'arbeit', streitwertCHF: 25_000, phase: 'schlichtung' })[0]).toContain('Art. 113 Abs. 2 ZPO');
  });
  it('Vorschuss-Karte nennt Abs. 2 lit. a, wo die Hälfte gilt', () => {
    const e = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 200_000, phase: 'entscheid', materie: 'allgemein' });
    expect(berechneKostenvorschuss(e.gerichtskosten, 'entscheid', 'erstinstanz', 'ordentlich').hinweis).toMatch(/Art\. 6 Abs\. 4 lit\. c oder Art\. 8 ZPO \(Art\. 98 Abs\. 2 lit\. a ZPO\)/);
  });
});

describe('RV-28: Bundestarif und BehiG', () => {
  const h = (x: Partial<ProzesskostenEingabe>) =>
    berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 50_000, phase: 'entscheid', materie: 'allgemein', ...x }).hinweise.join(' ');
  it('Summarsachen: Vorbehalt des Bundestarifs (Art. 96 Abs. 1 ZPO); Rechtsmittel nach Art. 61 GebV SchKG', () => {
    expect(h({ verfahren: 'summarisch' })).toContain('Art. 48 GebV SchKG');
    expect(h({ verfahren: 'summarisch', instanz: 'rechtsmittel' })).toContain('Art. 61 GebV SchKG');
    expect(h({})).not.toContain('GebV SchKG');
  });
  it('Bundesgericht: reduzierter Ansatz BehiG nur für Art. 7 und 8 (Art. 65 Abs. 4 lit. d BGG)', () => {
    expect(h({ instanz: 'bundesgericht', materie: 'behindertengleichstellung' })).toMatch(/nur für Streitigkeiten nach Art\. 7 und 8 BehiG.*anderer Fall von Abs\. 4/);
    expect(h({ instanz: 'bundesgericht', materie: 'gleichstellung' })).not.toContain('BehiG');
  });
});

describe('Nicht vermögensrechtliche Streitigkeiten (eigener Tarif, kein Streitwert)', () => {
  it('ZH: eigener n.-verm.-Gerichtskostenrahmen (§ 5, 300–13 000), streitwertunabhängig', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 0, phase: 'entscheid', materie: 'allgemein', nichtVermoegensrechtlich: true });
    const e = r.gerichtskosten.ergebnis;
    expect(e?.deterministisch).toBe(false);
    if (e && !e.deterministisch) { expect(e.vonChf).toBe(300); expect(e.bisChf).toBe(13000); }
    expect(r.gerichtskosten.quelle.artikel).toBe('§ 5');
    // Streitwert irrelevant: gleicher Rahmen bei beliebigem Streitwert-Argument
    const r2 = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 999999, phase: 'entscheid', materie: 'allgemein', nichtVermoegensrechtlich: true });
    expect(r2.gerichtskosten.ergebnis).toEqual(e);
    expect(r.hinweise.some((h) => h.includes('Nicht vermögensrechtlich'))).toBe(true);
  });
  it('Parteientschädigung im Zeitsystem (z. B. SO) → nicht beziffert (formel_extern)', () => {
    const r = berechneProzesskosten({ kanton: 'SO', streitwertCHF: 0, phase: 'entscheid', materie: 'allgemein', nichtVermoegensrechtlich: true });
    expect(r.parteientschaedigung.ergebnis?.deterministisch).toBe(false);
    expect(postenText(r.parteientschaedigung)).toMatch(/Aufwand/);
  });
  it('Bundesgericht n. verm.: GK Art. 65 III lit. a (200–5000) UND PE Reglement Art. 6 (600–18000)', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 0, phase: 'entscheid', materie: 'allgemein', instanz: 'bundesgericht', nichtVermoegensrechtlich: true });
    const gk = r.gerichtskosten.ergebnis;
    if (gk && !gk.deterministisch) { expect(gk.vonChf).toBe(200); expect(gk.bisChf).toBe(5000); }
    expect(r.gerichtskosten.quelle.artikel).toContain('Art. 65 Abs. 3 lit. a');
    const pe = r.parteientschaedigung.ergebnis;
    if (pe && !pe.deterministisch) { expect(pe.vonChf).toBe(600); expect(pe.bisChf).toBe(18000); }
    expect(r.parteientschaedigung.quelle.artikel).toContain('Reglement Art. 6');
    // inkl. MwSt → kein Aufschlag
    expect(berechneMwstParteientschaedigung(r.parteientschaedigung).betrag).toBeNull();
  });
  it('Arbeit n. verm.: NICHT automatisch kostenlos (Befreiung ist streitwertbedingt)', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 0, phase: 'entscheid', materie: 'arbeit', nichtVermoegensrechtlich: true });
    expect(r.gerichtskosten.kostenlos).toBe(false);
    expect(r.hinweise.some((h) => h.includes('Art. 113 II lit. d'))).toBe(true);
  });
  it('Gewaltschutz bleibt kostenlos (materie-basiert, streitwertunabhängig)', () => {
    const r = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 0, phase: 'entscheid', materie: 'gewaltschutz', nichtVermoegensrechtlich: true });
    expect(r.gerichtskosten.kostenlos).toBe(true);
  });
  it('alle 26 Kantone liefern einen anzeigbaren n.-verm.-Posten ohne Crash', () => {
    for (const k of KANTONE) {
      for (const phase of ['schlichtung', 'entscheid'] as const) {
        const r = berechneProzesskosten({ kanton: k, streitwertCHF: 0, phase, materie: 'allgemein', nichtVermoegensrechtlich: true });
        expect(postenText(r.gerichtskosten).length, `${k}/${phase}`).toBeGreaterThan(0);
        expect(postenText(r.parteientschaedigung).length).toBeGreaterThan(0);
      }
    }
  });
});

describe('Erschöpfender Konstellations-Sweep (I6/I7/I8 — wirft nie, Invarianten halten)', () => {
  const SW = [0, 1000, 5000, 30000, 50000, 100000, 500000, 2_000_000];
  const PHASEN = ['schlichtung', 'entscheid'] as const;
  const MATERIEN_T = ['allgemein', 'arbeit', 'miete_pacht', 'gleichstellung', 'gewaltschutz', 'datenschutz'] as const;
  const INSTANZEN_T = ['erstinstanz', 'rechtsmittel', 'handelsgericht', 'bundesgericht'] as const;
  const VERFAHREN_T = ['ordentlich', 'vereinfacht', 'summarisch'] as const;

  it('berechneProzesskosten + I6/I8 werfen über die gesamte Matrix nicht und liefern konsistente Werte', () => {
    let n = 0;
    for (const kanton of KANTONE) for (const sw of SW) for (const phase of PHASEN)
      for (const materie of MATERIEN_T) for (const instanz of INSTANZEN_T) for (const verfahren of VERFAHREN_T)
      for (const nichtVermoegensrechtlich of [false, true]) {
        const e = berechneProzesskosten({ kanton, streitwertCHF: sw, phase, materie, instanz, verfahren, nichtVermoegensrechtlich });
        // Kostenvorschuss: nie negativ, ½-Fall ≤ vollem Betrag der GK-Spanne.
        const v = berechneKostenvorschuss(e.gerichtskosten, e.phase, instanz, verfahren);
        if (v.spanne) {
          expect(v.spanne.vonChf, `${kanton}/${sw}`).toBeGreaterThanOrEqual(0);
          expect(v.spanne.bisChf).toBeGreaterThanOrEqual(v.spanne.vonChf);
        }
        // MwSt: brutto ≥ basis, betrag ≥ 0.
        const m = berechneMwstParteientschaedigung(e.parteientschaedigung);
        if (m.betrag && m.bruttoSpanne) {
          expect(m.betrag.vonChf).toBeGreaterThanOrEqual(0);
          expect(m.bruttoSpanne.bisChf).toBeGreaterThanOrEqual(m.betrag.bisChf);
        }
        // PDF-Bericht: baut immer, Status ok, ≥ 2 Rechenschritte (GK + PE).
        const k = e.gerichtskosten.kostenlos ? null : berechneKostenrisiko(e.gerichtskosten, e.parteientschaedigung, 0.5);
        const bericht = prozesskostenBericht(e, { vorschuss: v, mwst: m, kostenrisiko: k });
        expect(bericht.status).toBe('ok');
        expect(bericht.rechenweg.length).toBeGreaterThanOrEqual(2);
        expect(bericht.normverweise.length).toBeGreaterThan(0);
        n++;
      }
    expect(n).toBeGreaterThan(5000); // Matrix tatsächlich durchlaufen
  });

  it('Vorschuss-Faktor: ½ ausser Schlichtung/summarisch/Rechtsmittel/BGer', () => {
    const e = berechneProzesskosten({ kanton: 'ZH', streitwertCHF: 80000, phase: 'entscheid', materie: 'allgemein' });
    expect(berechneKostenvorschuss(e.gerichtskosten, 'entscheid', 'erstinstanz', 'ordentlich').faktor).toBe(0.5);
    expect(berechneKostenvorschuss(e.gerichtskosten, 'entscheid', 'erstinstanz', 'vereinfacht').faktor).toBe(0.5);
    expect(berechneKostenvorschuss(e.gerichtskosten, 'entscheid', 'erstinstanz', 'summarisch').faktor).toBe(1);
    expect(berechneKostenvorschuss(e.gerichtskosten, 'entscheid', 'rechtsmittel', 'ordentlich').faktor).toBe(1);
  });

  it('Instanzenzug über alle Kantone: Summe = Summe der Stufenposten, wirft nie', () => {
    for (const kanton of KANTONE) {
      const z = berechneInstanzenzug(kanton, 75000, 'allgemein', 'ordentlich',
        { schlichtung: false, erstinstanz: true, rechtsmittel: true, bundesgericht: true });
      // Gesamt = gesamtGk + gesamtPe (wo beziffert)
      if (z.gesamtGk && z.gesamtPe && z.gesamt) {
        expect(z.gesamt.vonChf).toBe(z.gesamtGk.vonChf + z.gesamtPe.vonChf);
        expect(z.gesamt.bisChf).toBe(z.gesamtGk.bisChf + z.gesamtPe.bisChf);
      }
      // Bei aufwandbasierter PE (z. B. GR) muss unbeziffert greifen
      expect(typeof z.unbeziffert).toBe('boolean');
    }
  });
});

describe('Datenschicht-Integrität & interkantonaler Vergleich', () => {
  it('alle 26 Kantone haben Gerichtskosten- und Parteientschädigungs-Tarif mit Quelle', () => {
    for (const k of KANTONE) {
      for (const t of [GERICHTSKOSTEN[k], PARTEIENTSCHAEDIGUNG[k]]) {
        expect(t, k).toBeDefined();
        expect(t.quelleUrl.startsWith('https://'), `${k} quelleUrl`).toBe(true);
        expect(t.erlassNr.length, `${k} erlassNr`).toBeGreaterThan(0);
        expect(t.verifiziert).not.toBe('geprüft' as never);
      }
    }
  });
  it('vergleichAlleKantone liefert genau 26 Ergebnisse, je berechenbar', () => {
    const v = vergleichAlleKantone(100000, 'entscheid', 'allgemein');
    expect(v).toHaveLength(26);
    for (const r of v) {
      // jedes Ergebnis ist anzeigbar (Betrag, Spanne, nach Aufwand)
      expect(postenText(r.gerichtskosten).length).toBeGreaterThan(0);
      expect(postenText(r.parteientschaedigung).length).toBeGreaterThan(0);
    }
  });
  it('kein Tarif wirft über eine breite Streitwert-Matrix', () => {
    for (const sw of [0, 1000, 5000, 30000, 100000, 500000, 2_000_000, 50_000_000]) {
      expect(() => vergleichAlleKantone(sw, 'entscheid', 'allgemein')).not.toThrow();
    }
  });
});

// ─── RV-21 · Staffeln ZG, SH, TI, NE (Gerichtskosten) und TG (Parteientschädigung) ───
// Erwartungswerte von Hand aus dem amtlichen Wortlaut gerechnet (Abruf 24.12.2026),
// je Bandgrenze ± 1 Franken. Zeile: [Streitwert, von, bis].
describe('RV-21 Tarifstaffeln an den Bandgrenzen ± 1', () => {
  type Zeile = [number, number, number];
  const rahmen = (p: PostenErgebnis): [number | undefined, number | undefined] => {
    const e = p.ergebnis;
    if (p.kostenlos || !e || e.deterministisch) throw new Error('kein Rahmen');
    return [e.vonChf, e.bisChf];
  };
  const entscheid = (kanton: 'ZG' | 'SH' | 'TI' | 'NE' | 'TG', streitwertCHF: number) =>
    berechneProzesskosten({ kanton, streitwertCHF, phase: 'entscheid', materie: 'allgemein' });

  // KoV OG ZG (BGS 161.7) § 11 Abs. 1, Fassung 1.7.2026: Frankenrahmen, «jedoch höchstens % des Streitwerts»
  const ZG: Zeile[] = [
    [999, 100, 200], [1000, 100, 200],                       // bis 1000: kein Prozentsatz
    [1001, 220, 220], [1500, 220, 330], [2999, 220, 540], [3000, 220, 540],          // 22 %
    [3001, 540, 540], [4000, 540, 720], [5000, 540, 800],                            // 18 %
    [5001, 800, 800], [8000, 800, 1280], [9999, 800, 1400], [10000, 800, 1400],      // 16 %
    [10001, 1400, 1400], [15000, 1400, 2100], [20000, 1400, 2400],                   // 14 %
    [20001, 2400, 2400], [30000, 2400, 3600], [49999, 2400, 4000], [50000, 2400, 4000], // 12 %
    [50001, 4000, 4000], [60000, 4000, 4800], [100000, 4000, 6000],                  // 8 %
    [100001, 6000, 6000], [120000, 6000, 7200], [200000, 6000, 10000],               // 6 %
    [200001, 10000, 10000], [300000, 10000, 15000], [500000, 10000, 17500],          // 5 %
    [500001, 17500, 17500], [600000, 17500, 21000], [1000000, 17500, 25000],         // 3,5 %
    [1000001, 25000, 25000], [2000000, 25000, 50000], [5000000, 25000, 60000],       // 2,5 %
    [5000001, 60000, 60000], [10000000, 60000, 120000],                              // 1,2 %
  ];
  // JG SH (SHR 173.200) Art. 83 Abs. 1 lit. a–f, Fassung 1.5.2026: lit. f «Fr. 10'000.00 bis 5% des Streitwerts»
  const SH: Zeile[] = [
    [1999, 100, 1000], [2000, 100, 1000], [2001, 200, 10000], [30000, 200, 10000], [30001, 500, 25000],
    [100000, 500, 25000], [100001, 1000, 50000], [500000, 1000, 50000], [500001, 2000, 100000],
    [1999999, 2000, 100000], [2000000, 2000, 100000], [2000001, 10000, 100000], [2000100, 10000, 100005], [5000000, 10000, 250000],
  ];
  // LTG TI (RL 178.200) Art. 7 cpv. 1: «oltre 10'000'000: 75'000 a 1% del valore»
  const TI: Zeile[] = [
    [30000, 500, 4000], [30001, 2500, 5000], [50000, 2500, 5000], [50001, 3000, 8000], [100000, 3000, 8000],
    [100001, 5000, 12000], [200000, 5000, 12000], [200001, 8000, 20000], [500000, 8000, 20000], [500001, 15000, 40000],
    [1000000, 15000, 40000], [1000001, 25000, 60000], [2000000, 25000, 60000], [2000001, 35000, 80000],
    [5000000, 35000, 80000], [5000001, 55000, 100000], [9999999, 55000, 100000], [10000000, 55000, 100000],
    [10000001, 75000, 100000], [10000100, 75000, 100001], [20000000, 75000, 200000],
  ];
  it.each([['ZG', ZG], ['SH', SH], ['TI', TI]] as const)('Gerichtskosten %s: Rahmen nach Norm', (kanton, zeilen) => {
    for (const [sw, von, bis] of zeilen) expect(rahmen(entscheid(kanton, sw).gerichtskosten), `${kanton} ${sw}`).toEqual([von, bis]);
  });

  it('NE: Entscheidgebühr auf den nächsttieferen Zehner abgerundet (Art. 12 al. 1 LTFrais, RSN 164.1)', () => {
    const NE: [number, number][] = [
      [2000, 500], [2001, 900], [5000, 900], [5001, 1000], [8000, 1000], [8001, 1200], [10000, 1200],
      [10001, 1300],     // 13 % = 1300.13
      [12000, 1560],     // 13 % = 1560 (bereits Zehner)
      [12345, 1600],     // 13 % = 1604.85
      [29999, 3890],     // 13 % = 3899.87 → ab, nicht nächster Zehner
      [30000, 3900],
      [30001, 4000],     // 4000 + 0.03
      [30333, 4000],     // 4000 + 9.99
      [30334, 4010],     // 4000 + 10.02
      [100000, 6100],    // 4000 + 2100
      [100001, 6500], [250000, 11000], [999999, 33490], // 6500 + 26 999.97 = 33 499.97
      [1000000, 33500],  // 6500 + 27 000
      [1000001, 40000],  // 4 % = 40 000.04
      [7499999, 299990], // 4 % = 299 999.96
      [7500000, 300000], [7500001, 300000], [20000000, 300000], // Höchstbetrag 300 000
    ];
    for (const [sw, soll] of NE) expect(betrag(entscheid('NE', sw).gerichtskosten), `NE ${sw}`).toBe(soll);
  });

  it('NE: auch bei Rappen-Streitwerten ab-, nie aufgerundet (Art. 12 al. 1 LTFrais «arrondi à la dizaine inférieure»)', () => {
    // Rohbetrag knapp unter dem Zehner: eine Zwischenrundung auf Rappen ergäbe den oberen Zehner.
    const NE: [number, number][] = [
      [10692.28, 1380],     // 13 % = 1389.9964
      [13769.2, 1780],      // 13 % = 1789.996
      [29999.99, 3890],     // 13 % = 3899.9987
      [30333.32, 4000],     // 4000 + 9.9996
      [42666.6, 4370],      // 4000 + 379.998
      [99999.99, 6090],     // 4000 + 2099.9997
      [100333.33, 6500],    // 6500 + 9.9999
      [1000249.9, 40000],   // 4 % = 40 009.996
      [7499999.99, 299990], // 4 % = 299 999.9996
      // Gegenprobe: genau auf oder knapp über dem Zehner
      [10692.31, 1390],     // 13 % = 1390.0003
      [42666.67, 4380],     // 4000 + 380.0001
    ];
    for (const [sw, soll] of NE) expect(betrag(entscheid('NE', sw).gerichtskosten), `NE ${sw}`).toBe(soll);
  });

  it('NE: Rechenweg im Bericht ist nachrechenbar: Zwischenwerte ungerundet, bei Rappen und ganzen Franken (H7, A2)', () => {
    const weg = (sw: number) => prozesskostenBericht(entscheid('NE', sw)).rechenweg[0].zwischenergebnis.replace(/’/g, "'");
    expect(weg(42666.6)).toBe("CHF 4'370 (Sockel CHF 4'000; 3 % auf CHF 12'666.60 (Überschuss über CHF 30'000) = CHF 379.998; Ergebnis auf CHF 10 abgerundet: 4'370.)");
    expect(weg(7499999.99)).toContain("4 % auf CHF 7'499'999.99 = CHF 299'999.9996; Ergebnis auf CHF 10 abgerundet: 299'990.");
    expect(weg(42666)).toBe("CHF 4'370 (Sockel CHF 4'000; 3 % auf CHF 12'666 (Überschuss über CHF 30'000) = CHF 379.98; Ergebnis auf CHF 10 abgerundet: 4'370.)");
    expect(weg(29999)).toBe("CHF 3'890 (13 % auf CHF 29'999 = CHF 3'899.87; Ergebnis auf CHF 10 abgerundet: 3'890.)");
    expect(weg(12000)).toBe("CHF 1'560 (13 % auf CHF 12'000 = CHF 1'560; Ergebnis auf CHF 10 abgerundet: 1'560.)");
  });

  it('TG: Parteientschädigung mit Richtpunkt nach Streitwert, über 2 Mio bis 3 % (§ 5 Abs. 1/2, RB 176.31, Fassung 1.1.2025)', () => {
    // [Streitwert, von, bis, Richtpunkt] — Richtpunkt = von + (SW − unten)/(oben − unten) × (bis − von)
    const TG: [number, number, number, number | undefined][] = [
      [0, 200, 1000, 200], [1000, 200, 1000, 600], [2000, 200, 1000, 1000],
      [2001, 1000, 2000, 1000.33], [5000, 1000, 2000, 2000],
      [5001, 2000, 3000, 2000.2], [10000, 2000, 3000, 3000],
      [10001, 3000, 5000, 3000.1], [20000, 3000, 5000, 4000], [30000, 3000, 5000, 5000],
      [30001, 5000, 10000, 5000.07], [50000, 5000, 10000, 6428.57], [100000, 5000, 10000, 10000],
      [100001, 10000, 30000, 10000.05], [250000, 10000, 30000, 17500], [500000, 10000, 30000, 30000],
      [500001, 30000, 60000, 30000.02], [1000000, 30000, 60000, 40000], [1999999, 30000, 60000, 59999.98], [2000000, 30000, 60000, 60000],
      [2000001, 60000, 60000, undefined], [2000100, 60000, 60003, undefined], [4000000, 60000, 120000, undefined],
    ];
    for (const [sw, von, bis, richt] of TG) {
      const e = entscheid('TG', sw).parteientschaedigung.ergebnis;
      if (!e || e.deterministisch) throw new Error('kein Rahmen');
      expect([e.vonChf, e.bisChf, e.richtpunktChf], `TG ${sw}`).toEqual([von, bis, richt]);
    }
  });

  it('Hinweistexte nennen die Obergrenze statt «oberer Rahmen nach Tarif»', () => {
    for (const t of [GERICHTSKOSTEN.SH, GERICHTSKOSTEN.TI, PARTEIENTSCHAEDIGUNG.TG]) expect(t.hinweis, t.kanton).not.toContain('oberer Rahmen nach Tarif');
    expect(GERICHTSKOSTEN.SH.hinweis).toContain('5 % des Streitwerts');
    expect(GERICHTSKOSTEN.TI.hinweis).toContain('1 % des Streitwerts');
    expect(PARTEIENTSCHAEDIGUNG.TG.hinweis).toContain('3 % des Streitwerts');
  });

  it('TG: Hinweis nennt den Vorbehalt zur Schlichtung (§ 5 Abs. 4 i.V.m. § 7 Abs. 1 Ziff. 1 AnwT, H8)', () => {
    expect(PARTEIENTSCHAEDIGUNG.TG.hinweis).toContain('Schlichtung im Grundhonorar inbegriffen (§ 5 Abs. 4), vorbehältlich Zuschlag für die Teilnahme an der Schlichtungsverhandlung (§ 7 Abs. 1 Ziff. 1).');
  });
});

// ─── RV-22 Teil a · eigene Tarife je Verfahrensart und Rechtsmittel (LU, UR, OW) ───
// Soll-Werte von Hand aus dem amtlichen Wortlaut (Abruf 24.12.2026), je Bandgrenze ± 1.
// Zeile: [Streitwert oder 'nv' (ohne Vermögensinteresse), von, bis].
describe('RV-22 eigene Tarife je Verfahrensart: LU, UR, OW', () => {
  type Zeile = [number | 'nv', number, number];
  type Fall = { vf: 'ordentlich' | 'vereinfacht' | 'summarisch'; instanz?: 'rechtsmittel' };
  const rechne = (kanton: 'LU' | 'UR' | 'OW', sw: number | 'nv', f: Fall) => berechneProzesskosten({
    kanton, streitwertCHF: sw === 'nv' ? 0 : sw, nichtVermoegensrechtlich: sw === 'nv',
    phase: 'entscheid', materie: 'allgemein', verfahren: f.vf, instanz: f.instanz,
  });
  const pruefe = (kanton: 'LU' | 'UR' | 'OW', posten: 'gerichtskosten' | 'parteientschaedigung', f: Fall, zeilen: Zeile[]) => {
    for (const [sw, von, bis] of zeilen) {
      const e = rechne(kanton, sw, f)[posten].ergebnis;
      if (!e || e.deterministisch) throw new Error('kein Rahmen');
      expect([e.vonChf, e.bisChf], `${kanton} ${posten} ${f.instanz ?? 'erste Instanz'} ${f.vf} ${sw}`).toEqual([von, bis]);
    }
  };

  // JusKV LU (SRL 265), Fassung 1.1.2026
  it('LU vereinfacht: § 6; Honorar 75–150 % davon (§ 31 Abs. 1)', () => {
    pruefe('LU', 'gerichtskosten', { vf: 'vereinfacht' }, [
      ['nv', 500, 5000], [30000, 500, 3000], [30001, 1000, 3500], [50000, 1000, 3500], [50001, 2000, 5000], [100000, 2000, 5000],
      [100001, 2500, 8000], [200000, 2500, 8000], [200001, 3000, 10000], [300000, 3000, 10000], [20000000, 3000, 10000],
    ]);
    pruefe('LU', 'parteientschaedigung', { vf: 'vereinfacht' }, [
      ['nv', 375, 7500], [30000, 375, 4500], [30001, 750, 5250], [50001, 1500, 7500], [100001, 1875, 12000], [300000, 2250, 15000],
    ]);
  });
  it('LU summarisch: § 7; Honorar 75–150 % davon', () => {
    pruefe('LU', 'gerichtskosten', { vf: 'summarisch' }, [['nv', 300, 4000], [100000, 300, 5000], [100001, 2000, 10000], [300000, 2000, 10000]]);
    pruefe('LU', 'parteientschaedigung', { vf: 'summarisch' }, [['nv', 225, 6000], [100000, 225, 7500], [100001, 1500, 15000], [300000, 1500, 15000]]);
  });
  it('LU Rechtsmittel: Rahmen der Vorinstanz (§§ 9/10); Honorar 50–120 % davon (§ 31 Abs. 2)', () => {
    const o: Fall = { vf: 'ordentlich', instanz: 'rechtsmittel' };
    pruefe('LU', 'gerichtskosten', o, [['nv', 1000, 12000], [300000, 7500, 25000], [20000000, 200000, 500000]]);
    // über 10 Mio: 0,5 × 1 % bis 1,2 × 2,5 % = 0,5–3 %
    pruefe('LU', 'parteientschaedigung', o, [['nv', 500, 14400], [50000, 750, 6000], [50001, 1250, 9600], [300000, 3750, 30000], [20000000, 100000, 600000]]);
    pruefe('LU', 'gerichtskosten', { vf: 'vereinfacht', instanz: 'rechtsmittel' }, [['nv', 500, 5000], [30000, 500, 3000], [300000, 3000, 10000]]);
    pruefe('LU', 'parteientschaedigung', { vf: 'vereinfacht', instanz: 'rechtsmittel' }, [['nv', 250, 6000], [30000, 250, 3600], [300000, 1500, 12000]]);
    pruefe('LU', 'gerichtskosten', { vf: 'summarisch', instanz: 'rechtsmittel' }, [[100000, 300, 5000], [100001, 2000, 10000]]);
    pruefe('LU', 'parteientschaedigung', { vf: 'summarisch', instanz: 'rechtsmittel' }, [[100000, 150, 6000], [100001, 1000, 12000]]);
  });

  // GGebR UR (RB 2.3232), Fassung 1.10.2023
  it('UR vereinfacht: Art. 6; Honorar unverändert Art. 28 Abs. 1/2', () => {
    pruefe('UR', 'gerichtskosten', { vf: 'vereinfacht' }, [
      ['nv', 200, 5000], [9999, 300, 2500], [9999.99, 300, 2500],
      [10000, 300, 5000], // lit. a «weniger als», lit. b «über»: Lücke, Rahmen beider Stufen
      [10001, 1000, 5000], [20000, 1000, 5000], [30000, 1000, 5000], [30001, 3000, 10000], [50000, 3000, 10000], [2000000, 3000, 10000],
    ]);
    pruefe('UR', 'parteientschaedigung', { vf: 'vereinfacht' }, [['nv', 500, 15000], [20000, 1000, 6000], [20001, 3000, 10000]]);
  });
  it('UR summarisch: Art. 7 (200–20 000); Honorar höchstens 50 % des Maximalansatzes, ohne Untergrenze (Art. 28 Abs. 4)', () => {
    pruefe('UR', 'gerichtskosten', { vf: 'summarisch' }, [['nv', 200, 20000], [0, 200, 20000], [2000000, 200, 20000]]);
    pruefe('UR', 'parteientschaedigung', { vf: 'summarisch' }, [
      ['nv', 0, 7500], [5000, 0, 1250], [5001, 0, 3000], [20000, 0, 3000], [20001, 0, 5000], [50001, 0, 7500], [100001, 0, 15000], [500000, 0, 15000],
      [2000000, 0, 40000], // 50 % von 4 %
    ]);
    const r = rechne('UR', 2000000, { vf: 'summarisch' });
    expect(r.parteientschaedigung.quelle.hinweis).toContain('keine Untergrenze im Tarif');
    expect(berechneKostenrisiko(r.gerichtskosten, r.parteientschaedigung, 0).nettoBelastung).toEqual({ vonChf: 200, bisChf: 100000 }); // 20'000 + 2 × 40'000
  });
  it('UR Rechtsmittel: Rahmen der Vorinstanz (Art. 9); Honorar bis zu 60 % der Ansätze (Art. 29 Abs. 1)', () => {
    pruefe('UR', 'gerichtskosten', { vf: 'ordentlich', instanz: 'rechtsmittel' }, [['nv', 200, 10000], [30001, 2000, 12000], [300000, 4000, 30000], [2000000, 20000, 80000]]);
    pruefe('UR', 'parteientschaedigung', { vf: 'ordentlich', instanz: 'rechtsmittel' }, [['nv', 0, 9000], [300000, 0, 18000], [2000000, 0, 48000]]); // 60 % von 4 %
    pruefe('UR', 'gerichtskosten', { vf: 'vereinfacht', instanz: 'rechtsmittel' }, [['nv', 200, 5000], [50000, 3000, 10000]]);
    pruefe('UR', 'gerichtskosten', { vf: 'summarisch', instanz: 'rechtsmittel' }, [['nv', 200, 20000], [50000, 200, 20000]]);
    pruefe('UR', 'parteientschaedigung', { vf: 'summarisch', instanz: 'rechtsmittel' }, [['nv', 0, 4500], [50000, 0, 3000]]); // 60 % von 50 %
  });

  // GebOR OW (GDB 134.15), Fassung 1.3.2015; Zuständigkeit GOG (GDB 134.1) Art. 34 Abs. 1 lit. a/b
  it('OW vereinfacht und summarisch: Präsidiumstarif Art. 9', () => {
    const zeilen: Zeile[] = [
      ['nv', 100, 5000], [30000, 100, 3000], [30001, 200, 3500], [50000, 200, 3500], [50001, 300, 4000], [99999, 300, 4000],
      [100000, 300, 7500], // lit. c «bis 100 000» und lit. d «100 000 bis 300 000»: Rahmen beider Stufen
      [100001, 500, 7500], [300000, 500, 7500], [300001, 1000, 7500], [1000000, 1000, 25000], // 2,5 %
    ];
    pruefe('OW', 'gerichtskosten', { vf: 'vereinfacht' }, zeilen);
    pruefe('OW', 'gerichtskosten', { vf: 'summarisch' }, zeilen);
  });
  it('OW Honorar: Art. 35 Abs. 1 Ziff. 6 bis 3,5 %; summarisch Art. 35a (400–5000)', () => {
    const o: Zeile[] = [[500000, 6000, 17500], [500001, 10000, 17500], [1000000, 10000, 35000]];
    pruefe('OW', 'parteientschaedigung', { vf: 'ordentlich' }, o);
    pruefe('OW', 'parteientschaedigung', { vf: 'vereinfacht' }, o);
    pruefe('OW', 'parteientschaedigung', { vf: 'summarisch' }, [['nv', 400, 5000], [1000, 400, 5000], [1000000, 400, 5000]]);
    expect(rechne('OW', 1000000, { vf: 'summarisch' }).parteientschaedigung.quelle.hinweis).toContain('höchstens 15 000');
  });
  // DEKLARIERTE ÄNDERUNG (RV-22 Nachzug, 24.12.2026, §6.3): vorher Beschwerde unter und Berufung ab 10 000 Streitwert.
  // Das war falsch: Art. 308 Abs. 2 ZPO misst die vor erster Instanz zuletzt aufrechterhaltenen Rechtsbegehren, und
  // Art. 309 ZPO schliesst die Berufung u. a. bei Rechtsöffnung aus. Darum die Hülle beider Rahmen (Art. 14 Abs. 1).
  it('OW Rechtsmittel: Rahmen von Berufung und Beschwerde zusammen (Art. 14 Abs. 1); Honorar 20–100 %, mindestens 500 (Art. 36)', () => {
    const o: Fall = { vf: 'ordentlich', instanz: 'rechtsmittel' };
    pruefe('OW', 'gerichtskosten', o, [
      ['nv', 200, 10000], [8000, 70, 3000], [9999, 70, 3000], [10000, 70, 3000], [30000, 70, 3000], [30001, 1000, 5000], [50000, 1000, 5000],
      [50001, 1400, 6000], [100000, 1400, 6000], [100001, 1750, 10500], [300000, 1750, 10500], [300001, 1750, 10500], [350000, 1750, 10500],
      [400000, 2100, 12000], [1000000, 2100, 30000], // über 350 000: 3 % (Berufung) vor 2,5 % (Beschwerde)
    ]);
    pruefe('OW', 'parteientschaedigung', o, [['nv', 500, 10000], [30000, 500, 7000], [50001, 600, 11000], [1000000, 2000, 35000]]);
    for (const vf of ['vereinfacht', 'summarisch'] as const) pruefe('OW', 'gerichtskosten', { vf, instanz: 'rechtsmittel' }, [
      ['nv', 70, 5000], [8000, 70, 3000], [30000, 70, 3000], [30001, 140, 4000], [50000, 140, 4000], [50001, 210, 5000], [99999, 210, 5000],
      [100000, 210, 7500], [100001, 350, 7500], [200000, 350, 7500], [300000, 350, 7500], [400000, 700, 10000], [1000000, 700, 25000],
    ]);
    pruefe('OW', 'parteientschaedigung', { vf: 'summarisch', instanz: 'rechtsmittel' }, [['nv', 500, 5000], [1000000, 500, 5000]]);
  });
  it('OW Rechtsmittel: die Spanne enthält Berufungs- und Beschwerderahmen, von Hand aus Art. 9, 12 und 14 GebOR', () => {
    // [Streitwert, Berufung ordentlich, Berufung vereinfacht/summarisch, Beschwerde]
    const soll: [number, [number, number], [number, number], [number, number]][] = [
      [8000, [70, 3000], [70, 3000], [300, 3000]], [50000, [1050, 5000], [140, 3500], [1000, 4000]], [80000, [1400, 6000], [210, 4000], [1500, 5000]],
      [200000, [1750, 10500], [350, 7500], [2000, 7500]], [320000, [1750, 10500], [700, 8000], [2500, 8000]], [1000000, [2100, 30000], [700, 25000], [2500, 25000]],
    ];
    for (const [sw, bo, bp, be] of soll) for (const [vf, b] of [['ordentlich', bo], ['vereinfacht', bp], ['summarisch', bp]] as const) {
      const e = rechne('OW', sw, { vf, instanz: 'rechtsmittel' }).gerichtskosten.ergebnis;
      if (!e || e.deterministisch) throw new Error('kein Rahmen');
      expect([e.vonChf, e.bisChf], `${vf} ${sw}`).toEqual([Math.min(b[0], be[0]), Math.max(b[1], be[1])]);
    }
  });
  it('OW Rechtsmittel: Hinweis nennt beide Rahmen und wann sie gelten (Art. 308, 309, 319 ZPO)', () => {
    const h = rechne('OW', 50000, { vf: 'summarisch', instanz: 'rechtsmittel' }).gerichtskosten.quelle.hinweis!;
    expect(h).toContain('(Ziff. 2): bis 30 000: 70–3000; bis 50 000: 140–3500; unter 100 000: 210–4000; genau 100 000: 210–7500; bis 300 000: 350–7500; darüber: 700 bis 2,5 % des Streitwerts.');
    expect(h).toContain('(Ziff. 1): bis 30 000: 300–3000; bis 50 000: 1000–4000; bis 100 000: 1500–5000; bis 300 000: 2000–7500; darüber: 2500 bis 2,5 % des Streitwerts.');
    expect(h).toContain('zuletzt aufrechterhaltenen Rechtsbegehren vor erster Instanz mindestens 10 000 betrugen (Art. 308 Abs. 2 ZPO); der noch streitige Betrag ist dafür nicht massgebend');
    for (const sw of [50000, 'nv'] as const) for (const vf of ['ordentlich', 'vereinfacht', 'summarisch'] as const) {
      const t = rechne('OW', sw, { vf, instanz: 'rechtsmittel' }).gerichtskosten.quelle.hinweis!;
      expect(t).toMatch(/Nur die Beschwerde steht offen .*Art\. 309 ZPO, namentlich Rechtsöffnung und Arrest\. Gegen prozessleitende Verfügungen ist sie nur in den vom Gesetz bestimmten Fällen zulässig oder wenn ein nicht leicht wiedergutzumachender Nachteil droht \(Art\. 319 lit\. b ZPO\)/);
      expect(t.includes('Art. 308')).toBe(sw !== 'nv'); // Streitwertgrenze nur in vermögensrechtlichen Sachen
      expect(t.includes('Ob für die Gerichtsgebühr der ursprüngliche oder der noch streitige Betrag zählt, sagt Art. 14 nicht')).toBe(sw !== 'nv');
    }
    const nv = rechne('OW', 'nv', { vf: 'ordentlich', instanz: 'rechtsmittel' }).gerichtskosten.quelle.hinweis!;
    expect(nv).toContain('(Ziff. 2): 560–10 000.');
    expect(nv).toContain('(Ziff. 1): 200–5000.');
  });
  it('Vorbehalte: Familienrecht UR (Art. 8, 28 Abs. 3), Ehesachen OW (Art. 35 Abs. 2), bisherige Vertretung UR (Art. 29)', () => {
    for (const f of [{ vf: 'vereinfacht' }, { vf: 'ordentlich', instanz: 'rechtsmittel' }, { vf: 'vereinfacht', instanz: 'rechtsmittel' }, { vf: 'summarisch', instanz: 'rechtsmittel' }] as Fall[]) {
      const r = rechne('UR', 'nv', f);
      expect(r.gerichtskosten.quelle.hinweis!.match(/500–10 000 \(Art\. 8\)/g)).toHaveLength(1);
      if (f.instanz) expect(r.parteientschaedigung.quelle.hinweis).toContain('bis zu 60 % von 1000–10 000 (Art. 28 Abs. 3)');
    }
    for (const sw of [50000, 'nv'] as const) {
      const h = rechne('UR', sw, { vf: 'ordentlich', instanz: 'rechtsmittel' }).parteientschaedigung.quelle.hinweis;
      expect(h).toContain('wenn die bisherige Anwältin oder der bisherige Anwalt das Verfahren führt; nur diesen Fall regelt Art. 29. Keine Untergrenze im Tarif.');
    }
    for (const vf of ['ordentlich', 'vereinfacht'] as const) expect(rechne('OW', 'nv', { vf, instanz: 'rechtsmittel' }).parteientschaedigung.quelle.hinweis).toMatch(/Ehe- und Vaterschaftsprozessen sowie in Prozessen über die Änderung .* 1200–10 000; .* über 50 000 .* höheren Ansätze nach Streitwert \(Art\. 35 Abs\. 2\)/);
  });

  it('Karte und Bericht nennen Norm und eigenen Tarif, nie einen Faktor; Kantone mit Prozent-Tarif weiter mit Faktor', () => {
    for (const kanton of ['LU', 'UR', 'OW'] as const) for (const vf of ['vereinfacht', 'summarisch'] as const) for (const instanz of [undefined, 'rechtsmittel'] as const) for (const sw of [50000, 'nv'] as const) {
      const r = rechne(kanton, sw, { vf, instanz });
      expect(JSON.stringify(prozesskostenBericht(r)), `${kanton} ${vf} ${instanz}`).not.toMatch(/Faktor|Modifikator/);
      expect(r.hinweise.some((h) => h.includes(`eigener Tarif des Kantons ${kanton}`) && h.includes(r.gerichtskosten.quelle.artikel))).toBe(true);
    }
    expect(prozesskostenBericht(rechne('LU', 300000, { vf: 'vereinfacht' })).rechenweg[0].beschreibung).toContain('(SRL Nr. 265), § 6 Abs. 2, Stand 1.1.2026');
    // DEKLARIERTE ÄNDERUNG (RV-22, 25.12.2026, §6.3): Kein Kanton rechnet mehr mit angenommenen Faktoren; Beispiel mit
    // Prozentsatz aus der Norm ist BE (Art. 5 Abs. 3 PKV: 30–60 %).
    const be = berechneProzesskosten({ kanton: 'BE', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein', verfahren: 'summarisch' });
    expect(JSON.stringify(be.parteientschaedigung.ergebnis)).toContain('Faktor 0.3–0.6 (Art. 5 Abs. 3 PKV');
  });

  it('Bericht trägt den Tarifhinweis der Karte wörtlich (LU, UR, OW); Bundesgericht unverändert', () => {
    for (const kanton of ['LU', 'UR', 'OW'] as const) for (const vf of ['ordentlich', 'vereinfacht', 'summarisch'] as const) for (const instanz of [undefined, 'rechtsmittel'] as const) for (const sw of [50000, 'nv'] as const) {
      const r = rechne(kanton, sw, { vf, instanz });
      const { warnungen } = prozesskostenBericht(r);
      for (const [titel, p] of [['Gerichtskosten', r.gerichtskosten], ['Parteientschädigung', r.parteientschaedigung]] as const) {
        expect(warnungen.filter((w) => w === `Tarif ${titel}: ${p.quelle.hinweis}`), `${kanton} ${vf} ${instanz} ${sw} ${titel}`).toHaveLength(p.quelle.hinweis ? 1 : 0);
      }
    }
    // DEKLARIERTE ÄNDERUNG (RV-22, 25.12.2026, §6.3): Seither trägt jeder Kanton Tarifhinweise; ohne bleibt nur das Bundesgericht.
    const andere = [berechneProzesskosten({ kanton: 'OW', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein', instanz: 'bundesgericht' })];
    for (const r of andere) expect(prozesskostenBericht(r).warnungen.some((w) => w.startsWith('Tarif '))).toBe(false);
  });

  it('Unter- und Obergrenzen steigen mit dem Streitwert, erste Instanz und Rechtsmittel (Raster)', () => {
    const raster = [0, 5000, 5001, 9999, 10000, 10001, 20000, 20001, 30000, 30001, 50000, 50001, 99999, 100000, 100001, 200000, 200001, 300000, 300001, 350000, 350001, 500000, 500001, 750000, 1000000, 1000001, 5000000, 5000001, 10000000, 10000001, 20000000];
    for (const kanton of ['LU', 'UR', 'OW'] as const) for (const instanz of [undefined, 'rechtsmittel'] as const) for (const vf of ['ordentlich', 'vereinfacht', 'summarisch'] as const) for (const posten of ['gerichtskosten', 'parteientschaedigung'] as const) {
      // Ausnahme Art. 28 Abs. 1 GGebR UR: lit. e bis 500 000 fest 30 000, lit. f darüber 4 %, also
      // erst ab 750 000 wieder 30 000 (Einzeltest unten). Dort die Obergrenze ohne das Zwischenstück.
      const urLitF = kanton === 'UR' && posten === 'parteientschaedigung';
      const grenze = (seite: 'vonChf' | 'bisChf') => raster.filter((sw) => !(urLitF && seite === 'bisChf' && sw > 500000 && sw < 750000))
        .map((sw) => { const e = rechne(kanton, sw, { vf, instanz })[posten].ergebnis; return e && !e.deterministisch ? e[seite]! : NaN; });
      for (const seite of ['vonChf', 'bisChf'] as const) {
        const w = grenze(seite);
        expect(w.every(Number.isFinite)).toBe(true);
        expect(w, `${kanton} ${instanz} ${vf} ${posten} ${seite}`).toEqual([...w].sort((a, b) => a - b));
      }
    }
  });
  it('UR Honorar knapp über 500 000: Obergrenze fällt nach dem Tarif (Art. 28 Abs. 1 lit. e: 30 000; lit. f: 4 %)', () => {
    pruefe('UR', 'parteientschaedigung', { vf: 'ordentlich' }, [[500000, 5000, 30000], [600000, 9000, 24000], [750000, 11250, 30000]]);
    pruefe('UR', 'parteientschaedigung', { vf: 'summarisch' }, [[500000, 0, 15000], [600000, 0, 12000], [750000, 0, 15000]]);
    pruefe('UR', 'parteientschaedigung', { vf: 'ordentlich', instanz: 'rechtsmittel' }, [[500000, 0, 18000], [600000, 0, 14400], [750000, 0, 18000]]);
  });
  it('ohne Vermögensinteresse wirkt der Streitwert nicht', () => {
    for (const kanton of ['LU', 'UR', 'OW'] as const) for (const instanz of ['erstinstanz', 'rechtsmittel'] as const) for (const verfahren of ['ordentlich', 'vereinfacht', 'summarisch'] as const) {
      const [a, b] = [0, 5000000].map((streitwertCHF) => berechneProzesskosten({ kanton, streitwertCHF, nichtVermoegensrechtlich: true, phase: 'entscheid', materie: 'allgemein', instanz, verfahren }));
      expect([a.gerichtskosten, a.parteientschaedigung], `${kanton} ${instanz} ${verfahren}`).toEqual([b.gerichtskosten, b.parteientschaedigung]);
    }
  });

  // Hinweistexte, am amtlichen Wortlaut gelesen 24.12.2026
  const hinweis = (kanton: 'LU' | 'UR' | 'OW', sw: number | 'nv', f: Fall, posten: 'gerichtskosten' | 'parteientschaedigung' = 'gerichtskosten') => rechne(kanton, sw, f)[posten].quelle.hinweis!;
  it('OW Familienrecht: Berufung nach dem Tarif der Vorinstanz, Präsidiums-Entscheide, Güterrecht (Art. 9, 12 Abs. 2, 14 GebOR; Art. 34 GOG)', () => {
    for (const sw of [50000, 'nv'] as const) {
      const h = hinweis('OW', sw, { vf: 'ordentlich', instanz: 'rechtsmittel' });
      expect(h).toContain('Beschwerde 200–5000 (Ziff. 1 lit. a); Berufung 560–10 000 gegen Entscheide des Kantonsgerichts (70–100 % von Art. 12 Abs. 2) und 70–5000, wenn das Kantonsgerichtspräsidium entschieden hat (70–100 % von Art. 9 Abs. 1 Ziff. 1), namentlich bei Scheidungen mit vollständiger Einigung und bei der Abänderung');
      const erste = hinweis('OW', sw, { vf: 'ordentlich' });
      expect(erste).toContain('800–10 000 vor dem Kantonsgericht (Art. 12 Abs. 2); 100–5000, wenn das Kantonsgerichtspräsidium entscheidet (Art. 9 Abs. 1 Ziff. 1)');
      for (const t of [h, erste]) {
        expect(t).toContain('güterrechtliche Ansprüche über 50 000 strittig, können zum Tarif des Kantonsgerichts die Ansätze nach Streitwert hinzugerechnet werden (Art. 12 Abs. 2)');
        expect(t.includes('der ausgewiesene Rahmen gilt dann nicht')).toBe(sw === 'nv');
      }
    }
    for (const vf of ['vereinfacht', 'summarisch'] as const) {
      expect(hinweis('OW', 50000, { vf, instanz: 'rechtsmittel' })).toContain('Beschwerde 200–5000 (Ziff. 1 lit. a); Berufung 70–5000 (70–100 % von Art. 9 Abs. 1 Ziff. 1).');
      expect(hinweis('OW', 50000, { vf })).toContain('Familienrechtliche Streitigkeiten, unabhängig vom Streitwert: 100–5000 (Art. 9 Abs. 1 Ziff. 1).');
    }
  });
  it('OW Honorar: Art. 35 Abs. 2 (Familienprozesse, Güterrecht); sehr hoher Streitwert auch im Rechtsmittel (Art. 35a)', () => {
    for (const vf of ['ordentlich', 'vereinfacht'] as const) for (const instanz of [undefined, 'rechtsmittel'] as const) for (const sw of [50000, 'nv'] as const) {
      const h = hinweis('OW', sw, { vf, instanz }, 'parteientschaedigung');
      expect(h).toContain('über die Änderung von Scheidungs- und Trennungsurteilen');
      expect(h).toContain('güterrechtliche Ansprüche über 50 000 geltend gemacht, gelten die höheren Ansätze nach Streitwert (Art. 35 Abs. 2)');
      expect(h.includes('dort gilt Ermessen (Art. 32 Abs. 2)')).toBe(sw === 'nv');
    }
    for (const instanz of [undefined, 'rechtsmittel'] as const) for (const sw of [50000, 'nv'] as const) {
      expect(hinweis('OW', sw, { vf: 'summarisch', instanz }, 'parteientschaedigung')).toContain('Bei einem sehr hohen Streit- oder Interessenwert kann die Gebühr bis auf höchstens 15 000 erhöht werden');
    }
  });
  it('LU Familienrecht: § 8 JusKV und die Anteile nach § 31; im summarischen Verfahren gilt § 7 (§ 8 Abs. 4)', () => {
    for (const sw of [50000, 'nv'] as const) for (const vf of ['ordentlich', 'vereinfacht', 'summarisch'] as const) for (const instanz of [undefined, 'rechtsmittel'] as const) {
      const gk = hinweis('LU', sw, { vf, instanz }) ?? '';
      const pe = hinweis('LU', sw, { vf, instanz }, 'parteientschaedigung');
      if (vf === 'summarisch') { expect(gk + pe).not.toContain('§ 8'); continue; }
      expect(gk).toContain('Scheidungsverfahren sowie Auflösung und Ungültigkeit der eingetragenen Partnerschaft 1000–10 000 (§ 8 Abs. 1); selbständige Klagen über Unterhalt und andere Kinderbelange 500–5000 (§ 8 Abs. 3). Werden bei der Scheidung güterrechtliche oder bei der eingetragenen Partnerschaft vermögensrechtliche Ansprüche über 100 000 geltend gemacht, gelten die Ansätze von § 5 Abs. 2 lit. c–h (§ 8 Abs. 2).');
      expect(pe).toContain(instanz ? 'Scheidungsverfahren sowie Auflösung und Ungültigkeit der eingetragenen Partnerschaft 500–12 000 (50–120 %' : 'Scheidungsverfahren sowie Auflösung und Ungültigkeit der eingetragenen Partnerschaft 750–15 000 (75–150 %');
      expect(pe).toContain(instanz ? 'Kinderbelange 250–6000 (50–120 %' : 'Kinderbelange 375–7500 (75–150 %');
    }
  });
  it('UR: 60 % im Rechtsmittelverfahren nur mit der bisherigen Vertretung (Art. 29 Abs. 1)', () => {
    for (const vf of ['ordentlich', 'vereinfacht'] as const) {
      expect(hinweis('UR', 50000, { vf }, 'parteientschaedigung')).toContain('Im Rechtsmittelverfahren mit der bisherigen Anwältin oder dem bisherigen Anwalt bis zu 60 % (Art. 29 Abs. 1)');
    }
  });
  it('UR Familienrecht: Art. 8 und Art. 28 Abs. 3 auf jeder Karte, je einmal', () => {
    for (const sw of [50000, 'nv'] as const) for (const vf of ['ordentlich', 'vereinfacht', 'summarisch'] as const) for (const instanz of [undefined, 'rechtsmittel'] as const) {
      expect(hinweis('UR', sw, { vf, instanz }).match(/500–10 000 \(Art\. 8\)/g), `${vf} ${instanz} ${sw}`).toHaveLength(1);
      expect(hinweis('UR', sw, { vf, instanz }, 'parteientschaedigung').match(/1000–10 000/g), `${vf} ${instanz} ${sw}`).toHaveLength(1);
    }
  });

  const alleFaelle = () => (['LU', 'UR', 'OW'] as const).flatMap((kanton) => (['schlichtung', 'entscheid'] as const).flatMap((phase) => (['erstinstanz', 'rechtsmittel', 'handelsgericht'] as const).flatMap((instanz) =>
    (['ordentlich', 'vereinfacht', 'summarisch'] as const).flatMap((verfahren) => [false, true].flatMap((nv) => (['allgemein', 'arbeit', 'gleichstellung', 'miete_pacht'] as const).map((materie) =>
      berechneProzesskosten({ kanton, phase, instanz, verfahren, materie, nichtVermoegensrechtlich: nv, streitwertCHF: nv ? 0 : 20000 })))))));
  it('kein interner Vermerk in nutzersichtbaren Tarifhinweisen von LU, UR und OW', () => {
    const intern = /Audit|Re-Verifikation|Anker korrigiert|n\.-verm\.|Abgeleitet:|wortgetreu|QS-GP/;
    expect('Nächstliegender n.-verm.-Posten').toMatch(intern); // Gegenprobe: das Muster greift
    for (const r of alleFaelle()) for (const p of [r.gerichtskosten, r.parteientschaedigung]) expect(p.quelle.hinweis ?? '').not.toMatch(intern);
    for (const tabelle of [GERICHTSKOSTEN, GERICHTSKOSTEN_NV, PARTEIENTSCHAEDIGUNG, PARTEIENTSCHAEDIGUNG_NV, SCHLICHTUNG, SCHLICHTUNG_NV]) {
      for (const kanton of ['LU', 'UR', 'OW'] as const) expect(JSON.stringify(tabelle[kanton]), kanton).not.toMatch(intern);
    }
  });
  it('Bericht: kein Tarifhinweis zu einem Posten, der nicht ausgewiesen ist (Art. 113/114 ZPO)', () => {
    let ohne = 0;
    for (const r of alleFaelle()) {
      const { warnungen } = prozesskostenBericht(r);
      for (const [titel, p] of [['Gerichtskosten', r.gerichtskosten], ['Parteientschädigung', r.parteientschaedigung]] as const) {
        expect(warnungen.some((w) => w.startsWith(`Tarif ${titel}:`))).toBe(!p.kostenlos && !!p.quelle.hinweis);
        if (!p.kostenlos) continue;
        ohne++;
        expect(p.vermerk).toBeUndefined();
        expect(r.hinweise.some((h) => h.includes('eigener Tarif des Kantons') && h.includes(titel))).toBe(false);
      }
    }
    expect(ohne).toBeGreaterThan(100);
  });
  it('Kantonsvergleich und Instanzenzug: Vermerk, wo der Rahmen allein missverstanden würde (OW Art. 14, UR Art. 28 Abs. 4 und 29)', () => {
    const OW = 'OW, Gerichtskosten im Rechtsmittelverfahren: Ausgewiesen ist der Rahmen von Berufung und Beschwerde zusammen (Art. 14 GebOR).';
    const UR_RM = 'UR, Parteientschädigung im Rechtsmittelverfahren: Der Tarif nennt nur eine Obergrenze (Art. 29 GGebR), darum beginnt der Rahmen bei 0.';
    const UR_SUMM = 'UR, Parteientschädigung im summarischen Verfahren: In familienrechtlichen Verfahren gilt 1000–10 000 (Art. 28 Abs. 3 GGebR). Für die übrigen nennt der Tarif nur eine Obergrenze (Art. 28 Abs. 4 GGebR), darum beginnt der Rahmen bei 0.';
    const vergleich = (instanz: 'erstinstanz' | 'rechtsmittel', vf: 'ordentlich' | 'summarisch', materie: 'allgemein' | 'gleichstellung' = 'allgemein') => rahmenVermerke(vergleichAlleKantone(50000, 'entscheid', materie, instanz, vf));
    expect(vergleich('erstinstanz', 'ordentlich')).toEqual([]);
    // DEKLARIERTE ÄNDERUNG (RV-22, 25.12.2026, §6.3): GL, BS, BL, SH, TG haben seither eigene Vermerke. Die Vermerke der übrigen
    // Kantone bleiben wortgleich und werden ohne diese zehn geprüft (jene in prozesskosten-kantone-deutschschweiz.test.ts), ebenso
    // FR, TI, VD, NE, GE, JU (prozesskosten-kantone-romandie.test.ts).
    const uebrige = (v: string[]) => v.filter((x) => !/^(ZH|NW|GL|ZG|SO|BS|BL|SH|AG|TG|FR|TI|VD|NE|GE|JU), /.test(x));
    // DEKLARIERTE ÄNDERUNG (RV-271, 25.12.2026, §6.3): SG, AR und AI nennen den Rahmen der einzigen kantonalen Instanz (prozesskosten-rv271.test.ts).
    const ohneEinzige = vergleich('erstinstanz', 'summarisch').filter((v) => !/^(SG|AR|AI), /.test(v));
    expect(ohneEinzige.map((v) => v.slice(0, 2))).toEqual(['UR', 'GL', 'FR', 'BS', 'BL', 'SH', 'TG', 'TI', 'VS', 'VS']);
    // DEKLARIERTE ÄNDERUNG (RV-131, 25.12.2026, §6.3): VS nennt die Ansätze ohne Endurteil (Art. 18, 34 LTar) und in SchKG-Sachen (Art. 33 LTar).
    expect(uebrige(ohneEinzige)).toEqual([UR_SUMM,
      'VS, Gerichtskosten im summarischen Verfahren: Ausgewiesen ist der gemeinsame Rahmen zweier Ansätze. Endet das Verfahren mit einem Endurteil, gilt bei diesem Streitwert 1800–6000 (Art. 16 LTar), sonst 90–4800 (Art. 18 LTar).',
      'VS, Parteientschädigung im summarischen Verfahren: Ausgewiesen ist der gemeinsame Rahmen dreier Ansätze. Endet das Verfahren mit einem Endurteil, gilt bei diesem Streitwert 5800–8200 (Art. 32 LTar), sonst 1100–11 000 (Art. 34 LTar); in Betreibungs- und Konkurssachen gilt 250–3300 (Art. 33 LTar).']);
    // DEKLARIERTE ÄNDERUNG (RV-22 Teil b, 24.12.2026, §6.3): BE, SZ, AR, SG und GR haben seither eigene Rechtsmittel-Tarife
    // mit Vermerk; die Vermerke UR und OW bleiben wortgleich. DEKLARIERTE ÄNDERUNG (25.12.2026, §6.3): VS kommt dazu (Art. 19, 35 LTar).
    const zusammen = (kt: string, posten: string, norm: string) => `${kt}, ${posten} im Rechtsmittelverfahren: Ausgewiesen ist der Rahmen von Berufung und Beschwerde zusammen (${norm}).`;
    const BE_PE = 'BE, Parteientschädigung im Rechtsmittelverfahren: Der Tarif nennt nur eine Obergrenze (Art. 7 PKV), darum beginnt der Rahmen bei 0.';
    const SZ_PE = zusammen('SZ', 'Parteientschädigung', '§§ 11 und 12 GebT');
    const VS_PE = `${zusammen('VS', 'Parteientschädigung', 'Art. 35 LTar')} Bei diesem Streitwert: Berufung 2320–3280, Beschwerde 550–8880.`;
    expect(uebrige(vergleich('rechtsmittel', 'ordentlich'))).toEqual([
      zusammen('BE', 'Gerichtskosten', 'Art. 44–46 VKD'), BE_PE, UR_RM, SZ_PE, OW,
      'AR, Gerichtskosten im Rechtsmittelverfahren: Ausgewiesen ist der Rahmen von Urteil und Beschluss zusammen (Art. 19 Gebührenordnung).',
      zusammen('SG', 'Gerichtskosten', 'Art. 10 GKV'), zusammen('GR', 'Gerichtskosten', 'Art. 11 und 12 VGZ'),
      `${zusammen('VS', 'Gerichtskosten', 'Art. 16–19 LTar')} Bei diesem Streitwert: Berufung 720–6000, Beschwerde 36–4800.`, VS_PE,
    ]);
    expect(uebrige(vergleich('rechtsmittel', 'ordentlich', 'gleichstellung'))).toEqual([BE_PE, UR_RM, SZ_PE, VS_PE]); // Art. 114 lit. a ZPO: keine Gerichtskosten
    const zug = (kanton: 'LU' | 'UR' | 'OW') => berechneInstanzenzug(kanton, 50000, 'allgemein', 'summarisch', { schlichtung: true, erstinstanz: true, rechtsmittel: true, bundesgericht: true });
    expect(zug('LU').hinweise).toHaveLength(3); // zwei Verteilungssätze und der Satz zu den eigenen Anwaltskosten
    expect(zug('OW').hinweise).toContain(OW);
    expect(zug('UR').hinweise).toEqual(expect.arrayContaining([UR_SUMM, UR_RM]));
    expect(prozesskostenBericht(rechne('OW', 50000, { vf: 'summarisch' }), { instanzenzug: zug('OW') }).warnungen).toContain(OW);
  });

  it('kein eigener Tarif am Handelsgericht-Vergleich und in der Schlichtung', () => {
    const basis = berechneProzesskosten({ kanton: 'LU', streitwertCHF: 300000, phase: 'entscheid', materie: 'allgemein' });
    const hg = berechneProzesskosten({ kanton: 'LU', streitwertCHF: 300000, phase: 'entscheid', materie: 'allgemein', instanz: 'handelsgericht', verfahren: 'vereinfacht' });
    expect(hg.gerichtskosten).toEqual(basis.gerichtskosten);
    const s = berechneProzesskosten({ kanton: 'LU', streitwertCHF: 300000, phase: 'schlichtung', materie: 'allgemein', verfahren: 'vereinfacht' });
    expect(s.gerichtskosten.quelle.artikel).toBe('§ 4');
    // Die Schlichtung kennt keine Verfahrensart: auch Honorar-Quelle und Hinweise bleiben beim Basistarif.
    for (const kanton of ['LU', 'UR', 'OW'] as const) for (const instanz of ['erstinstanz', 'rechtsmittel'] as const) for (const verfahren of ['vereinfacht', 'summarisch'] as const) {
      const e = { kanton, streitwertCHF: 300000, phase: 'schlichtung', materie: 'allgemein' } as const;
      expect(berechneProzesskosten({ ...e, instanz, verfahren }), `${kanton} ${instanz} ${verfahren}`).toEqual(berechneProzesskosten(e));
    }
  });
});

// ─── RV-22 Teil b · SZ, GR, BE, SG, AI, AR ─────────────────────────────────────
// Soll-Werte von Hand aus dem amtlichen Wortlaut (Abruf 24.12.2026), je Bandgrenze ± 1.
// Zeile: [Streitwert oder 'nv' (ohne Vermögensinteresse), von, bis].
describe('RV-22 eigene Tarife je Verfahrensart: SZ, GR, BE, SG, AI, AR', () => {
  const SECHS = ['SZ', 'GR', 'BE', 'SG', 'AI', 'AR'] as const;
  const ARTEN = ['ordentlich', 'vereinfacht', 'summarisch'] as const;
  type Kt = (typeof SECHS)[number];
  type Vf = (typeof ARTEN)[number];
  type Posten = 'gerichtskosten' | 'parteientschaedigung';
  type Sw = number | 'nv';
  const rechne = (kanton: Kt, vf: Vf, rm: boolean, sw: Sw, instanz: 'erstinstanz' | 'rechtsmittel' | 'handelsgericht' = rm ? 'rechtsmittel' : 'erstinstanz') => berechneProzesskosten({
    kanton, streitwertCHF: sw === 'nv' ? 0 : sw, nichtVermoegensrechtlich: sw === 'nv', phase: 'entscheid', materie: 'allgemein', verfahren: vf, instanz,
  });
  const grenzen = (p: PostenErgebnis): [number | undefined, number | undefined] => {
    const e = p.ergebnis!;
    return e.deterministisch ? [e.betragChf, e.betragChf] : [e.vonChf, e.bisChf];
  };
  const pruefe = (kanton: Kt, posten: Posten, vfs: readonly Vf[], rm: boolean, zeilen: [Sw, number, number][]) => {
    for (const vf of vfs) for (const [sw, von, bis] of zeilen) {
      expect(grenzen(rechne(kanton, vf, rm, sw)[posten]), `${kanton} ${posten} ${rm ? 'Rechtsmittel' : 'erste Instanz'} ${vf} ${sw}`).toEqual([von, bis]);
    }
  };
  /** Rahmen ohne Streitwertstufen: derselbe an allen Streitwerten und ohne Vermögensinteresse. */
  const fest = (kanton: Kt, posten: Posten, vfs: readonly Vf[], rm: boolean, von: number, bis: number) =>
    pruefe(kanton, posten, vfs, rm, ([0, 9999, 10000, 30000, 30001, 50000, 50001, 100001, 250001, 1000000, 20000000, 'nv'] as Sw[]).map((sw) => [sw, von, bis]));
  const hinweis = (kanton: Kt, posten: Posten, vf: Vf, rm: boolean, sw: Sw = 50000) => rechne(kanton, vf, rm, sw)[posten].quelle.hinweis!;
  const GK = 'gerichtskosten'; const PE = 'parteientschaedigung';

  // SZ: GebO SRSZ 173.111 §§ 33, 34; GebT SRSZ 280.411 §§ 8–12; JG SRSZ 231.110 § 31 Abs. 2
  it('SZ Gerichtskosten: Einzelrichter 100–50 000 (§ 33 Ziff. 4), Kantonsgericht 500–100 000 (§ 34 Ziff. 7)', () => {
    fest('SZ', GK, ['ordentlich'], false, 100, 100000); // § 33 Ziff. 6, unverändert
    fest('SZ', GK, ['vereinfacht', 'summarisch'], false, 100, 50000);
    fest('SZ', GK, ARTEN, true, 500, 100000);
  });
  it('SZ Honorar: summarisch 300–4800 (§ 10); Rechtsmittel 20–60 % von §§ 8/9 (§ 11) und Beschwerde 180–2400 (§ 12) zusammen', () => {
    fest('SZ', PE, ['summarisch'], false, 300, 4800);
    pruefe('SZ', PE, ['ordentlich', 'vereinfacht'], false, [[2000, 440, 1650], [4000, 440, 1650], [4001, 500, 2000], [50000, 1650, 6600], [1000000, 5500, 39600], ['nv', 1000, 10000]]);
    expect(grenzen(rechne('SZ', 'ordentlich', false, 1999).parteientschaedigung)).toEqual([undefined, 1500]); // § 8 Abs. 1: Zeitaufwand, höchstens 1500
    pruefe('SZ', PE, ARTEN, true, [
      ['nv', 180, 6000], // 60 % von 10 000
      [0, 0, 2400], [1999, 0, 2400], // Berufung 0–900 (60 % von 1500, ohne Untergrenze)
      [2000, 88, 2400], [4000, 88, 2400], // 20 % von 440 liegt unter 180
      [4001, 100, 2400], [10000, 100, 2400], // 20 % von 500; 60 % von 2000 = 1200
      [10001, 180, 2400], [20000, 180, 2400], // 220–1980
      [20001, 180, 3960], [50000, 180, 3960], [50001, 180, 5550], [100000, 180, 5550], [100001, 180, 23760], [1000000, 180, 23760],
      [2000000, 180, 42000], // 60 % von 3,5 % = 2,1 %
    ]);
    // Der Satz zum Band unter 2000 («höchstens CHF 1500», § 8 Abs. 1) gilt nur vor erster Instanz.
    expect(JSON.stringify(rechne('SZ', 'ordentlich', true, 1000).parteientschaedigung.ergebnis)).not.toContain('1500');
  });
  it('SZ Hinweise: Zuständigkeit, beide Rechtsmittel mit Ansätzen, Ehesachen, summarische Vorinstanz', () => {
    for (const vf of ['vereinfacht', 'summarisch'] as const) expect(hinweis('SZ', GK, vf, false)).toMatch(/Vor dem Bezirksgericht entscheidet der Einzelrichter alle vereinfachten und summarischen Verfahren \(§ 31 Abs\. 2 lit\. c und d JG, SRSZ 231\.110\)\..*Bemessen nach Bedeutung der Sache und Zeitaufwand, höchstens 180 je Stunde \(§ 3 Abs\. 2\)\./);
    for (const vf of ARTEN) expect(hinweis('SZ', GK, vf, false).includes('Ist das Kantonsgericht einzige kantonale Instanz (Art. 5 ZPO), gelten die Ansätze des Bezirksgerichts (§ 34).'), vf).toBe(vf === 'summarisch'); // Art. 243 Abs. 3 ZPO: dort nie vereinfacht
    for (const vf of ARTEN) for (const rm of [false, true]) for (const sw of [50000, 'nv'] as const) {
      expect(hinweis('SZ', GK, vf, rm, sw), `${vf} ${rm} ${sw}`).toContain('ausnahmsweise um bis zu 50 % überschritten werden (§ 3 Abs. 3)');
      expect(hinweis('SZ', PE, vf, rm, sw), `${vf} ${rm} ${sw}`).toContain('oder muss die Anwältin oder der Anwalt an besonders zeitraubenden Beweiserhebungen oder vor einer Instanz an mehreren Verhandlungen teilnehmen, dürfen die Höchstansätze um bis zu 100 % überschritten werden (§ 16 Abs. 1)');
    }
    expect(hinweis('SZ', GK, 'summarisch', false)).toContain('Nichtstreitige Erbschaftsangelegenheiten: 100–5000 (§ 33 Ziff. 4a).');
    expect(hinweis('SZ', GK, 'ordentlich', false)).toContain('Entscheidet der Einzelrichter, gilt 100–50 000 (§ 33 Ziff. 4); er ist zuständig für Familien- und Partnerschaftssachen, für Miet-, Arbeits- und Konsumentensachen sowie');
    expect(hinweis('SZ', GK, 'ordentlich', true)).toContain('Gleicher Rahmen für Berufung und Beschwerde; Verfügungen des Präsidenten 100–10 000 (§ 34 Ziff. 8).');
    const pe = hinweis('SZ', PE, 'summarisch', true);
    expect(pe).toContain('(§ 11), je nach Streitwert: unter 2000: 0–900; bis 4000: 88–990; bis 10 000: 100–1200; bis 20 000: 220–1980; bis 50 000: 330–3960; bis 100 000: 660–5550; bis 1 000 000: 1100–23 760; darüber: 0,2 bis 2,1 % des Streitwerts. Beschwerde: 180–2400 (§ 12).');
    expect(pe).toContain('zählt der vor der Berufungsinstanz noch in Frage kommende Streitwert (§ 11). Unter 2000 nennt der Tarif für die Berufung keine Untergrenze. Ehe- und Vaterschaftssachen: Berufung 200–6000 (20–60 % von § 9 Abs. 1); sind in Ehesachen zugleich güterrechtliche Ansprüche über 100 000 streitig, gelten auch dort die Ansätze nach Streitwert.');
    expect(pe).toContain('nicht auf den Ansatz für das summarische Verfahren (§ 10); ginge man von diesem aus, wären es 60–2880.');
    expect(hinweis('SZ', PE, 'ordentlich', true)).not.toContain('§ 10)');
    expect(hinweis('SZ', PE, 'ordentlich', true, 'nv')).toMatch(/Berufung: 200–6000 in Ehe- und Vaterschaftssachen.*Beschwerde: 180–2400.*für die übrigen Streitigkeiten ohne bestimmten Streitwert wird die Vergütung frei bestimmt \(§ 9\)/);
    expect(hinweis('SZ', PE, 'ordentlich', false, 'nv')).toMatch(/^1000–10 000 gilt für Ehe- und Vaterschaftssachen; .* über 100 000 streitig, gelten die Ansätze nach Streitwert \(§ 9 Abs\. 1\)\. Für die übrigen .* frei bestimmt \(§ 9 Abs\. 2\)/);
  });

  // GR: VGZ BR 320.210 Art. 3–6, 11, 12; EGzZPO BR 320.100 Art. 5, 7
  it('GR Gerichtskosten: Art. 4 vereinfacht, Art. 5 summarisch, Art. 11/12 Rechtsmittel zusammen; Honorar nach Aufwand', () => {
    fest('GR', GK, ['ordentlich'], false, 3000, 30000); // Art. 3 Abs. 1, unverändert
    fest('GR', GK, ['vereinfacht'], false, 1000, 8000);
    fest('GR', GK, ['summarisch'], false, 100, 5000);
    fest('GR', GK, ARTEN, true, 500, 30000); // Berufung 1000–30 000, Beschwerde 500–8000
    for (const vf of ARTEN) for (const rm of [false, true]) expect(postenText(rechne('GR', vf, rm, 50000).parteientschaedigung)).toBe('nach Aufwand'); // HV Art. 2/3
  });
  it('GR Hinweise: wer entscheidet, Beträge je Besetzung, Familienverfahren, besonderer Aufwand', () => {
    const v = hinweis('GR', GK, 'vereinfacht', false);
    expect(v).toContain('entscheidet die Einzelrichterin oder der Einzelrichter (Art. 5 Abs. 2 lit. b EGzZPO, BR 320.100): 1000–8000 (Art. 4 Abs. 1). Entscheiden drei Richterinnen oder Richter, gilt 3000–8000 (Art. 4 Abs. 2).');
    expect(v).toContain('in der ersten Rechtsschrift beantragt, der Streitwert 10 000 übersteigt und die Eingabe nicht offensichtlich unzulässig oder unbegründet ist (Art. 5 Abs. 3 EGzZPO) oder wenn der Vorsitz es anordnet (Art. 70 Abs. 4 GOG');
    expect(v).toContain('bis 16 000 (Art. 4 Abs. 3)');
    for (const t of [v, hinweis('GR', GK, 'ordentlich', false)]) expect(t).toContain('ausgenommen summarische: 1000–5000 vor der Einzelrichterin oder dem Einzelrichter, 3000–8000 vor dem Kollegialgericht (Art. 6 Abs. 1 und 2)');
    expect(hinweis('GR', GK, 'summarisch', false)).toContain('In besonders aufwendigen Verfahren bis 10 000 (Art. 5 Abs. 2). Verfahren wegen Widerhandlungen gegen gerichtliche Verbote: 100–1000 (Art. 6 Abs. 4).');
    // Art. 2 Abs. 2 VGZ i.V.m. Art. 212 Abs. 1 ZPO: Entscheid und Vorschlag mit eigener Gebühr nur vermögensrechtlich
    expect(SCHLICHTUNG_NV.GR.hinweis).toContain('(Art. 2 Abs. 2) gibt es nur bei vermögensrechtlichen Streitigkeiten.');
    expect(SCHLICHTUNG_NV.GR.hinweis).not.toContain('300–3000');
    for (const vf of ARTEN) {
      const h = hinweis('GR', GK, vf, true);
      expect(h).toContain('Berufung: 1000–30 000, wenn das Obergericht als Kollegialgericht entscheidet, 1000–15 000 bei einzelrichterlicher Kompetenz (Art. 11). Beschwerde: 500–8000 als Kollegialgericht, 500–4000 bei einzelrichterlicher Kompetenz (Art. 12).');
      expect(h).toMatch(/Einzelrichterlich entscheidet das Obergericht über Beschwerden, über Berufungen gegen Entscheide im summarischen Verfahren und über Rechtsmittel, die offensichtlich .*\(Art\. 7 Abs\. 2 EGzZPO.*beantragt, der Streitwert 10 000 übersteigt und kein offensichtlicher Fall vorliegt \(Art\. 7 Abs\. 3 EGzZPO\).*bis 100 000 \(Art\. 13\)/);
      expect(hinweis('GR', PE, vf, false)).toMatch(/nach Ermessen fest\. Es geht vom Betrag aus, .* in Rechnung stellt, .*\(Art\. 2\)\. Als üblich gelten seit 1\.1\.2027 250–320 je Stunde, vorher 210–270 \(Art\. 3 Abs\. 1\), .* höchstens 2 % \(Art\. 3 Abs\. 2\)\. Offen ist, welcher Ansatz für Verfahren gilt, die am 1\.1\.2027 bereits hängig waren: .* Die Verordnung unterscheidet nicht nach Verfahrensart oder Instanz\.$/);
      expect(rechne('GR', vf, false, 50000).parteientschaedigung.quelle.kriterien).toContain('üblicher Stundenansatz (250–320 Fr., vor dem 1.1.2027 210–270 Fr.)');
      for (const sw of [50000, 'nv'] as const) {
        const pe = rechne('GR', vf, false, sw).parteientschaedigung;
        expect(pe.ergebnis).toMatchObject({ hinweis: expect.stringContaining('üblich CHF 250–320 je Stunde, vor dem 1.1.2027 CHF 210–270 (Art. 3 Abs. 1; welcher Ansatz für am 1.1.2027 bereits hängige Verfahren gilt, ist offen)') });
        expect(pe.quelle.stand).toBe('1.1.2027');
        expect(pe.quelle.hinweis).toContain('Die Änderung vom 7.4.2026 regelt den Übergang nicht');
      }
    }
  });

  // BE: VKD BSG 161.12 Art. 36–41, 44–46; PKV BSG 168.811 Art. 5, 7
  it('BE Gerichtskosten erste Instanz: Art. 38/39 vereinfacht, Art. 40 summarisch', () => {
    pruefe('BE', GK, ['ordentlich', 'vereinfacht'], false, [
      [9999, 300, 2500], [10000, 900, 7500], // Art. 38 lit. a «weniger als 10'000», lit. b «10'000 bis 30'000»
      [30000, 900, 7500], [30001, 1000, 20000], [100000, 1000, 20000], [100001, 4000, 36000], [500001, 8000, 60000], [1000001, 12000, 120000], [2000000, 12000, 120000], [3000000, 15000, 210000],
    ]);
    pruefe('BE', GK, ['ordentlich'], false, [['nv', 200, 10000]]); // Art. 37
    pruefe('BE', GK, ['vereinfacht'], false, [['nv', 200, 7500]]); // Art. 39
    fest('BE', GK, ['summarisch'], false, 100, 20000); // Art. 40
  });
  it('BE Gerichtskosten Rechtsmittel: Berufung Art. 44/45 und Beschwerde 300–7500 (Art. 46) zusammen', () => {
    pruefe('BE', GK, ARTEN, true, [
      ['nv', 200, 12000], // Art. 45: 200–12 000
      [5000, 300, 7500], [10000, 300, 7500], [29999, 300, 7500], [30000, 300, 20000], [30001, 300, 20000], [50000, 300, 20000], [99999, 300, 20000],
      [100000, 300, 40000], [100001, 300, 40000], [499999, 300, 40000], [500000, 300, 60000], [500001, 300, 60000], [999999, 300, 60000],
      [1000000, 300, 120000], [1000001, 300, 120000], [1999999, 300, 120000], [2000000, 300, 140000], [3000000, 300, 210000], // 7 %
    ]);
  });
  it('BE Honorar: Art. 5; summarisch 30–60 % (Abs. 3); Rechtsmittel bis zu 50 % (Art. 7), ohne Untergrenze', () => {
    pruefe('BE', PE, ['ordentlich', 'vereinfacht'], false, [
      [7999, 100, 3000], [8000, 1500, 7900], // «unter 8 000», «von 8 000 bis 20 000»
      [20000, 1500, 7900], [20001, 3200, 15700], [2000000, 38500, 78700], [2000001, 0, 76000], [3000000, 0, 114000], ['nv', 400, 11800], // «bis zu 3,8%»
    ]);
    pruefe('BE', PE, ['summarisch'], false, [[7999, 30, 1800], [8000, 450, 4740], [50000, 960, 9420], [3000000, 0, 68400], ['nv', 120, 7080]]);
    pruefe('BE', PE, ['ordentlich', 'vereinfacht'], true, [[7999, 0, 1500], [8000, 0, 3950], [50000, 0, 7850], [2000000, 0, 39350], [3000000, 0, 57000], ['nv', 0, 5900]]);
    pruefe('BE', PE, ['summarisch'], true, [[8000, 0, 2370], [50000, 0, 4710], [3000000, 0, 34200], ['nv', 0, 3540]]); // 50 % von 60 %
    const r = rechne('BE', 'ordentlich', true, 50000);
    expect(berechneKostenrisiko(r.gerichtskosten, r.parteientschaedigung, 0).nettoBelastung).toEqual({ vonChf: 300, bisChf: 35700 }); // 20 000 + 2 × 7850
  });
  it('BE Hinweise: Reichweite von Art. 38, Scheidung, Berufungsstufen, bisherige Vertretung, geringer Aufwand', () => {
    expect(hinweis('BE', GK, 'vereinfacht', false)).toContain('Art. 38 nennt Ansätze bis 30 000 Streitwert. Für das vereinfachte Verfahren bei höherem Streitwert (Art. 243 Abs. 2 ZPO) nennt der Tarif keinen eigenen Ansatz; ausgewiesen ist dort der Tarif des ordentlichen Verfahrens (Art. 36).');
    for (const vf of ['ordentlich', 'vereinfacht'] as const) for (const sw of [50000, 'nv'] as const) expect(hinweis('BE', GK, vf, false, sw)).toContain('sinngemäss anwendbar sind: 600–12 000 (Art. 41).');
    const o = hinweis('BE', GK, 'ordentlich', false);
    expect(o).toContain('Bis 30 000 Streitwert gilt der Tarif des vereinfachten Verfahrens (Art. 38), darüber der des ordentlichen (Art. 36); über 2 000 000 sind es 0,5–7 % des Streitwerts. Ab 100 000 nennt der Tarif den gemeinsamen Grenzbetrag bei beiden Stufen; ausgewiesen ist dort die tiefere. Ist der Streitwert nicht schätzbar, gilt 1000–40 000 (Art. 36 Abs. 1 lit. f).');
    for (const vf of ARTEN) {
      const h = hinweis('BE', GK, vf, true);
      expect(h).toContain('unter 30 000: 900–7500; unter 100 000: 1500–20 000; unter 500 000: 6000–40 000; unter 1 000 000: 8000–60 000; unter 2 000 000: 12 000–120 000; ab 2 000 000: 0,5 bis 7 % des Streitwerts; die erste Stufe beginnt bei 10 000 (Art. 44 Abs. 1). Beschwerde: 300–7500, unabhängig vom Streitwert (Art. 46 Abs. 1).');
      expect(h).toContain('nicht schätzbar, gilt für die Berufung 1000–40 000 (Art. 44 Abs. 1 lit. g)');
      expect(h).toContain('Mindestgebühr der Berufung unterschritten werden, wenn der Streitwert nach Art. 92 Abs. 2 ZPO ermittelt wurde (Art. 44 Abs. 2). Ob für die Berufungsgebühr der ursprüngliche oder der noch streitige Betrag zählt, sagt Art. 44 nicht.');
      expect(hinweis('BE', GK, vf, true, 'nv')).toContain('Berufung: 200–12 000 (Art. 45). Beschwerde: 300–7500 (Art. 46 Abs. 1).');
      expect(hinweis('BE', PE, vf, true)).toContain('Bis zu 50 % des Honorars, das der Tarif für das erstinstanzliche Verfahren vorsieht (Art. 5), soweit die bisherige Anwältin oder der bisherige Anwalt das Verfahren führt; in Beschwerdeverfahren mit geringem Aufwand bis zu 20 % (Art. 7). Nur diesen Fall regelt Art. 7. Keine Untergrenze im Tarif.');
      expect(hinweis('BE', PE, vf, true).includes('30–60 % der Ansätze (Art. 5 Abs. 3)')).toBe(vf === 'summarisch');
      expect(hinweis('BE', PE, vf, true).includes('Das ist eine Auslegung: Art. 7 verweist auf Art. 5, ohne einen Absatz zu nennen. Ginge man auch hier von den vollen Ansätzen aus, wären es bis zu 50 % statt bis zu 30 % davon.')).toBe(vf === 'summarisch');
      for (const rm of [false, true]) for (const sw of [50000, 'nv'] as const) expect(hinweis('BE', GK, vf, rm, sw), `${vf} ${rm} ${sw}`).toContain('bei sehr hohem Streitwert und bei Verwendung der englischen Sprache in internationalen handelsrechtlichen Streitigkeiten (Art. 6 Abs. 4 lit. c ZPO) kann die Gebühr bis zum Doppelten des Höchstansatzes betragen (Art. 6 Abs. 1 VKD).');
    }
    expect(hinweis('BE', PE, 'ordentlich', false)).toContain('Über 2 000 000 Streitwert bis zu 3,8 % des Streitwerts; eine Untergrenze nennt der Tarif dort nicht');
    expect(hinweis('BE', PE, 'summarisch', false)).toContain('Im summarischen Verfahren 30–60 % dieser Ansätze (Art. 5 Abs. 3).');
  });

  // SG: GKV sGS 941.12 Art. 10/11; EG-ZPO sGS 961.2 Art. 6, 7, 15, 16. AI: GGV GS 173.810 Art. 10–13, 15; EG ZPO GS 270.000
  // Art. 4, 7, 9. AR: Gebührenordnung bGS 233.3 Art. 14–20; JG bGS 145.31 Art. 14, 24, 25.
  it('SG, AI, AR Gerichtskosten: Ansatz der Behörde, die bei der Verfahrensart entscheidet', () => {
    // Ordentlich erste Instanz: Erhöhung nach Streitwert, siehe RV-21-Block am Dateiende (DEKLARIERTE ÄNDERUNG 25.12.2026, §6.3)
    // DEKLARIERTE ÄNDERUNG (RV-130, 25.12.2026, §6.3): Über 50 000 steigt die Obergrenze auch vereinfacht und im Rechtsmittelverfahren, in AR
    // auch summarisch; hier nur bis 50 000 und ohne Vermögensinteresse, die Stufen in prozesskosten-kantone-rest.test.ts.
    const bis50k = (kanton: Kt, posten: Posten, vfs: readonly Vf[], rm: boolean, von: number, bis: number) =>
      pruefe(kanton, posten, vfs, rm, ([0, 9999, 10000, 30000, 30001, 50000, 'nv'] as Sw[]).map((sw) => [sw, von, bis]));
    pruefe('SG', GK, ['ordentlich'], false, [[50000, 500, 6000], ['nv', 500, 6000]]); // Ziff. 121
    bis50k('SG', GK, ['vereinfacht'], false, 500, 5000); // Ziff. 111
    fest('SG', GK, ['summarisch'], false, 200, 3000); // Ziff. 112
    bis50k('SG', GK, ['ordentlich', 'vereinfacht'], true, 300, 8000); // Kammer 800–8000 (Ziff. 221), Einzelrichter 300–5000 (Ziff. 211)
    bis50k('SG', GK, ['summarisch'], true, 300, 5000); // beide Rechtsmittel Einzelrichter
    pruefe('AI', GK, ['ordentlich'], false, [[50000, 500, 6000], ['nv', 500, 6000]]); // Art. 11 lit. a
    bis50k('AI', GK, ['vereinfacht'], false, 300, 5000); // Art. 10 lit. a
    fest('AI', GK, ['summarisch'], false, 200, 3000); // Art. 10 lit. b
    bis50k('AI', GK, ['ordentlich'], true, 800, 8000); // Art. 13 lit. a
    bis50k('AI', GK, ['vereinfacht', 'summarisch'], true, 300, 5000); // Art. 12 lit. a
    pruefe('AR', GK, ['ordentlich'], false, [[50000, 100, 5000], ['nv', 100, 5000]]); // Art. 17 lit. b
    bis50k('AR', GK, ['vereinfacht', 'summarisch'], false, 30, 1500); // Art. 14 Abs. 1
    bis50k('AR', GK, ['ordentlich'], true, 100, 5000); // Beschluss 100–3000, Urteil 200–5000 (Art. 19)
    bis50k('AR', GK, ['vereinfacht', 'summarisch'], true, 30, 2000); // Art. 16 Abs. 1
  });
  it('SG, AI, AR Honorar: Prozentsätze nur auf das Honorar nach Streitwert, ohne Streitwert Zeitaufwand ohne Faktor', () => {
    // SG 50 000: 3500 + 9 % = 8000; AI/AR 50 000: 1850 + 12,3 % = 8000
    for (const k of ['SG', 'AI', 'AR'] as const) {
      pruefe(k, PE, ['ordentlich', 'vereinfacht'], false, [[50000, 8000, 8000]]);
      pruefe(k, PE, ['summarisch'], false, [[50000, 800, k === 'SG' ? 4800 : 4000]]);
      pruefe(k, PE, ARTEN, true, [[50000, 1600, 6000]]); // 20 % schriftlich bis 75 % mündlich
      for (const vf of ARTEN) for (const rm of [false, true]) {
        const r = rechne(k, vf, rm, 'nv');
        expect(postenText(r.parteientschaedigung)).toBe('nach Aufwand');
        expect(JSON.stringify(prozesskostenBericht(r)), `${k} ${vf} ${rm}`).not.toMatch(/Faktor|Modifikator/);
        expect(r.hinweise.some((h) => h.startsWith('Parteientschädigung, '))).toBe(false);
        // In Prozent, je Fall nur der Artikel, der gilt (Summarverfahren oder Rechtsmittel)
        const e = rechne(k, vf, rm, 50000);
        expect(JSON.stringify(prozesskostenBericht(e)), `${k} ${vf} ${rm}`).not.toMatch(/Faktor|Modifikator/);
        const norm = { SG: ['Art. 16, sGS 963.75', 'Art. 26 Abs. 1, sGS 963.75'], AI: ['Art. 11, GS 177.410', 'Art. 26, GS 177.410'], AR: ['Art. 10 Abs. 1, bGS 145.53', 'Art. 20, bGS 145.53'] }[k][rm ? 1 : 0];
        expect(e.hinweise.filter((h) => h.startsWith('Parteientschädigung, '))).toEqual(!rm && vf !== 'summarisch' ? []
          : [`Parteientschädigung, ${rm ? 'Rechtsmittelinstanz: 20–75' : `summarisches Verfahren: ${k === 'SG' ? '10–60' : '10–50'}`} % ${rm ? 'des Honorars, das der Tarif für die erste Instanz vorsieht' : 'des mittleren Honorars'} (${norm}), nicht abschliessend verifiziert.`]);
      }
    }
  });
  it('BE Honorar summarisch: Satz in Prozent mit Art. 5 Abs. 3 PKV, mit und ohne Streitwert', () => {
    for (const sw of [50000, 'nv'] as const) expect(rechne('BE', 'summarisch', false, sw).hinweise).toContain('Parteientschädigung, summarisches Verfahren: 30–60 % des Honorars nach Art. 5 Abs. 1 und 2 (Art. 5 Abs. 3, BSG 168.811), nicht abschliessend verifiziert.');
  });
  // DEKLARIERTE ÄNDERUNG (RV-111, 25.12.2026, §6.3): BE und SG rechnen den eigenen Tarif; ZH und AG am Wortlaut geprüft, kein eigener Ansatz.
  it('Handelsgericht: BE und SG nennen den eigenen Tarif, ZH und AG den ordentlichen (RV-111)', () => {
    const h = (kanton: 'BE' | 'SG' | 'ZH' | 'AG') => berechneProzesskosten({ kanton, streitwertCHF: 80000, phase: 'entscheid', materie: 'allgemein', instanz: 'handelsgericht' }).hinweise.join(' ');
    expect(h('SG')).toMatch(/Für die Gerichtskosten gilt ein eigener Ansatz \(Art\. 10 Ziff\. 321 GKV, .*das mittlere Honorar ist um 20 % höher \(Art\. 15 HonO, /);
    expect(h('BE')).toMatch(/Für die Gerichtskosten gilt ein eigener Tarif \(Art\. 42 VKD, .*für die Parteientschädigung der ordentliche \(Art\. 5 PKV, /);
    for (const k of ['BE', 'SG', 'ZH', 'AG'] as const) expect(h(k).includes('es gelten die ordentlichen erstinstanzlichen'), k).toBe(k === 'ZH' || k === 'AG');
  });
  it('SG Schlichtung: 100–600 nur bei Säumnis der klagenden Partei (Art. 8 Ziff. 3 GKV), mit und ohne Streitwert', () => {
    for (const t of [SCHLICHTUNG.SG, SCHLICHTUNG_NV.SG]) expect(t.hinweis).toContain('Einigung, Säumnis der klagenden Partei oder Rückzug 100–600');
  });
  it('SG, AI, AR Hinweise: Zuständigkeit, andere Besetzung mit Betrag, Scheidung, Honorar im Rechtsmittelverfahren', () => {
    const sv = hinweis('SG', GK, 'vereinfacht', false);
    expect(sv).toContain('entscheidet im vereinfachten Verfahren (Art. 6 Abs. 1 lit. b EG-ZPO, sGS 961.2). Ist in Ehesachen oder bei eingetragener Partnerschaft das Kreisgericht als Kollegialgericht zuständig (Art. 7 Abs. 2 EG-ZPO), gilt 500–6000 (Art. 10 Ziff. 121).');
    expect(hinweis('SG', GK, 'summarisch', false)).toMatch(/\(Art\. 6 Abs\. 1 lit\. a EG-ZPO.*Familienrichter \(Art\. 7 Abs\. 1 lit\. b EG-ZPO\)\. Im Zuständigkeitsbereich des Handelsgerichts .*: 300–3000 \(Art\. 10 Ziff\. 312\)/);
    expect(hinweis('SG', GK, 'ordentlich', true)).toMatch(/Berufung: 800–8000, es entscheidet eine Kammer .*\(Art\. 10 Ziff\. 221; Art\. 16 Abs\. 1 EG-ZPO.*Beschwerde: 300–5000, es entscheidet die Einzelrichterin .*\(Art\. 10 Ziff\. 211; Art\. 15 Abs\. 1 lit\. b EG-ZPO\)/);
    expect(hinweis('SG', GK, 'summarisch', true)).toContain('über Berufungen gegen Entscheide im summarischen Verfahren und über Beschwerden (Art. 15 Abs. 1 EG-ZPO, sGS 961.2); für beide gilt derselbe Rahmen.');
    expect(hinweis('AI', GK, 'vereinfacht', false)).toContain('(Art. 4 Abs. 1 Ziff. 2 EG ZPO, GS 270.000)');
    expect(hinweis('AI', GK, 'summarisch', false)).toContain('(Art. 4 Abs. 1 Ziff. 1 EG ZPO, GS 270.000)');
    expect(hinweis('AI', GK, 'ordentlich', true)).toContain('entscheidet der Kantonsgerichtspräsident (Art. 7 Abs. 1 Ziff. 2 EG ZPO): 300–5000 (Art. 12 lit. a).');
    expect(hinweis('AI', GK, 'vereinfacht', true)).toContain('Gegen Entscheide des Bezirksgerichtspräsidenten entscheidet der Kantonsgerichtspräsident (Art. 7 Abs. 1 Ziff. 2 EG ZPO, GS 270.000).');
    expect(hinweis('AR', GK, 'vereinfacht', false)).toMatch(/alle vereinfachten und summarischen Verfahren \(Art\. 14 Abs\. 1 lit\. a und c JG, bGS 145\.31\)\. In Scheidungssachen: 500–6000 \(Art\. 14 Abs\. 2\)/);
    expect(hinweis('AR', GK, 'vereinfacht', true)).toMatch(/\(Art\. 25 Abs\. 1 lit\. a JG, bGS 145\.31\)\. In Scheidungssachen: 500–6000 \(Art\. 16 Abs\. 2\)/);
    expect(hinweis('AR', GK, 'ordentlich', true)).toMatch(/200–5000 für ein Urteil oder einen Vorentscheid \(Art\. 19 lit\. b\), 100–3000 für einen Beschluss \(Art\. 19 lit\. a\).*30–2000, in Scheidungssachen 500–6000 \(Art\. 16\)/);
    // Art. 14 Abs. 2 und 16 Abs. 2 GebO unterscheiden nicht nach Verfahrensart: auch summarisch
    for (const sw of [50000, 'nv'] as const) for (const [rm, art] of [[false, 14], [true, 16]] as const) expect(hinweis('AR', GK, 'summarisch', rm, sw)).toContain(`In Scheidungssachen: 500–6000 (Art. ${art} Abs. 2). Ob dazu auch vorsorgliche Massnahmen im Scheidungsverfahren (Art. 276 ZPO) zählen, sagt die Gebührenordnung nicht.`);
    expect(hinweis('AR', PE, 'summarisch', false)).toContain('Art. 10 Abs. 2 behält Art. 68 Abs. 1 der Gebührenverordnung zum Bundesgesetz über Schuldbetreibung und Konkurs vor; deren geltende Fassung enthält diese Bestimmung nicht mehr.');
    for (const vf of ARTEN) for (const sw of [50000, 'nv'] as const) {
      expect(hinweis('AI', GK, vf, false, sw).includes('Wer über eine Scheidungsklage entscheidet, ist offen:'), vf).toBe(vf === 'vereinfacht');
      expect(hinweis('AI', GK, vf, true, sw).includes('Hat über eine Scheidungsklage das Bezirksgericht als Kollegialgericht entschieden, gilt 800–8000 (Art. 13 lit. a).'), vf).toBe(vf === 'vereinfacht');
    }
    expect(hinweis('AI', GK, 'vereinfacht', false)).toMatch(/vereinfachte Verfahren \(Art\. 291 Abs\. 3 ZPO\).*nur für Scheidungen auf gemeinsames Begehren \(Art\. 4 Abs\. 1 Ziff\. 3 EG ZPO\)\. .* gilt 500–6000 \(Art\. 11 lit\. a\)/);
    const familie = { SG: /1500–10 000 für Ehescheidung.*1000–7500 für Vaterschaft/, AI: /1500–10 000 für Ehescheidung.*1000–7500 für Vaterschaft/, AR: /Ehe- und Verwandtschaftssachen .* 1200–6500/ };
    const zusammen = { SG: '2–45 %', AI: '2–37,5 %', AR: '2–37,5 %' };
    for (const k of ['SG', 'AI', 'AR'] as const) {
      for (const vf of ARTEN) for (const rm of [false, true]) for (const sw of [50000, 'nv'] as const) expect(hinweis(k, PE, vf, rm, sw)).toMatch(familie[k]);
      for (const vf of ARTEN) for (const sw of [50000, 'nv'] as const) expect(hinweis(k, PE, vf, true, sw)).toContain('20–50 % im schriftlichen Verfahren, 40–75 % mit mündlicher Verhandlung');
      expect(hinweis(k, PE, 'summarisch', true)).toContain(`dann wären es zusammen ${zusammen[k]} des mittleren Honorars`);
      expect(hinweis(k, PE, 'ordentlich', true)).not.toContain('dann wären es zusammen');
      expect(hinweis(k, PE, 'summarisch', false)).toContain(`Im summarischen Verfahren ${k === 'SG' ? '10–60' : '10–50'} % des mittleren Honorars`);
      expect(hinweis(k, PE, 'summarisch', false, 'nv')).toContain('für das Honorar nach Zeitaufwand nennt er keine');
    }
    for (const k of ['SG', 'AI'] as const) expect(hinweis(k, PE, 'ordentlich', true)).toContain('Als Streitwert zählt der Umfang der Anfechtung');
  });
  // DEKLARIERTE ÄNDERUNG (RV-21, 25.12.2026, §6.3): im ordentlichen Verfahren erster Instanz ist die Erhöhung eingerechnet.
  // DEKLARIERTE ÄNDERUNG (RV-130, 25.12.2026, §6.3): eingerechnet nun auch vereinfacht und im Rechtsmittelverfahren, in AR auch summarisch.
  it('SG, AI, AR: Erhöhung nach Streitwert mit Beträgen offengelegt und eingerechnet, nur mit Streitwert (Art. 11 GKV, Art. 15 GGV, Art. 20 GebO)', () => {
    const text = (h: string) => /über 50 000 auf (?:höchstens 200 %|das Doppelte) \(Obergrenze ([\d ]+)\), über 100 000 auf (?:höchstens 300 %|das Dreifache) \(Obergrenze ([\d ]+)\), für je weitere 250 000 um .*(Im ausgewiesenen Rahmen ist die Obergrenze bei Streitwerten über 50 000 so erhöht\.)/.exec(h)?.slice(1).map((x) => (x.startsWith('Im') ? x : Number(x.replace(' ', ''))));
    // Höchstansatz ×2 und ×3
    const soll: [Kt, Vf, boolean, number][] = [['SG', 'ordentlich', false, 6000], ['SG', 'vereinfacht', false, 5000], ['SG', 'ordentlich', true, 8000], ['SG', 'summarisch', true, 5000],
      ['AI', 'ordentlich', false, 6000], ['AI', 'vereinfacht', false, 5000], ['AI', 'ordentlich', true, 8000], ['AI', 'vereinfacht', true, 5000],
      ['AR', 'ordentlich', false, 5000], ['AR', 'vereinfacht', false, 1500], ['AR', 'summarisch', false, 1500], ['AR', 'ordentlich', true, 5000], ['AR', 'summarisch', true, 2000]];
    for (const [k, vf, rm, h] of soll) {
      expect(text(hinweis(k, GK, vf, rm)), `${k} ${vf} ${rm}`).toEqual([2 * h, 3 * h, 'Im ausgewiesenen Rahmen ist die Obergrenze bei Streitwerten über 50 000 so erhöht.']);
      expect(hinweis(k, GK, vf, rm, 'nv')).not.toContain('Nach Streitwert');
      if (k === 'AI') expect(hinweis(k, GK, vf, rm)).toContain('Höchstrahmen 90 000; bei Streitwerten über 1 000 000 oder in besonders aufwendigen Fällen 360 000');
    }
    for (const k of ['SG', 'AI'] as const) {
      expect(hinweis(k, GK, 'summarisch', false)).toMatch(/auch für Summarentscheide gilt, sagt der Tarif nicht ausdrücklich; .* über 50 000 bei 6000, über 100 000 bei 9000 und stiege für je weitere 250 000 um 3000/);
      expect(hinweis(k, GK, 'summarisch', false, 'nv')).not.toMatch(/Summarentscheide gilt|250 000/); // ohne Streitwert keine Erhöhung
    }
    for (const k of ['SG', 'AI', 'AR'] as const) for (const vf of ARTEN) for (const rm of [false, true]) {
      const hat = (sw: Sw) => /Ob die Erhöhung nach Streitwert \(Art\. (11 GKV|15 GGV)\) auch für Summarentscheide gilt, .* nicht eingerechnet/.test(rechne(k, vf, rm, sw).gerichtskosten.vermerk ?? '');
      expect([hat(50000), hat(50001), hat('nv')], `${k} ${vf} ${rm}`).toEqual([false, vf === 'summarisch' && !rm && k !== 'AR', false]);
    }
  });

  it('Rechtsmittel mit zwei Rahmen: wann Berufung und wann Beschwerde (Art. 308, 309, 319 ZPO); betreibungsrechtliche Summarsachen nach Bundestarif', () => {
    const faelle: [Kt, Posten, readonly Vf[]][] = [['SZ', PE, ARTEN], ['GR', GK, ARTEN], ['BE', GK, ARTEN], ['SG', GK, ['ordentlich', 'vereinfacht']]];
    for (const [k, posten, vfs] of faelle) for (const vf of vfs) for (const sw of [50000, 'nv'] as const) {
      const h = hinweis(k, posten, vf, true, sw);
      expect(h, `${k} ${vf} ${sw}`).toMatch(/^Ausgewiesen ist der Rahmen von Berufung und Beschwerde zusammen.*Nur die Beschwerde steht offen .*Art\. 309 ZPO.*Art\. 319 lit\. b ZPO/);
      expect(h.includes('zuletzt aufrechterhaltenen Rechtsbegehren vor erster Instanz mindestens 10 000 betrugen (Art. 308 Abs. 2 ZPO)')).toBe(sw !== 'nv');
      expect(rechne(k, vf, true, sw)[posten].vermerk).toContain('von Berufung und Beschwerde zusammen');
    }
    for (const k of SECHS) for (const vf of ARTEN) for (const sw of [50000, 'nv'] as const) {
      expect(hinweis(k, GK, vf, false, sw).includes('(Art. 251 ZPO) gilt statt dieses Rahmens der Bundestarif (Art. 48 ff. GebV SchKG)'), `${k} ${vf}`).toBe(vf === 'summarisch');
      expect(hinweis(k, GK, vf, true, sw).includes('höchstens das Anderthalbfache der für die Vorinstanz zulässigen Gebühr (Art. 61 Abs. 1 GebV SchKG)'), `${k} ${vf}`).toBe(vf === 'summarisch');
    }
  });
  it('Vermerk, wo der Rahmen bei 0 beginnt: BE Honorar über 2 Millionen, SZ Berufung unter 2000', () => {
    const v = (k: Kt, vf: Vf, rm: boolean, sw: Sw) => rechne(k, vf, rm, sw).parteientschaedigung.vermerk;
    for (const vf of ARTEN) {
      expect(v('BE', vf, false, 2000000)).toBeUndefined();
      expect(v('BE', vf, false, 2000001)).toBe('BE, Parteientschädigung über 2 000 000 Streitwert: Der Tarif nennt nur eine Obergrenze (Art. 5 PKV), darum beginnt der Rahmen bei 0.');
      expect(v('SZ', vf, true, 1999)).toContain('Unter 2000 Streitwert nennt der Tarif für die Berufung keine Untergrenze, darum beginnt der Rahmen bei 0.');
      for (const sw of [2000, 'nv'] as const) expect(v('SZ', vf, true, sw)).not.toContain('bei 0');
    }
  });

  const alle = () => SECHS.flatMap((kanton) => (['schlichtung', 'entscheid'] as const).flatMap((phase) => (['erstinstanz', 'rechtsmittel', 'handelsgericht'] as const).flatMap((instanz) => ARTEN.flatMap((verfahren) =>
    [false, true].flatMap((nv) => (['allgemein', 'arbeit', 'gleichstellung', 'miete_pacht'] as const).map((materie) =>
      berechneProzesskosten({ kanton, phase, instanz, verfahren, materie, nichtVermoegensrechtlich: nv, streitwertCHF: nv ? 0 : 20000 })))))));
  it('Karte und Bericht: derselbe Tarifhinweis, je ausgewiesenem Posten genau einer; kein Hinweis oder Vermerk zu Kostenlosem (Art. 113/114 ZPO)', () => {
    let ohne = 0;
    for (const r of alle()) {
      const { warnungen } = prozesskostenBericht(r);
      for (const [titel, p] of [['Gerichtskosten', r.gerichtskosten], ['Parteientschädigung', r.parteientschaedigung]] as const) {
        expect(warnungen.filter((w) => w.startsWith(`Tarif ${titel}:`)), `${r.kanton} ${titel}`).toEqual(p.kostenlos ? [] : [`Tarif ${titel}: ${p.quelle.hinweis}`]);
        if (!p.kostenlos) continue;
        ohne++;
        expect(p.vermerk).toBeUndefined();
        expect(r.hinweise.some((h) => h.includes('eigener Tarif des Kantons') && h.includes(titel))).toBe(false);
      }
    }
    expect(ohne).toBeGreaterThan(200);
    const bger = berechneProzesskosten({ kanton: 'SZ', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein', instanz: 'bundesgericht' });
    expect(prozesskostenBericht(bger).warnungen.some((w) => w.startsWith('Tarif '))).toBe(false);
  });
  it('kein interner Vermerk und keine Kürzel in den Tarifhinweisen der sechs Kantone', () => {
    const intern = /Audit|Re-Verifikation|korrigiert|n\.-verm\.|Abgeleitet:|wortgetreu|QS-GP|Verfallskandidat|bestätigt|→|±|>\d|\bMio max\b/;
    expect('Nächstliegender n.-verm.-Posten').toMatch(intern); // Gegenprobe: das Muster greift
    for (const r of alle()) for (const p of [r.gerichtskosten, r.parteientschaedigung]) expect(`${p.quelle.hinweis} ${p.vermerk ?? ''}`).not.toMatch(intern);
    for (const tabelle of [GERICHTSKOSTEN, GERICHTSKOSTEN_NV, PARTEIENTSCHAEDIGUNG, PARTEIENTSCHAEDIGUNG_NV, SCHLICHTUNG, SCHLICHTUNG_NV]) for (const k of SECHS) expect(tabelle[k].hinweis, k).not.toMatch(intern);
  });
  it('Erlass je Posten im Satz zum eigenen Tarif, wo Gebühr und Honorar in zwei Erlassen stehen', () => {
    const satz = (k: Kt, vf: Vf, rm: boolean) => rechne(k, vf, rm, 50000).hinweise.find((h) => h.includes('eigener Tarif des Kantons'));
    expect(satz('SZ', 'summarisch', false)).toBe('Vor erster Instanz, summarisches Verfahren: eigener Tarif des Kantons SZ: Gerichtskosten § 33 Ziff. 4 (Einzelrichter), SRSZ 173.111; Parteientschädigung § 10, SRSZ 280.411; nicht abschliessend verifiziert.');
    expect(satz('GR', 'vereinfacht', false)).toBe('Vor erster Instanz, vereinfachtes Verfahren: eigener Tarif des Kantons GR (BR 320.210): Gerichtskosten Art. 4; nicht abschliessend verifiziert.');
    const frei = berechneProzesskosten({ kanton: 'SZ', streitwertCHF: 50000, phase: 'entscheid', materie: 'gleichstellung', verfahren: 'summarisch' });
    expect(frei.hinweise.find((h) => h.includes('eigener Tarif'))).toContain('Kantons SZ (SRSZ 280.411): Parteientschädigung § 10;');
  });

  it('Unter- und Obergrenzen steigen mit dem Streitwert (Raster); Ausnahmen nur, wo der Tarif selbst fällt', () => {
    const raster = [0, 1999, 2000, 4000, 4001, 5000, 5001, 7999, 8000, 9999, 10000, 10001, 20000, 20001, 29999, 30000, 30001, 50000, 50001, 99999, 100000, 100001, 300000, 300001, 499999, 500000, 500001, 600001, 999999, 1000000, 1000001, 1140000, 1999999, 2000000, 2000001, 2080000, 2400000, 5000000, 20000000];
    // Einzeltest unten. [Kanton, Posten, Seite, von (ausschliesslich), bis (ausschliesslich)]
    const ausnahmen: [Kt, Posten, 0 | 1, number, number][] = [
      ['SZ', PE, 1, 1000000, 1140000], ['BE', PE, 1, 2000000, 2080000], ['BE', PE, 0, 2000000, Infinity], ['BE', GK, 0, 2000000, 2400000],
      ['SZ', PE, 0, -1, 2000], // § 8 Abs. 1 GebT: unter 2000 keine Untergrenze (nicht beziffert)
    ];
    for (const k of SECHS) for (const rm of [false, true]) for (const vf of ARTEN) for (const posten of [GK, PE] as const) {
      if (k === 'GR' && posten === PE) continue; // nach Aufwand
      for (const seite of [0, 1] as const) {
        const w = raster.filter((sw) => !ausnahmen.some(([ak, ap, as, von, bis]) => ak === k && ap === posten && as === seite && sw > von && sw < bis)).map((sw) => grenzen(rechne(k, vf, rm, sw)[posten])[seite]!);
        expect(w.every(Number.isFinite), `${k} ${posten} ${vf} ${rm}`).toBe(true);
        expect(w, `${k} ${posten} ${vf} ${rm} ${seite}`).toEqual([...w].sort((a, b) => a - b));
      }
    }
  });
  it('Ausnahmen: wo der Tarif an der Stufengrenze fällt (§ 8 GebT SZ; Art. 36 VKD und Art. 5 PKV BE)', () => {
    pruefe('SZ', PE, ['ordentlich'], false, [[1000000, 5500, 39600], [1100000, 11000, 38500], [1140000, 11400, 39900]]); // 3,5 % von 1,1 Mio.
    pruefe('SZ', PE, ['ordentlich'], true, [[1000000, 180, 23760], [1100000, 180, 23100], [1140000, 180, 23940]]); // 2,1 %
    pruefe('BE', PE, ['ordentlich'], false, [[2000000, 38500, 78700], [2050000, 0, 77900], [2080000, 0, 79040]]); // 3,8 %
    pruefe('BE', GK, ['ordentlich', 'vereinfacht'], false, [[2000000, 12000, 120000], [2200000, 11000, 154000], [2400000, 12000, 168000]]); // 0,5–7 %
  });
  // DEKLARIERTE ÄNDERUNG (RV-111, 25.12.2026, §6.3): BE und SG haben einen eigenen Tarif vor Handelsgericht, unabhängig von der übergebenen Verfahrensart.
  it('ohne Vermögensinteresse wirkt der Streitwert nicht; Schlichtung ohne eigenen Verfahrenstarif, Handelsgericht immer gleich', () => {
    for (const kanton of SECHS) for (const verfahren of ARTEN) for (const instanz of ['erstinstanz', 'rechtsmittel'] as const) {
      const e = { kanton, materie: 'allgemein', instanz, verfahren } as const;
      const [a, b] = [0, 5000000].map((streitwertCHF) => berechneProzesskosten({ ...e, streitwertCHF, nichtVermoegensrechtlich: true, phase: 'entscheid' }));
      expect([a.gerichtskosten, a.parteientschaedigung], `${kanton} ${instanz} ${verfahren}`).toEqual([b.gerichtskosten, b.parteientschaedigung]);
      expect(berechneProzesskosten({ ...e, streitwertCHF: 300000, phase: 'schlichtung' })).toEqual(berechneProzesskosten({ kanton, streitwertCHF: 300000, phase: 'schlichtung', materie: 'allgemein' }));
    }
    for (const kanton of ['BE', 'SG'] as const) for (const vf of ARTEN) expect(grenzen(rechne(kanton, vf, false, 300000, 'handelsgericht').gerichtskosten)).toEqual(kanton === 'BE' ? [5000, 40000] : [1000, 60000]);
  });
});

// ─── RV-21 · SG, AI, AR: Gerichtskosten ordentlich, Obergrenze nach Streitwert ─
// Handrechnung am Wortlaut (Abruf 25.12.2026): SG Art. 10 Ziff. 121, Art. 11 Abs. 1 GKV (sGS 941.12, 1.7.2026);
// AI Art. 11 lit. a, Art. 15 Abs. 1 GGV (GS 173.810, 1.1.2024), Art. 45 GOG; AR Art. 17 Abs. 1 lit. b, Art. 20 Abs. 1
// (bGS 233.3, 1.12.2017). Angefangene Stufe von 250'000 zählt ganz (Entscheid 25.12.2026).
describe('RV-21 SG, AI, AR: Gerichtskosten nach Streitwert erhöht', () => {
  const rechne = (kanton: KantonCode, streitwertCHF: number, mehr: Partial<ProzesskostenEingabe> = {}) =>
    berechneProzesskosten({ kanton, streitwertCHF, phase: 'entscheid', materie: 'allgemein', ...mehr });
  const rahmen = (r: ProzesskostenErgebnis) => { const e = r.gerichtskosten.ergebnis!; return e.deterministisch ? null : [e.vonChf, e.bisChf]; };
  // Streitwert → Obergrenze SG/AI (Höchstansatz 6000) und AR (5000)
  const SOLL: [number, number, number][] = [
    [0, 6000, 5000], [50000, 6000, 5000], [50000.01, 12000, 10000], [50001, 12000, 10000], [100000, 12000, 10000],
    [100001, 18000, 15000], [250000, 18000, 15000], [250000.01, 24000, 20000], [250001, 24000, 20000], [500000, 24000, 20000],
    [500001, 30000, 25000], [750000, 30000, 25000], [750001, 36000, 30000], [1000000, 36000, 30000], [1000001, 42000, 35000],
    [4000000, 108000, 90000],
  ];
  it('Rahmen an jeder Stufe ± 1; die Untergrenze bleibt', () => {
    for (const [sw, sechs, fuenf] of SOLL) {
      expect(rahmen(rechne('SG', sw)), `SG ${sw}`).toEqual([500, sechs]);
      expect(rahmen(rechne('AI', sw)), `AI ${sw}`).toEqual([500, sechs]);
      expect(rahmen(rechne('AR', sw)), `AR ${sw}`).toEqual([100, fuenf]);
    }
  });
  // Bei 14 250 001 ergibt die Formel genau 60 × 6000 = 360 000; gekürzt wird erst über 14 500 000 (61 × 6000 = 366 000).
  it('AI: Deckel 360 000 (Art. 45 Abs. 2 GOG) kürzt erst über 14 500 000; SG und AR ohne Deckel', () => {
    expect(rahmen(rechne('AI', 14_250_000))).toEqual([500, 354000]); // 3 + 56 Stufen = 59 × 6000
    expect(rahmen(rechne('AI', 14_250_001))).toEqual([500, 360000]);
    expect(rahmen(rechne('AI', 14_500_000))).toEqual([500, 360000]);
    expect(rahmen(rechne('AI', 14_500_001))).toEqual([500, 360000]);
    expect(rahmen(rechne('SG', 14_500_001))).toEqual([500, 366000]);
    for (const k of ['SG', 'AI', 'AR'] as const) expect(rechne(k, 300_000).gerichtskosten.quelle.hinweis!.includes('Über 14 500 000 ergeben beide Lesarten denselben Höchstbetrag von 360 000.'), k).toBe(k === 'AI');
    expect(rahmen(rechne('AI', 20_000_000))).toEqual([500, 360000]);
    expect(rahmen(rechne('SG', 20_000_000))).toEqual([500, 492000]); // 3 + 79 = 82 × 6000
    expect(rahmen(rechne('AR', 20_000_000))).toEqual([100, 410000]);
  });
  it('ohne Vermögensinteresse keine Erhöhung', () => {
    for (const k of ['SG', 'AI', 'AR'] as const) expect(rahmen(rechne(k, 1_000_000, { nichtVermoegensrechtlich: true })), k).toEqual([k === 'AR' ? 100 : 500, k === 'AR' ? 5000 : 6000]);
  });
  it('offene Zählung der Stufe steht in Karte, PDF und ab 250 001 in der Übersicht', () => {
    const satz = 'Eine angefangene Stufe von 250 000 zählt dabei als ganze; ob nur volle Stufen zählen, lässt der Wortlaut offen';
    for (const k of ['SG', 'AI', 'AR'] as const) {
      const r = rechne(k, 300_000);
      expect(r.gerichtskosten.quelle.hinweis, k).toContain(satz);
      expect(prozesskostenBericht(r).warnungen.some((w) => w.startsWith('Tarif Gerichtskosten: ') && w.includes(satz)), k).toBe(true);
      expect(r.gerichtskosten.vermerk, k).toContain(satz);
      expect(rechne(k, 250_000).gerichtskosten.vermerk, k).toBeUndefined();
      expect(rechne(k, 250_001).gerichtskosten.vermerk, k).toContain(satz);
    }
  });
  // DEKLARIERTE ÄNDERUNG (RV-130, 25.12.2026, §6.3): vereinfacht und Rechtsmittel sind erhöht, der Satz nimmt die Erhöhung auch dort aus.
  it('Standardsatz «nicht enthalten» nimmt die eingerechnete Erhöhung aus, nur wo erhöht wird; AR als Kann-Erhöhung', () => {
    const satz = (k: KantonCode, sw: number, mehr: Partial<ProzesskostenEingabe> = {}) => rechne(k, sw, mehr).hinweise.find((h) => h.includes('gerichtliche Erhöhungen/Ermässigungen'))!;
    for (const k of ['SG', 'AI', 'AR'] as const) {
      for (const mehr of [{}, { verfahren: 'vereinfacht' }, { instanz: 'rechtsmittel' }] as const) expect(satz(k, 50_001, mehr), k).toContain(`Erhöhungen/Ermässigungen (ausser der Erhöhung der Gerichtsgebühr nach Streitwert${k === 'AR' ? ', die das Gericht vornehmen kann' : ''}), Auslagen`);
      for (const ohne of [satz(k, 50_000), satz(k, 50_000, { verfahren: 'vereinfacht' }), satz(k, 50_000, { instanz: 'rechtsmittel' }), satz(k, 80_000, { phase: 'schlichtung' }), satz(k, 80_000, { nichtVermoegensrechtlich: true }), satz(k, 80_000, { materie: 'gleichstellung' })]) expect(ohne, k).toContain('Erhöhungen/Ermässigungen, Auslagen');
    }
  });
});

// ─── RV-23 · VS: Honorar über 1 Mio ────────────────────────────────────────────
// LTar RS 173.8 Art. 32 Abs. 1 (Fassung 1.1.2025), DE und FR gelesen 25.12.2026; Rahmen über 1 Mio nach Kantonsgericht
// C1 22 116 und C1 23 80 (Entscheid 25.12.2026); Abweichung DE/FR als weiterer Rahmen (W-15).
describe('RV-23 VS: Honorar nach Art. 32 LTar', () => {
  const rechne = (streitwertCHF: number, instanz: 'erstinstanz' | 'rechtsmittel' = 'erstinstanz') =>
    berechneProzesskosten({ kanton: 'VS', streitwertCHF, phase: 'entscheid', materie: 'allgemein', instanz });
  it('Rahmen je Stufe; über 1 Mio 33 000–140 000', () => {
    const soll: [number, number, number][] = [
      [250000, 14400, 19700], [320000, 17700, 24900], [900000, 31100, 38500], [950000, 33100, 41200], [1000000, 33100, 41200],
      [1000000.01, 33000, 140000], [1000001, 33000, 140000], [1500000, 33000, 140000], [5000000, 33000, 140000],
    ];
    for (const [sw, von, bis] of soll) expect(rechne(sw).parteientschaedigung.ergebnis, String(sw)).toMatchObject({ deterministisch: false, vonChf: von, bisChf: bis });
  });
  it('Tarifhinweis nennt 3,3 %, Praxis und Sprachabweichung und steht auch im PDF; Erlass als RS 173.8', () => {
    const r = rechne(1_500_000);
    const h = r.parteientschaedigung.quelle.hinweis!;
    for (const teil of ['3,3 % des Streitwerts, höchstens 140 000', 'C1 22 116 vom 31.7.2024 und C1 23 80 vom 23.10.2025', '24 000 (deutsch) oder 24 900 (französisch)', '33 100 (deutsch) oder 33 300 (französisch)']) expect(h).toContain(teil);
    expect(prozesskostenBericht(r).warnungen).toContain(`Tarif Parteientschädigung: ${h}`);
    expect([r.gerichtskosten.quelle.erlassNr, r.parteientschaedigung.quelle.erlassNr]).toEqual(['RS 173.8', 'RS 173.8']);
    expect(rechne(50000, 'rechtsmittel').hinweise.join(' ')).toContain('eigener Tarif des Kantons VS (RS 173.8)');
  });
  it('unentgeltlicher Rechtsbeistand mit Mindestklausel (Art. 30 Abs. 1); kein leerer Tarifhinweis; überall RS 173.8', () => {
    for (const nv of [false, true]) for (const instanz of ['erstinstanz', 'rechtsmittel'] as const) {
      const r = berechneProzesskosten({ kanton: 'VS', streitwertCHF: 50000, phase: 'entscheid', materie: 'allgemein', instanz, nichtVermoegensrechtlich: nv });
      expect(r.parteientschaedigung.quelle.hinweis).toContain('70 % des Honorars, mindestens aber eine angemessene Entschädigung nach der Rechtsprechung des Bundesgerichts (Art. 30 Abs. 1)');
      expect(r.gerichtskosten.quelle.hinweis).toContain('Grenzwerte bis zum Doppelten erhöht werden (Art. 13 Abs. 3)');
    }
    for (const t of [GERICHTSKOSTEN, GERICHTSKOSTEN_NV, PARTEIENTSCHAEDIGUNG, PARTEIENTSCHAEDIGUNG_NV, SCHLICHTUNG, SCHLICHTUNG_NV]) expect(t.VS.erlassNr).toBe('RS 173.8');
  });
  it('über 1 Mio: Vermerk mit 3,3 % des eingegebenen Streitwerts in Karte, Vergleich, Instanzenzug, Kostenrisiko, im PDF je einmal', () => {
    const soll = 'VS, Parteientschädigung über 1 000 000 Streitwert: Das Gesetz nennt 3,3 % des Streitwerts, höchstens 140 000 (Art. 32 Abs. 1 LTar); das sind hier 49 500. Ausgewiesen ist der Rahmen, von dem das Kantonsgericht ausgeht: 33 000–140 000.';
    const r = rechne(1_500_000);
    expect(r.parteientschaedigung.vermerk).toBe(soll);
    expect(r.hinweise).toContain(soll);
    const kostenrisiko = berechneKostenrisiko(r.gerichtskosten, r.parteientschaedigung, 0.5);
    expect(kostenrisiko.hinweise).toContain(soll);
    const instanzenzug = berechneInstanzenzug('VS', 1_500_000, 'allgemein', 'ordentlich', { schlichtung: false, erstinstanz: true, rechtsmittel: true, bundesgericht: false });
    expect(instanzenzug.hinweise).toContain(soll);
    expect(prozesskostenBericht(r, { kostenrisiko, instanzenzug }).warnungen.filter((w) => w === soll)).toHaveLength(1);
    expect(rechne(1_000_000).parteientschaedigung.vermerk).toBeUndefined();
    expect(rechne(1_000_001).parteientschaedigung.vermerk).toContain('das sind hier 33 000.');
    expect(rechne(5_000_000).parteientschaedigung.vermerk).toContain('das sind hier 140 000.');
  });
});

// ─── VS Rechtsmittel: eigener Tarif statt Faktor 0,6 ───────────────────────────
// LTar RS 173.8 (1.1.2025), DE und FR gelesen 25.12.2026. Handrechnung:
// Gebühr Berufung = Art. 16/17 × 0,4 bis × 1 (Art. 19, «kann»), Beschwerde = Art. 18 (90–4800) × 0,4 bis × 1.
// Honorar Berufung = Art. 32/34 × 0,4 (Art. 35 Abs. 1 lit. a), Beschwerde 550–8880 (DE, FR 8800; Abs. 2 lit. a).
// Gegenprobe Kantonsgericht: 11'000–15'000: 920–1320 (C1 24 28), 300'001–350'000: 7080–9600 (DE, C1 22 138), ohne Streitwert 440–4400 (C1 25 161).
describe('VS Rechtsmittel nach Art. 19 und 35 LTar', () => {
  const rechne = (streitwertCHF: number, verfahren: ProzesskostenEingabe['verfahren'], nv = false) =>
    berechneProzesskosten({ kanton: 'VS', streitwertCHF, phase: 'entscheid', materie: 'allgemein', instanz: 'rechtsmittel', verfahren, nichtVermoegensrechtlich: nv });
  const rahmen = (p: ProzesskostenErgebnis['gerichtskosten']) => { const e = p.ergebnis!; return e.deterministisch ? null : [e.vonChf, e.bisChf]; };
  // Streitwert | Gebühr gezeigt | Berufung einzeln | Honorar gezeigt | Berufung einzeln
  const SOLL: [number, number[], string, number[], string][] = [
    [2000, [36, 4800], '72–1200', [220, 8880], '220–560'],
    [2001, [36, 4800], '260–1800', [550, 8880], '600–1000'],
    [12000, [36, 4800], '360–3600', [550, 8880], '920–1320'],
    [50000, [36, 6000], '720–6000', [550, 8880], '2320–3280'],
    [250000, [36, 42000], '3600–42 000', [550, 8880], '5760–7880'],
    [320000, [36, 42000], '3600–42 000', [550, 9960], '7080–9960'],
    [950000, [36, 60000], '7200–60 000', [550, 16480], '13 240–16 480'],
    [1000000, [36, 60000], '7200–60 000', [550, 16480], '13 240–16 480'],
    [1000001, [36, 120000], '10 800–120 000', [550, 56000], '13 200–56 000'],
    [1500000, [36, 120000], '10 800–120 000', [550, 56000], '13 200–56 000'],
    [5000000, [36, 120000], '10 800–120 000', [550, 56000], '13 200–56 000'],
  ];
  // DEKLARIERTE ÄNDERUNG (RV-134, 25.12.2026, §6.3): Im summarischen Verfahren gilt ohne Endurteil 440–4400 (Art. 34 und 35 Abs. 1); der
  // Honorarrahmen beginnt über 2000 Streitwert dort bei 440, und der Vermerk nennt die Berufung mit und ohne Endurteil.
  it('gemeinsamer Rahmen von Berufung und Beschwerde, beide einzeln im Vermerk; Gebühr gleich in jedem Verfahren', () => {
    for (const vf of ['ordentlich', 'vereinfacht', 'summarisch'] as const) for (const [sw, gk, gkBerufung, pe, peBerufung] of SOLL) {
      const r = rechne(sw, vf);
      const summ = vf === 'summarisch';
      expect([rahmen(r.gerichtskosten), rahmen(r.parteientschaedigung)], `${vf} ${sw}`).toEqual([gk, summ ? [Math.min(pe[0], 440), pe[1]] : pe]);
      expect(r.gerichtskosten.vermerk, `${sw}`).toContain(`Bei diesem Streitwert: Berufung ${summ ? 'mit Endurteil ' : ''}${gkBerufung}, ${summ ? 'Berufung ohne Endurteil 36–4800, ' : ''}Beschwerde 36–4800.`);
      expect(r.parteientschaedigung.vermerk, `${sw}`).toContain(`Bei diesem Streitwert: Berufung ${summ ? 'mit Endurteil ' : ''}${peBerufung}, ${summ ? 'Berufung ohne Endurteil 440–4400, ' : ''}Beschwerde 550–8880.`);
      for (const p of [r.gerichtskosten, r.parteientschaedigung]) expect(r.hinweise).toContain(p.vermerk);
    }
  });
  it('ohne Vermögensinteresse: Art. 17, summarisch Art. 18; Honorar Art. 34; MwSt. inbegriffen', () => {
    for (const vf of ['ordentlich', 'vereinfacht', 'summarisch'] as const) {
      const r = rechne(0, vf, true);
      expect([rahmen(r.gerichtskosten), rahmen(r.parteientschaedigung)], vf).toEqual([[36, vf === 'summarisch' ? 4800 : 9600], [440, 8880]]);
      expect(r.parteientschaedigung.quelle.hinweis).toContain('Berufung: 440–4400, also 40 %');
      expect(r.parteientschaedigung.quelle.mwstInbegriffen).toBe(true);
    }
  });
  it('Hinweise nennen beide Ansätze mit Artikel, die Kann-Kürzung und die Sprachabweichung; über 1 Mio den gesetzlichen Satz', () => {
    const r = rechne(1_500_000, 'ordentlich');
    expect(r.gerichtskosten.quelle.hinweis).toMatch(/das Kantonsgericht kann die Gebühr um bis zu 60 % kürzen \(Art\. 19\).*Beschwerde: 36–4800, nämlich 90–4800 \(Art\. 18\)/);
    expect(r.parteientschaedigung.quelle.hinweis).toMatch(/Berufung: 40 % der Ansätze vor erster Instanz \(Art\. 35 Abs\. 1 lit\. a mit Art\. 32\)\. Beschwerde: 550–8800 nach der französischen oder 550–8880 nach der deutschen Fassung/);
    expect(r.parteientschaedigung.quelle.hinweis).not.toContain('so rechnet auch dieser Rechner');
    expect(r.parteientschaedigung.vermerk).toContain('vom gesetzlichen Satz (3,3 %, höchstens 140 000) wären 40 % hier 19 800.');
    expect(rechne(1_000_000, 'ordentlich').parteientschaedigung.vermerk).not.toContain('gesetzlichen Satz');
    expect(r.hinweise.find((h) => h.includes('gerichtliche Erhöhungen'))).toContain('(ausser der Kürzung im Rechtsmittelverfahren)');
    expect(r.hinweise.some((h) => h.startsWith('Modifikator'))).toBe(false);
  });
});
