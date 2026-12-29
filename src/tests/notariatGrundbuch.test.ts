// ─── Notariats- & Grundbuchkosten-Engine ───────────────────────────────────
import { describe, expect, it } from 'vitest';
import { berechneNotariatGrundbuch, vergleichNotariatGrundbuch, ngPostenText, notariatGrundbuchBericht, type NgPosten } from '../lib/notariatGrundbuch';
import { NOTARIAT, GRUNDBUCH, HANDAENDERUNGSSTEUER } from '../data/tarif/notariat-grundbuch';
import { GRUNDPFAND } from '../data/tarif/grundpfand';
import { KANTONE, type KantonCode } from '../data/tarif/typen';

const det = (p: NgPosten): number => {
  const e = p.ergebnis;
  if (!e.deterministisch) throw new Error('kein deterministischer Betrag');
  return e.betragChf;
};

describe('Notariat/Grundbuch — amtliche Stützstellen bei Kaufpreis CHF 1 Mio', () => {
  const bei1Mio = (kanton: KantonCode) => berechneNotariatGrundbuch({ kanton, kaufpreisCHF: 1_000_000 });

  it('Beurkundung (Notariat) — deterministische Tarife', () => {
    expect(det(bei1Mio('ZH').beurkundung)).toBe(1000);   // 1‰
    expect(det(bei1Mio('LU').beurkundung)).toBe(2750);   // Staffel 3‰/2,5‰
    expect(det(bei1Mio('OW').beurkundung)).toBe(1900);
    expect(det(bei1Mio('NW').beurkundung)).toBe(1850);
    expect(det(bei1Mio('GL').beurkundung)).toBe(1700);
    expect(det(bei1Mio('AG').beurkundung)).toBe(3200);
    expect(det(bei1Mio('TI').beurkundung)).toBe(3875);
    expect(det(bei1Mio('SG').beurkundung)).toBe(2000);
    expect(det(bei1Mio('SZ').beurkundung)).toBe(900);    // 0,9‰
    expect(det(bei1Mio('AR').beurkundung)).toBe(1000);   // kombiniert N+G
  });

  it('Beurkundung UR — kein amtlicher Tarif, nicht gerechnet (RL-26, W-14, RB 9.2311 Art. 38 Abs. 3)', () => {
    const p = bei1Mio('UR').beurkundung;
    expect(p.ergebnis.deterministisch).toBe(false);
    expect(p.ergebnis).not.toHaveProperty('vonChf');
    expect(p.ergebnis).not.toHaveProperty('bisChf');
    expect(p.quelle.hinweis).toContain('RB 9.2311');
    expect(p.quelle.hinweis).toContain('erfragen');
    expect(ngPostenText(p)).toBe('nach Vereinbarung/Aufwand');
    expect(bei1Mio('UR').gesamtGebuehren).toBeNull();
  });

  it('Grundpfand UR — nur Eintragsgebühr nach amtlichem Grundbuchgebührentarif (RL-26, Auflage A1)', () => {
    // Grundbuchgebührentarif UR (4.12.2024, in Kraft 1.1.2025) Art. 5 Abs. 1 und 2: 2‰, min 70, max 10'000
    const ur = (pfandsummeCHF: number) =>
      berechneNotariatGrundbuch({ kanton: 'UR', kaufpreisCHF: 1_000_000, mitGrundpfand: true, pfandsummeCHF }).grundpfand!;
    expect(det(ur(20_000))).toBe(70);          // Minimum greift (2‰ = 40)
    expect(det(ur(1_000_000))).toBe(2000);     // 2‰
    expect(det(ur(6_000_000))).toBe(10000);    // Deckel greift (2‰ = 12'000)
    expect(ur(1_000_000).quelle.hinweis).toContain('Nur Eintragsgebühr');
    expect(ur(1_000_000).quelle.quelleUrl).not.toContain('urilaw');
  });

  it('Grundbuch — deterministische Tarife', () => {
    expect(det(bei1Mio('ZH').grundbuch)).toBe(1000);
    expect(det(bei1Mio('LU').grundbuch)).toBe(2000);     // 2‰
    expect(det(bei1Mio('GL').grundbuch)).toBe(3500);     // 3,5‰
    expect(det(bei1Mio('AG').grundbuch)).toBe(4000);     // 4‰
    expect(det(bei1Mio('SH').grundbuch)).toBe(6000);     // 6‰
    expect(det(bei1Mio('TI').grundbuch)).toBe(12000);    // 12‰ auf Gesamtwert (ab 1.1.2027)
    expect(det(bei1Mio('OW').grundbuch)).toBe(1500);
    expect(det(bei1Mio('NW').grundbuch)).toBe(1000);
    expect(det(bei1Mio('NE').grundbuch)).toBe(1360);     // 1,5‰/0,8‰
    expect(det(bei1Mio('GE').grundbuch)).toBe(2100);     // 0,21 %
    expect(det(bei1Mio('BE').grundbuch)).toBe(200);      // Fix
    expect(det(bei1Mio('FR').grundbuch)).toBe(120);      // Fix
    expect(det(bei1Mio('BL').grundbuch)).toBe(300);      // Fix
  });

  it('Handänderungssteuer — Satz × Kaufpreis bzw. keine', () => {
    const h = (k: KantonCode) => berechneNotariatGrundbuch({ kanton: k, kaufpreisCHF: 1_000_000, mitHandaenderungssteuer: true }).handaenderungssteuer!;
    expect(det(h('BE'))).toBe(18000);   // 1,8 %
    expect(det(h('SO'))).toBe(22000);   // 2,2 %
    expect(det(h('BS'))).toBe(30000);   // 3 %
    expect(det(h('BL'))).toBe(25000);   // 2,5 %
    expect(det(h('NE'))).toBe(33000);   // 3,3 %
    expect(det(h('VS'))).toBe(13000);   // pauschal-stufig 1,3 %
    expect(det(h('JU'))).toBe(25000);   // 2,5 % bis 1 Mio
    // Fachänderung 25.12.2026: keine Handänderungssteuer → CHF 0 (vorher fälschlich «nicht bezifferbar»)
    for (const k of ['ZH', 'UR', 'SZ', 'GL', 'ZG', 'SH', 'AG', 'TI'] as const) { // SZ: SRSZ 172.500 per 1.1.2009 aufgehoben
      expect(det(h(k)), k).toBe(0);
      expect(ngPostenText(h(k)), k).toBe('CHF 0');
    }
  });

  it('Gesamtkosten = Beurkundung + Grundbuch (+ Grundpfand)', () => {
    const r = berechneNotariatGrundbuch({ kanton: 'ZH', kaufpreisCHF: 1_000_000 });
    expect(r.gesamtGebuehren).toEqual({ vonChf: 2000, bisChf: 2000 }); // 1000 + 1000
    const mitPfand = berechneNotariatGrundbuch({ kanton: 'ZH', kaufpreisCHF: 1_000_000, mitGrundpfand: true, pfandsummeCHF: 800_000 });
    expect(det(mitPfand.grundpfand!)).toBe(1600); // 2‰ × 800k
    expect(mitPfand.gesamtGebuehren).toEqual({ vonChf: 3600, bisChf: 3600 });
  });
});

describe('Notariat/Grundbuch — Ehrlichkeit & Robustheit', () => {
  it('aufwand-/bandbreitenbasierte Tarife liefern Spanne oder "nach Vereinbarung"', () => {
    const zg = berechneNotariatGrundbuch({ kanton: 'ZG', kaufpreisCHF: 1_000_000 });
    expect(zg.beurkundung.ergebnis.deterministisch).toBe(false); // Rahmen 300–4000
    // RL-29 (Fachänderung): VD ist nach TNo Art. 14 al. 1 eine deterministische Staffel (nicht mehr formel_extern).
    const vd = berechneNotariatGrundbuch({ kanton: 'VD', kaufpreisCHF: 1_000_000 });
    expect(vd.beurkundung.ergebnis.deterministisch).toBe(true);
    expect(det(vd.beurkundung)).toBe(2875);
  });
  it('TI Hinweise: Sätze der Grundbuchgebühr alt und neu, Achtel in den Fällen von Art. 12 LTORF', () => {
    expect(HANDAENDERUNGSSTEUER.TI.hinweis).toContain('(12‰/15‰, bis 31.12.2026 11‰/13‰, LTORF Art. 11)');
    expect(GRUNDBUCH.TI.hinweis).toContain('sowie für Entschädigungsansprüche wegen ausserordentlicher Beiträge eines Ehegatten an den Unterhalt der Familie.');
  });
  it('alle 26 Kantone: jeder Posten hat eine amtliche Quelle (oder ist als "keine" markiert)', () => {
    for (const k of KANTONE) {
      for (const tarif of [NOTARIAT[k], GRUNDBUCH[k], GRUNDPFAND[k], HANDAENDERUNGSSTEUER[k]]) {
        expect(tarif, k).toBeDefined();
        const ok = tarif.quelleUrl.startsWith('https://') || tarif.regel.typ === 'formel_extern' || tarif.erlassNr === '—';
        expect(ok, `${k} ${tarif.erlassNr}`).toBe(true);
        expect(tarif.verifiziert).not.toBe('geprüft' as never);
      }
    }
  });
  it('vergleichNotariatGrundbuch: 26 Ergebnisse, kein Crash über breite Kaufpreis-Matrix', () => {
    for (const kp of [0, 100_000, 500_000, 1_000_000, 3_000_000, 10_000_000]) {
      const v = vergleichNotariatGrundbuch(kp, true, kp, true);
      expect(v).toHaveLength(26);
      for (const r of v) {
        expect(ngPostenText(r.beurkundung).length).toBeGreaterThan(0);
        expect(ngPostenText(r.grundbuch).length).toBeGreaterThan(0);
      }
    }
  });
  it('Streitwert/Kaufpreis 0 ok; negativ wirft', () => {
    expect(() => berechneNotariatGrundbuch({ kanton: 'ZH', kaufpreisCHF: 0 })).not.toThrow();
    expect(() => berechneNotariatGrundbuch({ kanton: 'ZH', kaufpreisCHF: -1 })).toThrow();
  });
});

// ─── RL-29 Teil 1: Notariats-Staffeln Grundstückkauf nach Norm (RV-20) ─────
// Prüfpunkte aus den amtlichen Staffeln, abgerufen 15.10.2026:
// TI LTN Art. 5 cpv. 1 · FR RSF 261.16 Art. 4 al. 1 ch. 1bis · VS RS 178.104 Art. 13 al. 1 ·
// NE RSN 166.31 Art. 14 ch. 54 · GE REmNot Art. 10 al. 1 · VD TNo Art. 14 al. 1 ·
// JU RSJU 189.61 Art. 9 al. 1 · BE GebVN Anhang 1 · SO GT § 25 Abs. 1 lit. a.
describe('Notariat — Staffeln Grundstückkauf nach Norm (RL-29)', () => {
  const b = (kanton: KantonCode, kaufpreisCHF: number) => berechneNotariatGrundbuch({ kanton, kaufpreisCHF }).beurkundung;
  const rahmen = (kanton: KantonCode, kaufpreisCHF: number) => {
    const e = b(kanton, kaufpreisCHF).ergebnis;
    if (e.deterministisch) throw new Error('Spanne erwartet');
    return [e.vonChf, e.bisChf];
  };

  it('TI Art. 5 cpv. 1: Bänder über 1 Mio und Deckel ab 50 Mio', () => {
    expect(det(b('TI', 1_000_000))).toBe(3875);   // Knick, unverändert
    expect(det(b('TI', 1_500_000))).toBe(5125);   // 3875 + 2,5‰ × 500k
    expect(det(b('TI', 2_000_000))).toBe(6375);   // Staffelgrenze
    expect(det(b('TI', 3_000_000))).toBe(8375);   // 6375 + 2‰ × 1 Mio
    expect(det(b('TI', 50_000_000))).toBe(37_375);
    expect(det(b('TI', 60_000_000))).toBe(37_375); // > 50 Mio nicht mehr berücksichtigt
    expect(det(b('TI', 100_000))).toBe(500);       // Minimum
  });
  it('FR Art. 4 al. 1 ch. 1bis: Staffel mit Höchstbetrag 10’000', () => {
    expect(det(b('FR', 1_000_000))).toBe(2455);
    expect(det(b('FR', 3_000))).toBe(150);
    expect(det(b('FR', 5_000))).toBe(150);        // Staffelgrenze a)
    expect(det(b('FR', 20_000))).toBe(255);       // Staffelgrenze b)
    expect(det(b('FR', 10_000_000))).toBe(9955);
    expect(det(b('FR', 20_000_000))).toBe(10_000); // Deckel
  });
  it('VS Art. 13 al. 1: kumulative Staffel', () => {
    expect(det(b('VS', 1_000_000))).toBe(3875);
    expect(det(b('VS', 5_000))).toBe(200);
    expect(det(b('VS', 200_000))).toBe(1175);     // Staffelgrenze
    expect(det(b('VS', 20_000_000))).toBe(31_875);
  });
  it('NE Art. 14 ch. 54: Pauschalen je Tranche (obere Grenze inklusive)', () => {
    expect(det(b('NE', 1_000_000))).toBe(2950);
    expect(det(b('NE', 1_000_001))).toBe(3100);
    expect(det(b('NE', 8_000_000))).toBe(9600);
    expect(det(b('NE', 8_000_001))).toBe(10_000);
    expect(det(b('NE', 10_000_000))).toBe(10_000);
  });
  it('GE REmNot Art. 10 al. 1: marginale Staffel, Minimum 200', () => {
    expect(det(b('GE', 1_000_000))).toBe(5200);
    expect(det(b('GE', 100_000))).toBe(700);
    expect(det(b('GE', 20_000))).toBe(200);       // 140 → Minimum
    expect(det(b('GE', 200_000))).toBe(1400);     // Staffelgrenze
    expect(det(b('GE', 20_000_000))).toBe(28_950);
  });
  it('VD TNo Art. 14 al. 1: Staffel, Minimum 300', () => {
    expect(det(b('VD', 1_000_000))).toBe(2875);
    expect(det(b('VD', 30_000))).toBe(300);       // 210 → Minimum
    expect(det(b('VD', 100_000))).toBe(700);      // Staffelgrenze
    expect(det(b('VD', 20_000_000))).toBe(17_625);
  });
  it('JU Art. 9 al. 1: Staffel, Minimum 200, Höchstbetrag 15’000', () => {
    expect(det(b('JU', 1_000_000))).toBe(3525);
    expect(det(b('JU', 20_000))).toBe(200);       // 140 → Minimum
    expect(det(b('JU', 100_000))).toBe(700);      // Staffelgrenze
    expect(det(b('JU', 20_000_000))).toBe(15_000); // 18’275 → Deckel
  });
  it('BE GebVN Anhang 1: Rahmen Minimum–Maximum je Zeile (Spanne, kein Punktwert)', () => {
    expect(rahmen('BE', 1_000_000)).toEqual([2915, 4575]);
    expect(rahmen('BE', 1_000_001)).toEqual([3065, 4845]);
    expect(rahmen('BE', 100_000)).toEqual([715, 925]);
    expect(rahmen('BE', 20_000_000)).toEqual([18_865, 30_825]);
  });
  it('SO GT § 25 Abs. 1 lit. a: eine Gebühr 100–10’000 für Beurkundung und Eintrag zusammen', () => {
    expect(rahmen('SO', 1_000_000)).toEqual([100, 10_000]);
    expect(berechneNotariatGrundbuch({ kanton: 'SO', kaufpreisCHF: 1_000_000 }).gesamtGebuehren).toEqual({ vonChf: 100, bisChf: 10_000 });
  });
});

// ─── RL-28 Teil 3: Pfandsteuer als eigener Posten (STEUER, keine Gebühr) ─────
describe('Notariat/Grundbuch — Posten Pfandsteuer (RL-28 Teil 3)', () => {
  const mit = (kanton: KantonCode, pfand: number, haest = false) =>
    berechneNotariatGrundbuch({ kanton, kaufpreisCHF: pfand, mitGrundpfand: true, pfandsummeCHF: pfand, mitHandaenderungssteuer: haest });

  it('GE 1 Mio: eigener Posten 13’650 (1,365 %), nicht in den Gesamtgebühren, wohl in gesamtMitSteuer', () => {
    const r = mit('GE', 1_000_000);
    expect(r.pfandsteuer).toBeDefined();
    expect(det(r.pfandsteuer!)).toBe(13_650);
    const summeGebuehren = det(r.beurkundung) + det(r.grundbuch) + det(r.grundpfand!);
    expect(r.gesamtGebuehren).toEqual({ vonChf: summeGebuehren, bisChf: summeGebuehren });
    expect(r.gesamtMitSteuer).toEqual({ vonChf: summeGebuehren + 13_650, bisChf: summeGebuehren + 13_650 });
  });

  it('VS 15’000: Fixband 20; mit Handänderungssteuer addieren sich beide Steuern', () => {
    const r = mit('VS', 15_000, true);
    expect(det(r.pfandsteuer!)).toBe(20);
    const ohne = mit('VS', 15_000, false);
    const h = det(r.handaenderungssteuer!);
    expect((r.gesamtMitSteuer as { vonChf: number }).vonChf).toBeCloseTo((ohne.gesamtMitSteuer as { vonChf: number }).vonChf + h, 6);
  });

  it('Schritt-Text «STEUER: Satz × Pfandsumme», Hinweis «STEUER, keine Gebühr», Quelle mit Link und Stand', () => {
    const r = mit('GE', 1_000_000);
    const e = r.pfandsteuer!.ergebnis;
    if (!e.deterministisch) throw new Error('unerwartet');
    expect(e.schritte.join(' | ')).toMatch(/STEUER: 1\.365 %/);
    expect(r.pfandsteuer!.quelle.quelleUrl).toMatch(/^https:\/\//);
    expect(r.pfandsteuer!.quelle.stand).toMatch(/\d/);
    expect(r.pfandsteuer!.quelle.verifiziert).toBe('recherche');
    expect(r.hinweise.join(' ')).toMatch(/Pfandsteuer[^.]*STEUER[^.]*keine Gebühr/);
  });

  it('kein Posten ohne Grundpfand oder in Kantonen ohne Pfandsteuer (ZH, NE, TI): Ergebnis unverändert', () => {
    expect(berechneNotariatGrundbuch({ kanton: 'GE', kaufpreisCHF: 1_000_000 }).pfandsteuer).toBeUndefined();
    for (const k of ['ZH', 'NE', 'TI'] as KantonCode[]) {
      const r = mit(k, 1_000_000);
      expect(r.pfandsteuer, k).toBeUndefined();
      expect(r.gesamtMitSteuer, k).toEqual(r.gesamtGebuehren);
    }
  });

  it('Rechenbericht nimmt den Posten in Rechenweg, Ergebnistext und Quellen auf', () => {
    const b = notariatGrundbuchBericht(mit('GE', 1_000_000));
    expect(b.rechenweg.some((s) => /Pfandsteuer/.test(s.beschreibung))).toBe(true);
    expect(b.ergebnis).toMatch(/Pfandsteuer/);
    expect((b.normverweise ?? []).some((n) => /LDE|D 3 30/.test(n.artikel))).toBe(true);
    const zh = notariatGrundbuchBericht(mit('ZH', 800_000));
    expect(zh.ergebnis).not.toMatch(/Pfandsteuer/);
  });
});

describe('Notariat/Grundbuch — MwSt-Hinweis je Kanton nach Tabelle (RL-33 Teil 2)', () => {
  const hinweise = (kanton: KantonCode) => berechneNotariatGrundbuch({ kanton, kaufpreisCHF: 800_000 }).hinweise.join(' | ');

  it('ZG: MwSt in den Tarifansätzen inbegriffen, kein Aufschlag', () => {
    const h = hinweise('ZG');
    expect(h).toMatch(/MwSt in den Tarifansätzen inbegriffen \(BGS 641\.1 Ziff\. 109bis\)/);
    expect(h).not.toMatch(/Zuzüglich MwSt/);
  });
  it('ZH: zuzüglich MwSt 8,1 % nach kantonalem Tarif', () => {
    expect(hinweise('ZH')).toMatch(/Zuzüglich MwSt 8,1 % \(nach kantonalem Tarif LS 243 NotGebV § 2/);
  });
  it('GE: zuzüglich MwSt 8,1 % nach Bundesrecht', () => {
    expect(hinweise('GE')).toMatch(/Zuzüglich MwSt 8,1 % \(nach Bundesrecht, MWSTG Art\. 25\)/);
  });
  it('kein veralteter Hinweis «freies Notariat» mehr, in keinem Kanton', () => {
    for (const k of KANTONE) expect(hinweise(k), k).not.toMatch(/MwSt\. \(freies Notariat\)/);
  });
  it('BS: offener Vermerk (Zuordnung offen) bleibt sichtbar', () => {
    expect(hinweise('BS')).toMatch(/Zuordnung offen/);
  });
});

describe('Notariat/Grundbuch — Bedingung und Grundbuch-Satz (RL-33 Teil 2 Nachzug)', () => {
  it('Kombi-Rechner: Bedingung Steuerpflicht, Grundbuch-MwSt nicht beziffert', () => {
    const h = berechneNotariatGrundbuch({ kanton: 'ZH', kaufpreisCHF: 800_000 }).hinweise.join(' | ');
    expect(h).toMatch(/soweit das Notariat mehrwertsteuerpflichtig ist \(MWSTG Art\. 10\)/);
    expect(h).toMatch(/Grundbuchgebühren: allfällige MwSt nicht beziffert; Steuern ohne MwSt\./);
    expect(h).toMatch(/Beurkundungs- und Schuldbrief-Notariatsgebühren:/);
  });
});

// ─── RL-29 Teil 3: Rundung der Bemessungsbasis nach Norm (AG, BS, VS, SZ) ──
describe('RL-29 Teil 3: Basisrundung AG/BS/VS (Grundbuch) und SZ (Notariat)', () => {
  const gb = (kanton: KantonCode, kaufpreisCHF: number) => berechneNotariatGrundbuch({ kanton, kaufpreisCHF }).grundbuch;
  const nt = (kanton: KantonCode, kaufpreisCHF: number) => berechneNotariatGrundbuch({ kanton, kaufpreisCHF }).beurkundung;

  it('AG GBAG § 4 Abs. 1: Basis auf Fr. 1’000 auf- oder abgerundet, § 8 Abs. 1 4 ‰ min. 100', () => {
    expect(det(gb('AG', 1_234_567))).toBe(4940);   // 1’235’000 × 4 ‰ (nicht 4938.27)
    expect(det(gb('AG', 500_499))).toBe(2000);     // abgerundet auf 500’000
    expect(det(gb('AG', 500_500))).toBe(2004);     // Gleichstand: Annahme aufwärts (offengelegt)
    expect(det(gb('AG', 10_000))).toBe(100);       // Minimum
  });
  it('BS V EG ZGB § 51 Abs. 1 lit. b: Basis auf volle Tausend aufgerundet', () => {
    expect(det(gb('BS', 1_234_001))).toBe(1235);   // 1’235’000 × 1 ‰ (nicht 1234.001)
    expect(det(gb('BS', 500_000))).toBe(500);      // Vielfaches: unverändert
    expect(det(gb('BS', 500_001))).toBe(501);
    expect(GRUNDBUCH.BS.hinweis ?? '').not.toContain('Doppelcheck');
  });
  it('VS OcRF Art. 32 al. 3: Basis auf den nächsten Tausender aufgerundet, 2 ‰ min. 100 max. 5’000', () => {
    expect(det(gb('VS', 1_234_001))).toBe(2470);   // 1’235’000 × 2 ‰ (nicht 2468)
    expect(det(gb('VS', 1_000_000))).toBe(2000);
    expect(det(gb('VS', 10_000_000))).toBe(5000);  // Deckel
  });
  it('SZ Gebührentarif § 5 Abs. 1 Nr. 1: Fr. 45 je angefangene Fr. 50’000, Degression >10 Mio. auf dem Mehrbetrag, max. 13’500', () => {
    expect(det(nt('SZ', 30_000))).toBe(45);        // eine angefangene Tranche (nicht 27)
    expect(det(nt('SZ', 1_000_000))).toBe(900);    // 20 Tranchen
    expect(det(nt('SZ', 1_000_001))).toBe(945);    // 21 Tranchen
    expect(det(nt('SZ', 1_020_000))).toBe(945);
    expect(det(nt('SZ', 10_000_000))).toBe(9000);
    expect(det(nt('SZ', 10_000_001))).toBeCloseTo(9022.5, 6); // 10’050’000: 9000 + 0,045 % × 50’000
    expect(det(nt('SZ', 100_000_000))).toBe(13_500);
    expect(NOTARIAT.SZ.stand).toBe('1.7.2026');
  });
  it('SZ Grundbuch Nr. 5/6/15: Fixbeträge 8 + 35 + 20 in der Fassung 1.7.2026 unverändert', () => {
    expect(det(gb('SZ', 1_000_000))).toBe(63);
    expect(GRUNDBUCH.SZ.stand).toBe('1.7.2026');
  });
});

// ─── Handänderungssteuer: Rundung und Mindestbeträge nach Norm (25.12.2026) ──
// VS LDM RS 643.1 Art. 14 al. 1 und 2, Art. 18 al. 1 let. a · GE LDE D 3 30 Art. 8 und 33 · JU RSJU 215.326.2 Art. 6 · BE HStG BSG 215.326.2 Art. 11.
describe('Handänderungssteuer — Rundung und Mindestbeträge', () => {
  const h = (kanton: KantonCode, kaufpreisCHF: number) =>
    det(berechneNotariatGrundbuch({ kanton, kaufpreisCHF, mitHandaenderungssteuer: true }).handaenderungssteuer!);
  it('VS: bis 1’000 befreit, bis 50’000 fest 20, darüber auf 100 aufgerundet', () => {
    expect(h('VS', 1_000)).toBe(0);
    expect(h('VS', 1_001)).toBe(20);
    expect(h('VS', 50_000)).toBe(20);
    expect(h('VS', 50_001)).toBe(501);          // 50’100 × 1 %
    expect(h('VS', 500_000)).toBe(5000);
    expect(h('VS', 500_001)).toBe(6501.3);      // 500’100 × 1,3 %
    expect(h('VS', 1_000_001)).toBe(15_001.5);  // 1’000’100 × 1,5 %
  });
  it('GE in Schritten von 10, JU mindestens 30, BE unter 100 nicht erhoben', () => {
    expect(h('GE', 1_000_000)).toBe(30_000);
    expect(h('GE', 1_000_001)).toBe(30_000.3);
    expect(h('JU', 1_000)).toBe(30);
    expect(h('JU', 1_200)).toBe(30);
    expect(h('JU', 2_000)).toBe(50);
    expect(h('BE', 5_555.55)).toBe(0);
    expect(h('BE', 5_555.56)).toBe(100);
    expect(h('BE', 1_000_000)).toBe(18_000);
  });
  // LU HStG SRL 645 § 3 Ziff. 6 («weniger als Fr. 20 000») · OW StG GDB 641.4 Art. 159 Abs. 1 lit. a («Kaufpreis unter Fr. 5 000.–»)
  it('LU unter 20’000 und OW unter 5’000 steuerfrei, ab der Grenze auf dem ganzen Wert', () => {
    expect(h('LU', 19_999)).toBe(0);
    expect(h('LU', 19_999.99)).toBe(0);
    expect(h('LU', 20_000)).toBe(300);
    expect(h('LU', 1_000_000)).toBe(15_000);
    expect(h('OW', 4_999)).toBe(0);
    expect(h('OW', 4_999.99)).toBe(0);
    expect(h('OW', 5_000)).toBe(75);
    expect(h('OW', 1_000_000)).toBe(15_000);
  });
  it('GR: Gemeindesteuer bis 2 % des Werts (GKStG BR 720.200 Art. 12 Abs. 1), nicht fest bis 20’000', () => {
    for (const [w, bis] of [[500_000, 10_000], [1_000_000, 20_000], [5_000_000, 100_000]] as const) {
      const e = berechneNotariatGrundbuch({ kanton: 'GR', kaufpreisCHF: w, mitHandaenderungssteuer: true }).handaenderungssteuer!.ergebnis;
      expect(e).toMatchObject({ deterministisch: false, vonChf: 0, bisChf: bis });
    }
  });
  it('Kantone ohne Steuer: Das Total mit Steuer ist gleich den Gebühren', () => {
    const r = (kanton: KantonCode) => berechneNotariatGrundbuch({ kanton, kaufpreisCHF: 1_000_000, mitHandaenderungssteuer: true });
    const soll = { ZH: 2000 /* 1000 + 1000 */, SZ: 963 /* 20 × 45 + 63 */, TI: 15_875 /* 1250 + 1000 + 875 + 750 + 12’000 */ } as const;
    for (const k of ['ZH', 'SZ', 'TI'] as const) {
      expect(r(k).gesamtGebuehren, k).toEqual({ vonChf: soll[k], bisChf: soll[k] });
      expect(r(k).gesamtMitSteuer, k).toEqual({ vonChf: soll[k], bisChf: soll[k] });
      expect(notariatGrundbuchBericht(r(k)).ergebnis, k).not.toContain('nicht beziffert');
    }
    expect(r('ZG').gesamtMitSteuer).toEqual({ vonChf: 500, bisChf: 10_000 }); // 300–4000 + 200–6000
    expect(r('UR').gesamtMitSteuer).toBeNull(); // Notariat ohne amtlichen Tarif
  });
  it('NE Grundbuch: Höchstbetrag 40’000 auch im Kostenbild (LERF Art. 9 al. 2 und Art. 10)', () => {
    const r = berechneNotariatGrundbuch({ kanton: 'NE', kaufpreisCHF: 250_000_000, mitGrundpfand: true });
    expect(det(r.grundbuch)).toBe(40_000);
    expect(det(r.grundpfand!)).toBe(44_700); // Beurkundung 4700 + Eintrag 40’000
  });
  it('Anzeige: Rappen, wo sie anfallen, auch in der Summe und im Bericht (RV-98)', () => {
    const r = berechneNotariatGrundbuch({ kanton: 'VS', kaufpreisCHF: 20_001, mitGrundpfand: true });
    expect(ngPostenText(r.pfandsteuer!)).toBe('CHF 40.20');
    expect(notariatGrundbuchBericht(r).ergebnis).toContain('Pfandsteuer CHF 40.20');
    expect(ngPostenText(berechneNotariatGrundbuch({ kanton: 'VS', kaufpreisCHF: 1_000_000 }).grundbuch)).toBe("CHF 2'000");
  });
});
