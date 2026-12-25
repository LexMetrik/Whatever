// RV-271: summarisches Verfahren vor der einzigen kantonalen Instanz (SG, AR, AI) im Instanzenzug und Kantonsvergleich;
// dazu die Bedingung der MwSt.-Aussage SZ. Erwartungswerte von Hand aus dem amtlichen Wortlaut (Abruf 25.12.2026).
import { describe, expect, it } from 'vitest';
import {
  berechneInstanzenzug, berechneMwstParteientschaedigung, berechneProzesskosten, KANTONE, MATERIEN, prozesskostenBericht, rahmenVermerke, vergleichAlleKantone,
  type KantonCode, type PostenErgebnis,
} from '../lib/prozesskosten';

const ALLE = { schlichtung: true, erstinstanz: true, rechtsmittel: true, bundesgericht: true };
const KANTONAL = { schlichtung: false, erstinstanz: true, rechtsmittel: true, bundesgericht: false };
const rahmen = (p: PostenErgebnis) => (p.ergebnis && !p.ergebnis.deterministisch ? [p.ergebnis.vonChf, p.ergebnis.bisChf] : undefined);
const EINZELRICHTER = { SG: '300–5000 (Art. 10 Ziff. 211)', AR: '30–2000 (Art. 16 Abs. 1)', AI: '300–5000 für Endentscheide (Art. 12 lit. a)' } as const;
const DREI = Object.keys(EINZELRICHTER) as (keyof typeof EINZELRICHTER)[];

describe('RV-271 · Instanzenzug: je Fall der Norm eine Summe mit der Gebühr der einzigen Instanz', () => {
  const klar = 'eine kantonale Instanz (Kantonsgericht, Rechtsschutz in klaren Fällen)';
  const hg = 'eine kantonale Instanz (Handelsgericht)';
  const ar = 'eine kantonale Instanz (Rechtsschutz in klaren Fällen oder vorsorgliche Massnahmen)';
  const end = 'eine kantonale Instanz (Endentscheid)';
  const vm = 'eine kantonale Instanz (vorsorgliche Massnahmen)';
  // Erhöhung: über 50 000 auf 200 %, über 100 000 auf 300 % (SG Art. 11 GKV, AR Art. 20, AI Art. 15); nicht für AI Art. 12 lit. b.
  it.each<[KantonCode, number, boolean, [string, number, number][]]>([
    ['SG', 20_000, false, [[klar, 300, 5000], [hg, 300, 3000]]],
    ['SG', 80_000, false, [[klar, 300, 10_000], [hg, 300, 3000]]],
    ['SG', 0, true, [[klar, 300, 5000], [hg, 300, 3000]]],
    ['AR', 20_000, false, [[ar, 30, 2000]]],
    ['AR', 200_000, false, [[ar, 30, 6000]]],
    ['AI', 20_000, false, [[end, 300, 5000], [vm, 200, 3000]]],
    ['AI', 200_000, false, [[end, 300, 15_000], [vm, 200, 3000]]],
  ])('%s, Streitwert %i, nv=%s', (kanton, sw, nv, soll) => {
    const z = berechneInstanzenzug(kanton, sw, 'allgemein', 'summarisch', KANTONAL, nv);
    expect(z.weitereSummen.map((s) => [s.titel, s.gesamtGk?.vonChf, s.gesamtGk?.bisChf])).toEqual(soll);
    // Parteientschädigung wie erste Instanz; der Zuschlag vor der einzigen Instanz steht im Hinweis.
    const pe = rahmen(z.stufen[0].ergebnis.parteientschaedigung);
    for (const s of z.weitereSummen) if (pe) expect([s.gesamtPe?.vonChf, s.gesamtPe?.bisChf]).toEqual(pe);
    const b = prozesskostenBericht(berechneProzesskosten({ kanton, streitwertCHF: sw, phase: 'entscheid', materie: 'allgemein', instanz: 'rechtsmittel', verfahren: 'summarisch', nichtVermoegensrechtlich: nv }), { instanzenzug: z });
    for (const [titel] of soll) expect(b.rechenweg.at(-1)!.zwischenergebnis).toContain(titel.slice(1));
    expect(b.warnungen).toContain(z.einzigeInstanz);
    expect(b.warnungen.join(' ')).toContain(EINZELRICHTER[kanton as keyof typeof EINZELRICHTER]);
  });
});

describe('RV-271 · kein Weg zeigt SG, AR, AI im summarischen Verfahren erster Instanz ohne den Rahmen der einzigen Instanz', () => {
  it('Kantonsvergleich und Instanzenzug, alle Materien', () => {
    for (const { wert: materie } of MATERIEN) for (const nv of [false, true]) for (const sw of [0, 20_000, 60_000, 300_000]) {
      const liste = vergleichAlleKantone(sw, 'entscheid', materie, 'erstinstanz', 'summarisch', nv);
      const vermerke = rahmenVermerke(liste).join(' ');
      for (const k of DREI) {
        if (liste.find((r) => r.kanton === k)!.gerichtskosten.kostenlos) { expect(vermerke).not.toContain(EINZELRICHTER[k]); continue; }
        expect(vermerke).toContain(EINZELRICHTER[k]);
        for (const wahl of [ALLE, { ...ALLE, rechtsmittel: false }]) expect(berechneInstanzenzug(k, sw, materie, 'summarisch', wahl, nv).hinweise.join(' ')).toContain(EINZELRICHTER[k]);
      }
      expect(vermerke.includes('Art. 15 HonO') && vermerke.includes('Art. 12 AnwHV')).toBe(!nv);
    }
  });
  it('nur im summarischen Verfahren erster Instanz und nur in diesen drei Kantonen', () => {
    for (const k of KANTONE) for (const verfahren of ['ordentlich', 'vereinfacht', 'summarisch'] as const) for (const instanz of ['erstinstanz', 'rechtsmittel', 'handelsgericht', 'bundesgericht'] as const) {
      const v = berechneProzesskosten({ kanton: k, streitwertCHF: 20_000, phase: 'entscheid', materie: 'allgemein', instanz, verfahren }).gerichtskosten.vermerkEinzigeInstanz ?? '';
      expect(/einzige kantonale Instanz/.test(v), `${k} ${verfahren} ${instanz}`).toBe((DREI as string[]).includes(k) && verfahren === 'summarisch' && instanz === 'erstinstanz');
    }
  });
  it('Karte: der Rahmen steht im Tarifhinweis und nicht ein zweites Mal in der Hinweisliste', () => {
    for (const kanton of DREI) {
      const r = berechneProzesskosten({ kanton, streitwertCHF: 60_000, phase: 'entscheid', materie: 'allgemein', verfahren: 'summarisch' });
      expect(r.gerichtskosten.quelle.hinweis).toContain(EINZELRICHTER[kanton]);
      expect(r.hinweise.join(' ')).not.toContain(EINZELRICHTER[kanton]);
    }
  });
});

it('AI: für vorsorgliche Massnahmen bleibt der ausgewiesene Rahmen (Art. 12 lit. b GGV)', () => {
  const h = berechneProzesskosten({ kanton: 'AI', streitwertCHF: 20_000, phase: 'entscheid', materie: 'allgemein', verfahren: 'summarisch' }).gerichtskosten.quelle.hinweis;
  expect(h).not.toContain('Dann gilt nicht der ausgewiesene Rahmen');
  expect(h).toContain('unverändert bleibt es bei 200–3000 für vorsorgliche Massnahmen');
});

it('SZ: MwSt. nur bei pauschaler Zusprechung enthalten (§ 2 Abs. 2 GebT); VS ohne Bedingung (Art. 27 Abs. 5 GTar)', () => {
  const texte = (kanton: KantonCode) => {
    const r = berechneProzesskosten({ kanton, streitwertCHF: 100_000, phase: 'entscheid', materie: 'allgemein' });
    const m = berechneMwstParteientschaedigung(r.parteientschaedigung);
    return [r.hinweise.find((h) => h.includes('MwSt. ist'))!, m.hinweis, prozesskostenBericht(r, { mwst: m }).rechenweg.find((s) => s.beschreibung.includes('inkl. MwSt'))!.zwischenergebnis];
  };
  for (const t of texte('SZ')) expect(t).toContain('sofern das Gericht sie pauschal zuspricht');
  for (const t of texte('VS')) expect(t).not.toContain('pauschal');
});
