import { parseISO } from 'date-fns';
import { formatDatum } from '../../lib/datumsUtils';
import type { Einheit } from '../../lib/allgemeineFrist';
import type { Kanton } from '../../types/legal';
import { getStandardKanton } from '../../lib/einstellungen';

// ─── Beschriftungs-Tabellen des einfachen Fristenrechners ──────────────────
//
// Wörtlich aus `EinfacheFristForm.tsx` herausgelöst (W2·10-UI-NAV-Z1,
// §9-Bug-Check M-1). Grund ist NICHT Kosmetik: der ICS-Titel muss dieselben
// Wörter tragen wie das Formular (§5, EINE Quelle je Fachinhalt), und eine
// Nicht-Komponente darf in einer `.tsx`-Komponentendatei nicht mit exportiert
// werden (react-refresh/only-export-components — Fast Refresh bräche sonst).
// Beide Tabellen sind unverändert übernommen, Kommentare inklusive; keine
// Rechtslogik (§3), reine Beschriftung.

// RV-37/RV-49: 'stpo' ist ein eigenes Regime (Art. 89 Abs. 2 / 90 Abs. 2 StPO) — vorher lief es unter 'keine'
// und bekam deshalb den StPO-Hinweis auch bei OR-Fristen. Gleiche Werte wie SchnellRegime (lib/fristenSchnellrechner.ts).
export type Ferien = 'keine' | 'stpo' | 'zpo' | 'schkg' | 'vwvg' | 'bgg';

// Eingaben des einfachen Rechners, wie sie dort stehen (auch leere oder ungültige). Ein Formular im Tagerechner
// übernimmt sie genau einmal, beim Öffnen; danach nur über den Knopf «Werte von oben übernehmen».
export type EinfacheFristEingaben = {
  start: string;
  laenge: number;
  einheit: Einheit;
  // RL-24/UI-07 (W-12 c, David 24.9.2026): null = noch keine Ferien-Wahl.
  ferien: Ferien | null;
  kanton: Kanton;
};

/** Anfangswerte des einfachen Rechners: heute (Ortszeit), 10 Tage, ohne Ferien-Wahl. */
export const startEingaben = (): EinfacheFristEingaben =>
  ({ start: new Date().toLocaleDateString('sv-SE'), laenge: 10, einheit: 'tage', ferien: null, kanton: getStandardKanton() });

/** Eine Frist-Vorlage gilt als gewählt, solange alle Felder, die sie vorgibt, genau so im Formular stehen. */
export const vorlagePasst = <T extends object>(vorgabe: Partial<T>, form: T): boolean =>
  (Object.keys(vorgabe) as (keyof T)[]).every((k) => vorgabe[k] === form[k]);

// RV-104: Wechselbetreibung ausgenommen — Wortlaut wie das Regime-Label 'schkg_wechsel' in
// lib/schkgFristen.ts (dort nicht exportiert; der Gleichlaut ist in fristen-hinweise-rv104.test.tsx geprüft).
// EINE Quelle (§5) für Radio-Liste, Auswahlfeld (Startseite) und Kalendereintrag.
export const SCHKG_WECHSEL_ZUSATZ = 'gilt nicht in der Wechselbetreibung (keine Betreibungsferien, Art. 56 Abs. 1 Ziff. 2 SchKG)';

export const FERIEN_OPTIONEN: { code: Ferien; label: string; sub: string }[] = [
  // Bug-Check §9 (fachliche Lupe, MITTEL): Samstag-Verschiebung folgt dem
  // Fristengesetz (SR 173.110.3, eidg. Recht) — bei reinen Vertragsfristen
  // nicht zwingend; der Rechenweg nennt den Verschiebegrund.
  { code: 'keine', label: 'Keine Ferien', sub: 'Vertrags-/Gesetzesfrist (Art. 77/78 OR) – Verschiebung bei Sa/So/Feiertag (Sa nach Fristengesetz; bei reinen Vertragsfristen nicht zwingend – im Zweifel vorher handeln)' },
  { code: 'stpo', label: 'Strafverfahren (StPO)', sub: 'Art. 89 Abs. 2 StPO – keine Gerichtsferien; Art. 90 StPO – Beginn am Folgetag, Ende am Sa/So/anerkannten Feiertag → nächster Werktag (Feiertage nach dem Recht des Kantons der Partei oder ihres Rechtsbeistands)' },
  { code: 'zpo', label: 'Gerichtsferien (ZPO)', sub: 'Stillstand nach Art. 145 ZPO – Annahme: ordentliches Verfahren, gesetzliche Frist' },
  // Bug-Check §9 (fachliche Lupe, MITTEL): präzise Art.-63-Kurzform —
  // dritter TAG NACH Ferienende, Sa/So/Feiertage nicht mitgezählt.
  { code: 'schkg', label: 'Betreibungsferien (SchKG)', sub: `Art. 56/63 SchKG – Fristende in den Ferien → Verlängerung bis zum 3. Tag nach Ferienende (Sa/So/Feiertage zählen nicht); ${SCHKG_WECHSEL_ZUSATZ}` },
  // Verwaltungs-/BGG-Stillstand (13.6.2026): gleiche drei Perioden wie die ZPO,
  // ABER nur für nach Tagen bestimmte Fristen (Wochen/Monate/Jahre stehen nicht
  // still) – die Engine legt das offen.
  { code: 'vwvg', label: 'Verwaltungs-Stillstand (VwVG)', sub: 'Art. 22a VwVG – Stillstand (Ostern ± 7 · 15.7.–15.8. · 18.12.–2.1.) nur für nach Tagen bestimmte Fristen; nicht bei vorsorglichen Massnahmen / öffentlichen Beschaffungen' },
  { code: 'bgg', label: 'BGG-Stillstand (Bundesgericht)', sub: 'Art. 46 BGG – Stillstand (gleiche drei Perioden) nur für nach Tagen bestimmte Fristen; Ausnahmen nach Abs. 2 (vorsorgliche Massnahmen, Wechselbetreibung, Stimmrecht …)' },
];

// RL-07/Q8-01 (Prüfung Rechtslogik 23.9.2026): «Kanton (Feiertage)» sagte nicht,
// WESSEN Kanton — die naheliegende Fehlbedienung (Gerichtskanton) verschiebt
// ein StPO-/BGG-Fristende um 1–3 Tage nach hinten. Drei GETRENNTE Regeln (§1/§4):
// Art. 142 Abs. 3 ZPO (Gerichtsort) · Art. 45 Abs. 2 BGG / Art. 20 Abs. 3 VwVG
// (Partei oder Vertretung) · Art. 78 OR (Erfüllungsort) bzw. Art. 90 Abs. 2 StPO
// (Partei oder Rechtsbeistand) für «Keine Ferien». Der Präfix «Kanton
// (Feiertage)» bleibt (e2e-Selektor getByLabel). SchKG unverändert: die Engine
// verweist auf Art. 31 SchKG i.V.m. Art. 142 Abs. 3 ZPO, die Anknüpfung beim
// Betreibungsamt ist nicht Gegenstand von RL-07. Reine Beschriftung (§3).
// RV-103: exportiert, damit das Voll-Formular (AllgemeineFristForm) den StPO-Wortlaut hieraus liest (§5).
export const KANTON_ANKNUEPFUNG: Record<Ferien, string> = {
  keine: 'Erfüllungsort',
  stpo: 'Wohnsitz/Sitz der Partei oder ihres Rechtsbeistands',
  zpo: 'Gerichtsort',
  schkg: '',
  vwvg: 'Wohnsitz/Sitz der Partei oder ihrer Vertretung',
  bgg: 'Wohnsitz/Sitz der Partei oder ihrer Vertretung',
};

export function kantonFeldLabel(ferien: Ferien | null): string {
  const a = ferien ? KANTON_ANKNUEPFUNG[ferien] : '';
  return a ? `Kanton (Feiertage) – ${a}` : 'Kanton (Feiertage)';
}

export const EINHEITEN: { code: Einheit; label: string }[] = [
  { code: 'tage', label: 'Tage' },
  { code: 'wochen', label: 'Wochen' },
  { code: 'monate', label: 'Monate' },
  { code: 'jahre', label: 'Jahre' },
];

/**
 * Kalender-Titel des Schnell-/Tagerechners (W2·10-UI-NAV-Z1, §9-Bug-Check M-1).
 *
 * WARUM nicht einfach «Fristende»: `icsExport.ts` bildet die UID als
 * `frist-<endtag>-<token(summary)>`. Ein KONSTANTER Titel macht die UID damit
 * allein vom Enddatum abhängig — zwei fachlich verschiedene Fristen mit
 * demselben Endtag (etwa dieselbe Dauer einmal ohne Ferien, einmal unter
 * ZPO-Gerichtsferien — beide enden am 11.6.2026) erhalten dieselbe UID, und der
 * Kalender überschreibt den ersten Eintrag beim Import des zweiten STUMM
 * (RFC 5545 §3.8.4.7 verlangt eindeutige UIDs). Das ist exakt die in
 * `icsExport.ts` dokumentierte Fehlerklasse M-1 vom 7.6.2026 — dort löste sie
 * das Aktenzeichen auf, das dieser Rechner nicht führt. Der Diskriminator kommt
 * deshalb aus der Eingabe selbst: Dauer, Einheit, Startdatum und Regime.
 *
 * §5: Einheiten- und Regime-Wort stammen aus DENSELBEN Tabellen, die auch das
 * Formular beschriften — keine zweite Wortquelle. §3: reine Beschriftung, kein
 * Rechenschritt. Rein und deterministisch (§2).
 */
export function icsTitelSchnellrechner(start: string, laenge: number, einheit: Einheit, ferien: Ferien): string {
  const einheitWort = EINHEITEN.find((e) => e.code === einheit)?.label ?? einheit;
  const regimeWort = FERIEN_OPTIONEN.find((o) => o.code === ferien)?.label ?? ferien;
  return `Fristende – ${laenge} ${einheitWort} ab ${formatDatum(parseISO(start))} · ${regimeWort}`;
}

/** Regeln, nach denen ein Formular im Tagerechner gerade rechnet; `schkg_zpo` = SchKG-Formular mit ZPO-Stillstand. */
export type RegimeUnten = 'keine' | 'stpo' | 'zpo' | 'bgg' | 'schkg' | 'schkg_zpo';
const REGELN_UNTEN: Record<RegimeUnten, string> = {
  keine: 'Art. 77/78 OR', stpo: 'StPO', zpo: 'ZPO', bgg: 'BGG', schkg: 'SchKG', schkg_zpo: 'SchKG mit dem Stillstand der ZPO',
};
/** Satz, solange das Formular nach anderen Regeln rechnet, als beim Öffnen oben gewählt waren (`null`: keine Wahl oben bzw.
 *  unten rechnet nichts). Er nennt nur, was JETZT im Formular gilt, und bleibt darum nach jeder Änderung dort wahr. */
export function regimeSatz(obenBeimOeffnen: Ferien | null, unten: RegimeUnten | null): string | null {
  if (!obenBeimOeffnen || !unten || unten === obenBeimOeffnen || (unten === 'schkg_zpo' && obenBeimOeffnen === 'zpo')) return null;
  const [dort, hier] = [KANTON_ANKNUEPFUNG[obenBeimOeffnen], unten === 'schkg_zpo' ? '' : KANTON_ANKNUEPFUNG[unten]];
  return `Dieses Formular rechnet nach ${REGELN_UNTEN[unten]}, nicht nach dem Fristenregime `
    + `«${FERIEN_OPTIONEN.find((o) => o.code === obenBeimOeffnen)!.label}», das beim Öffnen oben gewählt war; das Ergebnis kann abweichen.`
    + (hier && dort && hier !== dort ? ` Der Kanton bedeutet hier: ${hier}; dort: ${dort}.` : '');
}
