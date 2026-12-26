// ─── Quelltreue: OCL-Gliederung gegen den Volltext derselben Quelle (rein, §2) ─
//
// OpenCaseLaw macht unter /structure aus Zahlen am Zeilenanfang (zitierte Anträge,
// Diagnoselisten, Daten, Seitenzahlen, «8.1 %») Erwägungen, sortiert sie nach Nummer
// und verliert dabei teils Text (Analyse 26.12.2026). `full_text` derselben Quelle ist
// vollständig und in Lesereihenfolge. Darum: Sachverhalt und Dispositiv immer aus dem
// Volltext; die «E. n»-Gliederung nur, wenn sie den Erwägungsteil Zeichen für Zeichen
// wiedergibt, sonst der Volltext OHNE Marken (lieber ungegliedert und richtig, §1).
// Bewusst KEINE eigene Nummern-Erkennung: zitierte Anträge sehen aus wie Erwägungen.
//
// Läuft bei jedem Abruf (Wochen- und Handlauf), weil der Volltext nicht gespeichert wird.

import type { EntscheidAbschnitt, EntscheidBlock, Gliederungsstand } from '../../src/lib/rechtsprechung/typen';
import { bereinigeFliesstext } from '../../src/lib/rechtsprechung/register';
import type { OclParagraph } from './adapter-typen';
import { normalisiereErwaegung } from './erwaegung-normalisieren';
import { teileSachverhalt } from '../../src/lib/rechtsprechung/sachverhalt';

// ── Quelltext aufbereiten ────────────────────────────────────────────────────
const LINK = /\[([^\]]+)\]\((?:https?:|\/)[^)]*\)|\s*<https?:\/\/[^>]*>/g;
/**
 * Seitenköpfe/-füsse (Paginierung, kein Urteilstext), je ganze Zeile: BE «Urteil des
 * Verwaltungsgerichts … vom …, IV 200 2026 94», «- 2 -», «Seite 3», GR «5 / 11», eidg. Gerichte
 * «E-165/2026», «RR.2026.114 / 4», «O2022_007».
 */
const SEITE = /^[ \t]*(?:Urteil des Verwaltungsgerichts des Kantons Bern vom [^\n]{0,60}\d{4}[^\n]*|-[ \t]?\d{1,3}[ \t]?-|\d{1,3}[ \t]?\/[ \t]?\d{1,3}|(?:Seite|Page|Pagina)[ \t]\d{1,3}|[A-F]-\d+\/\d{4}|[A-Z]{2}[ .]\d{4}[./]\d+(?:[ \t]*\n+[ \t]*\d{1,3})?|[OS]\d{4}_\d{3})[ \t]*$/gm;

/** Volltext bzw. OCL-Absatz ohne Links und Seitenköpfe; über den Seitenumbruch läuft der Satz weiter. */
export function quelltext(roh: string | undefined): string {
  return String(roh ?? '').replace(/\r\n?/g, '\n').replace(/\f/g, '\n').replace(LINK, '$1')
    .replace(SEITE, '\f')
    .replace(/([^\s\f]?)[\s\f]*\f[\s\f]*/g, (_m, vor: string) => (vor && !/[.:;!?]/.test(vor) ? `${vor}\n` : `${vor}\n\n`));
}

/** Vergleichsform: nur Buchstaben und Ziffern, ohne die Kolumnentitel der Sammlung («BGE 149 III 12 S. 15»). */
const kern = (s: string): string => s.replace(/\bBGE\s+\d+\s+[IVX]+\s+\d+\s+S\.\s*\d+/g, ' ')
  .normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// ── Teile des Urteils im Quelltext ───────────────────────────────────────────
const zeile = (muster: string[]) => new RegExp(`(?:^|\\n)[ \\t]*(?:${muster.join('|')})[ \\t]*(?=\\n|$)`, 'i');
const TITEL_SACHVERHALT = zeile([
  String.raw`(?:Sachverhalt|Prozessgeschichte|Faits|En fait|Fatti|In fatto)\s?:?`,
  String.raw`(?:[^\n]{3,60}, )?vu(?: que)?\s?[:,]?`,
  String.raw`Nach Einsicht(?: in)?\s?[:,]?`,
  String.raw`[^\n]{3,60} (?:stellt|hält) fest(?:, dass)?\s?[:,]?`,
  String.raw`[^\n]{3,60} entnimmt den\s+Akten\s?:?`,
]);
const TITEL_ERWAEGUNG = zeile([
  String.raw`(?:Sachverhalt und |Aus den )?Erw[aä]gungen\s?:?`,
  String.raw`(?:[^\n]{0,80}\s)?in Erwägung(?:, dass)?\s?[:,]?`,
  String.raw`(?:[^\n]{3,80}\s)?erwägt(?:, dass)?\s?[:,]?`,
  String.raw`(?:et |[^\n]{3,60}\s)?consid(?:érants?|ère)(?: que| en droit| en fait et en droit)?\s?[:,]?`,
  String.raw`(?:In |En )?(?:diritto|droit)\s?:?`,
  String.raw`Considerand[oi](?: in diritto)?\s?:?`,
  String.raw`[^\n]{3,60}\sconsiders\s?:?`,
]);
/** Zweite Überschrift der BGE-Sammlung unter «Erwägungen» (dazwischen ihr Kolumnentitel). */
const AUS_DEN_ERWAEGUNGEN = /^\s*(?:BGE \d+ [IVX]+ \d+ S\. \d+\s*)?(?:Aus den Erwägungen|Extrait des considérants|Dai considerandi|Estratto dei considerandi)\s?:?[ \t]*(?=\n)/i;
/**
 * Spruchformeln DE/FR/IT/EN als eigene Zeile mit Doppelpunkt: «Demnach erkennt das Bundesgericht:»,
 * «Demnach entscheidet der Einzelrichter:», «Es wird beschlossen und erkannt:», «wird erkannt:»,
 * «Das Bundespatentgericht beschliesst:», «verfügt die Einzelrichterin:», «Par ces motifs, la Cour des
 * plaintes prononce:», «Le président décide :», «Per questi motivi, il Tribunale federale pronuncia:».
 */
const VERB = 'erkennt|entscheidet|beschliesst|verfügt|prononce|décide|ordonne|arrête|reconnaît|pronuncia|decide|decreta|decides|orders';
const SPRUCH = new RegExp([
  String.raw`(?:^|\n)[ \t]*(?:`,
  String.raw`(?:Demnach|Demgemäss|Aus diesen Gründen|Par ces motifs|Per questi motivi)[^\n:]{0,90}(?:\n[^\n:]{1,60})?`,
  String.raw`|(?:Es )?wird (?:sodann |demnach )?(?:erkannt|beschlossen|verfügt|entschieden)(?: und (?:erkannt|beschlossen|verfügt))?`,
  String.raw`|(?:Der|Die|Das|Le|La|Il|The|L['’])[^\n:]{2,90}\s(?:${VERB})(?: und (?:${VERB}))?`,
  String.raw`|(?:erkennt|verfügt|beschliesst|entscheidet) (?:der|die|das) [^\n:]{3,50}`,
  String.raw`)\s?:[ \t]*(?=\n|$)`,
  // SG: Überschrift «Entscheid» (mit Verfahrenszeile) unmittelbar vor Ziff. 1.
  String.raw`|(?:^|\n)[ \t]*Entscheid[ \t]*(?:\n[ \t]*im [^\n]{3,80})?(?=\n\s*1\.)`,
].join(''), 'gi');
/** Vermerk «ohne schriftliche Begründung» bzw. Dispositiv, das eine Begründung erst auf Verlangen vorsieht. */
const OHNE_BEGRUENDUNG = /ohne\s+schriftliche\s+Begründung|Auf\s+eine\s+schriftliche\s+Begründung[\s\S]{0,80}verzichtet|(?:eine|keine)\s+Begründung\s+verlangt/i;

interface Teile {
  sachverhalt: string; erwaegungen: string; dispositiv: string; ohneBegruendung: boolean;
  /** Spruchformel samt Dispositiv, in Vergleichsform. */
  abSpruch: string;
}

/** Steht zwischen zwei Spruchformeln nur eine Dispositiv-Ziffernfolge ab 1? (Beschluss und Urteil in einem.) */
const nurZiffern = (s: string): boolean => /^\s*1\.\s/.test(s) && !/\n[ \t]*\d{1,2}\.\d/.test(s);

export function teileQuelle(q: string): Teile {
  const e = TITEL_ERWAEGUNG.exec(q);
  const eVon = e?.index ?? 0;
  let eBis = e ? e.index + e[0].length : 0;
  eBis += AUS_DEN_ERWAEGUNGEN.exec(q.slice(eBis))?.[0].length ?? 0;
  const spruch = [...q.matchAll(SPRUCH)].filter((m) => m.index >= eBis).map((m) => ({ von: m.index, bis: m.index + m[0].length }));
  // Massgeblich ist die LETZTE Formel (frühere stehen im Zitat der Vorinstanz), samt unmittelbar
  // vorangehendem Beschluss desselben Gerichts («Es wird beschlossen: 1.–3. … Es wird erkannt: 1.–9.»).
  let k = spruch.length - 1;
  while (k > 0 && nurZiffern(q.slice(spruch[k - 1].bis, spruch[k].von))) k--;
  const d = spruch[k];
  const s = e ? TITEL_SACHVERHALT.exec(q.slice(0, eVon)) : null;
  return {
    sachverhalt: s ? q.slice(s.index + s[0].length, eVon).trim() : '',
    erwaegungen: e ? q.slice(eBis, d?.von).trim() : '',
    dispositiv: d ? q.slice(d.bis).trim() : '',
    abSpruch: d ? kern(q.slice(d.von)) : '',
    ohneBegruendung: !e && !!d && OHNE_BEGRUENDUNG.test(q),
  };
}

// ── Prüfung ──────────────────────────────────────────────────────────────────
/** So viele Buchstaben/Ziffern müssen wieder übereinstimmen, damit nach einer Abweichung weitergelesen wird. */
const STUECK = 24;

/**
 * Liest die Erwägungs-Blöcke und den Erwägungsteil der Quelle Zeichen für Zeichen nebeneinander.
 * Leer = quelltreu. Damit fallen auf: Umstellung, Lücke, verlorener Anfang, Doppelung, fremder Text,
 * Dispositiv in einer Erwägung. Einzige zulässige Abweichung: Vor einer Marke fehlt die nackte Nummer
 * einer übergeordneten Überschrift («2.» vor «2.1») — die Marke selbst sagt sie.
 */
export function pruefeErwaegungen(bloecke: readonly EntscheidBlock[], erwaegungen: string): string[] {
  const quelle = kern(erwaegungen);
  let text = '';
  const anfang = new Set<number>();
  for (const b of bloecke) {
    const marke = kern((b.marke ?? '').replace(/^E\./, ''));
    for (let k = 0; k <= marke.length && marke; k++) anfang.add(text.length + k);
    text += marke + kern(b.text);
  }
  const befunde: string[] = [];
  const zeige = (s: string) => `${s.length} Zeichen «${s.slice(0, 40)}»`;
  let i = 0, q = 0;
  while (i < text.length || q < quelle.length) {
    if (i < text.length && text[i] === quelle[q]) { i++; q++; continue; }
    let j = i, at = -1;
    while (j + STUECK <= text.length && (at = quelle.indexOf(text.slice(j, j + STUECK), q)) < 0) j++;
    if (at < 0) { j = text.length; at = quelle.length; }
    if (j > i) befunde.push(`nicht an dieser Stelle der Quelle: ${zeige(text.slice(i, j))}`);
    const fehlt = quelle.slice(q, at);
    if (fehlt && !(anfang.has(i) && /^\d{1,5}$/.test(fehlt))) befunde.push(`Quelltext fehlt: ${zeige(fehlt)}`);
    i = j; q = at;
  }
  return befunde;
}

/**
 * Zählung der Marken: aufsteigend, ab 1, ohne übersprungene Hauptziffer. Fängt das Zitat, das zufällig
 * in der Reihenfolge steht (GR ZR1 26 142: «…, 4. Aufl. 2024» ⇒ «E. 4» nach E. 1.3). Sammlungsauszüge
 * (BGE) drucken nur einzelne Erwägungen — dort nur aufsteigend.
 */
function pruefeZaehlung(bloecke: readonly EntscheidBlock[], sammlung: boolean): string[] {
  let vor: number[] = [0];
  for (const b of bloecke) {
    const n = (b.marke?.match(/\d+/g) ?? []).map(Number);
    if (!n.length) continue;
    const i = n.findIndex((x, k) => x !== vor[k]);
    const steigt = i >= 0 ? n[i] > (vor[i] ?? -1) : /[a-z]$/.test(b.marke ?? '');
    if (!steigt || (!sammlung && n[0] > vor[0] + 1)) return [`Zählung springt: ${b.marke} nach ${vor.join('.')}`];
    vor = n;
  }
  return [];
}

// ── Aufbau ───────────────────────────────────────────────────────────────────
/** Absatz endet, wo die Zeile mit Satz-/Aufzählungszeichen schliesst (nicht mit «Abs.», «E.» vor der Zahl) … */
const ZEILE_ZU = /(?<!(?:^|[\s(])(?:Art|Abs|Ziff|Nr|act|Urk|Fr|lit|let|al|ch|consid|cons|cpv|E|N|S|p))[.:;,!?)»"”]$/;
/** … und die nächste mit Ziffer, Strich oder «dass/que» neu ansetzt. Reiner Umbruch, kein Wort ändert sich. */
const ZEILE_NEU = /^(?:\d{1,2}(?:\.\d{1,2})*\.?[a-z]?(?:\s+[^\d\s%].*)?|[a-z]\)(?:\s.*)?|[-–−•\uF02D](?:\s.*)?|(?:dass|que|qu['’]).*)$/;

/** Fliesstext in Absätze: Leerzeilen der Quelle, sonst Zeilen, die erkennbar neu ansetzen (PDF-Zeilenumbrüche heilen). */
function absaetze(s: string): string[] {
  const zeilen = s.split('\n').map((z) => z.trim());
  let out = '';
  zeilen.forEach((z, i) => {
    const vor = zeilen[i - 1] ?? '';
    out += (i ? (ZEILE_ZU.test(vor) && ZEILE_NEU.test(z) ? '\n\n' : '\n') : '') + z;
  });
  return bereinigeFliesstext(out).split('\n\n').filter(Boolean);
}
const ohneMarken = (s: string): EntscheidBlock[] => absaetze(s).map((text) => ({ marke: null, text }));

/** Ab hier folgen Unterschriften und Rechtsmittelbelehrung — sie gehören nicht zur letzten Dispositiv-Ziffer. */
const SCHLUSS = /\n[ \t]*(?:(?:Im Namen|Au nom|In nome) |Rechtsmittelbelehrung|(?:Indication des )?voies de (?:droit|recours)|(?:Indicazione dei )?rimedi giuridici|(?:Lausanne|Luzern|Lucerne|Lugano|Bellinzon[ae]|St\. Gallen), (?:den |le |li |il )?\d|(?:Der|Die|Le|La|Il)[ \t][^\n.]{3,60}:[ \t]*(?:\n|$))/i;

/** OCL trennt das Dispositiv nicht immer ab: der letzte Absatz endet dann mit Spruchformel und Dispositiv. */
function ohneAngehaengtesDispositiv(text: string, abSpruch: string): string {
  const m = [...text.matchAll(SPRUCH)].find((x) => abSpruch.startsWith(kern(text.slice(x.index))));
  return m ? text.slice(0, m.index) : text;
}

export type Quelltreu =
  | { abschnitte: EntscheidAbschnitt[]; gliederung: Gliederungsstand; befunde: string[] }
  | { abschnitte: null; grund: string };

/**
 * Abschnitte eines Urteils aus dem Volltext, mit der OCL-Gliederung der Erwägungen, wenn sie quelltreu
 * ist. `abschnitte: null` ⇒ nicht aufnehmen (kein Erwägungsteil und kein Vermerk «ohne Begründung»).
 */
export function quelltreueAbschnitte(
  fullText: string | undefined, paras: readonly OclParagraph[], teileDispositiv: (roh: string) => EntscheidBlock[] | null,
  /** true ⇒ BGE-Sammlungsauszug (nur einzelne Erwägungen abgedruckt). */
  sammlung = false,
): Quelltreu {
  const t = teileQuelle(quelltext(fullText));
  if (!t.erwaegungen && !t.ohneBegruendung) return { abschnitte: null, grund: 'kein Erwägungsteil und kein Vermerk «ohne Begründung» im Volltext' };
  const abschnitte: EntscheidAbschnitt[] = [];
  if (t.sachverhalt) abschnitte.push({ typ: 'sachverhalt', vollstaendig: true, bloecke: teileSachverhalt(absaetze(t.sachverhalt).join('\n\n')) });

  let befunde: string[] = [];
  let gliederung: Gliederungsstand = 'ohne-begruendung';
  if (t.erwaegungen) {
    const gegliedert = normalisiereErwaegung(
      paras.map((p) => ({ ...p, text: ohneAngehaengtesDispositiv(quelltext(p.text ?? p.text_excerpt), t.abSpruch) })), []);
    befunde = [...pruefeErwaegungen(gegliedert, t.erwaegungen), ...pruefeZaehlung(gegliedert, sammlung),
      ...(sammlung || t.dispositiv ? [] : ['keine Spruchformel erkannt — das Dispositiv steckt womöglich in einer Erwägung'])];
    gliederung = befunde.length ? 'ungegliedert' : 'am-volltext-geprueft';
    const bloecke = befunde.length ? ohneMarken(t.erwaegungen) : gegliedert;
    if (befunde.length && pruefeErwaegungen(bloecke, t.erwaegungen).length) return { abschnitte: null, grund: 'auch der ungegliederte Text gibt den Volltext nicht wieder' };
    abschnitte.push({ typ: 'erwaegung', bloecke });
  }

  if (t.dispositiv) {
    const schluss = SCHLUSS.exec(t.dispositiv)?.index ?? t.dispositiv.length;
    const ziffern = teileDispositiv(t.dispositiv.slice(0, schluss));
    const bloecke = [...(ziffern ?? ohneMarken(t.dispositiv.slice(0, schluss))), ...ohneMarken(t.dispositiv.slice(schluss))];
    const treu = kern(bloecke.map((b) => `${b.marke ?? ''} ${b.text}`).join(' ')) === kern(t.dispositiv);
    abschnitte.push({ typ: 'dispositiv', bloecke: treu ? bloecke : ohneMarken(t.dispositiv) });
  }
  return { abschnitte, gliederung, befunde };
}
