// ─── Verfahrens-/Instanz-Modifikatoren der Prozesskosten ────────────────────
//
// FAHRPLAN-PROZESSKOSTEN-COCKPIT I2/I3. Faktor-Spannen RELATIV zur
// erstinstanzlichen ordentlichen Gerichtsgebühr (gk) bzw. zum Grundhonorar (pe);
// 1.0 = unverändert. Angewendet via `skaliereErgebnis` auf den verifizierten
// Basistarif → ehrliche Spanne. SOLL/Provenance: bibliothek/register/
// kosten-modifikatoren-kantone.md (Erstrecherche wbqdyap3x + Re-Verifikation
// wzor6za3b am amtlichen Wortlaut; je Kanton mit Norm). «höchstens X»-Deckel als
// Range (0..X bzw. Untergrenze..X). DIESE SCHICHT IST ERSTRECHERCHE
// (verifiziert: 'recherche' durchgehend) — die zwei Recherchepässe divergierten
// teils; die UI zeigt den «nicht abschliessend verifiziert»-Caveat. Abnahme
// David ausstehend (§7/§8). Basistarife (gerichtskosten/parteientschaedigung)
// sind separat doppelt verifiziert.
//
// DRITTE UNABHÄNGIGE VERIFIKATION 16.6.2026 (7 parallele Agents am amtlichen
// Wortlaut, neueste konsolidierte Fassung, abrogated/future geprüft). Befunde:
//  · Die pe-Faktoren sind bei vielen Kantonen WÖRTLICH aus den kantonalen
//    Anwaltstarifen belegt (echte Prozentsätze: OW Art. 36, SZ § 11, JU Art. 22,
//    LU § 31). AUSNAHMEN = abgeleitete Verhältnisse, NICHT wörtliche Prozentsätze:
//    VD (TDC BLV 270.11.6 absolute Frankentabellen), FR (RJ forfait), SZ-summ
//    (§ 10 GebTRA absolut) und OW-summ (Art. 35a GebOR absolut). Die gk-Faktoren sind bei den meisten Kantonen
//    ABGELEITET: die Gerichtsgebühren-Tarife setzen für vereinfacht/summarisch/
//    Rechtsmittel je EIGENE absolute Frankenrahmen statt eines Multiplikators auf
//    die ordentliche Gebühr. Echte gk-Faktoren existieren nur bei explizitem
//    «gleicher Rahmen wie Vorinstanz» (→1.0, z. B. NE, TI Art.13) bzw. TI summ. Art.9 = 0.5. gk≈1.0 ist daher meist Modellkonvention.
//  · KORRIGIERT (gegenbestätigt durch AI/SG, gleiche Ostschweizer Tarif-Familie):
//    AR summarisch-pe 0.1–0.5 (HonO bGS 145.53 Art.10) und Rechtsmittel-pe 0.2–0.75
//    (Art.20) — war fälschlich 1/1 (überzeichnete die Parteientschädigung).
//  · BE Rechtsmittel-gk = 1.0 (Berufung Art. 44 VKD BSG 161.12: in den oberen
//    Bändern deckungsgleich mit dem ordentlichen Rahmen Art. 36). Seit 24.12.2026
//    (RV-22 Teil b) rechnen Art. 44–46 als eigener Tarif in verfahrensart-tarife.ts.
//  · Bestätigt: LU pe 75–150% (§31 Abs.1) und
//    Rechtsmittel-pe 0.5–1.2 (§31 Abs.2); GR pe «alle 1.0» (rein aufwandbasierte HV
//    BR 310.250, keine Multiplikatoren); AR keine gk-Faktoren. Detail-Provenance:
//    bibliothek/register/kosten-modifikatoren-kantone.md (Pass 3).

// ERGÄNZUNG 25.12.2026: VS Rechtsmittel ohne Faktor. Der «Koeffizient von 60 Prozent» (Art. 19, 35 LTar)
// ist eine Kürzung um 60 %, und die Beschwerde hat eigene Ansätze (Art. 18, 35 Abs. 2): verfahrensart-tarife.ts.
// ERGÄNZUNG 25.12.2026 (RV-22): ZH, NW, GL, ZG, SO, BS, BL, SH, AG, TG am Wortlaut neu gelesen, Belege in
// verfahrensart-tarife-deutschschweiz.ts. Faktoren bleiben nur, wo die Norm einen Anteil an einer Formel nennt:
// ZH (Gebühr und Honorar), ZG und AG (Honorar). Der frühere TG-Faktor 1,3–1,5 ist durch § 13 VGG ersetzt.

import type { KantonCode, Verifiziert } from './typen';

export interface Faktor { gkMin: number; gkMax: number; peMin: number; peMax: number }
export interface KantonModifikatoren {
  vereinfacht: Faktor;
  summarisch: Faktor;
  rechtsmittel: Faktor;
  /** Eigener Faktor, wenn die Vorinstanz im summarischen Verfahren entschieden hat und die Norm
   *  auf deren Ansätze verweist (ZH, ZG, AG); fehlt er, gilt `rechtsmittel`. */
  rechtsmittelNachSummarisch?: Faktor;
  artikel: string;
  verifiziert: Verifiziert;
}

const f = (gkMin: number, gkMax: number, peMin: number, peMax: number): Faktor => ({ gkMin, gkMax, peMin, peMax });
const EINS = f(1, 1, 1, 1);

export const MODIFIKATOREN: Record<KantonCode, KantonModifikatoren> = {
  // Brüche exakt (1/3 statt 0.333). Nach summarischer Vorinstanz: Anteil des Rechtsmittels mal Anteil des summarischen Verfahrens.
  ZH: { vereinfacht: EINS, summarisch: f(1 / 2, 3 / 4, 1 / 5, 2 / 3), rechtsmittel: f(1, 1, 1 / 3, 2 / 3), rechtsmittelNachSummarisch: f(1 / 2, 3 / 4, 1 / 15, 4 / 9), artikel: 'GebV OG (LS 211.11) §§ 8, 12; AnwGebV (LS 215.3) §§ 9, 13 Abs. 2', verifiziert: 'recherche' },
  BE: { vereinfacht: EINS, summarisch: f(1, 1, 0.3, 0.6), rechtsmittel: EINS, artikel: 'Art. 5 Abs. 3 PKV (BSG 168.811)', verifiziert: 'recherche' },
  // SZ, SG, AI, AR, GR, BE: Gerichtskosten und teils Honorar nach eigenem Tarif, siehe
  // verfahrensart-tarife.ts (RV-22 Teil b, 24.12.2026); Faktoren hier nur noch fürs Honorar.
  // LU, UR, OW: eigene Tarife statt Faktoren, siehe verfahrensart-tarife.ts (RV-22, 24.12.2026).
  LU: { vereinfacht: EINS, summarisch: EINS, rechtsmittel: EINS, artikel: 'JusKV (SRL 265) §§ 6, 7, 9, 10, 31', verifiziert: 'recherche' },
  UR: { vereinfacht: EINS, summarisch: EINS, rechtsmittel: EINS, artikel: 'GGebR (RB 2.3232) Art. 6, 7, 9, 28, 29', verifiziert: 'recherche' },
  SZ: { vereinfacht: EINS, summarisch: EINS, rechtsmittel: EINS, artikel: 'GebO (SRSZ 173.111) §§ 33, 34; GebT (SRSZ 280.411) §§ 10–12', verifiziert: 'recherche' },
  OW: { vereinfacht: EINS, summarisch: EINS, rechtsmittel: EINS, artikel: 'GebOR (GDB 134.15) Art. 9, 14, 35, 35a, 36', verifiziert: 'recherche' },
  // NW, GL, SO, BS, BL, SH, TG: eigene Tarife statt Faktoren, siehe verfahrensart-tarife-deutschschweiz.ts (RV-22, 25.12.2026).
  NW: { vereinfacht: EINS, summarisch: EINS, rechtsmittel: EINS, artikel: 'PKoG (NG 261.2) Art. 7, 8, 42–44', verifiziert: 'recherche' },
  GL: { vereinfacht: EINS, summarisch: EINS, rechtsmittel: EINS, artikel: 'Kostenverordnung (GS III A/5) Art. 3; EG ZPO (GS III C/1) Art. 20', verifiziert: 'recherche' },
  ZG: { vereinfacht: EINS, summarisch: f(1, 1, 1 / 5, 1 / 2), rechtsmittel: f(1, 1, 1 / 3, 2 / 3), rechtsmittelNachSummarisch: f(1, 1, 1 / 15, 1 / 3), artikel: 'AnwT (BGS 163.4) § 6 summarisch, § 8 Rechtsmittel', verifiziert: 'recherche' },
  FR: { vereinfacht: EINS, summarisch: EINS, rechtsmittel: f(0.2, 1, 0.5, 1), artikel: 'RJ (RSF 130.11)', verifiziert: 'recherche' },
  SO: { vereinfacht: EINS, summarisch: EINS, rechtsmittel: EINS, artikel: 'GT (BGS 615.11) § 145/§ 160 (keine verfahrensart-/instanzspezifischen Faktoren)', verifiziert: 'recherche' },
  BS: { vereinfacht: EINS, summarisch: EINS, rechtsmittel: EINS, artikel: 'GGR (SG 154.810) §§ 5, 10, 12, 13; HoR (SG 291.400) §§ 5, 7, 12', verifiziert: 'recherche' },
  BL: { vereinfacht: EINS, summarisch: EINS, rechtsmittel: EINS, artikel: 'GebT (SGS 170.31) §§ 8, 9; Tarifordnung (SGS 178.112) §§ 2, 5, 7, 10', verifiziert: 'recherche' },
  SH: { vereinfacht: EINS, summarisch: EINS, rechtsmittel: EINS, artikel: 'JG (SHR 173.200) Art. 83, 86', verifiziert: 'recherche' },
  AR: { vereinfacht: EINS, summarisch: f(1, 1, 0.1, 0.5), rechtsmittel: f(1, 1, 0.2, 0.75), artikel: 'Anwaltstarif (bGS 145.53) Art. 10 summarisch, Art. 20 Rechtsmittel', verifiziert: 'recherche' },
  AI: { vereinfacht: EINS, summarisch: f(1, 1, 0.1, 0.5), rechtsmittel: f(1, 1, 0.2, 0.75), artikel: 'AnwHV (GS 177.410) Art. 11 summarisch, Art. 26 Rechtsmittel', verifiziert: 'recherche' },
  SG: { vereinfacht: EINS, summarisch: f(1, 1, 0.1, 0.6), rechtsmittel: f(1, 1, 0.2, 0.75), artikel: 'HonO (sGS 963.75) Art. 16 summarisch, Art. 26 Rechtsmittel', verifiziert: 'recherche' },
  GR: { vereinfacht: EINS, summarisch: EINS, rechtsmittel: EINS, artikel: 'VGZ (BR 320.210) Art. 4, 5, 11, 12; HV (BR 310.250) ohne Unterscheidung', verifiziert: 'recherche' },
  AG: { vereinfacht: EINS, summarisch: f(1, 1, 0.25, 1), rechtsmittel: f(1, 1, 0.5, 1), rechtsmittelNachSummarisch: f(1, 1, 0.125, 1), artikel: 'AnwT (SAR 291.150) § 3 Abs. 2 summarisch, § 8 Rechtsmittel', verifiziert: 'recherche' },
  TG: { vereinfacht: EINS, summarisch: EINS, rechtsmittel: EINS, artikel: 'VGG (RB 638.1) §§ 8, 13; AnwT (RB 176.31) §§ 6, 11', verifiziert: 'recherche' },
  TI: { vereinfacht: EINS, summarisch: f(0.5, 0.5, 1, 1), rechtsmittel: f(1, 1, 0.3, 0.6), artikel: 'LTG (RL 178.200); Tariffa onorari (RL 178.310) Art. 11 II', verifiziert: 'recherche' },
  VD: { vereinfacht: f(0.55, 0.75, 0.5, 0.7), summarisch: f(0.15, 0.8, 0.2, 0.45), rechtsmittel: f(0.2, 0.55, 0.5, 0.5), artikel: 'TFJC (BLV 270.11.5); TDC (BLV 270.11.6)', verifiziert: 'recherche' },
  // VS Rechtsmittel: eigener Tarif, siehe verfahrensart-tarife.ts (25.12.2026); vorher Faktor 0,6 statt Kürzung um 60 %.
  VS: { vereinfacht: EINS, summarisch: EINS, rechtsmittel: EINS, artikel: 'GTar/LTar (RS 173.8) Art. 16, 19, 32, 35', verifiziert: 'recherche' },
  NE: { vereinfacht: EINS, summarisch: f(0.5, 0.5, 1, 1), rechtsmittel: EINS, artikel: 'LTFrais (RSN 164.1) Art. 12 (ord./vereinf.) / Art. 13 (summ., halbierter Einstieg) / Art. 58 ff. (Honorar)', verifiziert: 'recherche' },
  GE: { vereinfacht: EINS, summarisch: f(1, 1, 0.2, 0.667), rechtsmittel: f(1, 1, 0.333, 0.667), artikel: 'RTFMC (rsGE E 1 05.10) Art. 17 (Skala); Kürzung dépens Art. 88 (summ. ⅔–⅕) / Art. 90 (Rechtsmittel ⅓–⅔)', verifiziert: 'recherche' },
  JU: { vereinfacht: EINS, summarisch: f(0.3, 1, 0.3, 0.6), rechtsmittel: f(0.3, 1.5, 0.2, 0.5), artikel: 'Décret RSJU 176.511 Art. 21 (summ.) / Art. 22 (Rechtsmittel 30–150%); tarif honoraires RSJU 188.61 Art. 13 (dépens)', verifiziert: 'recherche' },
};
