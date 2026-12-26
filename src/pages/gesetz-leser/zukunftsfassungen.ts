import type { CurrencyEintrag } from '../../lib/normtext/browse';
import type { BrowseErlass } from '../../lib/normtext/browse-typen';
import { fassungslage, type Fassungslage } from '../../lib/normtext/revisionen';

// ═══ W2·27 (BUND-FERTIG, §4 b) · DER ZUKUNFTSFASSUNGS-HINWEIS ════════════════
//
// Entscheid David 14.9.2026 (`fahrplaene/FAHRPLAN-BUND-FERTIG.md` §4 b):
// «Beides gestaffelt — der reine HINWEIS in Phase 1 (klein, §8-Ehrlichkeit,
// kein neues Datenmodell), Umschalter und Diff in Phase 3.» Dieses Modul baut
// darum genau einen Satz plus einen amtlichen Link. KEIN Umschalter, KEIN Diff,
// KEINE zweite Textfassung im Korpus.
//
// ─── WAS DER LESER VORHER SAH (Ist-Stand vor W2·27) ──────────────────────────
// Der Erlass-Kopf trug seit P1-d das blosse Wort «nächste Fassung ab TT.MM.JJJJ»
// (`parts/ErlassLeserKopf.tsx`, `stand`-Kette). Drei Dinge fehlten:
//   1  ein WEG dorthin — der Satz nannte ein Datum, aber kein Ziel;
//   2  die MEHRZAHL — 62 Erlasse tragen `naechsteFassungAb`, aber 93 künftige
//      Inkrafttreten verteilen sich auf 64 Dateien (Messung FAHRPLAN §1, Zeile
//      «Stand / Fassung / Zukunftsfassungen»); wer zwei bevorstehende Fassungen
//      hat, sah eine;
//   3  die EHRLICHKEIT, wenn die angekündigte Fassung inzwischen GILT — dann
//      ist «nächste Fassung ab …» nicht mehr wahr, und Schweigen wäre die
//      unehrlichere der beiden Formen (§8, dieselbe Regel wie STAND_UNBEKANNT).
//
// ─── §2 · WELCHER TAG ENTSCHEIDET, OB EINE FASSUNG «KÜNFTIG» IST ─────────────
// Die Regel steht in `lib/normtext/revisionen.fassungslage`. Bis 26.12.2026 zählte
// allein `currency.geprueftAm`, der Tag des letzten Abgleichs. Zwischen Stichtag und
// nächstem Wochenlauf stand darum «nächste Fassung ab» mit vergangenem Datum. Seither
// reicht der Hook `v3/useZukunftsfassung` zusätzlich den heutigen Tag herein (die Uhr
// sitzt an der UI-Grenze, Muster `VerfallUebersicht`); hier bleibt alles rein.
// Hat der Lauf die Überholung festgestellt, sagt es der Eintrag selbst
// (`neuereFassungSeit`), unabhängig von jeder Uhr.
//
// ─── §8 · WARUM «KOPIE» UND NICHT «SNAPSHOT» ─────────────────────────────────
// Ä-Rest der Live-Prüfung 18.8.2026 (Herleitung in `v3/LeserErlassKopfZone`):
// «Snapshot» ist unser Bau-Vokabular, nicht die Sprache des Lesers. Der
// Erlass-Kopf sagt darüber bereits «Kopie vom <Datum>»; dieser Satz benutzt
// dasselbe Wort, damit der Leser nicht zwei Namen für eine Sache lernt (§5).
// Art, Datum und Satz stammen aus `lib/normtext/revisionen.fassungslage` (§5).
export interface ZukunftsHinweis extends Fassungslage {
  /** Zahl der WEITEREN künftigen Inkrafttreten nach `ab` (0 = keine). */
  weitere: number;
  /** Amtlicher Link: angekündigt → datierte Fedlex-Manifestation, überholt →
   *  geltende Fassung — `null` heisst
   *  «kein Link», nie «irgendein Link» (§8). */
  link: string | null;
}

/** ELI-Erlassadresse mit Sprachsegment am Ende — die Form, die das Register für
 *  Bundeserlasse führt (`https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de`).
 *  Identitätsform mit Anker, kein Substring-Test (§7). */
const ELI_MIT_SPRACHE = /^(https:\/\/www\.fedlex\.admin\.ch\/eli\/[^#?]+)\/(de|fr|it|rm|en)$/;

/**
 * Amtlicher Link auf die Fedlex-Manifestation EINER datierten Fassung.
 *
 * ─── EMPIRISCH GEPRÜFT, NICHT ANGENOMMEN (§7, 14.9.2026) ────────────────────
 * Die datierte ELI-Form schiebt das Fassungsdatum als `YYYYMMDD` vor das
 * Sprachsegment. Gemessen am OR (`eli/cc/27/317_321_377`, `naechsteFassungAb`
 * 2026-10-01) über den Fedlex-Filestore, weil die Web-Ansicht als SPA für JEDES
 * Datum HTTP 200 mit identischer Hülle liefert und der Status darum nichts
 * beweist:
 *   · `…/20261001/…`  → 2 679 264 Bytes Volltext  (die künftige Fassung EXISTIERT)
 *   · `…/20260101/…`  → 2 660 898 Bytes Volltext  (die geltende Fassung)
 *   · `…/20991231/…`  →     9 148 Bytes Fehlerhülle (erfundenes Datum)
 * Verlinkt wird die ELI-Form auf `www.fedlex.admin.ch`, NIE die Filestore-URL —
 * die Filestore-Adresse diente hier allein der Messung (bindende Regel §12.1/
 * §12.4, Wortlaut in `lib/normtext/verifikationslink.ts`).
 *
 * Das Datum ist nie erfunden: es kommt aus `naechsteFassungAb`, das der
 * Generator aus den `dateApplicability`-Werten des amtlichen Graphen liest.
 *
 * `null` (= kein Link, §8) bei: Kanton und jeder anderen Nicht-ELI-Quelle
 * (kein Fedlex-Manifestationsraum), Adresse mit Fragment/Query, ganz
 * aufgehobenem Erlass (dort ist die Aufhebung die Aussage, nicht die nächste
 * Fassung — dieselbe Schranke wie beim Standausweis eine Zeile darüber).
 */
export function fassungsLink(quelleUrl: string, abIso: string): string | null {
  const m = ELI_MIT_SPRACHE.exec(quelleUrl);
  if (!m) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(abIso)) return null;
  return `${m[1]}/${abIso.replace(/-/g, '')}/${m[2]}`;
}

/**
 * Der Hinweis zu EINEM Erlass — rein und deterministisch (§2): gleiche Eingabe,
 * gleiche Ausgabe, kein `Date.now()`, kein Zugriff auf irgendeine Uhr.
 *
 * `heute` (ISO) kommt vom Aufrufer; ohne zählt allein `currency.geprueftAm`.
 *
 * `null` = kein Hinweis. Der Aufrufer rendert dann NICHTS — kein leeres
 * Element, keine reservierte Zeile, keine Layout-Verschiebung. Für die 1 516
 * Erlasse ohne `naechsteFassungAb` (gemessen 14.9.2026: 62 von 1 578 tragen es)
 * bleibt der Kopf Zeichen für Zeichen der bisherige.
 *
 * `kuenftigeInkrafttreten` sind die bereits vom Leser geladenen, aufsteigend
 * sortierten Inkrafttretens-Daten der als nicht konsolidiert markierten
 * Revisionen (`lib/normtext/revisionen.nichtKonsolidierteInkrafttreten`, Fetch
 * je Erlass-Key genau einmal pro Sitzung). KEIN neuer Client-Index, keine
 * zweite Projektion — dieselbe Liste, aus der der Kopf schon
 * `nichtKonsolidiertSeit` ableitet (§5).
 */
export function zukunftsHinweis(
  erlass: Pick<BrowseErlass, 'quelleUrl' | 'stand' | 'aufgehoben'>,
  currency: CurrencyEintrag | undefined,
  kuenftigeInkrafttreten: readonly string[] = [],
  heute = '',
): ZukunftsHinweis | null {
  const lage = fassungslage(erlass, currency, heute);
  if (!lage) return null;

  // ISO-Daten vergleichen lexikografisch = chronologisch (§2, keine Date-Arithmetik).
  // `> ab` und nicht `>= ab`: zwei Revisionen mit DEMSELBEN Inkrafttreten sind
  // EINE künftige Fassung, nicht zwei (der Leser zählt Fassungen, nicht
  // Änderungserlasse). Deduplizierung darum über die Menge der Daten.
  const weitere = new Set(kuenftigeInkrafttreten.filter((d) => d > lage.ab)).size;

  // Überholt: auf die GELTENDE Fassung (undatierte Adresse) — nach `lage.ab` kann bereits
  // eine weitere in Kraft sein. Künftig: auf genau die angekündigte.
  const link = lage.art === 'inzwischen' ? erlass.quelleUrl || null : fassungsLink(erlass.quelleUrl, lage.ab);
  return { ...lage, weitere, link };
}

// ═══ W2·29-WERKBANK-LESER S6 · Befund AE-1 (23.9.2026) · ZEITBEZUG EINER ÄNDERUNG ═══
//
// BEFUND: Der Reiter «Änderungen» zeigte künftige Änderungen (OR 01.07.2027,
// BV 01.01.2029) ganz oben, gleich gestaltet wie geltende, mit dem Tooltip «In
// Kraft, im gepinnten Normtext aber noch nicht eingearbeitet». Der Marker
// `nichtKonsolidiert` heisst aber nur «tritt später in Kraft als der
// Korpus-Stand» (Herleitung `lib/normtext/revisionen.fruehestesInKraft`) — er
// umfasst künftige Änderungen. Gemessen 23.9.2026 mit Stichtag 2026-09-21:
// 109 markierte Zeilen, davon 105 künftig und 4 tatsächlich geltend.
//
// Der Stichtag ist DERSELBE wie oben im Kopf (`lib/normtext/revisionen.bezugstag`, §5) und
// dieselbe Grenze: `d <= stichtag` = am Stichtag in Kraft (Grenzfall
// Inkrafttreten = Stichtag gilt als in Kraft, wie `ab <= stichtag` →
// 'inzwischen'). Ohne Stichtag wird «in Kraft» nie behauptet ('unbestimmt').
//
//   'kuenftig'     Inkrafttreten nach dem Stichtag — auch ohne Marker, denn
//                  «geltend» darf nie aus einem fehlenden Marker folgen
//   'inKraftOffen' Marker + in Kraft am Stichtag: im gezeigten Text fehlt sie
//   'unbestimmt'   Marker, aber kein Stichtag/kein ISO-Datum: nur «noch nicht
//                  eingearbeitet», ohne Zeitaussage
//   'normal'       alles übrige
export type AenderungZeitbezug = 'kuenftig' | 'inKraftOffen' | 'unbestimmt' | 'normal';

const ISO_TAG = /^\d{4}-\d{2}-\d{2}$/;

export function aenderungZeitbezug(
  r: { dateEntryInForce: string; nichtKonsolidiert?: boolean },
  stichtag: string | null | undefined,
): AenderungZeitbezug {
  const d = r.dateEntryInForce;
  const tag = stichtag && ISO_TAG.test(stichtag) && ISO_TAG.test(d) ? stichtag : null;
  // ISO-Daten vergleichen lexikografisch = chronologisch (§2, keine Date-Arithmetik).
  if (tag !== null && d > tag) return 'kuenftig';
  if (!r.nichtKonsolidiert) return 'normal';
  return tag !== null ? 'inKraftOffen' : 'unbestimmt';
}
