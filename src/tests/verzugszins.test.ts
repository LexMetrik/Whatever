import { describe, it, expect } from 'vitest';
import { berechneVerzugszins, formatCHF } from '../lib/verzugszins';
import type { VerzugszinsInput } from '../lib/verzugszins';

// Zählweise seit 25.12.2026 (§6.3): der Tag des Eintreffens der Mahnung zählt nicht, der Stichtag zählt mit.
const base = (over: Partial<VerzugszinsInput>): VerzugszinsInput => ({
  kapital: 10000,
  verzugsbeginn: '2023-01-01',
  stichtag: '2024-01-01', // 365 Tage (2023 kein Schaltjahr)
  zinssatzProzent: 5,
  ...over,
});

describe('Verzugszins (Art. 104 OR) – Grundberechnung', () => {
  it('act/365: 5% auf 10\'000 für 365 Tage → 500.00', () => {
    const r = berechneVerzugszins(base({ methode: 'act365' }));
    expect(r.status).toBe('ok');
    expect(r.tageTotal).toBe(365);
    expect(r.zinsTotal).toBe(500);
    expect(r.totalOffenCHF).toBe("10'500.00");
  });

  it('act/360: 360 Tage → 500.00', () => {
    const r = berechneVerzugszins(base({ stichtag: '2023-12-27', methode: 'act360' }));
    expect(r.tageTotal).toBe(360);
    expect(r.zinsTotal).toBe(500);
  });

  it('30E/360: 10.1.–10.4. → 90 Tage → 125.00', () => {
    const r = berechneVerzugszins(base({ verzugsbeginn: '2023-01-10', stichtag: '2023-04-10', methode: '30E360' }));
    expect(r.tageTotal).toBe(90);
    expect(r.zinsTotal).toBe(125);
  });

  it('Rundung auf Rappen (act/360, 365 Tage → 506.94)', () => {
    const r = berechneVerzugszins(base({ methode: 'act360' }));
    expect(r.zinsTotal).toBe(506.94);
  });

  it('linear, kein Zinseszins über 2 Jahre (Art. 105 Abs. 3)', () => {
    const r = berechneVerzugszins(base({ stichtag: '2025-01-01', methode: 'act360' }));
    expect(r.kapitalOffen).toBe(10000); // Kapital wächst nicht
    expect(r.zinsTotal).toBe(Math.round(10000 * 0.05 * r.tageTotal / 360 * 100) / 100);
  });
});

describe('Verzugszins – Teilzahlungen (Art. 85 OR) & Staffelung', () => {
  it('Teilzahlung tilgt zuerst Zinsen, dann Kapital', () => {
    const r = berechneVerzugszins(base({
      stichtag: '2023-12-27', methode: 'act360',
      ereignisse: [{ typ: 'teilzahlung', datum: '2023-12-27', betrag: 1500 }],
    }));
    // 360 Tage → 500 Zins; Zahlung 1500: 500 auf Zins, 1000 auf Kapital
    expect(r.zinsTotal).toBe(500);
    expect(r.zinsGetilgt).toBe(500);
    expect(r.zinsOffen).toBe(0);
    expect(r.kapitalOffen).toBe(9000);
    expect(r.totalOffen).toBe(9000);
  });

  it('Teilzahlung < aufgelaufene Zinsen → Kapital unverändert', () => {
    const r = berechneVerzugszins(base({
      stichtag: '2023-12-27', methode: 'act360',
      ereignisse: [{ typ: 'teilzahlung', datum: '2023-12-27', betrag: 300 }],
    }));
    expect(r.zinsGetilgt).toBe(300);
    expect(r.zinsOffen).toBe(200);
    expect(r.kapitalOffen).toBe(10000);
    expect(r.totalOffen).toBe(10200);
  });

  it('Satzänderung erzeugt zwei Perioden mit unterschiedlichem Satz', () => {
    const r = berechneVerzugszins(base({
      verzugsbeginn: '2023-01-01', stichtag: '2024-06-27', methode: 'act360',
      ereignisse: [{ typ: 'satzaenderung', datum: '2023-12-28', satz: 10 }], // 2.1.–27.12.: 360 Tage
    }));
    expect(r.segmente.length).toBe(2);
    expect(r.segmente[0].satz).toBe(5);
    expect(r.segmente[0].zins).toBe(500); // 360 Tage @5%
    expect(r.segmente[1].satz).toBe(10);
    expect(r.zinsTotal).toBe(Math.round((r.segmente[0].zins + r.segmente[1].zins) * 100) / 100);
  });

  it('Ereignis ausserhalb des Zeitraums wird ignoriert (mit Warnung)', () => {
    const r = berechneVerzugszins(base({
      stichtag: '2023-06-30', methode: 'act360',
      ereignisse: [{ typ: 'teilzahlung', datum: '2024-01-01', betrag: 500 }],
    }));
    expect(r.warnungen.some((w) => w.includes('ausserhalb des Zeitraums'))).toBe(true);
    expect(r.kapitalOffen).toBe(10000);
  });
});

describe('Verzugszins – Verzugsbeginn & Validierung', () => {
  it('Verfalltag (Art. 102 Abs. 2): Zinslauf ab Folgetag', () => {
    const r = berechneVerzugszins(base({ verzugsbeginn: '2023-12-31', beginnTyp: 'verfalltag', stichtag: '2024-12-31' }));
    expect(r.ersterZinstag).toBe('01.01.2024');
  });

  // Deklarierte fachliche Änderung 6.6.2026 (Audit): Verfalltag-Verzug folgt aus
  // Art. 102 Abs. 2 OR; Art. 108 OR betrifft die Nachfrist beim Rücktritt und war
  // hier dogmatisch unzutreffend zitiert.
  it('Verfalltag-Hinweis nennt Art. 102 Abs. 2 OR (nicht mehr Art. 108)', () => {
    const r = berechneVerzugszins(base({ beginnTyp: 'verfalltag' }));
    const txt = r.rechenweg.flatMap((s) => s.normen.map((n) => n.artikel)).join(',');
    expect(txt).toContain('Art. 102 OR');
    expect(txt).not.toContain('Art. 108');
    const schritt = r.rechenweg.find((s) => s.beschreibung.includes('Beginn des Zinsenlaufs'));
    expect(schritt?.zwischenergebnis).toContain('Art. 102 Abs. 2 OR');
    expect(schritt?.zwischenergebnis).not.toContain('Art. 108');
  });

  // B8-Fix 6.6.2026: tageTotal = Summe der verzinsten Segment-Tage, nicht die
  // volle Spanne — bei vollständiger Tilgung mid-period endet die Zählung dort.
  it('tageTotal endet bei vollständiger Tilgung mid-period (B8)', () => {
    const r = berechneVerzugszins(base({
      methode: 'act365',
      ereignisse: [{ typ: 'teilzahlung', datum: '2023-07-01', betrag: 50_000 }],
    }));
    expect(r.status).toBe('ok');
    // 01.01.–01.07.2023 = 181 Tage verzinst; danach Kapital 0 → keine weiteren Zinstage.
    expect(r.tageTotal).toBe(181);
    expect(r.warnungen.some((w) => w.includes('übersteigt die Restschuld'))).toBe(true);
  });

  it('rückständige Zinsforderung (Art. 105 Abs. 1) → Hinweis', () => {
    const r = berechneVerzugszins(base({ rueckstaendigeZinsforderung: true, beginnTyp: 'anhebung' }));
    expect(r.warnungen.some((w) => w.includes('Art. 105 Abs. 1 OR'))).toBe(true);
  });

  it('Kapital ≤ 0 → kein Anspruch', () => {
    expect(berechneVerzugszins(base({ kapital: 0 })).status).toBe('kein_anspruch');
  });

  it('Stichtag vor erstem Zinstag → unzulässig', () => {
    expect(berechneVerzugszins(base({ verzugsbeginn: '2024-01-01', stichtag: '2023-01-01' })).status).toBe('unzulaessig');
  });

  it('Schweizer Betragsformat', () => {
    expect(formatCHF(1234.5)).toBe("1'234.50");
    expect(formatCHF(1000000)).toBe("1'000'000.00");
    expect(formatCHF(0)).toBe('0.00');
  });
});

// ─── Akzeptanzkriterien «Zeitstrahl-Überarbeitung» ───────────────────────────
// Beide Balken rendern ausschliesslich aus r.segmente (Single Source of Truth);
// diese Tests sichern die Segment-Engine, aus der die Visualisierung ableitet.

describe('Verzugszins – Akzeptanzkriterien Zeitstrahl (Segment-Engine)', () => {
  const akzeptanz = (over: Partial<VerzugszinsInput>): VerzugszinsInput => ({
    kapital: 10000, verzugsbeginn: '2024-01-01', stichtag: '2025-01-01',
    zinssatzProzent: 5, methode: 'act365', ...over,
  });

  it('1 – ereignislos: ein 5%-Segment über 366 Tage; Zins 501.37, Total 10\'501.37', () => {
    const r = berechneVerzugszins(akzeptanz({}));
    expect(r.tageTotal).toBe(366);
    expect(r.segmente).toHaveLength(1);
    expect(r.segmente[0]).toMatchObject({ tage: 366, satz: 5, kapital: 10000 });
    expect(r.zinsTotal).toBe(501.37);
    expect(r.kapitalOffen).toBe(10000);
    expect(r.totalOffen).toBe(10501.37);
  });

  it('2 – Teilzahlung 4\'000 am 01.07.2024: Segmente 182/184 Tage, Anrechnung nach Art. 85 OR', () => {
    const r = berechneVerzugszins(akzeptanz({
      ereignisse: [{ typ: 'teilzahlung', datum: '2024-07-01', betrag: 4000 }],
    }));
    expect(r.segmente).toHaveLength(2);
    expect(r.segmente[0]).toMatchObject({ tage: 182, satz: 5, kapital: 10000, zins: 249.32 });
    expect(r.segmente[1]).toMatchObject({ tage: 184, satz: 5, kapital: 6249.32, zins: 157.52 });
    // Summe der Segmenttage = Gesamttage
    expect(r.segmente[0].tage + r.segmente[1].tage).toBe(r.tageTotal);
    // Ungerundet (Art. 104 Abs. 1 OR, RV-80): 249.31507 + 6'249.31507 × 5 % × 184/365 (= 157.51698) = 406.83205.
    expect(r.zinsTotal).toBe(406.83);   // Verzugszins (gesamt)
    expect(r.zinsGetilgt).toBe(249.32); // Bezahlter Zins
    expect(r.zinsOffen).toBe(157.51);   // Offener Verzugszins
    expect(r.kapitalOffen).toBe(6249.32);
    expect(r.totalOffen).toBe(6406.83);
  });

  it('3 – Satzwechsel 5% → 8% ab 01.07.2024: zwei Segmente mit segmentweise korrektem Zins', () => {
    const r = berechneVerzugszins(akzeptanz({
      ereignisse: [{ typ: 'satzaenderung', datum: '2024-07-01', satz: 8 }],
    }));
    expect(r.segmente).toHaveLength(2);
    // 5 % vom 2.1. bis 30.6. (181 Tage) 247.94521, 8 % vom 1.7.2024 bis 1.1.2025 (185 Tage) 405.47945: zusammen 653.42466.
    expect(r.segmente[0]).toMatchObject({ tage: 181, satz: 5, zins: 247.95, bis: '30.06.2024' });
    expect(r.segmente[1]).toMatchObject({ tage: 185, satz: 8, zins: 405.48, von: '01.07.2024' });
    expect(r.zinsTotal).toBe(653.42);
  });
});

// ─── Coverage-Audit 6.6.2026: Warnpfade Art. 104 Abs. 2/3 OR ─────────────────

describe('Coverage-Fix – Warnungen vertraglich/kaufmännisch', () => {
  it('satzGrund vertraglich → Beweislast-Warnung (Art. 104 Abs. 2 OR)', () => {
    const r = berechneVerzugszins(base({ satzGrund: 'vertraglich', zinssatzProzent: 8 }));
    expect(r.warnungen.some((w) => w.includes('Art. 104 Abs. 2') && w.includes('Beweislast'))).toBe(true);
  });
  it('satzGrund kaufmännisch → Privatdiskontsatz-Warnung (Art. 104 Abs. 3 OR)', () => {
    const r = berechneVerzugszins(base({ satzGrund: 'kaufmaennisch', zinssatzProzent: 6 }));
    expect(r.warnungen.some((w) => w.includes('Art. 104 Abs. 3') && w.includes('Privatdiskontsatz'))).toBe(true);
  });
});

// ─── Präjudizien-Abgleich-Fixes 10.6.2026 (normen/verzugszins-praejudizien-abgleich.md) ──

describe('Präjudizien-Abgleich-Fixes – Warnungen und Normklammern', () => {
  it('kaufmännisch ≤ 5 % → Warnung, dass das Abs.-1-Minimum unterschritten wird (MITTEL)', () => {
    const r = berechneVerzugszins(base({ satzGrund: 'kaufmaennisch', zinssatzProzent: 4 }));
    expect(r.warnungen.some((w) => w.includes('unterschreitet das gesetzliche Minimum'))).toBe(true);
  });
  it('kaufmännisch > 5 % → keine Minimum-Warnung', () => {
    const r = berechneVerzugszins(base({ satzGrund: 'kaufmaennisch', zinssatzProzent: 6 }));
    expect(r.warnungen.some((w) => w.includes('unterschreitet das gesetzliche Minimum'))).toBe(false);
  });
  it('vertraglich < 5 % → Normklammer Dispositivität Abs. 1, NICHT Abs. 2 (NIEDRIG)', () => {
    const r = berechneVerzugszins(base({ satzGrund: 'vertraglich', zinssatzProzent: 3 }));
    const satzSchritt = r.rechenweg.find((s) => s.beschreibung.includes('Massgebender Zinssatz'))!;
    expect(satzSchritt.zwischenergebnis).toContain('Dispositivität von Art. 104 Abs. 1');
    expect(satzSchritt.normen?.some((n) => n.artikel === 'Art. 104 Abs. 2 OR')).toBe(false);
    // Rechnung selbst unverändert: 3 % auf 10'000 für 365 Tage = 300
    expect(r.zinsTotal).toBe(300);
  });
  it('vertraglich 8 % → weiterhin Abs. 2 (unverändert)', () => {
    const r = berechneVerzugszins(base({ satzGrund: 'vertraglich', zinssatzProzent: 8 }));
    const satzSchritt = r.rechenweg.find((s) => s.beschreibung.includes('Massgebender Zinssatz'))!;
    expect(satzSchritt.normen?.some((n) => n.artikel === 'Art. 104 Abs. 2 OR')).toBe(true);
  });
  it('Standard-Warnungen: Kumulationsverbot Schadens-/Verzugszins + Geltungsbereich öffentliches Recht', () => {
    const r = berechneVerzugszins(base({}));
    expect(r.warnungen.some((w) => w.includes('nicht kumulierbar') && w.includes('Schadenszins'))).toBe(true);
    expect(r.warnungen.some((w) => w.includes('öffentlich-rechtliche'))).toBe(true);
  });
});

// ─── Verzugszins nach Norm (RECHTSLOGIK 25.12.2026; FB RV-29, RV-80, RV-48, S3-a) ──
// Soll-Werte von Hand gerechnet (Rechenweg je Fall im Kommentar).

describe('Erster Zinstag (Art. 102 Abs. 1, Art. 104 Abs. 1 OR; BGer 4A_58/2019 E. 4.1)', () => {
  // Eingang 10.3.2025, Zins vom 11.3. bis und mit 31.3. = 21 Tage: 10'000 × 5 % × 21/365 = 28.767 → 28.77.
  it.each(['mahnung', 'klage'] as const)('%s: Zins ab dem Folgetag des Eintreffens', (beginnTyp) => {
    const r = berechneVerzugszins(base({ beginnTyp, verzugsbeginn: '2025-03-10', stichtag: '2025-03-31' }));
    expect(r.ersterZinstag).toBe('11.03.2025');
    expect(r.tageTotal).toBe(21);
    expect(r.zinsTotal).toBe(28.77);
    expect(r.rechenweg.some((s) => s.beschreibung === 'Zins vom 11.03.2025 bis und mit 31.03.2025 (21 Tage)')).toBe(true);
  });

  it('Zahlung am Tag des Eintreffens mindert das Kapital, statt ignoriert zu werden', () => {
    // 10'000 − 4'000 = 6'000 × 5 % × 21/365 = 17.260 → 17.26
    const r = berechneVerzugszins(base({
      verzugsbeginn: '2025-03-10', stichtag: '2025-03-31',
      ereignisse: [{ typ: 'teilzahlung', datum: '2025-03-10', betrag: 4000 }],
    }));
    expect(r.kapitalOffen).toBe(6000);
    expect(r.zinsTotal).toBe(17.26);
    expect(r.rechenweg.some((s) => s.beschreibung.includes('am 10.03.2025'))).toBe(true);
    expect(r.warnungen.some((w) => w.includes('ausserhalb des Zeitraums'))).toBe(false);
  });
});

describe('Zins-, Renten- und Schenkungsforderung (Art. 105 Abs. 1 OR; BGE 145 III 345 E. 4.4.5)', () => {
  const rueck = (over: Partial<VerzugszinsInput>) => berechneVerzugszins(base({
    rueckstaendigeZinsforderung: true, verzugsbeginn: '2025-03-10', stichtag: '2025-03-31', ...over,
  }));

  it.each(['mahnung', 'verfalltag', 'klage'] as const)('ab %s: kein Verzugszins, kein Betrag', (beginnTyp) => {
    const r = rueck({ beginnTyp });
    expect(r.status).toBe('unzulaessig');
    expect(r.zinsTotal).toBe(0);
    expect(r.ergebnis).toContain('Art. 105 Abs. 1 OR');
    expect(r.normverweise.map((n) => n.artikel)).toContain('Art. 105 Abs. 1 OR');
  });

  it('ab Anhebung: Zins vom Tag der Anhebung selbst an', () => {
    // 10.3. bis und mit 31.3. = 22 Tage: 10'000 × 5 % × 22/365 = 30.137 → 30.14
    const r = rueck({ beginnTyp: 'anhebung' });
    expect(r.status).toBe('ok');
    expect(r.ersterZinstag).toBe('10.03.2025');
    expect(r.zinsTotal).toBe(30.14);
    expect(r.normverweise.map((n) => n.artikel)).toContain('Art. 105 Abs. 1 OR');
  });

  it('gewöhnliche Forderung: die Anhebung allein begründet keinen Verzug (Art. 102 Abs. 1 OR)', () => {
    expect(rueck({ rueckstaendigeZinsforderung: false, beginnTyp: 'anhebung' }).status).toBe('unzulaessig');
  });
});

describe('Rundung erst am Schluss (Art. 104 Abs. 1 OR; FB RV-80)', () => {
  it('zehn Perioden zu einem Tag ergeben denselben Zins wie eine zu zehn Tagen', () => {
    // 1'000 × 5 % × 10/365 = 1.3699 → 1.37; einzeln gerundet 10 × 0.14 = 1.40
    const ereignisse = Array.from({ length: 9 }, (_, i) => (
      { typ: 'satzaenderung' as const, datum: `2025-03-${12 + i}`, satz: 5 }));
    const r = berechneVerzugszins(base({ kapital: 1000, verzugsbeginn: '2025-03-10', stichtag: '2025-03-20', ereignisse }));
    expect(r.segmente).toHaveLength(10);
    expect(r.zinsTotal).toBe(1.37);
    expect(r.totalOffen).toBe(1001.37);
  });

  it('Kapital und Zins ergeben auch mit Teilzahlungen das Total (Art. 85 Abs. 1 OR)', () => {
    const r = berechneVerzugszins(base({
      kapital: 9999.95, stichtag: '2024-06-30',
      ereignisse: ['2023-03-07', '2023-05-19', '2023-08-02', '2024-01-11'].map((datum) => ({ typ: 'teilzahlung' as const, datum, betrag: 333.35 })),
    }));
    const rp = (x: number) => Math.round(x * 100);
    expect(rp(r.kapitalOffen) + rp(r.zinsOffen)).toBe(rp(r.totalOffen));
    expect(rp(r.zinsGetilgt) + rp(r.zinsOffen)).toBe(rp(r.zinsTotal));
    expect(rp(r.totalOffen)).toBe(999995 - 4 * 33335 + rp(r.zinsTotal));
  });

  it.each([
    ["10'000.00 am 10.3.2026", 10000, '2026-03-10', 10500],     // 365 Tage: 500.00
    ["1'000.00 am 20.3.2025", 1000, '2025-03-20', 1001.37],     // 1.3699: aufgerundet bezahlt
    ["1'000.00 am 17.3.2025", 1000, '2025-03-17', 1000.96],     // 7 Tage 0.9589: aufgerundet bezahlt
    ["1'000.00 am 19.3.2025", 1000, '2025-03-19', 1001.23],     // 9 Tage 1.2329: abgerundet bezahlt
  ])('Zahlung der auf den Rappen gerundeten Schuld tilgt ganz: %s', (_n, kapital, datum, betrag) => {
    const r = berechneVerzugszins(base({
      kapital, verzugsbeginn: '2025-03-10', stichtag: '2027-01-01',
      ereignisse: [{ typ: 'teilzahlung', datum, betrag }],
    }));
    expect(r.totalOffen).toBe(0);
    expect(r.segmente).toHaveLength(1);
    expect(r.warnungen.some((w) => w.includes('übersteigt'))).toBe(false);
  });
});

describe('Satz und Normverweise (Art. 104 OR)', () => {
  const normen = (over: Partial<VerzugszinsInput>) => berechneVerzugszins(base(over)).normverweise.map((n) => n.artikel);
  it('Abs. 2 und 3 erscheinen nur, wenn der Satz darauf beruht (FB RV-48)', () => {
    expect(normen({})).not.toContain('Art. 104 Abs. 2 OR');
    expect(normen({})).not.toContain('Art. 104 Abs. 3 OR');
    expect(normen({ satzGrund: 'vertraglich', zinssatzProzent: 8 })).toContain('Art. 104 Abs. 2 OR');
    expect(normen({ satzGrund: 'vertraglich', zinssatzProzent: 3 })).not.toContain('Art. 104 Abs. 2 OR');
    expect(normen({ satzGrund: 'kaufmaennisch', zinssatzProzent: 6 })).toContain('Art. 104 Abs. 3 OR');
  });
  it('gesetzlich sind 5 % (Art. 104 Abs. 1 OR): 3 % heissen nicht «gesetzlicher Verzugszins»', () => {
    const satz = berechneVerzugszins(base({ zinssatzProzent: 3 })).rechenweg.find((s) => s.beschreibung.includes('Massgebender Zinssatz'))!;
    expect(satz.zwischenergebnis).not.toContain('Gesetzlicher Verzugszins von 3 %');
    expect(satz.zwischenergebnis).toContain('Gesetzlich sind 5 %');
  });
  it.each([
    { zinssatzProzent: -5 }, { zinssatzProzent: NaN },
    { ereignisse: [{ typ: 'satzaenderung' as const, datum: '2023-05-01', satz: -1 }] },
    { ereignisse: [{ typ: 'teilzahlung' as const, datum: '2023-05-01', betrag: -100 }] },
  ])('negative oder fehlende Zahl ergibt keinen Betrag: %j', (over) => {
    const r = berechneVerzugszins(base(over));
    expect(r.status).toBe('unzulaessig');
    expect(r.zinsTotal).toBe(0);
  });
});

describe('Letzter Zinstag: Stichtag und Zahlungstag zählen mit (Art. 102, 104 OR; Entscheid 25.12.2026)', () => {
  it.each(['mahnung', 'klage', 'verfalltag'] as const)('%s: Zahlung am Folgetag = 1 Zinstag = 1.37', (beginnTyp) => {
    const r = berechneVerzugszins(base({ beginnTyp, verzugsbeginn: '2025-03-10', stichtag: '2025-03-11' }));
    expect([r.tageTotal, r.zinsTotal]).toEqual([1, 1.37]); // 10'000 × 5 % ÷ 365 = 1.3699
    expect(r.ergebnis).toContain('für 1 Tag)');
  });

  it('Zahlung am Tag der Mahnung selbst: kein Zinstag, Zins 0; davor ungültig', () => {
    const r = berechneVerzugszins(base({ verzugsbeginn: '2025-03-10', stichtag: '2025-03-10' }));
    expect([r.status, r.tageTotal, r.zinsTotal]).toEqual(['ok', 0, 0]);
    expect(berechneVerzugszins(base({ verzugsbeginn: '2025-03-10', stichtag: '2025-03-09' })).status).toBe('unzulaessig');
  });

  it('Teilzahlung: der Zahlungstag verzinst den alten, der Folgetag den neuen Saldo; kein Tag fehlt oder zählt doppelt', () => {
    const r = berechneVerzugszins(base({
      verzugsbeginn: '2025-03-10', stichtag: '2025-05-31',
      ereignisse: [{ typ: 'teilzahlung', datum: '2025-04-15', betrag: 4000 }, { typ: 'satzaenderung', datum: '2025-05-01', satz: 8 }],
    }));
    expect(r.segmente.map((s) => [s.von, s.bis, s.tage, s.satz])).toEqual([
      ['11.03.2025', '15.04.2025', 36, 5], ['16.04.2025', '30.04.2025', 15, 5], ['01.05.2025', '31.05.2025', 31, 8],
    ]);
    expect(r.tageTotal).toBe(82); // 11.3. bis und mit 31.5.
  });

  it('gleicher Tag: neuer Satz gilt schon am Zahlungstag, das neue Kapital erst am Folgetag', () => {
    const r = berechneVerzugszins(base({
      verzugsbeginn: '2025-03-10', stichtag: '2025-03-31',
      ereignisse: [{ typ: 'teilzahlung', datum: '2025-03-20', betrag: 4000 }, { typ: 'satzaenderung', datum: '2025-03-20', satz: 8 }],
    }));
    expect(r.segmente.map((s) => [s.tage, s.satz, s.kapital > 9000])).toEqual([[9, 5, true], [1, 8, true], [11, 8, false]]);
  });

  it('30E/360 bleibt auch mit Zwischengrenzen dieselbe Tageszahl', () => {
    const lauf = (daten: string[]) => berechneVerzugszins(base({
      methode: '30E360', verzugsbeginn: '2025-01-30', stichtag: '2025-04-30',
      ereignisse: daten.map((datum) => ({ typ: 'satzaenderung' as const, datum, satz: 5 })),
    })).tageTotal;
    expect(lauf([])).toBe(91); // 31.1. (als 30.) bis 1.5., dem Tag nach dem letzten Zinstag
    expect(lauf(['2025-03-01', '2025-03-31'])).toBe(91);
  });
});

describe('30E/360 nach ISDA 2006 Ziff. 4.16(g): erster Zinstag bis Tag nach dem letzten Zinstag (Art. 104 OR)', () => {
  // `von` ist hier der erste Zinstag; eingegeben wird der Verfalltag davor.
  const lauf = (von: string, bis: string, ereignisse: VerzugszinsInput['ereignisse'] = []) => berechneVerzugszins(base({
    methode: '30E360', beginnTyp: 'verfalltag', stichtag: bis, ereignisse,
    verzugsbeginn: new Date(Date.parse(von) - 86_400_000).toISOString().slice(0, 10),
  }));
  it.each([
    ['2025-03-01', '2025-03-31', 30, 41.67],
    ['2025-02-01', '2025-02-28', 30, 41.67],
    ['2028-02-01', '2028-02-29', 30, 41.67],
    ['2025-01-15', '2025-02-14', 30, 41.67],
    ['2025-01-31', '2025-03-01', 32, 44.44], // 31.1. (als 30.) bis 2.3.
    ['2025-01-01', '2025-12-31', 360, 500],
    ['2028-01-01', '2028-12-31', 360, 500],
    ['2025-12-16', '2026-01-15', 30, 41.67],
    // Folgen der Definition: der 30. vor einem 31. zählt keinen Tag, der letzte Februartag drei bzw. zwei.
    ['2025-01-01', '2025-01-30', 29, 40.28],
    ['2025-02-01', '2025-02-27', 27, 37.5],
    ['2025-02-28', '2025-02-28', 3, 4.17],
    ['2028-02-29', '2028-02-29', 2, 2.78],
  ])('%s bis und mit %s: %i Tage, CHF %d', (von, bis, tage, zins) => {
    const r = lauf(von, bis);
    expect([r.tageTotal, r.zinsTotal]).toEqual([tage, zins]);
  });

  it.each(['2025-01-30', '2025-01-31', '2025-02-01', '2025-02-28', '2025-04-30'])('Teilzahlung am %s: die Perioden ergeben zusammen den ganzen Zeitraum', (datum) => {
    const r = lauf('2025-01-01', '2025-12-31', [{ typ: 'teilzahlung', datum, betrag: 4000 }]);
    expect(r.segmente).toHaveLength(2);
    expect(r.tageTotal).toBe(360);
  });

  it('eine Periode ohne Zinstag erscheint mit 0 Tagen und ohne Zins; Tage und Zins bleiben gleich', () => {
    const r = lauf('2025-01-01', '2025-03-31', [{ typ: 'teilzahlung', datum: '2025-01-29', betrag: 1000 }, { typ: 'teilzahlung', datum: '2025-01-30', betrag: 2000 }]);
    expect(r.segmente.map((s) => [s.von, s.bis, s.tage])).toEqual([
      ['01.01.2025', '29.01.2025', 29], ['30.01.2025', '30.01.2025', 0], ['31.01.2025', '31.03.2025', 61],
    ]);
    expect(r.segmente[1].zins).toBe(0);
    expect(r.tageTotal).toBe(90);
    expect(r.rechenweg.some((x) => x.beschreibung === 'Zins vom 30.01.2025 bis und mit 30.01.2025 (0 Tage)')).toBe(true);
  });

  it('die Annahme nennt Quelle, Zählweise und die nicht gerechnete Februar-Variante', () => {
    const a = lauf('2025-03-01', '2025-03-31').annahmen.join(' ');
    expect(a).toContain('ISDA 2006, Ziff. 4.16(g)');
    expect(a).toContain('jeder volle Kalendermonat 30');
    expect(a).toContain('vom ersten Zinstag bis zum Tag nach dem letzten Zinstag');
    expect(a).toContain('30E/360 (ISDA)');
  });
});

describe('Datum fehlt oder ist unmöglich: Meldung statt Betrag (Art. 104 OR; FB RV-140, B3-04)', () => {
  const zahlung = (datum: string) => ({ typ: 'teilzahlung' as const, datum, betrag: 1000 });
  it.each([
    ['Verzugsbeginn', { verzugsbeginn: '' }], ['Verzugsbeginn', { verzugsbeginn: '2025-02-30' }], ['Stichtag', { stichtag: '' }],
    ['Teilzahlung 1', { ereignisse: [zahlung('')] }],
    ['Teilzahlung 2', { ereignisse: [zahlung('2023-05-01'), zahlung('2023-02-31')] }],
    ['Satzänderung 1', { ereignisse: [{ typ: 'satzaenderung' as const, datum: '', satz: 8 }] }],
  ])('%s: %j', (feld, over) => {
    const r = berechneVerzugszins(base(over));
    expect(r.status).toBe('unzulaessig');
    expect(r.ergebnis).toBe(`Kein Ergebnis: Datum fehlt oder ist ungültig (${feld}).`);
    expect(r.datumFehler).toBeDefined();
  });
});

describe('Exakte Rappen (Art. 104 OR; FB RV-35)', () => {
  it('halbe Rappen runden auf: 1\'058.50 zu 5 % für einen Tag = 0.145 → 0.15', () => {
    expect(berechneVerzugszins(base({ kapital: 1058.5, verzugsbeginn: '2025-03-10', stichtag: '2025-03-11' })).zinsTotal).toBe(0.15);
  });

  it('Raster 1.00–20\'000.00 in 50-Rappen-Schritten, je 1/73/146/365 Tage: jeder halbe Rappen richtig', () => {
    let faelle = 0;
    const falsch: number[] = [];
    for (const [tage, stichtag] of [[1, '2025-01-01'], [73, '2025-03-14'], [146, '2025-05-26'], [365, '2025-12-31']] as const) {
      for (let rp = 100; rp <= 2_000_000; rp += 50) {
        if ((rp * 5 * tage) % 36500 !== 18250) continue; // Zins genau auf einem halben Rappen
        faelle++;
        const r = berechneVerzugszins(base({ kapital: rp / 100, verzugsbeginn: '2024-12-31', stichtag }));
        if (Math.round(r.zinsTotal * 100) !== (rp * 5 * tage - 18250) / 36500 + 1) falsch.push(rp);
      }
    }
    expect(faelle).toBe(40272);
    expect(falsch).toEqual([]);
  }, 120_000);

  it('Zins- und Kapitalteil ergeben die Zahlung; «Total offen» bezahlt lässt nichts stehen', () => {
    for (let k = 1000; k < 1400; k += 7.35) {
      const ereignisse = [{ typ: 'teilzahlung' as const, datum: '2023-04-11', betrag: 146 }, { typ: 'teilzahlung' as const, datum: '2023-08-19', betrag: 333.35 }];
      const r = berechneVerzugszins(base({ kapital: k, zinssatzProzent: 6.25, ereignisse }));
      const rp = (t: string) => Math.round(Number(t.replace(/'/g, '')) * 100);
      const zeilen = r.rechenweg.filter((s) => s.beschreibung.startsWith('Teilzahlung'));
      const teile = zeilen.map((s) => [...s.zwischenergebnis!.matchAll(/\(CHF ([\d'.]+)\)/g)].map((m) => rp(m[1])));
      expect(teile.map(([z, kap]) => z + kap)).toEqual([14600, 33335]);
      expect(teile[0][0] + teile[1][0]).toBe(Math.round(r.zinsGetilgt * 100));
      const voll = berechneVerzugszins(base({ kapital: k, zinssatzProzent: 6.25, ereignisse: [...ereignisse, { typ: 'teilzahlung', datum: '2024-01-01', betrag: r.totalOffen }] }));
      expect([voll.kapitalOffen, voll.zinsOffen, voll.totalOffen]).toEqual([0, 0, 0]);
    }
  });

  it('Rechenweg nennt die Rundung und, wo nötig, die Summe der einzeln gerundeten Perioden', () => {
    const ereignisse = Array.from({ length: 9 }, (_, i) => ({ typ: 'satzaenderung' as const, datum: `2025-03-${12 + i}`, satz: 5 }));
    const r = berechneVerzugszins(base({ kapital: 1000, verzugsbeginn: '2025-03-10', stichtag: '2025-03-20', ereignisse }));
    expect(r.rechenweg.at(-1)!.zwischenergebnis).toContain('kaufmännisch auf den Rappen');
    expect(r.rechenweg.at(-1)!.zwischenergebnis).toContain('ergeben darum zusammen CHF 1.40.');
    expect(berechneVerzugszins(base({})).rechenweg.at(-1)!.zwischenergebnis).not.toContain('ergeben darum zusammen');
  });
});
