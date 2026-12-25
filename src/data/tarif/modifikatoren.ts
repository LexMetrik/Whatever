// ─── Anteile an Gebühr und Honorar je Verfahrensart und Rechtsmittel ────────
//
// Nur Kantone, deren Tarif einen Prozentsatz oder Bruchteil einer Formel des Basistarifs nennt; das
// Ergebnis ist eine Spanne (`skaliereErgebnis`). Alle übrigen Kantone rechnen mit eigenen Ansätzen
// (verfahrensart-tarife*.ts); ein eigener Ansatz geht dem Anteil vor. Am Wortlaut gelesen am 24. und
// 25.12.2026 (RV-22), Belege in den genannten Dateien. Die UI zeigt «nicht abschliessend verifiziert»;
// Abnahme David ausstehend (§7/§8).

import type { KantonCode, Verifiziert } from './typen';

/** gk = Gerichtskosten, pe = Parteientschädigung; 1 = unverändert. */
interface Faktor { gkMin: number; gkMax: number; peMin: number; peMax: number }
interface KantonModifikatoren {
  summarisch?: Faktor;
  rechtsmittel?: Faktor;
  /** Eigener Faktor, wenn die Vorinstanz im summarischen Verfahren entschieden hat und die Norm
   *  auf deren Ansätze verweist (ZH, ZG, AG); fehlt er, gilt `rechtsmittel`. */
  rechtsmittelNachSummarisch?: Faktor;
  artikel: string;
  verifiziert: Verifiziert;
}

const f = (gkMin: number, gkMax: number, peMin: number, peMax: number): Faktor => ({ gkMin, gkMax, peMin, peMax });

export const MODIFIKATOREN: Partial<Record<KantonCode, KantonModifikatoren>> = {
  // Brüche exakt (1/3 statt 0.333). Nach summarischer Vorinstanz: Anteil des Rechtsmittels mal Anteil des summarischen Verfahrens.
  ZH: { summarisch: f(1 / 2, 3 / 4, 1 / 5, 2 / 3), rechtsmittel: f(1, 1, 1 / 3, 2 / 3), rechtsmittelNachSummarisch: f(1 / 2, 3 / 4, 1 / 15, 4 / 9), artikel: 'GebV OG (LS 211.11) §§ 8, 12; AnwGebV (LS 215.3) §§ 9, 13 Abs. 2', verifiziert: 'recherche' },
  BE: { summarisch: f(1, 1, 0.3, 0.6), artikel: 'Art. 5 Abs. 3 PKV (BSG 168.811)', verifiziert: 'recherche' },
  ZG: { summarisch: f(1, 1, 1 / 5, 1 / 2), rechtsmittel: f(1, 1, 1 / 3, 2 / 3), rechtsmittelNachSummarisch: f(1, 1, 1 / 15, 1 / 3), artikel: 'AnwT (BGS 163.4) § 6 summarisch, § 8 Rechtsmittel', verifiziert: 'recherche' },
  AR: { summarisch: f(1, 1, 0.1, 0.5), rechtsmittel: f(1, 1, 0.2, 0.75), artikel: 'Anwaltstarif (bGS 145.53) Art. 10 summarisch, Art. 20 Rechtsmittel', verifiziert: 'recherche' },
  AI: { summarisch: f(1, 1, 0.1, 0.5), rechtsmittel: f(1, 1, 0.2, 0.75), artikel: 'AnwHV (GS 177.410) Art. 11 summarisch, Art. 26 Rechtsmittel', verifiziert: 'recherche' },
  SG: { summarisch: f(1, 1, 0.1, 0.6), rechtsmittel: f(1, 1, 0.2, 0.75), artikel: 'HonO (sGS 963.75) Art. 16 summarisch, Art. 26 Rechtsmittel', verifiziert: 'recherche' },
  AG: { summarisch: f(1, 1, 0.25, 1), rechtsmittel: f(1, 1, 0.5, 1), rechtsmittelNachSummarisch: f(1, 1, 0.125, 1), artikel: 'AnwT (SAR 291.150) § 3 Abs. 2 summarisch, § 8 Rechtsmittel', verifiziert: 'recherche' },
};
