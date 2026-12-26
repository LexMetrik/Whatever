// ─── Adapter: OpenCaseLaw → EntscheidSnapshot (browserlos, §7) ───────────────
//
// EIN Adapter für Bund (und später Kanton — gleiches Format pro Gericht). Nur
// keyed-Lookups (decisions/{id} + structure/{id}) — die schnellen, verlässlichen
// Endpoints (Listing/leading-cases sind unzuverlässig, Fahrplan R1/R9). Kein
// Headless-Browser, kein OCR. Recht: Urteilstext gemeinfrei (Art. 5 URG).

import type {
  EntscheidSnapshot, EntscheidAbschnitt, EntscheidBlock, EntscheidSprache, EntscheidRubrum, Gliederungsstand,
} from '../../src/lib/rechtsprechung/typen';
import type { Rechtsgebiet } from '../../src/lib/normtext/register-typen';
import type { OclParagraph } from './adapter-typen';
import { normalisiereRegeste, bereinigeFliesstext } from '../../src/lib/rechtsprechung/register';
import { bereinigeZitierteNormen } from '../../src/lib/rechtsprechung/seitenmarker';
import { vorinstanzNominativ } from '../../src/lib/rechtsprechung/vorinstanz';
import { verbundenesAktenzeichen, zitierungMitVerbundenemAz } from '../../src/lib/rechtsprechung/verbundene-verfahren';
import { amtlicherGerichtName, amtlichesAktenzeichen } from '../../src/lib/rechtsprechung/kantonale-gerichte';
import { rubrumFeldPlausibel } from '../../src/lib/rechtsprechung/rubrum';
import { teileSachverhalt } from '../../src/lib/rechtsprechung/sachverhalt';
import { sha256EntscheidBloecke } from './sha-entscheide';
import { normalisiereErwaegung } from './erwaegung-normalisieren';
import { KEIN_LINK, quelltreueAbschnitte, zeigtAufEntscheid } from './quelltreue';
import { RECHTSPRECHUNG_UA } from './clir-regeste';
import { kantonsEntscheiddatum, kopfSeitenMitRueckfallMeldung, kopfZurueckhalten, type KopfHoleOpts } from './entscheid-kantonsdatum';
import { ersetzeKonflatiertenAuszug } from './clir-auszug';
import { spracheAusBody } from './sprache-aus-body';
// markenPlausibel/MONAT: Single Source erwaegung-normalisieren.ts (§5), re-exportiert für Bestands-Importeure.
export { markenPlausibel, MONAT } from './erwaegung-normalisieren';
import {
  statutesZuNormKeys, gerichtstypFuerCourt,
  gerichtAnzeigename, fmtDatumDe, normKeysVonSnapshot,
} from './entscheide-mapping';
import { sachgebietFuerEntscheid, bgeSachgebietHint, bgeRoemischSachgebiet } from './sachgebiet-klassierung';

export const API = 'https://mcp.opencaselaw.ch/api';

// Schlanke Typen der OCL-Rohantworten (nur die genutzten Felder; Index-Signatur
// für den Rest). Ersetzt `any` (Tor @typescript-eslint/no-explicit-any).
export interface OclDecision {
  decision_id?: string;
  court?: string; court_name?: string; canton?: string; chamber?: string | null;
  docket_number?: string; docket_number_2?: string | null; bge_reference?: string | null; citation_string_de?: string;
  decision_date?: string; language?: string; marked_for_publication?: boolean;
  legal_area?: string | null; regeste?: string | null; full_text?: string;
  statutes?: string[]; cited_decisions?: string | string[]; content_hash?: string;
  source_url?: string; canonical_url?: string; pdf_url?: string; // pdf_url: BVGer-PDF (source_url = JS-Hülle), nur Wochenlauf-Stichprobe
  [k: string]: unknown;
}
// H-8/B22: OclParagraph liegt in adapter-typen.ts (löst den Typ-Zyklus mit erwaegung-normalisieren.ts);
// hier re-exportiert (`export type`), damit bestehende Importeure (u. a. Tests) stabil bleiben.
export type { OclParagraph } from './adapter-typen';
export interface OclStructure {
  sachverhalt_excerpt?: string; sachverhalt_chars?: number;
  erwaegungen_paragraphs?: OclParagraph[]; erwaegungen_paragraph_count?: number;
  dispositiv?: string; dispositiv_orders?: string[]; regeste?: string | null;
  [k: string]: unknown;
}
/** Antwort von /erwaegung/{id}/{e_number} — voller verbatim Erwägungstext. */
export interface OclErwaegung { e_number?: string; text?: string; text_chars?: number }

// jget (JSON-GET mit Retry, meldet null nie mehr still) und atomIds leben in ocl-abruf.ts
// (Probelauf Wochenlauf 25.9.2026); re-exportiert, damit Importeure stabil bleiben.
import { jget, atomIds } from './ocl-abruf';
export { jget };

/** Voller verbatim Erwägungstext je Knoten (Excerpt in /structure ist bei >5000 Z. gekappt). */
export async function holeErwaegung(id: string, e: string): Promise<OclErwaegung | null> {
  return jget<OclErwaegung>(`${API}/erwaegung/${id}/${encodeURIComponent(e)}`);
}

/**
 * OCL-/structure-Excerpts sind bei >5000 Z. hart gekappt (Ellipsis-Marker …, HTTP 422
 * bei höherem Limit). Volle Erwägungstexte je Knoten nachladen, wo das Excerpt am Limit
 * kratzt ODER bereits gekappt erscheint. Mutiert `str` in place. Gilt für Urteils-Body
 * (holeEntscheidOCL) UND BGE-Sammlungs-Auszug (holeBgeLeitentscheid) — sonst bricht der
 * Text still mitten im Wort ab (W2·6-BGE).
 */
async function fuelleGekappteErwaegungen(id: string, str: OclStructure | null): Promise<void> {
  if (!str?.erwaegungen_paragraphs?.length) return;
  const heikel = str.erwaegungen_paragraphs.filter(
    (p) => p.e_number && ((p.text_chars ?? 0) >= 4900 || /(?<!\()…\s*$/u.test(String(p.text ?? ''))),
  );
  for (const p of heikel) {
    const voll = await holeErwaegung(id, p.e_number!);
    if (voll?.text) p.text = voll.text;
  }
}

/**
 * Vollen Sachverhalt aus full_text zwischen „Sachverhalt:" und „Erwägungen:" schneiden
 * (OCL kappt sachverhalt_excerpt hart bei ~1000 Z.). vollstaendig=false ⇒ nur Excerpt.
 */
export function extrahiereSachverhalt(
  fullText: string | undefined, excerpt: string | undefined, erwartetChars?: number,
): { text: string; vollstaendig: boolean } | null {
  const ft = String(fullText ?? '');
  // A2: Start-Marker mehrsprachig (DE: Sachverhalt · FR: Faits/En fait · IT:
  // Fatti/In fatto) — sonst fiel jeder fr/it-Body auf den gekürzten OCL-Auszug
  // (vollstaendig:false, kein Kopf). End-Marker zusätzlich «Considérant en
  // droit/fait …» (fr) und «In diritto/Considerando» (it); DE-Alternativen
  // stehen zuerst → DE-Extraktion byte-stabil (§6, kein DE-Regen).
  const mS = /(?:^|\n)\s*(?:Sachverhalt|Faits|En fait|Fatti|In fatto)\s*:?\s*\n/i.exec(ft);
  const mE = /(?:^|\n)\s*(?:Erw[aä]gungen?|In Erwägung|Consid[eé]rant(?:\s+en\s+(?:droit|fait)[^\n]*)?|Considerando|In diritto|Diritto)\s*:?\s*\n/i.exec(ft);
  if (mS && mE && mE.index > mS.index) {
    const txt = ft.slice(mS.index + mS[0].length, mE.index).trim();
    if (txt.length >= 200) {
      const voll = erwartetChars ? txt.length >= erwartetChars * 0.9 : txt.length > 1100;
      return { text: txt, vollstaendig: voll };
    }
  }
  const ex = String(excerpt ?? '').trim();
  if (ex) return { text: ex.replace(/…\s*$/, '').trim(), vollstaendig: false };
  return null;
}

/**
 * Rubrum (Besetzung/Parteien/Gegenstand/Vorinstanz, Art. 112 BGG) aus full_text
 * extrahieren — best-effort, alle Felder optional. Nur die bereits anonymisierte
 * OCL-Fassung verwenden (keine Demaskierung).
 */
export function extrahiereRubrum(fullText: string | undefined): EntscheidRubrum | null {
  const ft = String(fullText ?? '');
  if (!ft) return null;
  const cut = (von: RegExp, bis: RegExp, max = 600): string | null => {
    const a = von.exec(ft);
    if (!a) return null;
    const rest = ft.slice(a.index + a[0].length);
    const b = bis.exec(rest);
    const roh = (b ? rest.slice(0, b.index) : rest.slice(0, max)).trim();
    const t = bereinigeFliesstext(roh.slice(0, max)).replace(/\n+/g, ' ').replace(/\s{2,}/g, ' ').trim();
    return t || null;
  };
  // Defensiv (Abnahme P1/P2): eingestreute Verfahrensnummern strippen; bei Antrags-
  // Markern (Vorinstanz) abschneiden; bei SV-/Erwägungs-Text das Feld VERWERFEN
  // (lieber leer als falsch — ein falsches Rubrum ist ein Vertrauenskiller).
  const sauber = (s: string | null, opts: { salvage?: boolean } = {}): string | null => {
    if (!s) return null;
    let t = s.replace(/\b\d[A-Z]_\d+\/\d{4}\b/g, ' ')                  // eidg. Verfahrensnummern
      // kantonale Dossier-Nummern in Klammern (Abnahme P2b): „(VWBES.2025.355; …)"
      .replace(/\s*\([A-Za-zÄÖÜ]{2,}\.\d{4}\.\d+(?:\s*[;,]\s*[A-Za-zÄÖÜ]{2,}\.\d{4}\.\d+)*\)/g, '')
      .replace(/\s{2,}/g, ' ').replace(/^[\s,;:.–-]+/, '').trim();
    // Wiederholten Block entdoppeln (Abnahme P2a: vereinigte Verfahren); Trenner
    // dazwischen (Komma/Semikolon/Whitespace) zulassen; danach Doppel-Kommas räumen.
    t = t.replace(/(\S.{24,}?)[\s,;]*\1/g, '$1').replace(/(?:,\s*){2,}/g, ', ').replace(/\s{2,}/g, ' ').trim();
    if (opts.salvage) {
      const m = /\b(und beantragt|mit dem Antrag|Eventualiter|Subeventualiter|stellt? den Antrag)\b/i.exec(t);
      if (m && m.index > 15) t = t.slice(0, m.index).trim();
    }
    if (/(geboren am|Mit (?:Urteil|Verfügung|Entscheid|Eingabe) vom|Erw[aä]gung(?:en)?\s*:|In Erwägung|Sachverhalt|Faits\s*:|Fatti\s*:|Consid[eé]rant|Considerando|und beantragt|Eventualiter)/i.test(t)) return null;
    return t.replace(/[\s,;:.–-]+$/, '').trim() || null;
  };
  // A2: Rubrum-Labels mehrsprachig (DE/FR/IT). DE-Alternativen zuerst → DE-
  // Extraktion byte-stabil. FR: Composition/Participants à la procédure/Objet/
  // recours … contre · IT: Composizione/Parti/Oggetto/ricorso … contro.
  const besetzung = sauber(cut(/\b(?:Besetzung|Composition|Composizione)\b[\s:]*/, /\b(?:Verfahrensbeteiligte|Partei(?:en)?|Parties|Participants|Parti|Gegenstand|Objet|Oggetto|Sachverhalt|Faits|Fatti)\b/));
  const parteien = sauber(cut(/\b(?:Verfahrensbeteiligte|Parteien|Parties|Participants(?:\s+à\s+la\s+proc[ée]dure)?|Parti)\b[\s:]*/, /\b(?:Gegenstand|Objet|Oggetto)\b/, 800));
  const gegenstand = sauber(cut(/\b(?:Gegenstand|Objet|Oggetto)\b[\s:]*/, /\b(?:Beschwerde|Berufung|Rekurs|Klage|Gesuch|recours|ricorso|Sachverhalt|Faits|Fatti|In Erwägung|Erwägung|Consid[eé]rant|Considerando)\b/, 300));
  // Floskel abstreifen → Wert beginnt mit dem Gericht (DE: „das Urteil/den
  // Entscheid des …"; FR: „l'arrêt/le jugement du …"; IT: „la sentenza del …").
  const vorinstanzRoh = cut(/\b(?:(?:Beschwerde|Berufung|Rekurs)\s+gegen|recours(?:\s+en\s+mati[èe]re[^\n]{0,30})?\s+contre|ricorso(?:\s+in\s+materia[^\n]{0,30})?\s+contro)\s*/, /\b(?:Sachverhalt|Faits|Fatti|In Erwägung|Erwägung|Consid[eé]rant|Considerando)\b/, 400)
    ?.replace(/^(?:das|der|die|den|dem|des)\s+(?:Urteil|Urteils|Entscheid|Entscheids|Beschluss|Beschlusses|Verfügung)\s+(?:des|der|vom|von)\s+/i, '')
    ?.replace(/^l['’]?(?:arr[êe]t|jugement|d[ée]cision|ordonnance|prononc[ée])\s+(?:du|de\s+la|de\s+l['’]|des|de)\s+/i, '')
    ?.replace(/^(?:la\s+|il\s+)?(?:sentenza|decisione|giudizio|pronuncia)\s+(?:del(?:la)?|dell['’]|di)\s+/i, '') ?? null;
  const vorinstanz = sauber(vorinstanzRoh, { salvage: true });
  // §1/§8-Tor: erkennbar fragmentarische Werte (Erwägungs-/Satzmitten-Reste) verwerfen.
  const rubrum = {
    besetzung: rubrumFeldPlausibel('besetzung', besetzung) ? besetzung : null,
    parteien: rubrumFeldPlausibel('parteien', parteien) ? parteien : null,
    gegenstand: rubrumFeldPlausibel('gegenstand', gegenstand) ? gegenstand : null,
    // U-03: das Kopfwort steht im Satz «gegen den Entscheid DES …» im Genitiv; das Feld ist ein Name (Nominativ).
    vorinstanz: rubrumFeldPlausibel('vorinstanz', vorinstanz) ? vorinstanzNominativ(vorinstanz!) : null,
  };
  if (!rubrum.besetzung && !rubrum.parteien && !rubrum.gegenstand && !rubrum.vorinstanz) return null;
  return rubrum;
}

// A2: Sprach-Label aus dem BODY — seit 25.9.2026 im Leaf-Modul ./sprache-aus-body.ts
// (wortgleich verschoben; hier nur weitergereicht, alle Importe bleiben gültig).
export { spracheAusBody };

/**
 * Inline-Dispositiv „1. … 2. … 3. …" (einzeiliger Blob) splitten — NICHT an Datums-„2. Mai":
 * Nummer am Anfang oder nach Satzende, kein Monat/Jahr danach, Nummern aufsteigend 1,2,3…
 */
export function teileDispositivInline(roh: string): EntscheidBlock[] | null {
  const s = String(roh).replace(/\s+/g, ' ').trim();
  // Neue Ziffer nach Satzende; nach einer Ziffer, die nur aus einer Klammer besteht (GR «3. [Rechtsmittelbelehrung] 4. …»); vor
  // «4. [Mitteilungen]», auch nach einem Satz ohne Punkt; nach verwaistem PDF-Strich (ZH «…kasse. \uF02D 6. …»). Nicht nach
  // jeder Klammer: «KESB [Region] 2. Abteilung».
  const re = /(?:^|(?<=[.!?]) |(?<=\d\. \[[^\]]*\]) | (?=\d{1,2}\. \[\p{Lu}[^\]]*\])|(?<=\. \uF02D) )(\d{1,2})\.\s+(?!\d{4}\b)(?!(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\b)/gu;
  const idx: { n: string; at: number; end: number }[] = [];
  for (let m; (m = re.exec(s));) idx.push({ n: m[1], at: m.index, end: re.lastIndex });
  if (idx.length < 2 || !idx.every((x, i) => Number(x.n) === i + 1)) return null;
  const bloecke: EntscheidBlock[] = [];
  for (let i = 0; i < idx.length; i++) {
    const txt = s.slice(idx[i].end, i + 1 < idx.length ? idx[i + 1].at : s.length).trim();
    if (i === idx.length - 1) {
      const ms = /(?<!\d{4} )\b(Lausanne|Lugano|Luzern|Im Namen)\b/.exec(txt); // nicht die Adresse «1000 Lausanne 14»
      if (ms && ms.index > 20) {
        bloecke.push({ marke: `${idx[i].n}.`, text: bereinigeFliesstext(txt.slice(0, ms.index).trim()) });
        bloecke.push({ marke: null, text: bereinigeFliesstext(txt.slice(ms.index).trim()) });
        continue;
      }
    }
    bloecke.push({ marke: `${idx[i].n}.`, text: bereinigeFliesstext(txt) });
  }
  return bloecke.filter((b) => b.text);
}

/**
 * Dispositiv in nummerierte Anordnungen aufteilen — anhand der STANDALONE-Nummern-
 * Absätze des Rohtexts ("1.\n\nText\n\n2.\n\n…"), nicht inline (sonst Datums-Fehlsplit
 * an „2. Dezember", §1). Unter-Punkte („2.1. …") bleiben bei ihrer Anordnung; die
 * Schlussformel (Lausanne/Im Namen/Präsident/Gerichtsschreiber) wird als markenloser
 * Tail abgetrennt. Gibt null zurück, wenn keine ≥2 sicheren Nummern erkennbar sind.
 */
export function teileDispositiv(roh: string): EntscheidBlock[] | null {
  const s = String(roh);
  // Korruptions-Heuristik: echtes Dispositiv ist kompakt. >4000 Z. ODER „1. 1.1 …"
  // (Erwägungstext) ODER Rechtsbegehren-Schwall ⇒ unzuverlässig → null.
  if (s.length > 4000) return null;
  if (/^\s*\d+\.\s*\d+\.\d/.test(s)) return null;
  const paras = s.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const istNummer = (p: string) => /^\d{1,2}\.$/.test(p);
  const istSchluss = (p: string) => /^(Lausanne|Lugano|Luzern|Im Namen|Der Präsident|Die Präsident|Der Gerichtsschreiber|Die Gerichtsschreiber|Versand)\b/.test(p);
  const items: { marke: string | null; teile: string[] }[] = [];
  let cur: { marke: string | null; teile: string[] } | null = null;
  const schluss: string[] = [];
  let inSchluss = false;
  for (const p of paras) {
    if (!inSchluss && istSchluss(p)) inSchluss = true;
    if (inSchluss) { schluss.push(p); continue; }
    if (istNummer(p)) { cur = { marke: p, teile: [] }; items.push(cur); }
    else if (cur) cur.teile.push(p);
    else { cur = { marke: null, teile: [p] }; items.push(cur); }
  }
  const nummeriert = items.filter((i) => i.marke);
  if (nummeriert.length < 2) return teileDispositivInline(s); // 49/59 sind einzeiliger Inline-Blob
  const bloecke: EntscheidBlock[] = items
    .map((i) => ({ marke: i.marke, text: bereinigeFliesstext(i.teile.join('\n\n')) }))
    .filter((b) => b.text);
  if (schluss.length) bloecke.push({ marke: null, text: bereinigeFliesstext(schluss.join('\n\n')) });
  return bloecke;
}

/** Kantonale Kopf-Optionen (amtlicheKopfSeiten, nurMitAmtlichemKopf, zurueckgehalten): entscheid-kantonsdatum.ts. */
export interface HoleOpts extends KopfHoleOpts {
  /** Erzwungenes Sachgebiet (z.B. wenn über law_code gefunden). */
  sachgebietHint?: Rechtsgebiet | null;
  /** Zusätzlicher garantierter Norm-Key (z.B. der law_code der Quelle). */
  normKeyHint?: string | null;
  /** Sprachfilter; default 'de'. null = alle. */
  sprache?: string | null;
  /** Meldung, wenn ein Urteil wegen der Quelltreue oder ohne Link auf den Entscheid NICHT aufgenommen wird (quelltreue.ts). */
  nichtQuelltreu?: (z: NichtQuelltreu) => void;
  /** Meldung, wenn die Seitenköpfe stehen bleiben mussten, weil ihre Entfernung nicht belegt war. */
  seitenBelassen?: (z: NichtQuelltreu) => void;
  /** Das Urteil ist nur der Volltext dieses Leitentscheids: fällt es durch, bleibt der BGE beim Sammlungsauszug. */
  volltextZu?: string;
}
export interface NichtQuelltreu { decisionId: string; court: string; nummer: string; grund: string }

/**
 * Pure Mapping der OCL-Rohdaten (decision + structure) → EntscheidSnapshot.
 * Netzfrei → unit-testbar (Fixtures) und für Offline-Builds aus dem Cache nutzbar.
 */
export function mappeEntscheidOCL(
  det: OclDecision | null,
  str: OclStructure | null,
  abgerufen: string,
  opts: HoleOpts = {},
): EntscheidSnapshot | null {
  if (!det || !det.decision_id) return null;
  // #1 Plausibilität: kein Entscheid NACH dem Abruf (Crawl holt nichts aus der Zukunft
  // → ehrlich weglassen, §8). Kantonal gilt das Datum des amtlichen Urteilskopfs statt
  // OCL-decision_date (QS-KORPUS 25.9.2026, entscheid-kantonsdatum.ts); Bund unverändert.
  const kantonsDatum = String(det.canton ?? 'CH') !== 'CH' ? kantonsEntscheiddatum(det, opts.amtlicheKopfSeiten) : null;
  const datumRoh = kantonsDatum ? kantonsDatum.datum : String(det.decision_date ?? '');
  if (datumRoh && abgerufen && datumRoh > abgerufen) return null;
  // §8-Hinweis (Entscheid David 4.10.2026, «jeweils hinweis wenn es abweicht»): nennt OCL für
  // einen kantonalen Entscheid ein ANDERES Datum als der Urteilskopf, bleibt es als
  // `datumPortal` erhalten (Anzeige «Datum laut Urteilskopf; OpenCaseLaw nennt den …»).
  const oclDatum = String(det.decision_date ?? '');
  // Nur wo das Datum WIRKLICH aus dem Urteilskopf stammt (`kopf-*`): bei `plattform-ohne-kopf` /
  // `ocl-decision_date` wäre «Datum laut Urteilskopf» falsch (Gegenprüfung #1303; im Bestand 0 Fälle).
  const datumPortal = kantonsDatum?.quelle.startsWith('kopf-') && /^\d{4}-\d{2}-\d{2}$/.test(oclDatum) && oclDatum !== datumRoh ? oclDatum : null;

  // ── Abschnitte aus der amtlichen Gliederung (oder Fallback full_text) ──
  // Mit Struktur UND Volltext entscheidet der Abgleich (quelltreue.ts); ohne eines von beiden
  // bleibt die ungeprüfte Abbildung — ohne `gliederung`, die UI warnt dann (§8).
  const istBge = String(det.court ?? '') === 'bge';
  let abschnitte: EntscheidAbschnitt[] = [];
  let gliederung: Gliederungsstand | undefined;
  if (str && String(det.full_text ?? '').trim()) {
    const q = quelltreueAbschnitte(det, Array.isArray(str.erwaegungen_paragraphs) ? str.erwaegungen_paragraphs : [], teileDispositiv);
    const melde = (grund: string): NichtQuelltreu => ({ decisionId: String(det.decision_id), court: String(det.court ?? ''), nummer: String(det.docket_number ?? ''), grund });
    if (!q.abschnitte) {
      opts.nichtQuelltreu?.(melde(q.grund));
      return null;
    }
    ({ abschnitte, gliederung } = q);
    if (q.seitenBelassen) opts.seitenBelassen?.(melde(q.seitenBelassen));
  } else if (str) {
    // Sachverhalt: vollen Text aus full_text schneiden (Excerpt ist bei ~1000 Z. gekappt).
    const sv = extrahiereSachverhalt(det.full_text, str.sachverhalt_excerpt, str.sachverhalt_chars);
    // In Buchstaben-Abschnitte teilen (A.a/A.b …) — sicher, sequenzvalidiert; ohne
    // Gliederung kommt EIN bereinigter Block zurück (sachverhalt.ts, §1-Fallback).
    if (sv) abschnitte.push({ typ: 'sachverhalt', vollstaendig: sv.vollstaendig, bloecke: teileSachverhalt(bereinigeFliesstext(sv.text)) });

    // Erwägungen: EINE reine Funktion (gleicher Pfad für Live-Import, Cache-Replay,
    // Bestands-Renormalisierung; §5). Setzt marke/tiefe aus e_number, wenn plausibel
    // (publizierte Sammlungs-Auszüge ab consid. N≥3 inklusive); sonst ehrlich flach.
    const paras: OclParagraph[] = Array.isArray(str.erwaegungen_paragraphs) ? str.erwaegungen_paragraphs : [];
    const rohErw: EntscheidBlock[] = paras
      .map((p): EntscheidBlock => ({ marke: null, text: bereinigeFliesstext(String(p.text ?? p.text_excerpt ?? '')) }))
      .filter((b) => b.text);
    const ervBloecke = normalisiereErwaegung(paras, rohErw);
    if (ervBloecke.length) abschnitte.push({ typ: 'erwaegung', bloecke: ervBloecke });

    // Dispositiv: nummeriert (standalone ODER inline), sonst als Fliesstext — nie weglassen (§8).
    if (typeof str.dispositiv === 'string' && str.dispositiv.trim()) {
      const disp = teileDispositiv(str.dispositiv);
      if (disp?.length) abschnitte.push({ typ: 'dispositiv', bloecke: disp });
      else abschnitte.push({ typ: 'dispositiv', bloecke: [{ marke: null, text: bereinigeFliesstext(str.dispositiv) }] });
    }
  }
  // Fallback: keine Gliederung → ganzer Volltext als ein Erwägungs-Block (ehrlich markiert in der UI).
  if (abschnitte.length === 0 && typeof det.full_text === 'string' && det.full_text.trim()) {
    abschnitte.push({ typ: 'erwaegung', bloecke: [{ marke: null, text: bereinigeFliesstext(det.full_text) }] });
  }
  if (abschnitte.length === 0) return null;

  // A2: Sprache aus dem BODY (Quelle des Mislabel-Fixes), Fallback OCL-Record.
  const sprache: EntscheidSprache = spracheAusBody(abschnitte) ?? ((det.language ?? 'de') as EntscheidSprache);

  // ── Regeste (lizenz-getrennt) ──
  const regesteRoh: string | null = det.regeste ?? str?.regeste ?? null;
  const regeste = regesteRoh && String(regesteRoh).trim()
    ? { text: normalisiereRegeste(String(regesteRoh)), quelle: 'opencaselaw' as const }
    : null;
  // Der Court 'bge' IST die amtliche Sammlung; bei anderen Courts trägt bge_reference
  // die Fundstelle. Maschinelle/kantonale Regesten sind NICHT amtlich (§8). Spike 26.6.:
  // bge-Records tragen KEIN bge_reference (Fundstelle steht in docket_number) → court prüfen.
  const regesteAmtlich = istBge || !!det.bge_reference;

  // ── zitierte Entscheide (OCL liefert JSON-STRING) ──
  let zitierteEntscheide: string[] = [];
  try {
    const parsed = typeof det.cited_decisions === 'string'
      ? JSON.parse(det.cited_decisions)
      : det.cited_decisions;
    if (Array.isArray(parsed)) zitierteEntscheide = parsed.map(String).filter(Boolean);
  } catch { /* tolerant: kaputtes cited_decisions ignorieren */ }

  // ── Sachgebiets-Signal aus den ROH-statutes ──────────────────────────────
  // NUR für die Disambiguierung der II. öffentlich-rechtlichen Abteilung (C2-1,
  // unten). Bewusst die schmale statutes-Menge und NICHT die neue, breitere
  // Fliesstext-Ableitung (W2·6-NKEY): die Klassierung soll sich am ausdrücklich
  // als einschlägig genannten Erlass orientieren, nicht an jeder beiläufigen
  // Nennung im Urteilstext.
  //
  // EHRLICH dazu (Korrektur 28.7.2026 — die frühere Fassung dieses Kommentars
  // behauptete, die Umstellung kippe kein bestehendes Sachgebiet; das stimmt so
  // nicht): unverändert blieb nur die QUELLE (statutes[]), die ABBILDUNG dieser
  // Quelle auf Register-keys ist neu breit. `statutesZuNormKeys` löst jetzt über
  // das ganze Register auf statt über die alte 26er-Hand-Whitelist. Für 2A/2C/2D
  // heisst das: ASYLG/BEWG/MWSTG/VSTG erzeugen NEU ein Signal (vorher unbekannt →
  // Fallback legal_area/Abteilung), und STG erzeugt NIE mehr eines — bewusst, es
  // steht in ABK_AUSSCHLUSS (föderal/kantonal mehrdeutig). Beides ist gewollt und
  // fachlich die bessere Klassierung, aber es IST eine Sachgebiets-Änderung an
  // den betroffenen Entscheiden und wird als solche deklariert (§6.3/§8).
  const signalKeys = new Set<string>(statutesZuNormKeys(det.statutes ?? []));
  if (opts.normKeyHint) signalKeys.add(opts.normKeyHint);

  const court = String(det.court ?? 'bger');
  const canton = String(det.canton ?? 'CH');
  // Aktenzeichen-Normalisierung (Abnahme P3): „5A 229/2017" → „5A_229/2017".
  // BGE: OCL ist inkonsistent — ältere docket tragen «BGE »-Präfix, neuere nicht
  // (Spike 26.6.). Für die Fundstelle einheitlich strippen → bgeReferenz «150 I 17».
  const docket = String(det.docket_number ?? det.decision_id)
    .replace(/^(\d[A-Z])\s+(?=\d)/, '$1_')
    .replace(/^(?:BGE|ATF|DTF)\s+/i, '');
  // Die Signal-Kette selbst steht in sachgebiet-klassierung.ts (§6.6-Auszug
  // 29.8.2026) — hier wird nur eingesammelt, was sie braucht.
  const sachgebiet: Rechtsgebiet = sachgebietFuerEntscheid({
    hint: opts.sachgebietHint ?? null,
    docket,
    normKeys: signalKeys,
    // Array-Guard: OCL-Felder können als JSON-String ankommen — ein for…of über
    // den String iteriert Zeichen und liefert still null (Bug-Check B3, 29.8.2026).
    zitierteNormen: Array.isArray(det.statutes) ? det.statutes : [],
    legalArea: det.legal_area,
    kanton: canton,
  });
  // U-24: Court-Codes, die mehrere Gerichte bündeln (ag_/sg_/gr_gerichte), tragen den amtlichen Namen
  // des entscheidenden Gerichts (Präfix bzw. Entscheiddatum); sonst der Anzeigename je Court-Code.
  const gerichtName = canton === 'CH' ? gerichtAnzeigename(court, canton, det.court_name as string | undefined)
    : (amtlicherGerichtName(court, docket, datumRoh) ?? gerichtAnzeigename(court, canton, det.court_name as string | undefined));
  // U-16: amtliche Schreibweise des Aktenzeichens (GR: zweistelliges Jahr). Die id bleibt aus der
  // OCL-Form gebildet (docketSafe unten) — stabile Adressen und Dateinamen.
  // U-25: verbundene Verfahren des Bundesstrafgerichts tragen im Urteilskopf alle Nummern («RR.2025.198-199»).
  const nummerAmtlich = court === 'bstger' ? verbundenesAktenzeichen(docket, det.full_text) : amtlichesAktenzeichen(court, docket);
  // Rubrum nur fürs Bundesgericht (full_text-Struktur zuverlässig); kantonal null —
  // lieber leer als falsch (Abnahme P1: kantonale Extraktion liefert sonst Erwägungstext).
  const rubrum = canton === 'CH' ? extrahiereRubrum(det.full_text) : null;
  // Zitierung inkl. Aktenzeichen-Norm „5A 229/2017" → „5A_229/2017" (Abnahme P3: Kopf/Tab/Zitat).
  const zitierung = (canton === 'CH'
    ? zitierungMitVerbundenemAz(String(det.citation_string_de ?? `BGer ${docket} vom ${fmtDatumDe(datumRoh)}`), docket, nummerAmtlich)
    : `${gerichtName} ${nummerAmtlich} vom ${fmtDatumDe(datumRoh)}`).replace(/\b(\d[A-Z])\s+(\d+\/\d{4})/g, '$1_$2');

  // Leitentscheid ⟺ amtliche Sammlung (BGE): Court 'bge' ODER BGE-Fundstelle.
  // KEIN '!!regeste'-Glied mehr — eine maschinelle/kantonale Regeste begründet keinen
  // amtlichen Leitstatus (§8; Befund 26.6.: 96 % der Alt-Etiketten waren so falsch).
  // Invariante (gate-geprüft): leitcharakter==='leitentscheid' ⟺ bgeReferenz≠null.
  const leit = istBge || !!det.bge_reference;
  // BGE-Slug mit Unterstrichen («150_I_17») für lesbare Keys/URLs; bger unverändert
  // (Leerzeichen entfernt, §6 byte-stabil für den bestehenden bger-Korpus).
  const docketSafe = (istBge ? docket.replace(/\s+/g, '_') : docket.replace(/\s+/g, '')).replace(/[^A-Za-z0-9_]/g, '_');
  // Bund unter bund/, kantonale Gerichte unter kanton/<KT>/ (eigener Pfad-Zweig).
  const idSafe = canton === 'CH'
    ? `bund/${court}/${docketSafe}`
    : `kanton/${canton}/${court}/${docketSafe}`;

  const snap: EntscheidSnapshot = {
    id: idSafe,
    gericht: court,
    gerichtName,
    gerichtstyp: gerichtstypFuerCourt(court),
    kanton: canton,
    abteilung: det.chamber ? String(det.chamber) : null,
    nummer: nummerAmtlich,
    bgeReferenz: istBge ? docket : (det.bge_reference ? String(det.bge_reference) : null),
    zitierung,
    datum: datumRoh,
    ...(datumPortal ? { datumPortal } : {}),
    sprache,
    leitcharakter: leit ? 'leitentscheid' : 'routine',
    sachgebiet,
    // Provenienz-treu (§7): das rohe OCL legal_area persistieren, damit die
    // Sachgebiet-Klassierung der mehrdeutigen II. öff.-rechtl. Abteilung (2A/2C/
    // 2D) offline aus dem Snapshot reproduzierbar ist (kein Live-Fetch im Re-Map).
    legalArea: det.legal_area ?? null,
    rubrum,
    regeste,
    regesteAmtlich,
    abschnitte,
    ...(gliederung ? { gliederung } : {}),
    // Nur aus dem ANGEZEIGTEN Dispositiv — nie Text, den kein Leser sieht (§8).
    dispositivOrders: abschnitte.filter((a) => a.typ === 'dispositiv').flatMap((a) => a.bloecke).filter((b) => b.marke).map((b) => b.text),
    // U-04: Phantom-Einträge «Art. N BGE» (Seitenvermerk im Normzitat) fallen heraus.
    zitierteNormen: Array.isArray(det.statutes) ? bereinigeZitierteNormen(det.statutes.map(String)) : [],
    // Wird direkt nach der Zusammensetzung gefüllt (braucht den fertigen Snapshot).
    normKeys: [],
    zitierteEntscheide,
    bestand: 'snapshot',
    kuratierung: 'maschinell',
    quelle: 'opencaselaw',
    quelleUrl: String(det.source_url || det.canonical_url || `https://www.bger.ch`),
    abgerufen,
    fassungsToken: String(det.content_hash ?? ''),
    sha: sha256EntscheidBloecke(abschnitte),
  };
  // ── Verzahnung: normKeys (W2·6-NKEY) ────────────────────────────────────────
  // Aus den Roh-statutes UND dem FLIESSTEXT des fertigen Snapshots (Regeste +
  // Abschnitte) — darum erst hier, nach der Zusammensetzung. Der Anlassfall
  // BGE 152 III 137 nennt das IPRG 68-mal im Text; die alte statutes-only-
  // Ableitung verlor es. `sha` deckt nur `abschnitte` und bleibt unberührt.
  snap.normKeys = normKeysVonSnapshot(snap, opts.normKeyHint);
  return snap;
}

/** Nie still (§8): jedes nicht aufgenommene Urteil steht mit Grund im Log und so im Wochenlauf-Bericht (GUARD_MUSTER). */
const quelltreueMeldungen = (opts: HoleOpts): Pick<HoleOpts, 'nichtQuelltreu' | 'seitenBelassen'> => ({
  nichtQuelltreu: (z) => {
    const was = opts.volltextZu ? `Volltext zu BGE ${opts.volltextZu} nicht übernommen, der Sammlungsauszug bleibt` : 'nicht aufgenommen';
    console.warn(`\n[quelltreue] ${was}: ${z.court} ${z.nummer} (${z.decisionId}) — ${z.grund}`);
    opts.nichtQuelltreu?.(z);
  },
  seitenBelassen: (z) => console.warn(`\n[quelltreue] Seitenköpfe stehen gelassen, ohne Gliederung: ${z.court} ${z.nummer} (${z.decisionId}) — ${z.grund}`),
});

/** Holt einen Entscheid über OCL keyed-Lookups (Netz) und mappt ihn. */
export async function holeEntscheidOCL(
  decisionId: string,
  abgerufen: string,
  opts: HoleOpts = {},
): Promise<EntscheidSnapshot | null> {
  const det = await jget<OclDecision>(`${API}/decisions/${decisionId}?fields=full`);
  if (!det || !det.decision_id) return null;
  const sprache = (det.language ?? 'de') as EntscheidSprache;
  const wantSprache = opts.sprache === undefined ? 'de' : opts.sprache;
  if (wantSprache && sprache !== wantSprache) return null;
  const meldungen = quelltreueMeldungen(opts);
  // Gilt nicht für BGE: Der Leitentscheid läuft über `holeBgeLeitentscheid`, sein Volltext ist kein eigener Eintrag
  // (fehlt ihm der Link, bleibt `azaUrteil.quelleUrl` leer).
  if (!opts.volltextZu && !zeigtAufEntscheid(det.source_url)) {
    meldungen.nichtQuelltreu?.({ decisionId: String(det.decision_id), court: String(det.court ?? ''), nummer: String(det.docket_number ?? ''), grund: KEIN_LINK });
    return null;
  }
  const seiten = await kopfSeitenMitRueckfallMeldung(det);
  if (kopfZurueckhalten(det, seiten, opts)) return null; // kantonal ohne eigenen Titel (nurMitAmtlichemKopf)
  // paragraph_excerpt_chars: OCL-Maximum ist 5000 (höher → HTTP 422 → kein Strukturtext).
  const str = await jget<OclStructure>(`${API}/structure/${decisionId}?paragraph_excerpt_chars=5000`);
  await fuelleGekappteErwaegungen(decisionId, str);
  // `?? {}`: fällt /structure aus, trägt der Volltext das Urteil allein (ungegliedert).
  return mappeEntscheidOCL(det, str ?? {}, abgerufen, { ...opts, amtlicheKopfSeiten: seiten, ...meldungen });
}

/** Enumeration via Atom-Feed (Frische): IDs aus dem <id>-Element (atomIds, ocl-abruf.ts). */
export async function atomFeedIds(court: string, timeoutMs = 60000): Promise<string[]> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(`${API}/atom/${court}.xml`, { signal: ac.signal, headers: { 'User-Agent': RECHTSPRECHUNG_UA } });
    clearTimeout(t);
    if (!res.ok) return [];
    return atomIds(await res.text(), court); // strukturiert aus <id>, IDs mit «-»/«.» (ocl-abruf.ts)
  } catch {
    clearTimeout(t);
    return [];
  }
}

/** Enumeration via schnelles compact-Listing (zuverlässiger als Atom, wenn warm). */
export async function listCompactIds(court: string, anzahl = 40, sprache = 'de'): Promise<string[]> {
  const spr = sprache ? `&language=${sprache}` : '';
  const url = `${API}/decisions?court=${court}${spr}&sort=date_desc&limit=${anzahl}&fields=compact`;
  type Liste = { results?: OclDecision[]; decisions?: OclDecision[] };
  const d = await jget<Liste | OclDecision[]>(url, 3, 60000);
  const arr: OclDecision[] = Array.isArray(d) ? d : (d?.results ?? d?.decisions ?? []);
  return arr.map((x) => String(x.decision_id ?? x.id ?? '')).filter(Boolean);
}

/** Kombinierte, resiliente Enumeration: compact-Listing zuerst, Atom als Fallback. */
export async function enumeriereNeueste(court: string, anzahl = 40): Promise<string[]> {
  const a = await listCompactIds(court, anzahl);
  if (a.length) return a;
  return atomFeedIds(court);
}

/**
 * Wie enumeriereNeueste, aber OHNE Sprachfilter (alle Sprachen, neueste zuerst).
 * Für die eidg. Gerichte BVGer/BStGer/BPatGer, die stark FR/IT publizieren — der
 * de-Default von enumeriereNeueste hätte sonst die wahren «neuesten» Urteile (oft
 * IT/FR) verworfen und nur die neuesten DEUTSCHEN geliefert (Batch-3-Befund).
 */
export async function enumeriereNeuesteAlle(court: string, anzahl = 40): Promise<string[]> {
  const a = await listCompactIds(court, anzahl, '');
  if (a.length) return a;
  return atomFeedIds(court);
}

/**
 * Zitiertes Aktenzeichen → OCL decision_id (Citation-Graph-Enumeration; nutzt nur
 * keyed-Lookups, unabhängig von den launischen Listing-Endpoints). BGE/ATF-Refs
 * (anderes ID-Schema) → null (P0). '5A.33/2004' & '4A_444/2022' → 'bger_4A_444_2022'.
 */
export function citedRefZuId(ref: string): string | null {
  const r = String(ref).trim();
  if (/^(BGE|ATF|DTF)\b/i.test(r)) return null;
  const m = /^(\d[A-Z])[._](\d+)\/(\d{4})$/.exec(r);
  if (!m) return null;
  return `bger_${m[1]}_${m[2]}_${m[3]}`;
}

// ─── Amtliche Leitentscheide (BGE, Court 'bge') ──────────────────────────────
//
// Schritt 1b + Schritt 2 (A2-Merge) in EINER angereicherten Funktion: BGE-Identität
// + amtliche Regeste + (wenn eindeutig auflösbar) das vollständige unterliegende
// bger-Urteil (echtes Datum, voller Body, präzises Sachgebiet). Spike 26.6.2026 belegt:
// 'bge'-Records tragen die Fundstelle in docket_number, das aza-Az. im Urteilskopf.

/** Enumeriert amtliche BGE (compact-Listing), deutsch, neueste zuerst, ab dateFrom. */
export async function enumeriereBge(dateFrom: string, anzahl = 300): Promise<string[]> {
  const url = `${API}/decisions?court=bge&language=de&date_from=${dateFrom}&sort=date_desc&limit=${anzahl}&fields=compact`;
  type Liste = { results?: OclDecision[]; decisions?: OclDecision[] };
  const d = await jget<Liste | OclDecision[]>(url, 3, 60000);
  const arr: OclDecision[] = Array.isArray(d) ? d : (d?.results ?? d?.decisions ?? []);
  return arr.map((x) => String(x.decision_id ?? x.id ?? '')).filter(Boolean);
}

/**
 * Enumeriert amtliche BGE eines/mehrerer BÄNDE VOLLSTÄNDIG (band-basiert, nicht
 * datums-basiert). Grund (Q1-Befund 12.7.2026): das OCL-`decision_date` ist bei
 * etlichen BGE ein Platzhalter/Fehlwert (Bandjahr-Quirk) — eine `date_from`-
 * Enumeration lässt darum ~8 % eines Bandes still fallen (Band 146–149:
 * date_from=2019 fand 497, band-basiert 541). Der BGE-BAND (aus `citation_string_de`
 * «BGE 146 III 225») ist die kanonische, deterministische Bandzugehörigkeit (§2).
 * Darum: die GANZE bge-Sammlung compact durchpaginieren (date_desc) und nach Band
 * filtern. Vollständigkeit ist gegen die amtliche Bandliste (bger.ch) gegenzuprüfen.
 * Rückgabe: eindeutige decision_ids der Zielbände, neueste zuerst.
 */
export async function enumeriereBgeBaender(baender: number[], seite = 500, maxSeiten = 200): Promise<string[]> {
  const ziel = new Set(baender);
  // Fundstelle aus citation_string_de («BGE 146 III 225») bzw. docket_number
  // («BGE 146 III 225» / «146 III 225») — kanonische Bandzugehörigkeit (§2).
  const citAus = (x: OclDecision): string | null => {
    const s = String(x.citation_string_de ?? x.docket_number ?? '');
    const m = /(\d{1,3})\s+([IVX]+[ab]?)\s+(\d+)\b/.exec(s);
    return m ? `${m[1]} ${m[2]} ${m[3]}` : null;
  };
  type Liste = { results?: OclDecision[]; total?: number; has_more?: boolean; next_offset?: number };
  // OCL führt BGE in ZWEI Record-Familien: `bge_BGE_146_V_185` (trägt docket_number_2 =
  // eigenes aza-Az. + meist echtes Datum) und `bge_146 V 185` (Alt-Import, z.T. Fehl-
  // daten, kein docket_number_2). Je Fundstelle die bge_BGE-Form BEVORZUGEN (Befund
  // Gegenprüfung 12.7.2026: 2 aza-Fehlzuordnungen + 31 Streudaten kamen aus der
  // Alt-Familie/Kopf-Regex). Sprachen de+fr+it einzeln paginieren — ein language-
  // Filter=de liess 247 fr/it-BGE der Bände 146–149 STILL fehlen (Befund 3).
  const proCit = new Map<string, { bgeu: string | null; space: string | null }>();
  for (const lang of ['de', 'fr', 'it']) {
    let offset = 0;
    for (let seiten = 0; seiten < maxSeiten; seiten++) {
      const url = `${API}/decisions?court=bge&language=${lang}&date_from=1800-01-01&sort=date_desc&limit=${seite}&offset=${offset}&fields=compact`;
      const d = await jget<Liste | OclDecision[]>(url, 5, 120000);
      const arr: OclDecision[] = Array.isArray(d) ? d : (d?.results ?? []);
      if (!arr.length) break;
      for (const x of arr) {
        const cit = citAus(x);
        const id = String(x.decision_id ?? x.id ?? '');
        if (!id || !cit || !ziel.has(Number(cit.split(' ')[0]))) continue;
        const e = proCit.get(cit) ?? { bgeu: null, space: null };
        if (id.startsWith('bge_BGE_')) e.bgeu = e.bgeu ?? id; else e.space = e.space ?? id;
        proCit.set(cit, e);
      }
      const hasMore = Array.isArray(d) ? arr.length === seite : !!d?.has_more;
      if (!hasMore) break;
      offset = (Array.isArray(d) ? undefined : d?.next_offset) ?? (offset + arr.length);
    }
  }
  // Deterministische Ordnung (§2): Fundstelle sortiert (Band, röm. Abteilung, Seite).
  const roem: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5 };
  const key = (c: string) => { const [b, r, s] = c.split(' '); return [Number(b), roem[r] ?? 9, Number(s)] as const; };
  const cits = [...proCit.keys()].sort((a, b) => { const x = key(a), y = key(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; });
  return cits.map((c) => proCit.get(c)!.bgeu ?? proCit.get(c)!.space!).filter(Boolean);
}

/**
 * aza-Aktenzeichen des EIGENEN Falls aus dem BGE-Urteilskopf (R8-sicher, §8).
 * Im Kopf steht das Az. unmittelbar vor «vom <Datum>» (Eigenfall-Signatur), NICHT
 * als zitiertes Präjudiz (die stehen erst in den Erwägungen). Quarantäne: nur im
 * Kopf-Bereich (vor «Regeste») gesucht. null ⇒ kein eindeutiges Az. → Auszug-Fallback.
 */
export function azaAusBgeKopf(fullText: string | undefined): string | null {
  if (!fullText) return null;
  // Suchfenster: bis zum Beginn der Erwägungen (dort leben zitierte Präjudizien),
  // höchstens die ersten 8000 Zeichen. Das eigene aza-Az. steht im Urteilskopf/
  // Sachverhalt DAVOR — als erstes «<aza> (und andere)? vom <Datum>» (Eigenfall-
  // Signatur). Deckt beide OCL-Kopfformate ab (2026: Az. vor Regeste; 2024: nach Regeste).
  const erw = fullText.search(/\b(?:Erwägung|Erwägungen|Considérant|Considerando|Diritto|Ragioni)\b/);
  const fenster = fullText.slice(0, erw > 400 ? Math.min(erw, 8000) : 8000);
  // Monat als \S+ (nicht \w+): \w matcht ohne Unicode-Flag das «ä» in «März» NICHT —
  // sonst fiele jeder im März entschiedene Eigenfall durch und die Regex griffe das
  // nächste (zitierte) Az. (Bug-Check 26.6.2026, kritisch). \S+ deckt jeden Monatsnamen.
  // Mehrsprachig (fr/it-BGE tragen «… du/del <Datum>» statt «vom») + verbundene
  // Verfahren «A / B [/ C] vom …»: die /-Kette wird mitgelesen, GRUPPE 1 bleibt das
  // ERSTE Az. (das verbundene Leiturteil; das zweite ist als Einzelurteil oft nicht
  // abrufbar). Tag-Punkt optional (fr/it «du 14 août», kein Punkt). Anker bleibt die
  // Eigenfall-Datums-Signatur im Kopf-Fenster (R8/§8) — kein zitiertes Präjudiz.
  const m = /(\d[A-Z][_ ]\d+\/\d{4})(?:\s*\/\s*\d[A-Z][_ ]\d+\/\d{4})*(?:\s+(?:und\s+andere|et\s+autres?|e\s+altri|und\s+[^\n]{0,40}))?\s+(?:vom|du|del|dell['’])\s+\d{1,2}\.?\s*\S+\s+\d{4}/.exec(fenster);
  if (m) return m[1].replace(/\s+/, '_');
  // Fallback (W2·6-B B1, additiv — greift NUR wenn die «… vom <Datum>»-Signatur
  // fehlt, ändert daher die bereits aufgelösten BGE nicht): ein zweites OCL-
  // Kopfformat listet das eigene aza-Az. in KLAMMERN direkt hinter der eigenen
  // BGE-Fundstelle: «Bundesgericht (BGE) Band I 05.06.2024 BGE 150 I 183
  // (2C_512/2023)». Das ist strukturell das Eigenfall-Az. (nicht ein zitiertes
  // Präjudiz — diese stehen erst in den Erwägungen). Anker: unmittelbar nach
  // «BGE <Band> <röm> <Nr>» im Kopffenster. Nur die ERSTE solche Klammer.
  const k = /\bBGE\s+\d+\s+[IVXLC]+[a-z]?\s+\d+\s*\(\s*(\d[A-Z][_ ]\d+\/\d{4})\s*\)/.exec(fenster);
  return k ? k[1].replace(/\s+/, '_') : null;
}

// `bgeRoemischSachgebiet` steht seit dem §6.6-Auszug vom 29.8.2026 in
// sachgebiet-klassierung.ts; hier nur weitergereicht, damit bestehende
// Importe aus diesem Modul gültig bleiben (§6).
export { bgeRoemischSachgebiet };

/**
 * Holt einen amtlichen Leitentscheid (BGE) und reichert ihn mit dem vollständigen
 * unterliegenden bger-Urteil an (A2-Merge). Ohne eindeutig/plausibel auflösbares
 * aza-Az.: ehrlicher Sammlungs-Auszug (azaUrteil=null), nie ein vermuteter Body (§8).
 */
export async function holeBgeLeitentscheid(
  bgeId: string,
  abgerufen: string,
  kopf: { azaAz?: string | null; datumFallback?: string | null; clirAuszug?: EntscheidAbschnitt[] | null } = {},
): Promise<EntscheidSnapshot | null> {
  // OCL liefert decision_id inkonsistent (`bge_BGE_150_III_223`, `bge_152 III 51`) UND die
  // Keyed-Lookup matcht kurze Seiten-Ids PRÄFIXUNSCHARF: `/decisions/151_V_1` → 151_V_194.
  // Die präfix-volle bzw. mit-Spaces-Form löst eindeutig auf. Darum mehrere Id-Formen probieren
  // und nur die EXAKT passende Entscheidung nehmen (idNorm-Kern: `bge`-Token + Separatoren
  // strippen) — so bleibt eine Fehlzuordnung (151_V_1 → 151_V_194) ausgeschlossen (§8).
  const idNorm = (s: string) => s.toLowerCase().replace(/bge/g, '').replace(/[_\s.-]/g, '');
  let det: OclDecision | null = null;
  // Sprache NICHT auf 'de' filtern (Befund Gegenprüfung 12.7.2026): die amtliche
  // Sammlung publiziert jeden BGE in seiner Verfahrenssprache — ein de-Filter liess
  // 247 fr/it-BGE der Bände 146–149 still fehlen. Sprach-Label kommt aus dem Body.
  for (const kand of [bgeId, bgeId.replace(/_/g, ' '), `bge_BGE_${bgeId}`]) {
    const d = await jget<OclDecision>(`${API}/decisions/${encodeURIComponent(kand)}?fields=full`);
    if (d?.decision_id && d.court === 'bge'
        && idNorm(String(d.decision_id)) === idNorm(bgeId)) { det = d; break; }
  }
  if (!det) return null;
  // Strukturtext + Erwägungs-Nachladen über die KANONISCHE decision_id (kurze Form wäre wieder
  // präfixunscharf). W2·6-BGE: gekappte Sammlungs-Auszug-Erwägungen voll nachladen.
  const kanonId = String(det.decision_id);
  const str = await jget<OclStructure>(`${API}/structure/${encodeURIComponent(kanonId)}?paragraph_excerpt_chars=5000`);
  await fuelleGekappteErwaegungen(kanonId, str);

  // Eigenes aza-Az. — Prioritätskette (Befund Gegenprüfung 12.7.2026: die Kopf-Regex
  // griff bei 2 BGE ein in den Erwägungen ZITIERTES Az.; OCLs `docket_number_2` ist
  // ebenfalls vereinzelt falsch, z.B. 146 II 304 → 1C_345/2014 statt 1C_22/2019):
  //   1. AMTLICHER clir-Urteilskopf (kopf.azaAz, vom Aufrufer aus bger.ch extrahiert),
  //   2. strukturelles OCL-Feld `docket_number_2` (bge_BGE-Record-Familie),
  //   3. Kopf-Regex über den OCL-full_text (Alt-Fallback).
  const dn2 = String(det.docket_number_2 ?? '').trim();
  const azaAz = kopf.azaAz
    ?? (/^\d[A-Z][._ ]\d+\/\d{4}$/.test(dn2) ? dn2.replace(/^(\d[A-Z])[._ ]/, '$1_') : null)
    ?? azaAusBgeKopf(det.full_text);
  const azaKey = azaAz ? citedRefZuId(azaAz) : null;
  // Referenzjahr für die aza-Plausibilität = der BGE-BAND (ein Band je Jahrgang
  // seit 1875 ⇒ Jahr = Band + 1874), NICHT das OCL-`decision_date`: dieses ist bei
  // etlichen BGE ein Platzhalter/Fehlwert (z.B. «1999»/«2006» für Band 151/2025 —
  // W2·6-B B1-Befund) und liess plausible Volltexte fälschlich durchfallen. Der Band
  // ist die kanonische, deterministische Jahresquelle (§2). Fallback: decision_date.
  // Band-Parse: die bge_BGE-Familie trägt docket_number MIT «BGE »-Präfix → strippen,
  // sonst NaN und der Fallback wäre wieder das (fehleranfällige) decision_date.
  const band = parseInt(String(det.docket_number ?? det.bge_reference ?? '').replace(/^(?:BGE|ATF|DTF)\s+/i, '').trim(), 10);
  const bandJahr = (Number.isFinite(band) && band > 0 ? band + 1874 : null)
    ?? (Number(String(det.decision_date ?? '').slice(0, 4)) || null);

  // aza-Volltext nur bei plausibler Confidence übernehmen (Jahr-Fenster, §8/R8).
  let azaSnap: EntscheidSnapshot | null = null;
  if (azaKey) {
    // sprache:null — das unterliegende bger-Urteil eines fr/it-BGE ist im Original
    // (fr/it) abgelegt; der 'de'-Filter verwarf es bisher und der Leitentscheid blieb
    // Auszug-only. Der amtliche Sammlungstext (auszugAbschnitte) bleibt deutsch.
    const cand = await holeEntscheidOCL(azaKey, abgerufen, { sprache: null, volltextZu: String(det.docket_number ?? '').replace(/^(?:BGE|ATF|DTF)\s+/i, '') });
    if (cand) {
      const azaJahr = Number(String(cand.datum).slice(0, 4)) || null;
      // Fenster [Band-Jahr − 5 … Band-Jahr]: das unterliegende Urteil datiert nie
      // NACH dem Bandjahr und praktisch nie mehr als ~5 Jahre davor (Publikations-
      // verzug). Grenze auf −5 gelockert (war −3), da das Referenzjahr jetzt das
      // korrekte Bandjahr ist statt des z.T. fehlerhaften decision_date (B1).
      const plausibel = !bandJahr || !azaJahr || (azaJahr <= bandJahr && azaJahr >= bandJahr - 5);
      if (plausibel) azaSnap = cand;
    }
  }

  // Sachgebiet des Leitentscheids: Band-Vorrang und Band-II-Veto stehen in
  // sachgebiet-klassierung.ts (F1/F3 der Gegenprüfung vom 29.8.2026).
  const roemHint = bgeRoemischSachgebiet(String(det.docket_number ?? ''));
  const bgeHint = bgeSachgebietHint({
    fundstelle: String(det.docket_number ?? det.bge_reference ?? ''),
    azaAz,
    azaSachgebiet: azaSnap?.sachgebiet ?? null,
    // Normen BEIDER Seiten: Sammlungs-Auszug + unterliegendes Urteil.
    normKeys: new Set<string>([
      ...statutesZuNormKeys(Array.isArray(det.statutes) ? det.statutes : []),
      ...(azaSnap?.normKeys ?? []),
    ]),
    zitierteNormen: [
      ...(Array.isArray(det.statutes) ? bereinigeZitierteNormen(det.statutes.map(String)) : []),
      ...(azaSnap?.zitierteNormen ?? []),
    ],
    legalArea: det.legal_area,
  });
  const basis = ersetzeKonflatiertenAuszug(mappeEntscheidOCL(det, str ?? {}, abgerufen, { sachgebietHint: bgeHint ?? roemHint ?? undefined, ...quelltreueMeldungen({}) }), kopf.clirAuszug, spracheAusBody); // Konflations-Rückfall (clir-auszug.ts)
  if (!basis) return null;
  basis.gerichtName = 'Bundesgericht';

  // Inversions-Schutz (§8): das volle Urteil muss mindestens annähernd so umfangreich
  // sein wie der publizierte Sammlungs-Auszug (der Auszug ist eine Teilmenge). Ist der
  // aza-Body deutlich KÜRZER, wurde eine prozessuale Nebenentscheidung erwischt → kein
  // Volltext (auszug-only), nie ein falscher Body unter dem Leitentscheid.
  const bodyLen = (a: EntscheidAbschnitt[]) => a.reduce((n, ab) => n + ab.bloecke.reduce((m, b) => m + b.text.length, 0), 0);
  if (azaSnap && bodyLen(azaSnap.abschnitte) < bodyLen(basis.abschnitte) * 0.85) azaSnap = null;

  if (azaSnap) {
    // A2-Merge mit Umschalter: `abschnitte` = VOLLES unterliegendes Urteil (Default),
    // `auszugAbschnitte` = amtlicher BGE-Sammlungstext (der publizierte «Auszug»).
    // Die UI bietet beide als Tabs. basis.abschnitte ist der Sammlungstext aus dem
    // BGE-Record (vor dem Merge), azaSnap.abschnitte das volle Urteil.
    const merged: EntscheidSnapshot = {
      ...basis,
      datum: azaSnap.datum,
      // A2: `abschnitte` ist jetzt das (oft fr/it) aza-Urteil → Sprache folgt dem
      // BODY, nicht dem 'bge'-Record (der trägt language='de'). Behebt den
      // Mislabel der fr-Leitentscheide (152_I_105 u.a.); der dt. Sammlungs-Auszug
      // bleibt in `auszugAbschnitte`.
      sprache: spracheAusBody(azaSnap.abschnitte) ?? azaSnap.sprache,
      abschnitte: azaSnap.abschnitte,
      gliederung: azaSnap.gliederung,
      auszugAbschnitte: basis.abschnitte,
      gliederungAuszug: basis.gliederung,
      rubrum: azaSnap.rubrum ?? basis.rubrum,
      dispositivOrders: azaSnap.dispositivOrders,
      zitierteEntscheide: azaSnap.zitierteEntscheide.length ? azaSnap.zitierteEntscheide : basis.zitierteEntscheide,
      // Roh-statutes BEIDER Seiten persistieren (Befund 28.7.2026): bisher wurden
      // die `normKeys` als Vereinigung basis∪aza gespeichert, die zugrunde liegenden
      // `zitierteNormen` aber NUR aus `basis` — die aza-statutes waren im Snapshot
      // nirgends mehr abgebildet. Folge: aus dem committeten Snapshot allein liess
      // sich der eigene normKey-Stand nicht mehr rekonstruieren (bge_152_I_61 trägt
      // 'ZPO', ohne dass 'ZPO'/'CPC' in zitierteNormen ODER Fliesstext vorkommt) —
      // eine zweite, nicht belegbare Wahrheit (§5/§8). Reihenfolge: basis-Einträge
      // zuerst in Originalfolge, dann die NEUEN aza-Einträge in Originalfolge; kein
      // Re-Sort, damit bestehende Snapshots nicht unnötig umgeschrieben werden (§6).
      zitierteNormen: [...new Set([...basis.zitierteNormen, ...azaSnap.zitierteNormen])],
      // Wird unten über den FERTIGEN Merge berechnet (eine Ableitung, §5).
      normKeys: [],
      // quelleUrl = bger.ch-Live-URL des unterliegenden Urteils = massgebliche Fassung
      // der Voll-Ansicht (Detail) und Quelle-Link der getrennten Übersichts-Karte (§5/§8).
      // Zeigt sie nicht auf das Urteil, fehlt sie — die Voll-Ansicht sagt das dann (EntscheidLeser `massgeblichFehlt`).
      azaUrteil: { aktenzeichen: azaAz!, key: azaKey!, ...(zeigtAufEntscheid(azaSnap.quelleUrl) ? { quelleUrl: azaSnap.quelleUrl } : {}) },
      sha: azaSnap.sha,
    };
    // EINE normKeys-Ableitung für Nachzug und Remap (§5, QS-KORPUS 25.9.2026):
    // bisher die Vereinigung basis∪aza, je Seite mit EIGENEM Datum und eigener
    // Sprache berechnet — der Remap rechnet dagegen über den fertigen Merge
    // (Entscheiddatum des Urteils, Body-Sprache, dreisprachige Regeste). Beide
    // Pfade liefern jetzt dasselbe; Text geht nicht verloren, denn der Merge
    // trägt beide Seiten (abschnitte + auszugAbschnitte + zitierteNormen beider).
    merged.normKeys = normKeysVonSnapshot(merged);
    return merged;
  }
  // Auszug-only (§8): OHNE aufgelöstes Urteil ist das OCL-`decision_date` KEINE
  // verlässliche Datumsquelle (Streudaten aus dem Fliesstext, z.B. «1959-05-24» für
  // BGE 147 IV 433 — Befund Gegenprüfung 12.7.2026: 31/31 Auszug-Daten falsch).
  // Datum: (1) echtes Urteilsdatum aus dem AMTLICHEN clir-Urteilskopf («… vom
  // 6. April 2020», kopf.datumFallback), sonst (2) deklarierter Bandjahr-Platzhalter
  // `<band+1874>-01-01` (UI: «BGE-Jahrgang», Konvention wie aufAuszugZurueck).
  const auszugDatum = kopf.datumFallback ?? (bandJahr ? `${bandJahr}-01-01` : basis.datum);
  return { ...basis, datum: auszugDatum, azaUrteil: null };
}
