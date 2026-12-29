// ─── Grundbuchgebühren-Engine (Eintragungsart-Dimension) ────────────────────
import { describe, expect, it } from 'vitest';
import { berechneGrundbuchgebuehr, vergleichGrundbuchgebuehr, tarifFuerGb, istWertbasiertGb, gbSortwert } from '../lib/grundbuchgebuehren';
import { berechneNotariatGrundbuch, ngPostenText } from '../lib/notariatGrundbuch';
import { GB_EINTRAGSART_IDS, gbEintragsart } from '../data/tarif/grundbuch-typen';
import { KANTONE, type KantonCode } from '../data/tarif/typen';

describe('Grundbuch — Eigentum-Kauf parity (keine Regression zur GRUNDBUCH-Schicht)', () => {
  it('Grundbuch-Posten = Grundbuch-Posten des Grundstückkauf-Rechners (alle 26 Kt)', () => {
    for (const k of KANTONE) {
      for (const wert of [0, 500_000, 1_000_000, 5_000_000]) {
        const neu = berechneGrundbuchgebuehr({ eintragsart: 'eigentum_kauf', kanton: k, wertCHF: wert });
        const alt = berechneNotariatGrundbuch({ kanton: k, kaufpreisCHF: wert });
        expect(neu.posten, `${k} ${wert}`).not.toBeNull();
        expect(neu.posten!.ergebnis, `${k} ${wert}`).toEqual(alt.grundbuch.ergebnis);
      }
    }
  });
});

describe('Grundbuch — Ehrlichkeit & Robustheit (§8)', () => {
  it('Eintragungsarten ohne hinterlegten Tarif liefern status "offen" (kein Schätzwert)', () => {
    const r = berechneGrundbuchgebuehr({ eintragsart: 'vormerkung', kanton: 'ZH' });
    if (r.status === 'offen') {
      expect(r.posten).toBeNull();
      expect(tarifFuerGb('vormerkung', 'ZH')).toBeNull();
    } else {
      expect(r.posten).not.toBeNull();
    }
  });

  it('jede aufgelöste Eintragungsart trägt eine amtliche Quelle (oder ist Rahmen/extern)', () => {
    for (const art of GB_EINTRAGSART_IDS) {
      for (const k of KANTONE) {
        const auf = tarifFuerGb(art, k as KantonCode);
        if (!auf) continue;
        const t = auf.tarif;
        const ok = t.quelleUrl.startsWith('https://') || t.regel.typ === 'formel_extern';
        expect(ok, `${art} ${k} ${t.erlassNr}`).toBe(true);
        expect(t.verifiziert).not.toBe('geprüft' as never);
      }
    }
  });

  it('vergleichGrundbuchgebuehr: 26 Ergebnisse je Eintragungsart, kein Crash', () => {
    for (const art of GB_EINTRAGSART_IDS) {
      const bem = gbEintragsart(art).bemessung;
      for (const wert of [0, 500_000, 1_000_000]) {
        expect(vergleichGrundbuchgebuehr(art, bem === 'wert' ? wert : undefined), `${art} ${wert}`).toHaveLength(26);
      }
    }
  });
});

describe('Grundbuch — Wert fehlt', () => {
  it('wertabhängige Tarife zeigen ohne Betrag keinen Mindestbetrag, feste Tarife bleiben beziffert', () => {
    for (const art of GB_EINTRAGSART_IDS) {
      for (const r of vergleichGrundbuchgebuehr(art).filter((x) => x.posten && istWertbasiertGb(art, x.kanton))) {
        expect(ngPostenText(r.posten!), `${art} ${r.kanton}`).toBe('Betrag eingeben');
        expect(gbSortwert(r), `${art} ${r.kanton}`).toBe(Number.POSITIVE_INFINITY);
      }
    }
    const ne = (wertCHF?: number) => ngPostenText(berechneGrundbuchgebuehr({ eintragsart: 'baurecht', kanton: 'NE', wertCHF }).posten!);
    expect(ne()).toBe('Betrag eingeben');        // vorher CHF 50
    expect(ne(1_000_000)).toBe("CHF 1'360");     // 1200 + 160
    expect(ngPostenText(berechneGrundbuchgebuehr({ eintragsart: 'dienstbarkeit', kanton: 'NE' }).posten!)).toBe('CHF 70');
  });
});

describe('Grundbuch — amtliche Stützstellen (3-fach verifiziert: find→Doppelcheck→Zweitprüfung→Reencode)', () => {
  const det = (art: Parameters<typeof berechneGrundbuchgebuehr>[0]['eintragsart'], k: KantonCode, w?: number): number => {
    const r = berechneGrundbuchgebuehr({ eintragsart: art, kanton: k, wertCHF: w });
    if (!r.posten || !r.posten.ergebnis.deterministisch) throw new Error(`${art}/${k} nicht deterministisch`);
    return r.posten.ergebnis.betragChf;
  };
  it('flache Promille / Fix', () => {
    expect(det('grundpfand', 'ZH', 800_000)).toBe(800);   // 1‰
    expect(det('dienstbarkeit', 'ZH', 500_000)).toBe(500); // 1‰
    expect(det('vormerkung', 'ZH', 1_000_000)).toBe(500);  // 0,5‰ (Promille-Feld-Fix)
    expect(det('grundpfand', 'LU', 800_000)).toBe(1600);   // 2‰
    expect(det('eigentum_erbgang', 'BS', 1_000_000)).toBe(500); // 0,5‰ Universalsukzession
    expect(det('stockwerkeigentum', 'OW', 2_000_000)).toBe(1000);
    expect(det('vormerkung', 'BE')).toBe(50);              // fix, Wert ignoriert
    expect(det('parzellierung', 'UR')).toBe(100);          // fix
  });
  it('degressive Staffeln (OW/NW) korrekt — kein Flach-Promille-Fehler', () => {
    expect(det('grundpfand', 'OW', 1_000_000)).toBe(1750);     // 2‰/1,5‰ Staffel
    expect(det('eigentum_erbgang', 'OW', 1_000_000)).toBe(1500); // 1,5‰ Staffel
    expect(det('grundpfand', 'NW', 1_000_000)).toBe(2000);    // 2‰ bis 3 Mio
  });
  it('Schwellensatz-Tarife auf Gesamtwert (TI Erbgang) + 70%-Basis (SZ Stockwerkeigentum)', () => {
    expect(det('eigentum_erbgang', 'TI', 1_000_000)).toBe(1500); // 1,5‰ × ganzem Wert (ab 1.1.2027)
    expect(det('eigentum_erbgang', 'TI', 3_000_000)).toBe(5625); // 1,875‰ über 2 Mio
    expect(det('stockwerkeigentum', 'SZ', 1_000_000)).toBe(630); // 0,63‰ (70%-Basis)
    expect(det('stockwerkeigentum', 'SZ', 3_000_000)).toBe(1890);
  });
  it('Zeitaufwand-Tarife (ZG: CHF 180/Std × Faktor) als ehrliche Nicht-Bezifferung', () => {
    const r = berechneGrundbuchgebuehr({ eintragsart: 'grundpfand', kanton: 'ZG', wertCHF: 500_000 });
    expect(r.posten!.ergebnis.deterministisch).toBe(false);
  });
});

// ─── RL-28 Teil 2: Eintragsteil Grundpfand VS / JU / TI nach Norm ───────────
describe('Grundbuch Grundpfand — VS Aufrundung, JU Lesart, TI ohne Minimum (RL-28 Teil 2)', () => {
  const g = (k: KantonCode, w: number): number => {
    const e = berechneGrundbuchgebuehr({ eintragsart: 'grundpfand', kanton: k, wertCHF: w }).posten!.ergebnis;
    if (!e.deterministisch) throw new Error(`${k}: nicht beziffert`);
    return e.betragChf;
  };
  it('VS: OcRF Art. 32 al. 3 — Basis auf volle 1’000 aufgerundet (1’000’001 → 1’001’000 → 1001)', () => {
    expect(g('VS', 1_000_000)).toBe(1000);
    expect(g('VS', 1_000_001)).toBe(1001);
    expect(g('VS', 100_001)).toBe(101);
    expect(g('VS', 10_000_000)).toBe(2500);
  });
  it('JU: RSJU 176.331 Art. 7 — 1 ‰ in Franken, Minimum 40 und Maximum 10’000 Punkte (à 1.05)', () => {
    expect(g('JU', 1_000_000)).toBe(1000);
    expect(g('JU', 10_000)).toBe(42);
    expect(g('JU', 20_000_000)).toBe(10_500);
  });
  it('TI: LTORF Art. 25 — 7 ‰ ohne Minimum', () => {
    expect(g('TI', 1_000)).toBe(7);
    expect(g('TI', 1_000_000)).toBe(7000);
  });
});

describe('RL-29 Teil 3: TG Vormerkung (GGG § 14 Abs. 2 Ziff. 16 gerechnet, Ziff. 17–19 offengelegt)', () => {
  it('Hinweis nennt Vorkaufsrecht mit ½ ‰ und die nicht gerechneten Ziffern 17, 18, 19 (§8)', () => {
    const t = tarifFuerGb('vormerkung', 'TG')!.tarif;
    const h = t.hinweis ?? '';
    expect(h).toContain('Vorkaufsrecht');
    expect(h).toContain('½ ‰');
    expect(h).toMatch(/Ziff\. 17/);
    expect(h).toMatch(/Ziff\. 18/);
    expect(h).toMatch(/Ziff\. 19/);
    expect(h).toContain('nicht gerechnet');
  });
  it('gerechneter Fall bleibt Ziff. 16 (1 ‰ min. 100 max. 5’000)', () => {
    const r = berechneGrundbuchgebuehr({ eintragsart: 'vormerkung', kanton: 'TG', wertCHF: 400_000 });
    const e = r.posten!.ergebnis;
    if (!e.deterministisch) throw new Error('deterministisch erwartet');
    expect(e.betragChf).toBe(400);
  });
});

// ─── RV-97 / RV-99 (25.12.2026): Rundung und Höchstbeträge nach Norm ─────────
// Stützstellen von Hand aus dem Amtstext, je Posten auf und knapp über der Rundungsgrenze:
//  AG GBAG SAR 725.100 § 4 Abs. 1 (auf Fr. 1’000 auf- oder abzurunden) · BS V EG ZGB SG 211.110 § 51 Ziff. 1 lit. b (auf volle
//  Tausend aufgerundet) · VS OcRF RS 211.611 Art. 32 al. 3 · NE LERF RSN 215.411.6 Art. 3 (Wert auf 1’000, Gebühr auf den Franken
//  auf) · GE REmORFDIT E 1 50.06 Art. 1 al. 5 · SZ SRSZ 213.512 § 5 Abs. 1 Nr. 1 und 2 · JU RSJU 176.331 Art. 6 und 7.
describe('Grundbuch — Rundung und Höchstbeträge (RV-97, RV-99)', () => {
  const g = (art: Parameters<typeof berechneGrundbuchgebuehr>[0]['eintragsart'], k: KantonCode, w: number): number => {
    const e = berechneGrundbuchgebuehr({ eintragsart: art, kanton: k, wertCHF: w }).posten!.ergebnis;
    if (!e.deterministisch) throw new Error(`${art}/${k}: nicht beziffert`);
    return e.betragChf;
  };
  it('AG: 1’234’400 zählt als 1’234’000, 1’234’500 als 1’235’000', () => {
    for (const [art, ab, auf] of [
      ['eigentum_erbgang', 2468, 2470], ['dienstbarkeit', 1234, 1235], ['baurecht', 3085, 3087.5],
      ['vormerkung', 1234, 1235], ['stockwerkeigentum', 2468, 2470], ['parzellierung', 1234, 1235],
    ] as const) {
      expect(g(art, 'AG', 1_234_400), art).toBe(ab);
      expect(g(art, 'AG', 1_234_500), art).toBe(auf);
      expect(g(art, 'AG', 1_234_000), art).toBe(ab);
    }
    expect(g('eigentum_erbgang', 'AG', 10_000)).toBe(50); // Minimum
  });
  it('BS: 1’234’001 zählt als 1’235’000; mindestens 200, höchstens 50’000', () => {
    expect(g('eigentum_erbgang', 'BS', 1_234_000)).toBe(617);
    expect(g('eigentum_erbgang', 'BS', 1_234_001)).toBe(617.5);
    for (const art of ['baurecht', 'stockwerkeigentum'] as const) {
      expect(g(art, 'BS', 1_234_000), art).toBe(308.5);
      expect(g(art, 'BS', 1_234_001), art).toBe(308.75);
      expect(g(art, 'BS', 100_000), art).toBe(200);
      expect(g(art, 'BS', 300_000_000), art).toBe(50_000);
    }
  });
  it('VS Erbgang: 1’000’001 zählt als 1’001’000; Höchstbetrag 5’000 ab 2,5 Mio', () => {
    expect(g('eigentum_erbgang', 'VS', 1_000_000)).toBe(2000);
    expect(g('eigentum_erbgang', 'VS', 1_000_001)).toBe(2002);
    expect(g('eigentum_erbgang', 'VS', 2_499_000)).toBe(4998);
    expect(g('eigentum_erbgang', 'VS', 2_500_001)).toBe(5000);
  });
  it('NE: Wert auf 1’000 und Gebühr auf den Franken aufgerundet', () => {
    for (const art of ['eigentum_kauf', 'eigentum_erbgang'] as const) {
      expect(g(art, 'NE', 50_000), art).toBe(75);
      expect(g(art, 'NE', 50_001), art).toBe(77);     // 51’000 × 1,5 ‰ = 76.50 → 77
      expect(g(art, 'NE', 800_000), art).toBe(1200);
      expect(g(art, 'NE', 800_001), art).toBe(1201);  // 1200 + 1’000 × 0,8 ‰ = 1200.80 → 1201
    }
    expect(g('grundpfand', 'NE', 2_000_000)).toBe(4000);
    expect(g('grundpfand', 'NE', 2_000_001)).toBe(4002); // 4000 + 1’000 × 1,5 ‰ = 4001.50 → 4002
  });
  it('GE: Betrag auf 1’000 aufgerundet; Höchstbeträge 40’000 und 20’000', () => {
    expect(g('eigentum_kauf', 'GE', 1_000_000)).toBe(2100);
    expect(g('eigentum_kauf', 'GE', 1_000_001)).toBe(2102.1);
    expect(g('eigentum_kauf', 'GE', 20_000_000)).toBe(40_000);
    expect(g('grundpfand', 'GE', 1_000_000)).toBe(850);
    expect(g('grundpfand', 'GE', 1_000_001)).toBe(850.85);
    expect(g('grundpfand', 'GE', 30_000_000)).toBe(20_000);
  });
  it('SZ Grundpfand Nr. 2: 45 je angefangene 50’000, über 8 Mio halbiert, höchstens 10’350', () => {
    expect(g('grundpfand', 'SZ', 50_000)).toBe(45);
    expect(g('grundpfand', 'SZ', 50_001)).toBe(90);
    expect(g('grundpfand', 'SZ', 8_000_000)).toBe(7200);
    expect(g('grundpfand', 'SZ', 8_000_001)).toBe(7222.5);
    expect(g('grundpfand', 'SZ', 15_000_000)).toBe(10_350);
    expect(g('grundpfand', 'SZ', 40_000_000)).toBe(10_350);
  });
  it('SZ Stockwerkeigentum Nr. 1: 45 je angefangene 50’000 der Grundlage (70 %), höchstens 13’500', () => {
    expect(g('stockwerkeigentum', 'SZ', 50_001)).toBe(45);     // Grundlage 35’000.70
    expect(g('stockwerkeigentum', 'SZ', 71_428)).toBe(45);     // Grundlage 49’999.60
    expect(g('stockwerkeigentum', 'SZ', 71_429)).toBe(90);     // Grundlage 50’000.30
    expect(g('stockwerkeigentum', 'SZ', 14_285_714)).toBe(9000); // Grundlage 9’999’999.80
    expect(g('stockwerkeigentum', 'SZ', 14_285_715)).toBe(9022.5);
    expect(g('stockwerkeigentum', 'SZ', 100_000_000)).toBe(13_500);
  });
  it('SZ Stockwerkeigentum: gleich dem Ganzzahl-Orakel auf 70 %, für jede Stufengrenze auf den Rappen', () => {
    const orakel = (rappen: number): number => {
      const n = Math.ceil((7 * rappen) / 50_000_000); // 70 % in 1/1000 Franken, Stufe 50’000
      return Math.min(n <= 200 ? 45 * n : 9000 + 22.5 * (n - 200), 13_500);
    };
    for (let n = 1; n <= 420; n++) {
      const grenze = Math.floor((n * 50_000_000) / 7);
      for (const r of [grenze - 1, grenze, grenze + 1, grenze + 2, grenze - 1_234_567]) {
        expect(g('stockwerkeigentum', 'SZ', r / 100), `${r} Rappen`).toBe(orakel(r));
      }
    }
  });
  it('JU: Erbgang und Kauf rechnen 1,5 ‰ in Franken, 42 bis 10’500; alle drei Hinweise legen die Gegenlesart offen', () => {
    for (const art of ['eigentum_erbgang', 'eigentum_kauf'] as const) {
      expect(g(art, 'JU', 1_000_000), art).toBe(1500);
      expect(g(art, 'JU', 28_000), art).toBe(42);
      expect(g(art, 'JU', 30_000), art).toBe(45);
      expect(g(art, 'JU', 7_000_001), art).toBe(10_500);
    }
    for (const art of ['eigentum_erbgang', 'eigentum_kauf', 'grundpfand'] as const) {
      expect(tarifFuerGb(art, 'JU')!.tarif.hinweis, art).toContain('Würde auch der Satz als Punkte gelesen, wäre die Gebühr 5 % höher.');
    }
  });
});

// ─── Geltende Fassungen (Nachzug 25.12.2026) ────────────────────────────────
// Stützstellen von Hand: NE LERF RSN 215.411.6 (Stand 1.1.2026) Art. 9 al. 2 und Art. 10 («maximum 40’000 francs»), Arrêté RSN
// 215.411.60 Art. 12, 13, 14, 20 und 27 · TI LTORF RL 216.200 Art. 11 cpv. 1 (Änderung vom 9.6.2026, BU 2026, 281, in Kraft 1.1.2027), Art. 12, 15 und 18 · NW NG 265.51 Ziff. 2.6.1.5 ·
// SZ SRSZ 213.512 (Stand 1.7.2026) § 5 Abs. 1 Nr. 5 und 6 (Nr. 17 aufgehoben).
describe('Grundbuch — geltende Fassungen', () => {
  const g = (art: Parameters<typeof berechneGrundbuchgebuehr>[0]['eintragsart'], k: KantonCode, w: number): number => {
    const e = berechneGrundbuchgebuehr({ eintragsart: art, kanton: k, wertCHF: w }).posten!.ergebnis;
    if (!e.deterministisch) throw new Error(`${art}/${k}: nicht beziffert`);
    return e.betragChf;
  };
  it('NE Eigentum, Erbgang und Baurecht: höchstens 40’000, erreicht bei 49,3 Mio', () => {
    for (const art of ['eigentum_kauf', 'eigentum_erbgang', 'baurecht'] as const) {
      expect(g(art, 'NE', 10_000), art).toBe(50);             // 15 → Minimum
      expect(g(art, 'NE', 1_000_000), art).toBe(1360);        // 1200 + 160
      expect(g(art, 'NE', 49_298_000), art).toBe(39_999);     // 1200 + 48’498’000 × 0,8 ‰ = 39’998.40 → 39’999
      expect(g(art, 'NE', 49_300_000), art).toBe(40_000);     // 1200 + 38’800 genau
      expect(g(art, 'NE', 49_300_001), art).toBe(40_000);
      expect(g(art, 'NE', 250_000_000), art).toBe(40_000);    // ohne Höchstbetrag 200’560
    }
  });
  it('NE Grundpfand: höchstens 40’000, erreicht bei 26 Mio', () => {
    expect(g('grundpfand', 'NE', 25_999_000)).toBe(39_999);   // 4000 + 23’999’000 × 1,5 ‰ = 39’998.50 → 39’999
    expect(g('grundpfand', 'NE', 26_000_000)).toBe(40_000);
    expect(g('grundpfand', 'NE', 26_000_001)).toBe(40_000);
    expect(g('grundpfand', 'NE', 250_000_000)).toBe(40_000);  // ohne Höchstbetrag 376’000
  });
  it('NE Fixbeträge nach dem Arrêté', () => {
    for (const [art, chf] of [['dienstbarkeit', 70], ['vormerkung', 70], ['anmerkung', 70], ['stockwerkeigentum', 140], ['parzellierung', 10], ['loeschung', 10]] as const) {
      expect(g(art, 'NE', 1_000_000), art).toBe(chf);
    }
  });
  it('TI Kauf: 12 ‰ bis und mit 2 Mio, darüber 15 ‰ auf dem ganzen Wert', () => {
    expect(g('eigentum_kauf', 'TI', 1_000)).toBe(12);               // kein Mindestbetrag
    expect(g('eigentum_kauf', 'TI', 1_999_999)).toBe(23_999.99);    // 23’999.988
    expect(g('eigentum_kauf', 'TI', 2_000_000)).toBe(24_000);       // «fino a»
    expect(g('eigentum_kauf', 'TI', 2_000_001)).toBe(30_000.02);    // 30’000.015
    expect(g('eigentum_kauf', 'TI', 5_000_000)).toBe(75_000);       // nur auf dem Mehrwert wären es 69’000
  });
  it('TI Baurecht: bleibt bei 11 ‰ (Art. 19 cpv. 3 nicht geändert)', () => {
    expect(g('baurecht', 'TI', 1_000_000)).toBe(11_000);
  });
  it('TI Erbgang: bis 20’000 fest 30, darüber 1,5 ‰, über 2 Mio 1,875 ‰; Stockwerkeigentum mindestens 500', () => {
    expect(g('eigentum_erbgang', 'TI', 20_000)).toBe(30);
    expect(g('eigentum_erbgang', 'TI', 20_001)).toBe(30);           // 30.0015
    expect(g('eigentum_erbgang', 'TI', 20_100)).toBe(30.15);        // schon Promille, nicht mehr fest 30
    expect(g('eigentum_erbgang', 'TI', 25_000)).toBe(37.5);
    expect(g('eigentum_erbgang', 'TI', 10_000_000)).toBe(18_750);   // 1,875 ‰ des ganzen Werts, ohne Obergrenze
    // 20’001 rundet auf 30.00: die Grenze selbst zeigt nur das Band
    const regel = tarifFuerGb('eigentum_erbgang', 'TI')!.tarif.regel;
    expect(regel).toMatchObject({ typ: 'staffel_voll_prozent', baender: [{ bisChf: 20_000, fixChf: 30, prozent: 0 }, { bisChf: 2_000_000, fixChf: 0, prozent: 0.15 }, { bisChf: Infinity, fixChf: 0, prozent: 0.1875 }] });
    expect(g('eigentum_erbgang', 'TI', 2_000_000)).toBe(3000);
    expect(g('eigentum_erbgang', 'TI', 2_000_001)).toBe(3750);      // 3750.001875
    expect(g('stockwerkeigentum', 'TI', 1_000_000)).toBe(500);
  });
  it('NW Erbgang: fest 200 (Gesamtnachfolge), der Hinweis nennt die Gegenlesart', () => {
    for (const w of [50_000, 1_000_000, 20_000_000]) expect(g('eigentum_erbgang', 'NW', w)).toBe(200);
    expect(tarifFuerGb('eigentum_erbgang', 'NW')!.tarif.hinweis).toContain('Wird er stattdessen als Handänderung gelesen');
  });
  it('SZ: Parzellierung 35 je Grundbuchblatt; die Eintragung zu CHF 8 ist bei Grundpfand und Stockwerkeigentum ausgewiesen', () => {
    expect(g('parzellierung', 'SZ', 0)).toBe(35);
    for (const art of ['grundpfand', 'stockwerkeigentum'] as const) {
      const h = tarifFuerGb(art, 'SZ')!.tarif.hinweis!;
      expect(h, art).toContain('CHF 8 (Nr. 5)');
      expect(h, art).not.toContain('Eine Gebühr');
    }
  });
});
