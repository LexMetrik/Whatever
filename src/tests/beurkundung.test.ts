// ─── Allgemeine Beurkundungskosten-Engine (Geschäftsart-Dimension) ──────────
import { describe, expect, it } from 'vitest';
import { berechneBeurkundung, vergleichBeurkundung, tarifFuer, istWertbasiert, wertFeld } from '../lib/beurkundung';
import { berechneNotariatGrundbuch, ngPostenText } from '../lib/notariatGrundbuch';
import { notariatsGebuehrGruendung } from '../lib/notariatsgebuehrenGruendung';
import { GESCHAEFTSART_IDS, geschaeftsart } from '../data/tarif/beurkundung-typen';
import { KANTONE, type KantonCode, type KantonalerTarif } from '../data/tarif/typen';
import { SONDERTARIFE } from '../data/tarif/beurkundung';
import { NOTARIAT } from '../data/tarif/notariat-grundbuch';

describe('Beurkundung — Grundstückkauf parity (keine Regression zum Spezialrechner)', () => {
  it('Beurkundungs-Posten = Notariat-Posten des Grundstückkauf-Rechners (alle 26 Kt)', () => {
    for (const k of KANTONE) {
      for (const wert of [0, 500_000, 1_000_000, 5_000_000]) {
        const neu = berechneBeurkundung({ geschaeftsart: 'grundstueckkauf', kanton: k, geschaeftswertCHF: wert });
        const alt = berechneNotariatGrundbuch({ kanton: k, kaufpreisCHF: wert });
        expect(neu.posten, `${k} ${wert}`).not.toBeNull();
        expect(neu.posten!.ergebnis, `${k} ${wert}`).toEqual(alt.beurkundung.ergebnis);
        expect(neu.posten!.quelle.artikel, `${k}`).toBe(alt.beurkundung.quelle.artikel);
      }
    }
  });
});

describe('Beurkundung — Ehrlichkeit & Robustheit (§8)', () => {
  it('wertbasierte Arten ohne hinterlegten Tarif liefern status "offen" (kein Schätzwert)', () => {
    // Solange GENERELLER_WERTTARIF/SONDERTARIFE für eine Art/Kt leer sind, darf
    // NIE ein Betrag erscheinen — nur ehrliches "offen".
    const r = berechneBeurkundung({ geschaeftsart: 'buergschaft', kanton: 'ZH', geschaeftswertCHF: 100_000 });
    if (r.status === 'offen') {
      expect(r.posten).toBeNull();
      expect(tarifFuer('buergschaft', 'ZH')).toBeNull();
    } else {
      // sobald Recherche-Daten vorhanden sind: dann MUSS eine Quelle dranhängen.
      expect(r.posten).not.toBeNull();
      expect(r.posten!.quelle.quelleUrl.startsWith('https://') || !r.posten!.ergebnis.deterministisch).toBe(true);
    }
  });

  it('jede aufgelöste Geschäftsart trägt eine amtliche Quelle (oder ist Rahmen/extern)', () => {
    for (const art of GESCHAEFTSART_IDS) {
      for (const k of KANTONE) {
        const auf = tarifFuer(art, k as KantonCode);
        if (!auf) continue;
        const t = auf.tarif;
        const ok = t.quelleUrl.startsWith('https://') || t.regel.typ === 'formel_extern';
        expect(ok, `${art} ${k} ${t.erlassNr}`).toBe(true);
        expect(t.verifiziert).not.toBe('geprüft' as never);
      }
    }
  });

  it('vergleichBeurkundung: 26 Ergebnisse je Art, kein Crash über breite Wert-Matrix', () => {
    for (const art of GESCHAEFTSART_IDS) {
      const bem = geschaeftsart(art).bemessung;
      for (const wert of [0, 100_000, 1_000_000, 10_000_000]) {
        const v = vergleichBeurkundung(art, bem === 'wert' ? wert : undefined);
        expect(v, `${art} ${wert}`).toHaveLength(26);
      }
    }
  });

  it('Geschäftswert negativ wirft, 0 ok', () => {
    expect(() => berechneBeurkundung({ geschaeftsart: 'grundstueckkauf', kanton: 'ZH', geschaeftswertCHF: -1 })).toThrow();
    expect(() => berechneBeurkundung({ geschaeftsart: 'grundstueckkauf', kanton: 'ZH', geschaeftswertCHF: 0 })).not.toThrow();
  });
});

describe('Beurkundung — Bemessungsbasis und fehlender Wert', () => {
  const text = (art: Parameters<typeof vergleichBeurkundung>[0], kanton: KantonCode, wert?: number, basis?: KantonCode) =>
    ngPostenText(vergleichBeurkundung(art, wert, basis).find((r) => r.kanton === kanton)!.posten!);
  it('TI Baurecht (RL 952.300 Art. 3 lit. h) und JU Verpfründung (RSJU 189.61 Art. 12 al. 2) tragen ein eigenes Wertfeld', () => {
    expect(wertFeld('baurecht', 'TI').wertLabel).toBe('Amtliche Schätzung des Grundstücks (CHF)');
    expect(wertFeld('verpfruendung', 'JU').wertLabel).toBe('Wert aller Einkünfte der begünstigten Person (CHF)');
    expect(wertFeld('baurecht', 'ZH').wertLabel).toBe('Wert des Baurechts (CHF)');
  });
  it('Vergleich: Kantone mit anderer Basis als der gewählte bleiben unbeziffert', () => {
    // TI: Hälfte von 1 Mio = 500’000 → 250’000 × 5 ‰ + 250’000 × 4 ‰ = 2250
    expect(text('baurecht', 'TI', 1_000_000, 'TI')).toBe("CHF 2'250");
    expect(text('baurecht', 'ZH', 1_000_000, 'TI')).toBe('andere Bemessungsbasis');
    expect(text('baurecht', 'BE', 1_000_000, 'TI')).toBe("CHF 715 – CHF 30'825"); // Rahmen, ohne Wert
    expect(text('baurecht', 'ZH', 1_000_000, 'ZH')).toBe("CHF 1'000");
    expect(text('baurecht', 'TI', 1_000_000, 'ZH')).toBe('andere Bemessungsbasis');
    expect(text('verpfruendung', 'JU', 150_000, 'JU')).toBe('CHF 400'); // 100’000 × 3 ‰ + 50’000 × 2 ‰
    expect(text('verpfruendung', 'JU', 150_000, 'ZH')).toBe('andere Bemessungsbasis');
  });
  it('Wertabhängige Tarife zeigen ohne Betrag keinen Mindestbetrag', () => {
    for (const art of GESCHAEFTSART_IDS) {
      for (const r of vergleichBeurkundung(art).filter((x) => x.posten && istWertbasiert(art, x.kanton))) {
        expect(r.posten!.ohneBetrag, `${art} ${r.kanton}`).toBeDefined();
      }
    }
    expect(text('testament', 'JU')).toBe('Betrag eingeben'); // vorher CHF 200
    expect(text('testament', 'JU', 150_000)).toBe('CHF 400');
  });
});

describe('Beurkundung — amtliche Stützstellen (3-fach verifiziert: find→Doppelcheck→Zweitprüfung→Reencode)', () => {
  const det = (art: Parameters<typeof berechneBeurkundung>[0]['geschaeftsart'], k: KantonCode, w?: number): number => {
    const r = berechneBeurkundung({ geschaeftsart: art, kanton: k, geschaeftswertCHF: w });
    if (!r.posten || !r.posten.ergebnis.deterministisch) throw new Error(`${art}/${k} nicht deterministisch`);
    return r.posten.ergebnis.betragChf;
  };
  const spanne = (art: Parameters<typeof berechneBeurkundung>[0]['geschaeftsart'], k: KantonCode, w?: number) => {
    const r = berechneBeurkundung({ geschaeftsart: art, kanton: k, geschaeftswertCHF: w });
    const e = r.posten!.ergebnis;
    if (e.deterministisch) throw new Error('deterministisch erwartet Spanne');
    return [e.vonChf, e.bisChf];
  };

  it('flache Promillesätze / Fixgebühren', () => {
    expect(det('buergschaft', 'ZH', 100_000)).toBe(100);   // 0,5‰ → min 100
    expect(det('stiftung', 'ZH', 1_000_000)).toBe(1000);   // 1‰
    expect(det('ag_gruendung', 'ZH', 1_000_000)).toBe(1000); // 1‰
    expect(det('dienstbarkeit', 'SZ', 500_000)).toBe(450); // 0,9‰
    // GE Bürgschaft: Korrektur 1‰ (nicht 1%), min 100 / max 500.
    expect(det('buergschaft', 'GE', 200_000)).toBe(200);
    expect(det('buergschaft', 'GE', 1_000_000)).toBe(500); // max 500
  });

  it('degressive Wert-Staffeln korrekt (kein Flach-Promille-Überhöhungsfehler mehr)', () => {
    expect(det('schenkung', 'LU', 1_000_000)).toBe(2750);   // § 21 Staffel 3‰/2,5‰
    // §8-Korrektur 16.6.: TNo Art. 26 = Grundgebühr-RAHMEN 200–2000 (Ermessen)
    // PLUS degressiver Wertanteil → ehrliche Spanne [Wertanteil 1650, +1800].
    expect(spanne('ag_gruendung', 'VD', 1_000_000)).toEqual([1650, 3450]);
    expect(det('erbvertrag', 'NW', 1_000_000)).toBe(2100);  // § 18 Staffel
    expect(det('ag_gruendung', 'NW', 1_000_000)).toBe(2900);// § 36 Sockel+Staffel
    expect(det('schenkung', 'GL', 1_000_000)).toBe(1700);   // A1-1 Staffel
  });

  it('UR: alle Einträge ohne amtlichen Tarif, nicht gerechnet (RL-26, W-14, RB 9.2311 Art. 38 Abs. 3)', () => {
    const ur = Object.values(SONDERTARIFE).map((m) => m?.UR).filter((t): t is KantonalerTarif => !!t);
    expect(ur.length).toBe(21);
    for (const t of ur) {
      expect(t.regel.typ).toBe('formel_extern');
      expect(t.erlassNr).toBe('RB 9.2311');
      expect(t.quelleUrl).not.toContain('urilaw');
    }
    expect(berechneBeurkundung({ geschaeftsart: 'testament', kanton: 'UR' }).posten?.ergebnis.deterministisch).toBe(false);
    expect(berechneBeurkundung({ geschaeftsart: 'vollmacht', kanton: 'UR' }).posten?.ergebnis.deterministisch).toBe(false);
  });

  it('UR: genau 22 Einträge formel_extern + RB 9.2311 (21 Sondertarife + NOTARIAT.UR)', () => {
    const alle = [NOTARIAT.UR, ...Object.values(SONDERTARIFE).map((m) => m?.UR)].filter((t): t is KantonalerTarif => !!t);
    const treffer = alle.filter((t) => t.regel.typ === 'formel_extern' && t.erlassNr === 'RB 9.2311');
    expect(treffer.length).toBe(22);
  });

  it('aktuelle Fassung (ZH NotGebV 1.1.2024, nicht aufgehobene v95) als Rahmen', () => {
    expect(spanne('testament', 'ZH')).toEqual([200, 4000]);  // Korrektur 4000 (nicht 5000)
    expect(spanne('erbvertrag', 'ZH')).toEqual([300, 6000]); // Korrektur 6000 (nicht 7500)
    expect(spanne('ag_gruendung', 'SZ', 100_000)).toEqual([200, 1300]);
  });

  it('dieselbe Geschäftsart je Kanton wertbasiert ODER fix (Testament: OW Staffel, ZH Rahmen)', () => {
    expect(istWertbasiert('testament', 'OW')).toBe(true);
    // §8-Korrektur 16.6.: OW Art. 10 = Grundgebühr-RAHMEN 500–1800 (Ermessen)
    // PLUS 1‰ Wertanteil → ehrliche Spanne [Wertanteil 1500, +1300].
    expect(spanne('testament', 'OW', 1_000_000)).toEqual([1500, 2800]);
    expect(istWertbasiert('testament', 'ZH')).toBe(false);  // Rahmen 200–4000
  });

  it('Aufwand-/Stundensatz-Tarife als ehrliche Nicht-Bezifferung (kein Schein-Wert)', () => {
    // ZH Vorsorgeauftrag = CHF 180/Std (Ziff. 4.2.3), nicht «nach Vereinbarung-Fix».
    const zhVa = berechneBeurkundung({ geschaeftsart: 'vorsorgeauftrag', kanton: 'ZH' });
    expect(zhVa.posten!.ergebnis.deterministisch).toBe(false);
    const beEhe = berechneBeurkundung({ geschaeftsart: 'ehevertrag', kanton: 'BE' });
    expect(beEhe.posten!.ergebnis.deterministisch).toBe(false);
  });
});

describe('Beurkundung — AG-Gründung: Adapter liefert Engine-Wert (RL-36, ersetzt den Zwei-Encodings-Paritätstest)', () => {
  // Bis RL-36 hielten notariatsGebuehrGruendung (Spezial-Kopie) und die allgemeine
  // Engine zwei LIVE geschaltete Encodings derselben Gründungstarife; ein Paritätstest
  // (6 Kantone, dichter Sweep) hielt sie zusammen. Der Spezial-Rechner ist jetzt ein
  // dünner Adapter auf berechneBeurkundung('ag_gruendung'): die Parität ist
  // konstruktionsbedingt, der Test prüft stattdessen, dass der Adapter den
  // Engine-Wert nicht verfälscht — und zwar für ALLE 26 Kantone (zuvor 6) und
  // ohne BE-Ausnahme über 20 Mio. Deklarierter Rückbau (W-05, Sammelfreigabe a).

  type Kanon =
    | { kind: 'betrag'; chf: number }
    | { kind: 'rahmen'; von: number; bis: number }
    | { kind: 'offen' };

  const kanonSpezial = (k: string, kap: number): Kanon => {
    const a = notariatsGebuehrGruendung(k, kap);
    if (!a) return { kind: 'offen' };
    const e = a.ergebnis;
    if (e.typ === 'betrag') return { kind: 'betrag', chf: Math.round(e.chf) };
    if (e.typ === 'rahmen') return { kind: 'rahmen', von: e.vonChf, bis: e.bisChf };
    return { kind: 'offen' }; // 'nicht_beziffert'
  };
  const kanonAllg = (k: KantonCode, kap: number): Kanon => {
    const r = berechneBeurkundung({ geschaeftsart: 'ag_gruendung', kanton: k, geschaeftswertCHF: kap });
    if (!r.posten) return { kind: 'offen' };
    const e = r.posten.ergebnis;
    if (e.deterministisch) return { kind: 'betrag', chf: Math.round(e.betragChf) };
    if (e.vonChf != null && e.bisChf != null) return { kind: 'rahmen', von: e.vonChf, bis: e.bisChf };
    return { kind: 'offen' }; // 'formel_extern'/Aufwand → nicht beziffert
  };

  // Historie (16.6.2026): SG floort auf ganze Tranchen (GebT Nr. 60.13 «je weitere
  // VOLLE 100 000»), BE liest die kapitalspezifische Anhang-4-Stufe (GebVN Art. 21).
  // Seit RL-36 gibt es nur noch EIN Encoding; der Test ist Tripwire gegen einen
  // verfälschenden Adapter (Abbildung Engine → Anzeigeform).
  it('alle 26 Kantone: Adapter == Engine über dichten Kapital-Sweep', () => {
    for (const k of KANTONE as readonly KantonCode[]) {
      for (let w = 0; w <= 3_000_000; w += 25_000) {
        expect(kanonSpezial(k, w), `${k} @ ${w}`).toEqual(kanonAllg(k, w));
      }
      for (const w of [5_000_000, 10_000_000, 20_000_000, 50_000_000]) {
        expect(kanonSpezial(k, w), `${k} @ ${w}`).toEqual(kanonAllg(k, w));
      }
    }
  });

  it('BE: Anhang-4-Stufe und Höchststufe über 20 Mio. (16\'450–27\'350)', () => {
    expect(kanonSpezial('BE', 1_000_000)).toEqual({ kind: 'rahmen', von: 2200, bis: 3600 });
    expect(kanonSpezial('BE', 50_000_000)).toEqual({ kind: 'rahmen', von: 16450, bis: 27350 });
  });
});

// ─── RL-28 Teil 2: Schuldbrief NE (Pauschalstufen Ziff. 44), TI-Sockel, VD-Quelle ───
describe('Beurkundung Schuldbrief — NE, TI, VD nach Norm (RL-28 Teil 2)', () => {
  const b = (kanton: KantonCode, wert: number): number => {
    const e = berechneBeurkundung({ geschaeftsart: 'schuldbrief', kanton, geschaeftswertCHF: wert }).posten?.ergebnis;
    if (!e || !e.deterministisch) throw new Error(`${kanton}: nicht beziffert`);
    return e.betragChf;
  };
  it('NE: RSN 166.31 Ziff. 44 — 500 bis 100’000, +200 je 100’000 bis 1,3 Mio, +100 darüber, ab 3’000’001 4’700', () => {
    expect(b('NE', 100_000)).toBe(500);
    expect(b('NE', 100_001)).toBe(700);
    expect(b('NE', 1_000_000)).toBe(2300);
    expect(b('NE', 1_000_001)).toBe(2500);
    expect(b('NE', 3_000_000)).toBe(4600);
    expect(b('NE', 3_000_001)).toBe(4700);
    expect(b('NE', 50_000_000)).toBe(4700);
  });
  it('TI: Sockel exakt (1 Mio 2187.50 statt gerundet 2188); 400’000 unverändert 1175', () => {
    expect(b('TI', 1_000_000)).toBe(2187.5);
    expect(b('TI', 750_000)).toBe(1812.5);
    expect(b('TI', 400_000)).toBe(1175);
  });
  it('VD: Quelle zeigt auf die Fassung 1.3.2016 (lexfind 210344), nicht auf die Fassung 2005 (128150)', () => {
    expect(SONDERTARIFE.schuldbrief!.VD!.quelleUrl).toBe('https://www.lexfind.ch/tolv/210344/fr');
    expect(SONDERTARIFE.schuldbrief!.VD!.stand).toBe('01.03.2016');
  });
});

describe('Beurkundung — MwSt-Hinweis je Kanton nach Tabelle (RL-33 Teil 2)', () => {
  const text = (kanton: KantonCode, wert = 500_000) =>
    berechneBeurkundung({ geschaeftsart: 'grundstueckkauf', kanton, geschaeftswertCHF: wert }).hinweise.join(' | ');

  it('ZG inbegriffen, ZH zuzüglich nach Tarif, GE zuzüglich nach Bundesrecht', () => {
    expect(text('ZG')).toMatch(/MwSt in den Tarifansätzen inbegriffen \(BGS 641\.1 Ziff\. 109bis\)/);
    expect(text('ZH')).toMatch(/Zuzüglich MwSt 8,1 % \(nach kantonalem Tarif LS 243/);
    expect(text('GE')).toMatch(/Zuzüglich MwSt 8,1 % \(nach Bundesrecht, MWSTG Art\. 25\)/);
  });
  it('Rest des Satzes (HReg-/Grundbuchgebühren, Auslagen nicht enthalten) bleibt, ohne «freies Notariat»', () => {
    const h = berechneBeurkundung({ geschaeftsart: 'grundstueckkauf', kanton: 'ZH', geschaeftswertCHF: 500_000 }).hinweise[0];
    expect(h).toMatch(/HReg-\/Grundbuchgebühren und Auslagen sind nicht enthalten\./);
    expect(h).not.toMatch(/freies Notariat/);
  });
  it('kein Kanton nennt mehr «freies Notariat» als MwSt-Kriterium', () => {
    for (const k of KANTONE) expect(text(k), k).not.toMatch(/MwSt\. \(freies Notariat\)/);
  });
});

describe('Beurkundung — MwSt-Hinweis ZH je Geschäftsart und Bedingung (RL-33 Teil 2 Nachzug)', () => {
  const zh = (art: 'vollmacht' | 'buergschaft' | 'grundstueckkauf', wert = 100_000) =>
    berechneBeurkundung({ geschaeftsart: art, kanton: 'ZH', geschaeftswertCHF: wert }).hinweise[0];

  it('ZH Vollmacht: inbegriffen, kein Aufschlag (Dienstanweisung Ziff. 4.5.1)', () => {
    expect(zh('vollmacht')).toMatch(/MwSt in der Gebühr inbegriffen \(Dienstanweisung FD ZH 22\.11\.2023 § 2 Ziff\. 4\.5\.1\): kein Aufschlag/);
    expect(zh('vollmacht')).not.toMatch(/Zuzüglich/);
  });
  it('ZH Bürgschaft: Grenze CHF 199, darüber zuzüglich', () => {
    expect(zh('buergschaft')).toMatch(/MwSt in der Gebühr bis CHF 199 inbegriffen .*Ziff\. 4\.4\.1\), darüber zuzüglich 8,1 %/);
  });
  it('ZH Grundstückkauf: zuzüglich, mit Bedingung Steuerpflicht (MWSTG Art. 10)', () => {
    expect(zh('grundstueckkauf', 500_000)).toMatch(/Zuzüglich MwSt 8,1 % .*, soweit das Notariat mehrwertsteuerpflichtig ist \(MWSTG Art\. 10\)/);
  });
});

describe('RL-29 Teil 3: GE Kapitalherabsetzung (REmNot Art. 25 al. 4), SG-Praxishinweis, NE-Stand', () => {
  // DEKLARIERTE FACHÄNDERUNG (RV-96, 25.12.2026, REmNot RSG E 6 05.03 Art. 25 al. 1 et 4, Stand 30.4.2015): zum Viertel
  // der Staffel kommt die feste Gebühr 500–2000; der Höchstbetrag 1000 (Sanierung) begrenzt nur sie. Geprüft wird
  // weiterhin der proportionale Teil, neu als Spanne abzüglich der festen Gebühr.
  const geKh = (w: number): number => {
    const e = berechneBeurkundung({ geschaeftsart: 'kapitalherabsetzung', kanton: 'GE', geschaeftswertCHF: w }).posten!.ergebnis;
    if (e.deterministisch) throw new Error('Spanne erwartet');
    expect(e.bisChf! - e.vonChf!).toBe(1500);
    return e.vonChf! - 500;
  };
  it('GE: Sockel = Viertel der proportionalen Staffel von al. 2 (87.50 / 162.50 / … / 2887.50), Sätze unverändert', () => {
    expect(geKh(50_000)).toBe(87.5);
    expect(geKh(100_000)).toBe(162.5);
    expect(geKh(200_000)).toBe(287.5);
    expect(geKh(300_000)).toBe(387.5);
    expect(geKh(400_000)).toBe(462.5);
    expect(geKh(500_000)).toBe(512.5);
    expect(geKh(1_000_000)).toBe(637.5);   // 512.50 + 0.025 % × 500’000
    expect(geKh(30_000)).toBeCloseTo(52.5, 6); // 0.175 % × 30’000
  });
  it('SG: testament/erbvertrag/ehevertrag tragen den Hinweis «Amtspraxis nicht amtlich tarifiert», ohne Praxisbeträge', () => {
    for (const art of ['testament', 'erbvertrag', 'ehevertrag'] as const) {
      const t = SONDERTARIFE[art]!.SG!;
      expect(t.hinweis ?? '', art).toContain('Ermessensrahmen nach GebT');
      expect(t.hinweis ?? '', art).toContain('nicht amtlich tarifiert');
    }
  });
  it('NE: Stand «13.5.2015» (Etat au 13 mai 2015, FO 2015 N° 20), nie die Jahresangabe «Etat au 2015»', () => {
    const ne = Object.values(SONDERTARIFE).map((m) => m?.NE).filter((t): t is KantonalerTarif => !!t);
    expect(ne.length).toBeGreaterThan(10);
    for (const t of ne) expect(t.stand, t.artikel).not.toMatch(/^Etat au 2015/);
    expect(SONDERTARIFE.baurecht!.NE!.stand).toBe('13.5.2015');
  });
});

// ─── RV-82 / RV-96 (25.12.2026): FR, VD, VS, JU, NE nach geltender Fassung ────
// Stützstellen von Hand aus den Amtstexten gerechnet (nicht aus dem Code):
// VD TNo BLV 178.11.2 (1.3.2016) · NE RSN 166.31 (13.5.2015) · VS RS 178.104 (1.1.2011) ·
// JU RSJU 189.61 (1.1.2007) · GE REmNot RSG E 6 05.03 (30.4.2015).
describe('Beurkundung — FR, VD, VS, JU, NE und GE nach geltendem Tarif (RV-82, RV-96)', () => {
  type Art = (typeof GESCHAEFTSART_IDS)[number];
  const erg = (art: Art, kanton: KantonCode, w?: number) =>
    berechneBeurkundung({ geschaeftsart: art, kanton, geschaeftswertCHF: w }).posten!.ergebnis;
  /** Betrag, Spanne [von, bis] oder null (nicht beziffert). */
  const wert = (art: Art, kanton: KantonCode, w?: number) => {
    const e = erg(art, kanton, w);
    if (e.deterministisch) return e.betragChf;
    return e.vonChf === undefined && e.bisChf === undefined ? null : [e.vonChf, e.bisChf];
  };

  it('VD Art. 14 al. 1: Schenkung und Verpfründung = 100 % des Grundtarifs, mindestens 300', () => {
    for (const art of ['schenkung', 'verpfruendung'] as const) {
      expect(wert(art, 'VD', 30_000), art).toBe(300);       // 7 ‰ = 210 → Minimum
      expect(wert(art, 'VD', 200_000), art).toBe(1100);     // 700 + 4 ‰ × 100’000
      expect(wert(art, 'VD', 1_000_000), art).toBe(2875);   // 700 + 800 + 500 + 500 + 375
      expect(wert(art, 'VD', 3_000_000), art).toBe(5625);   // 2875 + 1.5 ‰ × 1.5 Mio + 1 ‰ × 0.5 Mio
    }
  });
  it('VD Art. 22: Baurecht = Grundtarif + Zuschlag 100–2000', () => {
    expect(wert('baurecht', 'VD', 30_000)).toEqual([400, 2300]);
    expect(wert('baurecht', 'VD', 200_000)).toEqual([1200, 3100]);
    expect(wert('baurecht', 'VD', 1_000_000)).toEqual([2975, 4875]);
    expect(wert('baurecht', 'VD', 3_000_000)).toEqual([5725, 7625]);
  });
  it('VD Art. 18 al. 1 ch. 2: Vorkaufsrecht = 40 % des Grundtarifs, mindestens 120', () => {
    expect(wert('vorkaufsrecht', 'VD', 30_000)).toBe(120);
    expect(wert('vorkaufsrecht', 'VD', 200_000)).toBe(440);
    expect(wert('vorkaufsrecht', 'VD', 1_000_000)).toBe(1150);
    expect(wert('vorkaufsrecht', 'VD', 3_000_000)).toBe(2250);
    // Jede Staffelgrenze: genau 40 % des Grundstückkaufs.
    for (const w of [100_000, 300_000, 500_000, 750_000, 2_500_000, 10_000_000, 20_000_000, 30_000_000]) {
      expect(wert('vorkaufsrecht', 'VD', w), String(w)).toBeCloseTo(0.4 * (wert('grundstueckkauf', 'VD', w) as number), 6);
    }
  });
  it('VD Art. 25: Bürgschaft 6 Mio = 25 % von 7175 (Art. 20 al. 3)', () => {
    expect(wert('buergschaft', 'VD', 6_000_000)).toBe(1793.75);
  });

  it('NE ch. 41, 62/65/67, 71, 76: «comme une vente immobilière» (ch. 54)', () => {
    for (const art of ['baurecht', 'vorkaufsrecht', 'schenkung', 'verpfruendung'] as const) {
      expect(wert(art, 'NE', 100_000), art).toBe(800);
      expect(wert(art, 'NE', 100_001), art).toBe(1100);
      expect(wert(art, 'NE', 1_000_000), art).toBe(2950);
      expect(wert(art, 'NE', 9_000_000), art).toBe(10_000);
    }
  });

  it('VS Art. 50 al. 1 LN (RS 178.1): höchstens 100’000 in beiden Staffeln', () => {
    const al1 = Object.entries(SONDERTARIFE).filter(([, m]) => m?.VS?.artikel === 'Art. 13 al. 1').map(([a]) => a as Art);
    expect(al1.length).toBe(9);
    for (const art of ['grundstueckkauf', ...al1] as Art[]) {
      expect(wert(art, 'VS', 88_115_000), art).toBe(99_990);       // 21’875 + 1 ‰ × 78’115’000
      expect(wert(art, 'VS', 88_125_000), art).toBe(100_000);      // 21’875 + 1 ‰ × 78’125’000
      expect(wert(art, 'VS', 100_000_000), art).toBe(100_000);     // ungedeckelt 111’875
    }
    expect(wert('schuldbrief', 'VS', 98_040_000)).toBe(99_990);    // 2’950 + 1 ‰ × 97’040’000
    expect(wert('schuldbrief', 'VS', 98_050_000)).toBe(100_000);   // 2’950 + 1 ‰ × 97’050’000
    expect(wert('schuldbrief', 'VS', 200_000_000)).toBe(100_000);  // ungedeckelt 201’950
  });

  it('die acht neuen und die zwei neu unbezifferten Einträge', () => {
    expect(wert('vorsorgeauftrag', 'NE')).toEqual([150, 2000]);
    expect(wert('vorsorgeauftrag', 'VS')).toEqual([200, 3000]);
    for (const [art, k, artikel] of [
      ['vorsorgeauftrag', 'VD', 'Art. 2'], ['vorsorgeauftrag', 'JU', 'Art. 3, Art. 6 al. 1'],
      ['schuldanerkennung', 'VS', 'Art. 6'], ['schuldanerkennung', 'NE', 'Art. 10'],
      ['genossenschaft_gruendung', 'JU', 'Art. 3'], ['statutenaenderung', 'JU', 'Art. 3, Art. 6 al. 1'],
      ['genossenschaft_gruendung', 'VD', 'Art. 2'], ['schuldanerkennung', 'VD', 'Art. 2'],
    ] as const) {
      expect(wert(art, k, 100_000), `${art} ${k}`).toBeNull();
      expect(tarifFuer(art, k)!.tarif.artikel, `${art} ${k}`).toBe(artikel);
    }
  });

  it('GE Art. 25: feste Gebühr 500–2000 zusätzlich zur Staffel bzw. zu ihrem Viertel', () => {
    // Staffel al. 2 bei 1 Mio: 350 + 300 + 500 + 400 + 300 + 200 + 500 = 2550; Viertel 637.50.
    expect(wert('kapitalerhoehung', 'GE', 1_000_000)).toEqual([3050, 4550]);
    expect(wert('kapitalherabsetzung', 'GE', 1_000_000)).toEqual([1137.5, 2637.5]);
    // 10 Mio: 2050 + 9500 = 11’550; Viertel 2887.50 (kein Deckel 1000).
    expect(wert('kapitalherabsetzung', 'GE', 10_000_000)).toEqual([3387.5, 4887.5]);
  });

  it('FR, VD, VS, JU, NE: jede Geschäftsart hat einen Tarif, ein Stand je Erlass, Hinweise ohne interne Vermerke', () => {
    const INTERN = /KORRIGIERT|KORREKTUR|BEST[ÄA]TIGT|Befund|\bbisher\b|frueher|f(ae|ä)lschlich|[Kk]odier|Chf\b|formel_extern|Datenmodell|\b(?:fuer|ueber|Gebuehr|hoechstens)\b/;
    for (const k of ['FR', 'VD', 'VS', 'JU', 'NE'] as const) {
      const staende = new Set<string>();
      for (const art of GESCHAEFTSART_IDS) {
        const t = tarifFuer(art, k)?.tarif;
        expect(t, `${art} ${k}`).toBeDefined();
        expect(t!.hinweis, `${art} ${k}`).toMatch(/^.{20,}[.]$/);
        expect(t!.hinweis, `${art} ${k}`).not.toMatch(INTERN);
        expect(t!.quelleUrl, `${art} ${k}`).not.toContain('128150');
        staende.add(t!.stand.replace(/\b0/g, ''));
      }
      expect([...staende], k).toEqual([NOTARIAT[k].stand]);
    }
  });
});

// ─── Rundung und Höchstbeträge nach Norm (RV-97, 25.12.2026) ─────────────────
// SZ SRSZ 213.512 § 5 Abs. 1 Nr. 1 (Fr. 45 je Fr. 50’000 bzw. Bruchteile davon, über 10 Mio halbiert, höchstens 13’500) ·
// OW GDB 210.32 Art. 10 Ziff. 2, 9, 10 («höchstens insgesamt 20 000») · BS SG 292.400 § 11 Ziff. 1, § 8 Abs. 4 (50’000) ·
// GR BR 210.370 Art. 11 und 13 Abs. 1 lit. a · ZH LS 243 Anhang Ziff. 4.4.2 und 4.4.3.2 · TI RL 952.300 Art. 6.
describe('Beurkundung — Rundung und Höchstbeträge nach Norm', () => {
  const erg = (art: Parameters<typeof berechneBeurkundung>[0]['geschaeftsart'], k: KantonCode, w: number): number | [number?, number?] => {
    const e = berechneBeurkundung({ geschaeftsart: art, kanton: k, geschaeftswertCHF: w }).posten!.ergebnis;
    return e.deterministisch ? e.betragChf : [e.vonChf, e.bisChf];
  };
  it('SZ: Baurecht, Vorkaufsrecht, Dienstbarkeit und Schenkung wie die Handänderung', () => {
    for (const art of ['baurecht', 'vorkaufsrecht', 'dienstbarkeit', 'schenkung'] as const) {
      expect(erg(art, 'SZ', 50_000), art).toBe(45);
      expect(erg(art, 'SZ', 50_001), art).toBe(90);
      expect(erg(art, 'SZ', 10_000_000), art).toBe(9000);
      expect(erg(art, 'SZ', 10_000_001), art).toBe(9022.5);
      expect(erg(art, 'SZ', 20_000_000), art).toBe(13_500);
      expect(erg(art, 'SZ', 60_000_000), art).toBe(13_500);
    }
  });
  it('TI Baurecht: Staffel von Art. 5 cpv. 1 auf der Hälfte des Werts (RL 952.300 Art. 3 lit. h)', () => {
    const art5 = (w: number) => erg('schenkung', 'TI', w); // dieselbe Staffel auf dem ganzen Wert
    expect(erg('baurecht', 'TI', 100_000)).toBe(500);        // 50’000 × 5 ‰ = 250 → Minimum
    expect(erg('baurecht', 'TI', 1_000_000)).toBe(2250);     // 1250 + 250’000 × 4 ‰
    expect(erg('baurecht', 'TI', 2_000_000)).toBe(3875);
    expect(erg('baurecht', 'TI', 100_000_000)).toBe(37_375);
    expect(erg('baurecht', 'TI', 200_000_000)).toBe(37_375);
    for (const w of [500_000, 800_000, 1_500_000, 3_000_000, 4_000_000, 7_000_000, 10_000_000, 15_000_000, 20_000_000, 60_000_000]) {
      expect(erg('baurecht', 'TI', w), String(w)).toBe(art5(w / 2));
    }
  });
  it('OW: Grundgebühr 500–1’800 plus 1 ‰, zusammen höchstens 20’000', () => {
    for (const art of ['testament', 'erbvertrag', 'stiftung'] as const) {
      expect(erg(art, 'OW', 1_000_000), art).toEqual([1500, 2800]);
      expect(erg(art, 'OW', 18_200_000), art).toEqual([18_700, 20_000]);
      expect(erg(art, 'OW', 19_000_000), art).toEqual([19_500, 20_000]);
      expect(erg(art, 'OW', 30_000_000), art).toEqual([20_000, 20_000]);
    }
  });
  it('BS Stiftung: Rahmen 400–2’000 plus 0,15 % über 500’000, höchstens 50’000', () => {
    expect(erg('stiftung', 'BS', 500_000)).toEqual([400, 2000]);
    expect(erg('stiftung', 'BS', 1_000_000)).toEqual([1150, 2750]);
    expect(erg('stiftung', 'BS', 33_000_000)).toEqual([49_150, 50_000]);
    expect(erg('stiftung', 'BS', 50_000_000)).toEqual([50_000, 50_000]);
  });
  it('GR: Stiftung mit Rahmen 500–1’000; Testament mit Zuschlag von höchstens 15’000', () => {
    expect(erg('stiftung', 'GR', 200_000)).toEqual([500, 1000]);
    expect(erg('stiftung', 'GR', 1_000_000)).toEqual([1300, 1800]);
    expect(erg('testament', 'GR', 200_000)).toBe(300);
    expect(erg('testament', 'GR', 15_200_000)).toBe(15_300);
    expect(erg('testament', 'GR', 40_000_000)).toBe(15_300);
  });
  it('ZH: Statutenänderung und Fusion wie die Kapitalherabsetzung (0,2–0,5 ‰, 250–2’000); Verpfründung plus 1 ‰', () => {
    for (const art of ['kapitalherabsetzung', 'statutenaenderung', 'fusion'] as const) {
      expect(erg(art, 'ZH', 100_000), art).toEqual([250, 250]);
      expect(erg(art, 'ZH', 4_000_000), art).toEqual([800, 2000]);
      expect(erg(art, 'ZH', 5_000_000), art).toEqual([1000, 2000]);
      expect(erg(art, 'ZH', 20_000_000), art).toEqual([2000, 2000]);
    }
    expect(erg('verpfruendung', 'ZH', 800_000)).toEqual([1100, 1300]);
  });
  it('TI Art. 6: Grundpfand und Bürgschaft gleich, Sockel ohne Frankenrundung; Lesart B offengelegt', () => {
    for (const art of ['schuldbrief', 'buergschaft'] as const) {
      expect(erg(art, 'TI', 1_000_000), art).toBe(2187.5);
      expect(erg(art, 'TI', 100_000), art).toBe(500);
      expect(SONDERTARIFE[art]!.TI!.hinweis, art).toMatch(/Lesart B.*1’937\.50.*CHF 250 weniger/);
    }
  });
  it('AR: Die offene Frage der angefangenen Stufe ist beim Ergebnis offengelegt', () => {
    for (const art of ['ag_gruendung', 'gmbh_gruendung', 'fusion'] as const) {
      expect(SONDERTARIFE[art]!.AR!.hinweis, art).toContain('ob eine angefangene Stufe zählt');
    }
  });
  it('VS: Alle neun Einträge nach Art. 13 al. 1 nennen den Höchstbetrag von 100’000 (Art. 50 LN)', () => {
    const vs = Object.values(SONDERTARIFE).map((m) => m?.VS).filter((t) => t?.artikel === 'Art. 13 al. 1');
    expect(vs).toHaveLength(9);
    for (const t of vs) expect(t!.hinweis).toContain('höchstens CHF 100’000 (Art. 50 LN, RS 178.1)');
  });
  it('FR Schenkung: Art. 4 ch. 1 ergibt bei 500’000 1’855, der gezeigte Betrag nach ch. 1bis 1’455', () => {
    expect(erg('schenkung', 'FR', 500_000)).toBe(1455);
    expect(erg('ehevertrag', 'FR', 500_000)).toBe(1855); // ch. 1
    expect(SONDERTARIFE.schenkung!.FR!.hinweis).toContain('CHF 1’855 statt CHF 1’455');
  });
});
