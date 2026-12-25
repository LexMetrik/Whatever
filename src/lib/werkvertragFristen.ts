// ─── Fristen der Mängelrechte aus Werkvertrag — EINE Quelle (§5, RV-77) ─────
//
// Der Gewährleistungs-Rechner (`gewaehrleistung.ts`) rechnet mit diesen Werten,
// die Werkvertrag-Vorlage (`vorlagen/werkvertrag.ts`) schreibt sie in den Vertrag.
//
// Wortlaut am Fedlex-Filestore geprüft 25.12.2026 (OR SR 220, Fassung 1.10.2026;
// in der publizierten Fassung 1.7.2027 wortgleich):
// - Art. 371 Abs. 1: «zwei Jahre nach der Abnahme des Werkes»; fünf Jahre, soweit
//   Mängel eines bestimmungsgemäss integrierten beweglichen Werkes die
//   Mangelhaftigkeit des (unbeweglichen) Werkes verursacht haben.
// - Art. 371 Abs. 2: Ansprüche des Bestellers eines unbeweglichen Werkes verjähren
//   «gegen den Unternehmer sowie gegen den Architekten oder den Ingenieur, die zum
//   Zwecke der Erstellung Dienste geleistet haben, mit Ablauf von fünf Jahren seit
//   der Abnahme des Werkes».
// - Art. 367 Abs. 1bis / 370 Abs. 4 (AS 2025 270, in Kraft 1.1.2026): 60 Tage beim
//   unbeweglichen Werk sowie bei lit. a (integriertes bewegliches Werk) und lit. b
//   (Werk eines Architekten oder Ingenieurs als Grundlage der Erstellung).
// Ein mangelhafter Plan OHNE Baumangel fällt unter Art. 371 Abs. 1 (zwei Jahre ab
// Ablieferung des Plans), mit Baumangel unter Abs. 2 (BGE 130 III 362 E. 4.2) —
// der erste Fall ist hier 'beweglich', der zweite 'plan'.

export type WerkObjekt = 'beweglich' | 'integriert' | 'plan' | 'unbeweglich';

export const WERK_FRISTEN: Readonly<Record<WerkObjekt, {
  /** Gesetzliche Verjährung in Jahren ab Abnahme. */
  jahre: 2 | 5;
  verjaehrungsNorm: 'Art. 371 Abs. 1 OR' | 'Art. 371 Abs. 2 OR';
  /** 60-Tage-Rügefrist (Verträge ab 1.1.2026); sonst «sofort». */
  ruege60Tage: boolean;
}>> = {
  beweglich: { jahre: 2, verjaehrungsNorm: 'Art. 371 Abs. 1 OR', ruege60Tage: false },
  integriert: { jahre: 5, verjaehrungsNorm: 'Art. 371 Abs. 1 OR', ruege60Tage: true },
  plan: { jahre: 5, verjaehrungsNorm: 'Art. 371 Abs. 2 OR', ruege60Tage: true },
  unbeweglich: { jahre: 5, verjaehrungsNorm: 'Art. 371 Abs. 2 OR', ruege60Tage: true },
};
