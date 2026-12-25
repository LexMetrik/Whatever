import { describe, it, expect } from 'vitest';
import { berechneVerzugszins, formatCHF } from '../lib/verzugszins';
import type { VerzugszinsInput } from '../lib/verzugszins';

// DEKLARIERTE ÄNDERUNG (25.12.2026, §6.3): Bei der Mahnung ist der erste Zinstag der FOLGETAG des
// Eintreffens (Art. 102 Abs. 1 OR). Die Eingabedaten liegen darum einen Tag früher; Zinslauf und Soll-Beträge bleiben.
const base = (over: Partial<VerzugszinsInput>): VerzugszinsInput => ({
  kapital: 10000,
  verzugsbeginn: '2022-12-31', // erster Zinstag 1.1.2023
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
    const r = berechneVerzugszins(base({ verzugsbeginn: '2023-01-09', stichtag: '2023-04-10', methode: '30E360' }));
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
      verzugsbeginn: '2022-12-31', stichtag: '2024-06-27', methode: 'act360',
      ereignisse: [{ typ: 'satzaenderung', datum: '2023-12-27', satz: 10 }],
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
    kapital: 10000, verzugsbeginn: '2023-12-31', stichtag: '2025-01-01',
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
    expect(r.segmente[0]).toMatchObject({ tage: 182, satz: 5, zins: 249.32 });
    expect(r.segmente[1]).toMatchObject({ tage: 184, satz: 8, zins: 403.29 });
    // Ungerundet (RV-80): 249.31507 + 10'000 × 8 % × 184/365 (= 403.28767) = 652.60274.
    expect(r.zinsTotal).toBe(652.6);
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
  // Eingang 10.3.2025, Zins ab 11.3.; bis 31.3. = 20 Tage: 10'000 × 5 % × 20/365 = 27.397 → 27.40 (vorher 21 Tage: 28.77).
  it.each(['mahnung', 'klage'] as const)('%s: Zins ab dem Folgetag des Eintreffens', (beginnTyp) => {
    const r = berechneVerzugszins(base({ beginnTyp, verzugsbeginn: '2025-03-10', stichtag: '2025-03-31' }));
    expect(r.ersterZinstag).toBe('11.03.2025');
    expect(r.tageTotal).toBe(20);
    expect(r.zinsTotal).toBe(27.4);
  });

  it('Zahlung am Tag des Eintreffens mindert das Kapital, statt ignoriert zu werden', () => {
    // 10'000 − 4'000 = 6'000 × 5 % × 20/365 = 16.438 → 16.44
    const r = berechneVerzugszins(base({
      verzugsbeginn: '2025-03-10', stichtag: '2025-03-31',
      ereignisse: [{ typ: 'teilzahlung', datum: '2025-03-10', betrag: 4000 }],
    }));
    expect(r.kapitalOffen).toBe(6000);
    expect(r.zinsTotal).toBe(16.44);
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
    // 10.3.–31.3. = 21 Tage: 10'000 × 5 % × 21/365 = 28.767 → 28.77
    const r = rueck({ beginnTyp: 'anhebung' });
    expect(r.status).toBe('ok');
    expect(r.ersterZinstag).toBe('10.03.2025');
    expect(r.zinsTotal).toBe(28.77);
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
    const r = berechneVerzugszins(base({ kapital: 1000, verzugsbeginn: '2025-03-10', stichtag: '2025-03-21', ereignisse }));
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
    ["10'000.00 am 11.3.2026", 10000, '2026-03-11', 10500],     // 365 Tage: 500.00
    ["1'000.00 am 21.3.2025", 1000, '2025-03-21', 1001.37],     // 1.3699: aufgerundet bezahlt
    ["1'000.00 am 18.3.2025", 1000, '2025-03-18', 1000.96],     // 7 Tage 0.9589: aufgerundet bezahlt
    ["1'000.00 am 20.3.2025", 1000, '2025-03-20', 1001.23],     // 9 Tage 1.2329: abgerundet bezahlt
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
