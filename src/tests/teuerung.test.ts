import { describe, it, expect } from 'vitest';
import { berechneTeuerung, basisAuto, indexWert, LIK_LETZTER_MONAT } from '../lib/teuerung';
import { LIK_REIHEN } from '../data/likReihe';

// Akzeptanztests LIK-Teuerungsrechner (Konzept-Bericht 5.6.2026).
// Spotchecks = im Bericht amtlich belegte Indexstände (Basis Dez 2020 = 100).

describe('LIK-Datenreihe (amtliche Spotchecks)', () => {
  it('Reihen-Werte decken sich mit den BFS-Medienmitteilungen', () => {
    const r = LIK_REIHEN['2020-12'];
    expect(r['2022-12']).toBe(104.4);
    expect(r['2023-12']).toBe(106.2);
    expect(r['2024-12']).toBe(106.9);
    expect(r['2025-04']).toBe(107.5);
    expect(r['2025-11']).toBe(107.0);
    expect(r['2025-12']).toBe(106.9);
    expect(r['2026-04']).toBe(108.1); // = 101.1 auf Basis Dez 2025
    expect(LIK_REIHEN['2025-12']['2026-04']).toBe(101.1);
    expect(LIK_LETZTER_MONAT >= '2026-05').toBe(true);
  });

  it('jede Basis startet mit 100.0 am Basismonat; Reihen lückenlos monoton im Schlüssel', () => {
    for (const [basis, reihe] of Object.entries(LIK_REIHEN)) {
      expect(reihe[basis], basis).toBe(100.0);
      const monate = Object.keys(reihe).sort();
      expect(monate[0]).toBe(basis);
      // lückenlos: Anzahl = Monatsdifferenz + 1
      const [j0, m0] = monate[0].split('-').map(Number);
      const [j1, m1] = monate[monate.length - 1].split('-').map(Number);
      expect(monate.length, basis).toBe((j1 - j0) * 12 + (m1 - m0) + 1);
    }
  });
});

describe('Teuerungsrechner – Berechnung', () => {
  it('Basis-AUTO wählt die jüngste gemeinsame Originalbasis (wie der BFS-Rechner)', () => {
    expect(basisAuto('2022-12', '2026-04')).toBe('2020-12');
    expect(basisAuto('2007-10', '2012-03')).toBe('2005-12');
    expect(basisAuto('1995-01', '2026-01')).toBe('1993-05');
  });

  it('Praxisbeispiel des Berichts: Okt 2007 → März 2012 ergibt +2.0 % (Basis Dez 2005)', () => {
    expect(indexWert('2005-12', '2007-10')).toBe(101.9);
    expect(indexWert('2005-12', '2012-03')).toBe(103.9);
    const r = berechneTeuerung({ modus: 'indexmiete', betrag: 2500, vonMonat: '2007-10', bisMonat: '2012-03' });
    expect(r.prozent).toBe(2.0);
    expect(r.basis).toBe('2005-12');
    // 2500 × 103.9/101.9 = 2549.0677… → 5-Rappen-Rundung
    expect(r.betragNeu).toBe(2549.05);
  });

  it('generisch: Rappen-Rundung; Senkung erzeugt Mietsenkungs-Warnung (Art. 17 Abs. 2 VMWG)', () => {
    const g = berechneTeuerung({ modus: 'generisch', betrag: 548, vonMonat: '2022-12', bisMonat: '2024-12' });
    expect(g.betragNeu).toBe(Math.round(548 * (106.9 / 104.4) * 100) / 100);
    const senkung = berechneTeuerung({ modus: 'indexmiete', betrag: 2000, vonMonat: '2025-04', bisMonat: '2025-12' });
    expect(senkung.prozent).toBeLessThan(0);
    expect(senkung.warnungen.join()).toMatch(/Senkungspflicht/);
  });

  it('Unterhalt: Normverweise 286/128 ZGB + November-Praxis-Hinweis', () => {
    const u = berechneTeuerung({ modus: 'unterhalt', betrag: 1200, vonMonat: '2023-11', bisMonat: '2025-11' });
    expect(u.normverweise.map((n) => n.artikel)).toContain('Art. 286 ZGB');
    expect(u.warnungen.join()).toMatch(/NOVEMBER des Vorjahres/);
    expect(u.betragNeu).toBe(Math.round(1200 * (107.0 / indexWert('2020-12', '2023-11')!) * 20) / 20);
  });

  it('Validierung: Zukunftsmonat, vertauschte Monate, Betrag 0', () => {
    expect(() => berechneTeuerung({ modus: 'generisch', betrag: 100, vonMonat: '2025-01', bisMonat: '2099-01' })).toThrow(/hier noch nicht hinterlegt/);
    expect(() => berechneTeuerung({ modus: 'generisch', betrag: 100, vonMonat: '2025-01', bisMonat: '2024-01' })).toThrow(/vor dem Zielmonat/);
    expect(() => berechneTeuerung({ modus: 'generisch', betrag: 0, vonMonat: '2024-01', bisMonat: '2025-01' })).toThrow(/grösser als 0/);
    expect(() => berechneTeuerung({ modus: 'generisch', betrag: 100, vonMonat: '1950-01', bisMonat: '2025-01' })).toThrow(/ab September 1966/);
  });

  it('deterministisch + basisinvariant: Verhältnis 2020er-Basis ≈ 2005er-Basis (±Rundung)', () => {
    const a = berechneTeuerung({ modus: 'generisch', betrag: 1000, vonMonat: '2021-06', bisMonat: '2024-06' });
    const b = berechneTeuerung({ modus: 'generisch', betrag: 1000, vonMonat: '2021-06', bisMonat: '2024-06' });
    expect(a).toEqual(b);
    const r2020 = indexWert('2020-12', '2024-06')! / indexWert('2020-12', '2021-06')!;
    const r2005 = indexWert('2005-12', '2024-06')! / indexWert('2005-12', '2021-06')!;
    expect(Math.abs(r2020 - r2005)).toBeLessThan(0.002); // gerundete Reihen: ±0.1-Punkt-Effekt
  });
});

// ─── Teuerung nach Norm (RECHTSLOGIK 25.12.2026; FB RV-29: B3-06, AV-03) ──
describe('Indexmiete: höchstens die Zunahme des Landesindexes (Art. 17 Abs. 1 VMWG)', () => {
  const miete = (betrag: number, vonMonat: string, bisMonat: string, rundung?: '0.01' | '0.05' | '1') =>
    berechneTeuerung({ modus: 'indexmiete', betrag, vonMonat, bisMonat, rundung });

  // Index 100.0 → 108.2 (Basis Dez 2020): 1'234 × 108.2 ÷ 100.0 = 1'335.188
  it.each([[undefined, 1335.15], ['0.05', 1335.15], ['0.01', 1335.18], ['1', 1335]] as const)(
    'Rundung %s: abgerundet, nie über 1335.188', (rundung, soll) => {
      expect(indexWert('2020-12', '2026-07')).toBe(108.2);
      const r = miete(1234, '2020-12', '2026-07', rundung);
      expect(r.betragNeu).toBe(soll);
      expect(r.rechenweg.at(-1)!.beschreibung).toContain('abgerundet auf');
    });

  it('ein aufgehender Betrag bleibt stehen (2000 × 1.082 = 2164.00)', () => {
    expect(miete(2000, '2020-12', '2026-07').betragNeu).toBe(2164);
  });

  it('Senkung (Art. 17 Abs. 2 VMWG): die volle Senkung wird weitergegeben', () => {
    // Index 107.5 → 106.9: 2'000 × 106.9 ÷ 107.5 = 1988.837 → 1988.80 (kaufmännisch 1988.85)
    expect(miete(2000, '2025-04', '2025-12').betragNeu).toBe(1988.8);
  });

  it('ohne Zunahme des Indexes bleibt der Mietzins gleich, auch wenn er nicht auf 5 Rappen lautet', () => {
    // Dezember 2024 und Dezember 2025: je 106.9 Punkte
    expect(miete(1234.57, '2024-12', '2025-12').betragNeu).toBe(1234.57);
  });

  it('die übrigen Modi runden weiter kaufmännisch', () => {
    expect(berechneTeuerung({ modus: 'unterhalt', betrag: 1234, vonMonat: '2020-12', bisMonat: '2026-07' }).betragNeu).toBe(1335.2);
  });
});

describe('Offenlegung der Prozentzahl und der hinterlegten Reihe', () => {
  it('Prozent beruht auf gerundeten Indexständen (Aug 2022 → Aug 2023: 1.5 % statt amtlich 1.6 %)', () => {
    const r = berechneTeuerung({ modus: 'generisch', betrag: 1000, vonMonat: '2022-08', bisMonat: '2023-08' });
    expect(r.prozent).toBe(1.5);
    expect(r.annahmen.join(' ')).toContain('veröffentlichte Teuerungsrate kann davon abweichen');
  });
});

describe('Indexmiete: Begründung je Fall (Art. 17 Abs. 1 und 2 VMWG, Fassung 1.10.2025; Art. 269b OR)', () => {
  const fall = (betrag: number, vonMonat: string, bisMonat: string, rundung?: '0.01' | '0.05' | '1') => {
    const r = berechneTeuerung({ modus: 'indexmiete', betrag, vonMonat, bisMonat, rundung });
    return { betrag: r.betragNeu, annahmen: r.annahmen.join(' '), schritt: r.rechenweg.at(-1)!.beschreibung };
  };
  it('Erhöhung: abgerundet; die Grenze gilt nach dem Wortlaut für Wohnungen, Geschäftsräume sind offengelegt', () => {
    const f = fall(1234, '2020-12', '2026-07');
    expect(f.annahmen).toContain('abgerundet, damit die Erhöhung die Zunahme des Landesindexes nicht übersteigt');
    expect(f.annahmen).toContain('nach dem Wortlaut für Wohnungen (Art. 17 Abs. 1 VMWG)');
    expect(f.annahmen).toContain('Geschäftsräume');
  });
  it('Senkung: mit der Senkung begründet, nicht mit der Erhöhung', () => {
    const f = fall(1800, '2024-05', '2025-12'); // 107.7 → 106.9: 1786.63
    expect(f.betrag).toBe(1786.6);
    expect(f.annahmen).toContain('damit die Senkung ganz weitergegeben wird');
    expect(f.annahmen).not.toContain('Erhöhung');
  });
  it('Erhöhung unter einem Rundungsschritt: der Zins bleibt, von Abrunden ist keine Rede', () => {
    const f = fall(200.5, '2023-04', '2023-07', '1');
    expect(f.betrag).toBe(200.5);
    expect(f.schritt).toContain('bisheriger Mietzins bleibt');
    expect(f.annahmen).toContain('die Erhöhung in Franken ist aber kleiner als ein Rundungsschritt');
    expect(`${f.annahmen} ${f.schritt}`).not.toContain('abgerundet');
  });
  it('kleiner als der Rundungsschritt ist die Erhöhung in Franken, nicht der Indexanstieg', () => {
    const f = fall(107.1, '1996-05', '1997-05', '1'); // 103.2 → 103.8: 107.72, also CHF 0.62 mehr
    expect(f.betrag).toBe(107.1);
    expect(f.annahmen).toContain('Der Landesindex ist gestiegen, die Erhöhung in Franken ist aber kleiner als ein Rundungsschritt; der bisherige Mietzins bleibt stehen.');
  });
  it('gleicher Index: der Mietzins bleibt unverändert', () => {
    expect(fall(1234.57, '2024-12', '2025-12').annahmen).toContain('steht in beiden Monaten gleich');
  });
  it('aufgehender Betrag: kein Abrunden behauptet', () => {
    const f = fall(2000, '2020-12', '2026-07');
    expect(f.schritt).toContain('geht ohne Rundung auf');
    expect(f.annahmen).not.toContain('abgerundet');
  });
});

describe('Ganzzahlige Rechnung (Art. 17 Abs. 1 VMWG; Prüfer-Mutation T04)', () => {
  // Alle Monatspaare der Basis Dezember 2020 gegen eine unabhängige BigInt-Rechnung.
  const reihe = LIK_REIHEN['2020-12'];
  const monate = Object.keys(reihe).filter((m) => m < '2025-12').sort();
  it.each([['indexmiete', 5n], ['generisch', 1n]] as const)('%s: exakt über alle Monatspaare', (modus, schritt) => {
    const falsch: string[] = [];
    for (const von of monate) for (const bis of monate) {
      if (von >= bis) continue;
      for (const rp of [99750, 100000, 117750, 119770, 150050, 250000]) {
        const z = BigInt(rp) * BigInt(Math.round(reihe[bis] * 10));
        const n = BigInt(Math.round(reihe[von] * 10)) * schritt;
        const ab = (z / n) * schritt;
        const soll = modus === 'generisch' ? (2n * z + n) / (2n * n) : reihe[bis] >= reihe[von] && ab < BigInt(rp) ? BigInt(rp) : ab;
        const ist = berechneTeuerung({ modus, betrag: rp / 100, vonMonat: von, bisMonat: bis }).betragNeu;
        if (ist !== Number(soll) / 100) falsch.push(`${rp} ${von} ${bis}: ${ist} statt ${soll}`);
      }
    }
    expect(falsch).toEqual([]);
  }, 120_000);
});

describe('Indexbasis (BFS-Tabelle): keine falsche Schranke', () => {
  it('andere Basis kann abweichen; der Text nennt keine Zahl', () => {
    const r = berechneTeuerung({ modus: 'generisch', betrag: 2000, vonMonat: '2017-03', bisMonat: '2026-04' });
    expect(r.betragNeu).toBe(2164.85); // Basis 2015-12
    expect(Math.round(2000 * indexWert('2005-12', '2026-04')! / indexWert('2005-12', '2017-03')! * 100) / 100).toBe(2168.63);
    expect(r.annahmen.join(' ')).toContain('Auf einer anderen Basis kann ein leicht abweichender Betrag herauskommen');
    expect(r.annahmen.join(' ')).not.toContain('±');
  });
});
