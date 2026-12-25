/**
 * Tests für sammleKantonInventar / sammleFallback — sammelt die kantonalen
 * LexWork-Normquellen aus den Tarif-Tabellen (src/data/tarif/*.ts) und gruppiert
 * sie nach (kanton, host, lang, lawId) mit deduplizierten Artikel-Tokens.
 * Nicht-LexWork-Quellen (PDF, zhlex, lexfind, silgeneve, rsn, m3.ti, …) landen
 * in der Fallback-Liste.
 *
 * TDD: Test zuerst (FAIL) → implementieren → grün.
 */
import { describe, it, expect } from 'vitest';
import {
  sammleKantonInventar,
  sammleKantonVollinventarLexWork,
  sammleFallback,
  sammlePdfInventar,
  sammleHtmInventar,
  sammleZhPdfInventar,
} from '../../scripts/normtext/inventar-kanton';

describe('sammleKantonInventar', () => {
  const inventar = sammleKantonInventar();

  it('erfasst mindestens 10 Kantone', () => {
    const kantone = new Set(inventar.map((g) => g.kanton));
    expect(kantone.size).toBeGreaterThanOrEqual(10);
  });

  it('jede Gruppe hat host/lang/lawId und mindestens einen Artikel', () => {
    for (const g of inventar) {
      expect(g.host.length).toBeGreaterThan(0);
      expect(['de', 'fr']).toContain(g.lang);
      expect(g.lawId.length).toBeGreaterThan(0);
      expect(g.artikel.length).toBeGreaterThan(0);
    }
  });

  it('BE/161.12 ist dabei (host belex.sites.be.ch, Token 36)', () => {
    const be = inventar.find(
      (g) => g.kanton === 'BE' && g.lawId === '161.12',
    );
    expect(be).toBeDefined();
    // §7 «Realität gewinnt»: der LexWork-Host wird unverändert übernommen; BE
    // liefert die API empirisch NUR unter der www-Variante (siehe Adapter-Run).
    expect(be!.host).toContain('belex.sites.be.ch');
    expect(be!.lang).toBe('de');
    expect(be!.artikel.map((a) => a.token)).toContain('36');
  });

  it('Artikel-Tokens je Gruppe sind distinkt (dedupe)', () => {
    for (const g of inventar) {
      const tokens = g.artikel.map((a) => a.token);
      expect(new Set(tokens).size).toBe(tokens.length);
    }
  });

  it('keine Gruppe trägt eine PDF- oder Nicht-LexWork-Quelle', () => {
    for (const g of inventar) {
      // host stammt aus einer /app/(de|fr)/texts_of_law/-URL → nie ein .pdf-Pfad
      expect(g.host).not.toMatch(/\.pdf$/i);
    }
  });

  it('ZG-Gerichtskosten (161.7) ist erfasst', () => {
    const zg = inventar.find((g) => g.kanton === 'ZG' && g.lawId === '161.7');
    expect(zg).toBeDefined();
    expect(zg!.host).toBe('bgs.zg.ch');
  });
});

describe('sammleFallback', () => {
  const fallback = sammleFallback();

  // Fachliche Änderung (16.6.2026, PDF-Adapter SZ/TI/VD/JU): die SZ-Text-PDF
  // (sz.ch …/*.pdf) sind jetzt über den generischen PDF-Adapter als Volltext
  // erschlossen — sie sind darum NICHT mehr Fallback, sondern im PDF-Inventar.
  it('SZ-Text-PDF (sz.ch) ist NICHT mehr Fallback, sondern im PDF-Inventar', () => {
    const szPdfFallback = fallback.find(
      (f) => f.kanton === 'SZ' && /sz\.ch.*\.pdf$/i.test(f.quelleUrl),
    );
    expect(szPdfFallback).toBeUndefined();
    const szPdf = sammlePdfInventar().find(
      (g) => g.kanton === 'SZ' && g.profil === 'sz',
    );
    expect(szPdf).toBeDefined();
  });

  // Fachliche Änderung (17.6.2026, Auftrag David «Volltext bei allen Kantonen»):
  // parsePassus löst jetzt «Anhang Ziff. N.N.N» (ZH NotGebV) auf einen gepunkteten
  // Token auf → die zhlex-Erlass-Quelle ist NICHT mehr Fallback, sondern wird über
  // den ZH-PDF-Anhang-Segmentierer als Volltext erschlossen (sammleZhPdfInventar).
  it('ZH NotGebV (zhlex-Anhang) ist erschlossen, nicht mehr Fallback', () => {
    const zhFallback = fallback.find(
      (f) => f.kanton === 'ZH' && /zhlex-ls\/erlass/i.test(f.quelleUrl),
    );
    expect(zhFallback).toBeUndefined();
    const zhInv = sammleZhPdfInventar().find(
      (g) => g.kanton === 'ZH' && /erlass-243/i.test(g.quelleUrl),
    );
    expect(zhInv).toBeDefined();
    // der Anhang-Token (gepunktet) ist im Inventar enthalten
    expect(zhInv!.artikel.some((a) => a.token.includes('.'))).toBe(true);
  });

  it('keine Fallback-Quelle ist eine LexWork-/app/-URL', () => {
    for (const f of fallback) {
      expect(f.quelleUrl).not.toMatch(
        /^https:\/\/[^/]+\/app\/(de|fr)\/texts_of_law\//,
      );
    }
  });

  it('keine PDF-Quelle, die im PDF-Inventar erschlossen ist, ist noch Fallback', () => {
    // Jede (kanton, quelleUrl)-Kombination, die das PDF-Inventar erschliesst,
    // darf NICHT mehr in der Fallback-Liste stehen (sonst doppelte Zuordnung,
    // §8). Quellen ohne parsebaren Artikel-Token (z.B. TI atto/181 «Keine
    // separate Handänderungssteuer») bleiben legitim Fallback — sie tauchen
    // gar nicht erst im PDF-Inventar auf.
    const erschlossen = new Set(
      sammlePdfInventar().map((g) => `${g.kanton}|${g.quelleUrl}`),
    );
    for (const f of fallback) {
      expect(erschlossen.has(`${f.kanton}|${f.quelleUrl}`)).toBe(false);
    }
  });
});

// Fachliche Änderung (17.6.2026, Auftrag David «Volltext bei allen Kantonen»):
// Neben SZ/VD/JU (m3-TI bleibt HTML) erschliesst der generische PDF-Adapter jetzt
// die OrdoLex/gr-lex-Familie über ein «(Stand …)»/«(état …)»-Stand-Profil:
// AR/GR/SG/VS (olexAt) + LU (olexPar) via /api/versions/N/pdf_file, sowie
// TI-lexfind (125101/it, ti-Profil). NICHT erschlossen (kein Stand im PDF →
// Fallback): GE-lexfind, SZ-/VS-lexfind, TI-125201.
//
// FR fiel am 6.9.2026 aus dieser Liste (W3-TARIF-NACHVERIFIKATION): die 11
// FR-261.16-Tarifeinträge zeigten auf den Fassungs-Pin
// «bdlf.fr.ch/api/fr/versions/8428/pdf_file» und tragen seither — wie die
// übrigen 7 Einträge desselben Erlasses und wie FR 130.11/214.5.16/635.1.1 —
// den kanonischen Erlass-Link «/app/fr/texts_of_law/261.16» (§5 eine
// Konvention, §7 Bst. c Live-Link auf die geltende Fassung). Damit läuft FR
// vollständig über den LexWork-Adapter (reicher als der PDF-Adapter); die
// Zitat-Abdeckung von FR 261.16 bleibt über sammleKantonInventar geprüft.
describe('sammlePdfInventar (PDF-Volltext-Quellen)', () => {
  const pdf = sammlePdfInventar();

  it('erfasst die erwarteten PDF-Kantone mit dem richtigen Profil', () => {
    const kantone = new Set(pdf.map((g) => g.kanton));
    // DEKLARIERTE ÄNDERUNG (RV-22, 25.12.2026, §6.3): TI entfällt. Die LTG war hier in der Fassung von 2010 verlinkt
    // (lexfind 125101); alle Einträge zeigen jetzt auf die geltende Fassung in der amtlichen Sammlung (m3.ti.ch, atto 137).
    expect([...kantone].sort()).toEqual(['AR', 'GR', 'JU', 'LU', 'SG', 'SZ', 'VD', 'VS']);
    const profilVon: Record<string, string> = {
      SZ: 'sz', VD: 'vd', JU: 'ju', TI: 'ti',
      AR: 'olexAt', GR: 'olexAt', SG: 'olexAt', VS: 'olexAt', LU: 'olexPar',
    };
    for (const g of pdf) {
      // SZ kann sowohl sz.ch-PDF (sz) tragen; alle anderen genau ein Profil.
      const erwartet = profilVon[g.kanton];
      if (g.kanton !== 'SZ') expect(g.profil).toBe(erwartet);
      expect(g.artikel.length).toBeGreaterThan(0);
    }
  });

  // lexfind ist erschlossen für: VD (vd-Profil, mehrere tolv), TI-125101 (ti-Profil,
  // LTG it) und SZ-82040 (sz-Profil, HSt — Stand «SRSZ» via rohText-Fallback).
  // GE-199638/TI-125201/VS-94116-lexfind bleiben Fallback (Extraktion scheitert
  // bzw. kein Stand). 17.6.2026.
  it('lexfind erschlossen nur für VD, TI-125101, SZ-82040', () => {
    const lexfindFremd = pdf.find(
      (g) => /lexfind\.ch/i.test(g.quelleUrl) && g.kanton !== 'VD'
        && !/\/tolv\/(125101|82040)\//.test(g.quelleUrl),
    );
    expect(lexfindFremd).toBeUndefined();
  });

  it('jede Gruppe trägt eine quelleUrl, die zum Profil-Host passt', () => {
    for (const g of pdf) {
      // sz-Profil: sz.ch-Asset-PDF ODER das SZ-HSt-lexfind-PDF (82040).
      if (g.profil === 'sz') expect(g.quelleUrl).toMatch(/www\.sz\.ch|lexfind\.ch\/tolv\/82040/);
      if (g.profil === 'vd') expect(g.quelleUrl).toMatch(/lexfind\.ch\/tolv/);
      if (g.profil === 'ju') expect(g.quelleUrl).toMatch(/rsju\.jura\.ch/);
    }
  });
});

describe('sammleHtmInventar (NE/GE/TI)', () => {
  const htm = sammleHtmInventar();

  it('erfasst TI über den HTM/TI-Profil (m3.ti.ch pdfatto/atto-quelleUrl)', () => {
    const ti = htm.filter((g) => g.profil === 'ti');
    expect(ti.length).toBeGreaterThan(0);
    for (const g of ti) {
      expect(g.kanton).toBe('TI');
      // Manifest-Key bleibt die EXAKTE Tarif-quelleUrl (pdfatto/atto).
      expect(g.quelleUrl).toMatch(/m3\.ti\.ch\/.*\/pdfatto\/atto\/\d+$/);
      expect(g.artikel.length).toBeGreaterThan(0);
    }
  });

  it('nur NE/GE/TI als HTM-Profile', () => {
    for (const g of htm) {
      expect(['ne', 'ge', 'ti']).toContain(g.profil);
    }
  });
});

// §6.7-Wurzel-Fix (Fund #694, 12.9.2026): sammleKantonInventar() (Tarif-Zitate)
// deckt nur einen Bruchteil des committeten LexWork-Kanton-Bestands ab (69 von
// 1189, Nullprobe 12.9.2026) — ein tarif-unzitierter Erlass (z. B. BS-121.100
// Bürgerrechtsgesetz) driftete dadurch unbemerkt gegen die amtliche Fassung.
// sammleKantonVollinventarLexWork() liest STATT der Tarif-Tabellen den
// gesamten committeten Bestand (public/normtext/kanton/*.json) und liefert
// eine Gruppe je LexWork-Erlass, unabhängig von einem Tarif-Zitat.
describe('sammleKantonVollinventarLexWork (Vollabdeckung, §6.7-Fund #694)', () => {
  const voll = sammleKantonVollinventarLexWork();

  it('deckt deutlich mehr Erlasse ab als die Tarif-Stichprobe', () => {
    const tarif = sammleKantonInventar();
    expect(voll.length).toBeGreaterThan(tarif.length * 5);
    expect(voll.length).toBeGreaterThan(1000); // Ist-Bestand 12.9.2026: 1189
  });

  it('jede Gruppe hat kanton/host/lang/lawId, keine Artikel-Filterung', () => {
    for (const g of voll) {
      expect(g.kanton.length).toBeGreaterThan(0);
      expect(g.host.length).toBeGreaterThan(0);
      expect(['de', 'fr']).toContain(g.lang);
      expect(g.lawId.length).toBeGreaterThan(0);
      expect(g.artikel).toEqual([]);
    }
  });

  it('enthält BS-121.100 (Bürgerrechtsgesetz) — den §6.7-Befund-Erlass ohne Tarif-Zitat', () => {
    const buerg = voll.find((g) => g.kanton === 'BS' && g.lawId === '121.100');
    expect(buerg).toBeDefined();
    expect(buerg?.host).toBe('www.gesetzessammlung.bs.ch');
  });

  it('keine doppelten (kanton, host, lang, lawId)-Schlüssel', () => {
    const schluessel = voll.map((g) => `${g.kanton}|${g.host}|${g.lang}|${g.lawId}`);
    expect(new Set(schluessel).size).toBe(schluessel.length);
  });

  // Gegenprüfung PR #828, 12.9.2026, Auflage A1: bei zweisprachigen Erlassen
  // trägt der Bestands-Key (lawId, aus der Snapshot-id) den Sprachsuffix
  // («130.11-de»/«130.11-fr»), die LexWork-API-URL nicht («…/texts_of_law/
  // 130.11»). Ohne fetchLawId hätte der Netz-Abruf mit dem suffix-behafteten
  // lawId als Pfadsegment HTTP 404 geliefert — Drift dieser vier Erlasse wäre
  // für immer unsichtbar geblieben (als transiente Netz-WARNUNG klassiert).
  it('setzt fetchLawId (suffixfrei) für zweisprachige Erlasse — FR-130.11-de/-fr, VS-173.8-de/-fr', () => {
    for (const [kanton, lawId, erwarteteFetchLawId] of [
      ['FR', '130.11-de', '130.11'],
      ['FR', '130.11-fr', '130.11'],
      ['VS', '173.8-de', '173.8'],
      ['VS', '173.8-fr', '173.8'],
    ] as const) {
      const g = voll.find((x) => x.kanton === kanton && x.lawId === lawId);
      expect(g, `${kanton}-${lawId} fehlt im Vollinventar`).toBeDefined();
      expect(g?.fetchLawId).toBe(erwarteteFetchLawId);
    }
  });

  it('setzt fetchLawId NICHT für einsprachige Erlasse (Bestands-Key ist bereits fetch-tauglich)', () => {
    const buerg = voll.find((g) => g.kanton === 'BS' && g.lawId === '121.100');
    expect(buerg?.fetchLawId).toBeUndefined();
  });

  // Nachprüfung PR #828, 12.9.2026 (B2): erlassName/erlassNr dürfen NICHT leer
  // bleiben — erzeugeKantonsSnapshots baut daraus per erlassBezeichnung() die
  // Systematiknummer-Klammer; leer liess einen --nur-Regen die Nummer
  // verlieren (VS-173.8-fr: «…, LTar» statt «…, LTar (RS 173.8)»). Rot-Beweis:
  // vor dem Fix waren BEIDE Felder für jede Gruppe '' (Konstanten im Code).
  it('übernimmt erlassNr aus dem committeten Snapshot, sprachrichtig (RS fr / SR de) — VS-173.8', () => {
    const fr = voll.find((g) => g.kanton === 'VS' && g.lawId === '173.8-fr');
    const de = voll.find((g) => g.kanton === 'VS' && g.lawId === '173.8-de');
    expect(fr?.erlassNr).toBe('RS 173.8');
    expect(de?.erlassNr).toBe('SR 173.8');
    expect(fr?.erlassName.length).toBeGreaterThan(0);
  });

  it('kein Vollinventar-Erlass mit erkennbarer Systematiknummer verliert sie (erlassNr nie leer, wenn die Quelle eine Klammer trägt)', () => {
    // D1-Fix (Gegenprüfung PR #828, 12.9.2026): vorher mass dieser Wächter
    // `erlassNr === '' && erlassName === ''` — ein Tor, das nicht scheitern
    // konnte (§6.7), denn erlassName ist praktisch nie leer. Empirisch waren
    // 267/1189 Erlasse mit `erlassNr === ''` betroffen (AR 0/265, SG 0/2 ohne
    // Präfixwort), der alte Wächter zeigte 0 Treffer. Jetzt `erlassNr` allein.
    const leer = voll.filter((g) => g.erlassNr === '');
    // §8: nicht 0 erzwingen (manche committeten Erlasse tragen amtlich keine
    // Klammer-Nummer) — aber die weit überwiegende Mehrheit muss sie tragen,
    // sonst ist das Rückparsen aus dem Snapshot gebrochen (Regression von B2).
    expect(leer.length).toBeLessThan(voll.length * 0.05);
  });
});
