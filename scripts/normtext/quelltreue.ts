// ─── Quelltreue: Urteil aus dem Volltext, OCL-Gliederung nur geprüft (rein, §2) ─
//
// OpenCaseLaw macht unter /structure aus Zahlen am Zeilenanfang (zitierte Anträge,
// Diagnoselisten, Daten, Seitenzahlen, «8.1 %») Erwägungen, sortiert sie nach Nummer
// und verliert dabei teils Text (Analyse 26.12.2026). `full_text` derselben Quelle ist
// vollständig und in Lesereihenfolge. Darum:
//  · Jeder angezeigte Text kommt aus dem Volltext, in seiner Reihenfolge. OCL liefert nur,
//    WO eine Erwägung beginnt, und nur, wenn das am Volltext belegt ist; sonst ungegliedert.
//  · Entfernt wird allein BELEGTE Paginierung (`belegteSeiten`), nie eine Zeile, die bloss so
//    aussieht: «3 / 60» steht auch in Bewertungstabellen, «O2016_009» in Zitaten.
//  · Der Verlust-Abgleich (`verlust`) hält das Ergebnis am Schluss Zeichen für Zeichen gegen den
//    Volltext — unabhängig davon, wie es zustande kam.
// Bewusst KEINE eigene Nummern-Erkennung: zitierte Anträge sehen aus wie Erwägungen (§1).
// Läuft bei jedem Abruf (Wochen- und Handlauf), weil der Volltext nicht gespeichert wird.

import type { EntscheidAbschnitt, EntscheidBlock, Gliederungsstand } from '../../src/lib/rechtsprechung/typen';
import { bereinigeFliesstext } from '../../src/lib/rechtsprechung/register';
import { teileSachverhalt } from '../../src/lib/rechtsprechung/sachverhalt';
import type { OclParagraph } from './adapter-typen';
import { normalisiereErwaegung } from './erwaegung-normalisieren';

/** Nur Buchstaben und Ziffern: darin müssen Quelle und Anzeige übereinstimmen. */
const kern = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/** Markdown-Links der OCL-Struktur → Text; zitierte Webadressen «<https://…>» bleiben als Text stehen. */
const ohneLinks = (s: string): string => s.replace(/\[([^\]]+)\]\((?:https?:|\/)[^)]*\)/g, '$1').replace(/<(https?:\/\/[^>]*)>/g, '$1');
/** BGE-Sammlung: ihr EIGENER Kolumnentitel («BGE 149 III 12 S. 15», «ab Seite 13») wandert bzw. entfällt (register.ts, sachverhalt.ts). */
const ohneKolumnentitel = (s: string, ref: string): string => (ref ? s.replace(new RegExp(`\\bBGE\\s+${ref.replace(/\s+/g, '\\s+')}\\s+S\\.\\s*\\d+|\\bab Seite\\s+\\d+`, 'g'), ' ') : s);
const MONAT = '(?:Jan|Feb|Mär|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez|janv|févr|mars|avr|mai|juin|juil|août|sept|oct|déc|genn|febbr|marzo|aprile|magg|giugno|luglio|agosto|sett|ott|dic)';

/** Absatz endet, wo die Zeile mit Satz-/Aufzählungszeichen schliesst (nicht mit «Abs.», «E.» vor der Zahl). */
const ZEILE_ZU = /(?<!(?:^|[\s(])(?:Art|Abs|Ziff|Nr|act|Urk|Fr|lit|let|al|ch|consid|cons|cpv|E|N|S|p))[.:;,!?)»"”]$/;
/** Gliederungsnummer am Zeilenanfang («2.», «2.1», «2.1. Text», «2.a)»), nicht Datum, Betrag oder Prozent. */
function nummerAmZeilenanfang(z: string): number[] | null {
  const m = new RegExp(`^(\\d{1,2}(?:\\.\\d{1,2})*)(\\.?)(?:a\\))?(?=\\s|$)(?!\\s+(?:${MONAT}|%|\\d))`).exec(z);
  return m && (m[2] || m[1].includes('.')) ? m[1].split('.').map(Number) : null;
}
const istFolge = (vor: number[], n: number[]): boolean => {
  if (n.length === vor.length + 1) return n[vor.length] === 1 && vor.every((x, i) => n[i] === x);
  return n.length <= vor.length && n.every((x, i) => x === vor[i] + (i === n.length - 1 ? 1 : 0));
};

// ── Paginierung ──────────────────────────────────────────────────────────────
const SEITENFORMEN = [
  /^(?:Seite |Page |Pagina )?(\d{1,3}) ?(?:\/|von|sur|di) ?(\d{1,3})$/, // GR «5 / 11», SG «2/8», AG «3 von 5»
  /^- ?(\d{1,3}) ?-$/,                                                // ZH, BE, AG
  /^(?:Seite|Page|Pagina) (\d{1,3})$/,                                // BE, eidg. Gerichte
  /^(\d{1,3})$/,                                                      // BStGer, nur unter dem eigenen Aktenzeichen
];

/** Erkennt Kopfzeilen mit dem EIGENEN Aktenzeichen; ein fremdes ist immer ein Zitat. `amEnde`: am Zeilenende angeklebt («…/ACHER-BV.2026.10-11»). */
function eigenerKopf(docket: string): { ganz: (z: string) => boolean; amEnde: (z: string) => boolean } {
  const eigene = docket.split(/[,;&]/).map((t) => t.match(/[A-Za-zÄÖÜ]+|\d+/g)).filter((t) => !!t && t.length > 1)
    .map((t) => new RegExp(`(?<![\\p{L}\\d])${t!.join('[ ._/-]{0,2}')}(?!\\d)`, 'gu'));
  const enden = eigene.map((re) => new RegExp(`${re.source}(?:-\\d{1,4})?$`, 'u'));
  const ganz = (z: string): boolean => {
    if (!eigene.some((re) => z.search(re) >= 0)) return false;
    if (/^Urteil des Verwaltungsgerichts des Kantons Bern vom \S+(?: \S+)? \d{4}, /.test(z) || /^Urteil des Verwaltungsgerichts des Kantons Bern vom [\d.]+, /.test(z)) return true;
    return /^[\s,;/&+\-–\d]{0,12}$/.test(eigene.reduce((s, re) => s.replace(re, ''), z));
  };
  return { ganz, amEnde: (z) => enden.some((re) => re.test(z)) };
}

/**
 * Zeilennummern belegter Paginierung. Beleg: Mindestens zwei Zahlen einer Form zählen durch das Dokument
 * lückenlos ab 1 oder 2 (bei «n / N» bis N ≥ 3) — ab einer höheren Zahl nur, wenn an JEDER das eigene Aktenzeichen
 * steht (BPatGer: die Köpfe beginnen auf Seite 3) —, und dazwischen steht je eine Seite Text (`SEITENTEXT`; eine Notenreihe
 * «2 / 5 … 5 / 5» hat das nicht). Eine doppelt vorkommende Seitenzeile ist mehrdeutig und bleibt stehen. Kopfzeilen fallen nur mit eigenem Aktenzeichen direkt neben einer belegten Seitenzahl.
 */
const SEITENTEXT = 300;
export function belegteSeiten(zeilen: readonly string[], docket: string): Set<number> {
  const { ganz: istKopf, amEnde } = eigenerKopf(docket);
  const nachbar = (i: number, schritt: number): number => {
    let j = i + schritt;
    while (j >= 0 && j < zeilen.length && !zeilen[j]) j += schritt;
    return j;
  };
  const amKopf = (i: number) => [nachbar(i, -1), nachbar(i, 1)].filter((j) => zeilen[j] !== undefined && istKopf(zeilen[j]));
  /** Der Kopf klebt am Ende der Zeile darüber: Er belegt die Zahl, die Zeile selbst ist Text und bleibt. */
  const angeklebt = (i: number) => amEnde(zeilen[nachbar(i, -1)] ?? '');
  const weg = new Set<number>();
  SEITENFORMEN.forEach((form, f) => {
    const jeN = new Map<string, { i: number; n: number }[]>();
    zeilen.forEach((z, i) => {
      const m = form.exec(z);
      if (!m || (f === 3 && !amKopf(i).length && !angeklebt(i))) return;
      const gesamt = m[2] ?? '';
      jeN.set(gesamt, [...(jeN.get(gesamt) ?? []), { i, n: Number(m[1]) }]);
    });
    for (const [gesamt, alle] of jeN) {
      const zaehle = (liste: typeof alle, ab: (n: number) => boolean) => {
        const folge: typeof alle = [];
        for (const x of liste) if (folge.length ? x.n === folge[folge.length - 1].n + 1 : ab(x.n)) folge.push(x);
        return folge;
      };
      let folge = zaehle(alle, (n) => n === 1 || n === 2);
      if (folge.length < 2) folge = zaehle(alle.filter((x) => amKopf(x.i).length), (n) => n > 2);
      if (folge.length < 2 || (gesamt && (Number(gesamt) < 3 || folge[folge.length - 1].n !== Number(gesamt)))) continue;
      const text = zeilen.slice(folge[0].i + 1, folge[folge.length - 1].i).join('').length;
      if (text < SEITENTEXT * (folge.length - 1)) continue;
      for (const x of folge) {
        if (alle.filter((y) => y.n === x.n).length > 1) continue;
        weg.add(x.i);
        for (const j of amKopf(x.i)) weg.add(j);
      }
    }
  });
  return weg;
}

// ── Teile des Urteils ────────────────────────────────────────────────────────
/** Reine Abschnittstitel: Die Oberfläche setzt denselben Titel, darum nicht zusätzlich im Text. */
const NUR_TITEL = new Set(['sachverhalt', 'prozessgeschichte', 'faits', 'enfait', 'fatti', 'infatto', 'erwägungen', 'erwägung',
  'ausdenerwägungen', 'extraitdesconsidérants', 'daiconsiderandi', 'estrattodeiconsiderandi', 'considérant', 'considérants', 'considérantendroit',
  'considerando', 'considerandi', 'considerandoindiritto', 'droit', 'endroit', 'diritto', 'indiritto', 'begründung']);
const TITEL_SACHVERHALT = [
  /^(?:Sachverhalt|SACHVERHALT|(?:[IVX]+\. )?Prozessgeschichte|Faits|FAITS|En fait|EN FAIT|Fatti|FATTI|In fatto|IN FATTO)\s?:?$/,
  /^(?:.{3,60}, )?[Vv]u(?: que)?\s?[:,]?$/,
  /^Nach Einsicht(?: in)?\s?[:,]?$/,
  /^.{3,60} (?:stellt|hält) fest(?:, dass)?\s?[:,]?$/,
  /^.{3,60} entnimmt den Akten\s?:?$/,
];
const TITEL_ERWAEGUNG = [
  /^(?:Sachverhalt und |Aus den |[IVX]+\. )?(?:Erwägung(?:en)?|Erwagungen|ERWÄGUNG(?:EN)?)\s?:?$/,
  /^(?:.{0,80}\s)?[Ii]n Erwägung(?:, dass)?\s?[:,]?$/,
  /^(?!.*(?:Vorinstanz|Bezirksgericht)).{3,80}\serwägt(?:, dass)?\s?[:,]?$/,
  /^erwägt\s?:$/,
  /^(?:et considérant|(?:La|Le|The) .{3,60} (?:considère|considers))(?: que| en droit| en fait et en droit)?\s?[:,]?$/,
  /^(?:Considérants?|CONSIDÉRANTS?)(?: en droit)?\s?:?$/,
  /^(?:En droit|EN DROIT|Droit|DROIT|In diritto|IN DIRITTO|Diritto|DIRITTO|Considerand[oi](?: in diritto)?)\s?:?$/,
];
/** Nur wenn kein üblicher Titel gefunden wird. */
const TITEL_BEGRUENDUNG = [/^(?:[IVX]+\. )?Begründung\s?:?$/];
const AUS_DEN_ERWAEGUNGEN = /^(?:Aus den Erwägungen|Extrait des considérants|Dai considerandi|Estratto dei considerandi)\s?:?$/i;

/**
 * Spruchformeln DE/FR/IT/EN, immer mit Spruch-Verb: «Demnach erkennt das Bundesgericht:», «Es wird
 * beschlossen und erkannt:», «Das Bundespatentgericht beschliesst:», «verfügt die Einzelrichterin:», «Par
 * ces motifs, la Cour des plaintes prononce:», «Per questi motivi, il Tribunale federale pronuncia:».
 * «Demnach ist … zu entscheiden:» (BGE 147 III 561) ist keine.
 */
const VERB = '(?:erkennt|entscheidet|beschliesst|verfügt|stellt.{3,60}fest|prononce|décide|ordonne|arrête|reconnaît|pronuncia|decide|decreta|decides|orders)';
const PARTIZIP = '(?:erkannt|beschlossen|verfügt|entschieden)';
const SPRUCH = [
  new RegExp(`^(?:Demnach|Demgemäss|Aus diesen Gründen|Par ces motifs|Per questi motivi)\\b.{0,60}?\\s(?:${VERB}|wird ${PARTIZIP})(?:\\s.{0,60})?$`, 'i'),
  new RegExp(`^(?:Es )?wird (?:sodann |demnach )?${PARTIZIP}(?: und ${PARTIZIP})?$`, 'i'),
  new RegExp(`^(?:Der|Die|Das|Le|La|Il|The|L['’]).{2,90}\\s${VERB}(?: und ${VERB})?$`, 'i'),
  /^(?:erkennt|verfügt|beschliesst|entscheidet) (?:der|die|das) .{3,50}$/i,
];
/** Vermerk «ohne schriftliche Begründung» bzw. Dispositiv, das eine Begründung erst auf Verlangen vorsieht. */
const OHNE_BEGRUENDUNG = /ohne\s+schriftliche\s+Begründung|Auf\s+eine\s+schriftliche\s+Begründung[\s\S]{0,80}verzichtet|(?:eine|keine)\s+Begründung\s+verlangt/i;
/** Ab hier folgen Unterschriften und Rechtsmittelbelehrung — sie gehören nicht zur letzten Dispositiv-Ziffer. */
const SCHLUSS = /^(?:(?:Im Namen|Au nom|In nome) |Rechtsmittelbelehrung|(?:Indication des )?voies de (?:droit|recours)|(?:Indicazione dei )?rimedi giuridici|(?:Lausanne|Luzern|Lucerne|Lugano|Bellinzon[ae]|St\. Gallen), (?:den |le |li |il )?\d|(?:Der|Die|Le|La|Il) [^.]{3,60}:$)/i;
/** Beginn des Teils zwischen Parteien und Erwägungen (ZH, eidg. Gerichte). */
const GEGENSTAND = /^(?:betreffend\b|Gegenstand\b|Objet\b|Oggetto\b)/i;
export const TITEL_VORSPANN = 'Gegenstand und Anträge';
/** Ohne eigene Zeile «Rechtsbegehren», «Berufungsanträge» usw. sagt der Titel nur, wo der Text steht. */
export const TITEL_NEUTRAL = 'Text vor den Erwägungen';
const ANTRAG = /^(?:\S+ ){0,3}\S{0,20}(?:begehren|antr[aä]ge?)\b[^.]{0,60}:?$|^(?:Conclusions?|Conclusioni)\b/i;

interface Spanne { von: number; bis: number }
interface Teile {
  /** Titelzeilen, die nicht im Text stehen (Oberfläche setzt sie). */
  titel: Set<number>;
  vorspann: Spanne | null; sachverhalt: Spanne | null; erwaegungen: Spanne | null; dispositiv: Spanne | null;
  /** Zeile nach einem Erwägungstitel, der im Text bleibt («Die Kammer zieht in Erwägung:»), bzw. nach der Spruchformel. */
  nachTitel: number; nachFormel: number;
  ohneBegruendung: boolean; befunde: string[];
}

class Quelle {
  readonly zeilen: string[];
  readonly seiten: Set<number>;
  constructor(volltext: string, docket: string, mitSeiten: boolean) {
    this.zeilen = ohneLinks(volltext).replace(/\r\n?|\f/g, '\n').split('\n').map((z) => z.replace(/\s+/g, ' ').trim());
    this.seiten = mitSeiten ? belegteSeiten(this.zeilen, docket) : new Set();
  }
  /** Nächste bzw. vorige Zeile mit Text (ohne Paginierung). */
  text(i: number, schritt: 1 | -1): number {
    let j = i;
    while (j >= 0 && j < this.zeilen.length && (!this.zeilen[j] || this.seiten.has(j))) j += schritt;
    return j;
  }
  /** Setzt an dieser Zeile ein neuer Satz an? Nicht bei «…, / 2. Aufl. 2020» oder «beträgt / 3. Säule». */
  neuerSatz(i: number): boolean {
    const vor = this.zeilen[this.text(i - 1, -1)];
    return !vor || !this.zeilen[i - 1] || ZEILE_ZU.test(vor) && !vor.endsWith(',') || /^[\d.]+$|^[IVX]+\.(?:\s|$)|\]$/.test(vor) || !/\p{L}{3}/u.test(vor) || NUR_TITEL.has(kern(vor))
      // Zwischenüberschrift ohne Satzzeichen, danach die nackte Nummer («Compétence du Tribunal / 11.»).
      || (/^\d{1,2}\.$/.test(this.zeilen[i]) && vor.length <= 60 && /^\p{Lu}/u.test(vor) && ZEILE_ZU.test(this.zeilen[this.text(this.text(i - 1, -1) - 1, -1)] ?? ''));
  }
  /** Gliederungsnummer am Zeilenanfang; eine einfache «3.» nur, wenn dort ein Satz beginnt, «5.2» nicht nach «E.». */
  nummer(i: number): number[] | null {
    const n = this.seiten.has(i) ? null : nummerAmZeilenanfang(this.zeilen[i]);
    if (!n) return null;
    const vor = this.zeilen[this.text(i - 1, -1)] ?? '';
    return (n.length > 1 ? !/(?:^|[\s(])(?:E|consid|Erw|Erwägung(?:en)?|Ziff|Ziffer|Art|N|Rz|n|und|et|bis|sowie)\.?,?$/.test(vor) : this.neuerSatz(i)) ? n : null;
  }
  /** Zeilen einer Spanne; über einen Seitenumbruch läuft der Satz weiter. */
  spanne({ von, bis }: Spanne, ohne: ReadonlySet<number> = new Set()): string[] {
    const out: string[] = [];
    let umbruch = false;
    for (let i = von; i < bis; i++) {
      if (this.seiten.has(i)) { umbruch = true; while (out.length && !out[out.length - 1]) out.pop(); continue; }
      if (ohne.has(i) || (umbruch && !this.zeilen[i])) continue;
      if (umbruch && out.length && /[.:;!?]$/.test(out[out.length - 1])) out.push('');
      umbruch = false;
      out.push(this.zeilen[i]);
    }
    return out;
  }
}

/** Titel über ein oder zwei Zeilen, als eigene Zeile belegt; liefert die Zeile danach. */
function titelBei(q: Quelle, i: number, muster: readonly RegExp[]): number | null {
  const z = q.zeilen[i];
  if (!z || q.seiten.has(i)) return null;
  const vor = q.zeilen[q.text(i - 1, -1)] ?? '';
  // Ein allein umbrochenes Wort im Satz ist kein Titel.
  const frei = !vor || !q.zeilen[i - 1] || q.seiten.has(i - 1) || /[.:;,!?)»"”\]]$/.test(vor);
  for (const bis of /[.:;!?]$/.test(z) ? [i + 1] : [i + 1, i + 2]) { // über zwei Zeilen nur im selben Satz
    const t = bis === i + 1 ? z : `${z} ${q.zeilen[i + 1] ?? ''}`;
    if (muster.some((re) => re.test(t)) && (frei || t.endsWith(':') || nummerAmZeilenanfang(q.zeilen[q.text(bis, 1)] ?? '')) && q.text(bis, 1) < q.zeilen.length) return bis;
  }
  return null;
}
function sucheTitel(q: Quelle, von: number, bis: number, muster: readonly RegExp[]): Spanne | null {
  for (let i = von; i < bis; i++) { const e = titelBei(q, i, muster); if (e !== null) return { von: i, bis: e }; }
  return null;
}

interface Formel extends Spanne { art: string; beschluss: boolean }
function formelBei(q: Quelle, i: number): Formel | null {
  const z = q.zeilen[i];
  if (!z || q.seiten.has(i)) return null;
  // SG: Überschrift «Entscheid» (mit Verfahrenszeile) unmittelbar vor Ziff. 1.
  if (z === 'Entscheid') {
    const j = q.text(i + 1, 1);
    const bis = /^im .{3,80}$/.test(q.zeilen[j] ?? '') ? j + 1 : i + 1;
    return /^1\./.test(q.zeilen[q.text(bis, 1)] ?? '') ? { von: i, bis, art: 'Entscheid', beschluss: false } : null;
  }
  for (const bis of /[.:;!?]$/.test(z) ? [i + 1] : [i + 1, i + 2]) { // über zwei Zeilen nur im selben Satz
    const t = bis === i + 1 ? z : `${z} ${q.zeilen[i + 1] ?? ''}`;
    const k = SPRUCH.findIndex((re) => re.test(t.replace(/\s?:$/, '')));
    if (k < 0) continue;
    const folge = q.zeilen[q.text(bis, 1)] ?? '';
    const ziffer = /^(?:1\.|1$|1 |I\.|I$|A\.$|a\))/.test(folge);
    // Mit Doppelpunkt auch vor einem einzigen Spruch ohne Ziffer; ohne Doppelpunkt nur «Demnach …»/«Es wird …» vor Ziff. 1.
    if (t.endsWith(':') ? ziffer || /^\p{Lu}/u.test(folge) : ziffer && k < 2) {
      return { von: i, bis, art: k === 1 ? 'passiv' : kern(t.replace(new RegExp(VERB, 'gi'), '')), beschluss: /beschl(?:ossen|iesst)|verfügt|ordonne/i.test(t) };
    }
  }
  return null;
}

/** Laufen zwischen `von` und `bis` (nach einer Formel) die Erwägungsnummern weiter? Dann war sie zitiert. */
function nummernLaufenWeiter(q: Quelle, eVon: number, formel: number, von: number, bis: number): boolean {
  let letzte: number[] | null = null;
  for (let i = eVon; i < formel; i++) letzte = q.nummer(i) ?? letzte;
  if (!letzte) return false;
  let ziffer = 0; // letzte Ziffer des Dispositivs selbst
  for (let i = von; i < bis; i++) {
    if (!q.seiten.has(i) && SCHLUSS.test(q.zeilen[i])) return false;
    const n = q.nummer(i);
    if (!n) continue;
    if (n.length === 1 && (n[0] === ziffer + 1 || n[0] === 1)) { ziffer = n[0]; continue; }
    if (istFolge(letzte, n)) return true;
  }
  return false;
}

/** Setzt nach einem abgeschlossenen Satz eine Zeile ohne Ziffer neu an? Dispositivziffern beginnen mit Nummer oder Strich. */
function hatFliesstext(q: Quelle, von: number, bis: number): boolean {
  for (let i = q.text(von, 1) + 1; i < bis; i++) {
    if (!q.zeilen[i] || q.seiten.has(i)) continue;
    const vor = q.text(i - 1, -1);
    if (vor >= von && /^\p{Lu}\p{L}/u.test(q.zeilen[i]) && /[^\d][.!?]$/.test(q.zeilen[vor]) && ZEILE_ZU.test(q.zeilen[vor])) return true;
  }
  return false;
}

function teile(q: Quelle, sammlung: boolean): Teile {
  const ende = q.zeilen.length;
  const t: Teile = { titel: new Set(), vorspann: null, sachverhalt: null, erwaegungen: null, dispositiv: null, nachTitel: 0, nachFormel: ende, ohneBegruendung: false, befunde: [] };
  const merke = (s: Spanne): number => {
    if (NUR_TITEL.has(kern(q.zeilen.slice(s.von, s.bis).join(' ')))) { for (let i = s.von; i < s.bis; i++) t.titel.add(i); return s.bis; }
    return s.von; // Titel mit eigenem Inhalt («Die Kammer zieht in Erwägung:») bleibt im Text
  };
  const e = sucheTitel(q, 0, ende, TITEL_ERWAEGUNG) ?? sucheTitel(q, 0, ende, TITEL_BEGRUENDUNG);

  // ── Spruchformel: die letzte zählt; ein Sammlungsauszug hat nie eine ──
  const formeln: Formel[] = [];
  for (let i = e?.bis ?? 0; i < ende && !sammlung; i++) { const f = formelBei(q, i); if (f) { formeln.push(f); i = f.bis - 1; } }
  let k = formeln.length - 1;
  const letzteFormel = formeln[k];
  // Beschluss und Urteil in einem («Es wird beschlossen: 1.–3. … Es wird erkannt: 1.–9.»): Die frühere Formel ist ein
  // Beschluss oder eine Verfügung derselben Instanz, und dazwischen steht nichts als dessen Dispositiv. Steht Fliesstext dazwischen, ist offen,
  // ob die Formel zitiert ist: Sie bleibt in den Erwägungen, ohne Gliederung.
  while (k > 0 && formeln[k - 1].beschluss && formeln[k - 1].art === formeln[k].art && e && !nummernLaufenWeiter(q, e.bis, formeln[k - 1].von, formeln[k - 1].bis, formeln[k].von)) {
    if (hatFliesstext(q, formeln[k - 1].bis, formeln[k].von)) { t.befunde.push('zwischen Beschluss und Urteil steht Fliesstext'); break; }
    k--;
  }
  if (e && letzteFormel && nummernLaufenWeiter(q, e.bis, formeln[k].von, letzteFormel.bis, ende)) {
    t.befunde.push('nach der Spruchformel laufen Erwägungsnummern weiter');
    k = -1;
  }
  const d = formeln[k] ?? null;
  if (d) { t.dispositiv = { von: d.von, bis: ende }; t.nachFormel = d.bis; }

  const vorE = e?.von ?? d?.von ?? ende;
  const s = sucheTitel(q, 0, vorE, TITEL_SACHVERHALT);
  let g = 0;
  while (g < (s?.von ?? vorE) && !GEGENSTAND.test(q.zeilen[g])) g++;
  const kopfEnde = s?.von ?? vorE;
  const zwischen = kern(q.zeilen.slice(g < kopfEnde ? g : 0, kopfEnde).join('')).length;

  if (!e) {
    // Vermerk «ohne Begründung» gilt nur, wenn zwischen Parteien und Spruch auch keine steht.
    t.ohneBegruendung = !!d && !s && zwischen <= (g < kopfEnde ? 400 : 700) && OHNE_BEGRUENDUNG.test(q.zeilen.join('\n'));
    return t;
  }
  // Steht vor dem Sachverhalts-Titel mehr als ein Rubrum (Rechtsbegehren o. ä.), wird es mitgezeigt, samt Titelzeile.
  if (s) t.sachverhalt = { von: !sammlung && zwischen > (g < kopfEnde ? 500 : 1500) ? (g < kopfEnde ? g : 0) : merke(s), bis: e.von };
  else if (!sammlung && (zwischen > 250 || q.zeilen.slice(g < kopfEnde ? g : 0, kopfEnde).some((z) => /(?:begehren|Antr[aä]ge?|Urteil|Entscheid|Verfügung|Beschluss|Anklage)\b[^:]{0,60}:$/i.test(z)))) {
    // Rechtsbegehren, Urteil der Vorinstanz, Anträge ohne Sachverhalts-Titel (ZH): zeigen, im Zweifel samt Rubrum.
    t.vorspann = { von: g < kopfEnde ? g : 0, bis: e.von };
  }
  let eVon = merke(e);
  if (eVon === e.bis) {
    const zweite = q.zeilen.findIndex((z, i) => i >= eVon && !!z && !/^BGE \d+ [IVX]+ \d+ S\. \d+$/.test(z));
    if (AUS_DEN_ERWAEGUNGEN.test(q.zeilen[zweite] ?? '')) { t.titel.add(zweite); eVon = zweite + 1; }
  }
  t.erwaegungen = { von: eVon, bis: d?.von ?? ende };
  t.nachTitel = Math.max(eVon, e.bis);
  return t;
}

// ── Erwägungen: OCL-Marken am Volltext belegen ───────────────────────────────
interface Beginn { zeile: number; marke: string }

/**
 * Sucht zu jeder OCL-Erwägung die Zeile, an der ihre Nummer steht und ab der ihr Text Zeichen für
 * Zeichen folgt. Zwischen zwei Erwägungen darf nur Paginierung stehen und die nackte Nummer der
 * übergeordneten Überschrift («2.» vor «2.1»). Alles andere ist ein Befund.
 */
function belegeMarken(q: Quelle, e: Spanne, ref: string, bloecke: readonly EntscheidBlock[]): { beginne: Beginn[]; eltern: Set<number>; befunde: string[] } {
  const ab: number[] = [];
  let k = '';
  for (let i = 0; i < q.zeilen.length; i++) { ab.push(k.length); if (i >= e.von) k += kern(ohneKolumnentitel(q.zeilen[i], ref)); }
  ab.push(k.length);
  /** Kein Text: leer, Paginierung, blosse Satzzeichen, Kolumnentitel der Sammlung. */
  const leer = (i: number) => q.seiten.has(i) || !kern(q.zeilen[i]) || (!!ref && q.zeilen[i].startsWith(`BGE ${ref} S. `));
  const beginne: Beginn[] = [];
  const eltern = new Set<number>();
  const aus = (b: string) => ({ beginne, eltern, befunde: [b] });
  let zeile = e.von, bisher = 0;
  for (const b of bloecke) {
    const marke = (b.marke ?? '').replace(/^E\.\s*/, '');
    if (!marke) return aus('Quelle führt die Erwägungen ohne verlässliche Nummern');
    const soll = kern(marke) + kern(ohneKolumnentitel(b.text, ref));
    let j = zeile;
    while (j < e.bis && !(new RegExp(`^${marke.replace(/\./g, '\\.')}[.)]?(?:\\s|$)`).test(q.zeilen[j]) && k.startsWith(soll, ab[j]))) j++;
    if (j < e.bis && j > e.von && !marke.includes('.') && !q.neuerSatz(j) && !eltern.has(q.text(j - 1, -1))) return aus(`E. ${marke} steht mitten im Satz`);
    if (j >= e.bis) return aus(`E. ${marke}: Nummer und Text stehen so nicht am Anfang einer Zeile des Volltexts`);
    for (let i = zeile; i < j; i++) {
      if (leer(i) || ab[i + 1] <= bisher) continue;
      const nr = /^(\d+(?:\.\d+)*)\.?$/.exec(q.zeilen[i])?.[1];
      if (!nr || ab[i] < bisher || !marke.startsWith(`${nr}.`)) return aus(`vor E. ${marke} fehlt Text der Quelle: «${q.zeilen[i].slice(0, 60)}»`);
      eltern.add(i);
    }
    beginne.push({ zeile: j, marke });
    bisher = ab[j] + soll.length;
    zeile = j + 1;
    while (zeile < e.bis && ab[zeile] < bisher) zeile++;
  }
  for (let i = zeile; i < e.bis; i++) if (!leer(i)) return aus(`am Ende der Erwägungen fehlt Text der Quelle: «${q.zeilen[i].slice(0, 60)}»`);
  if (!beginne.length) return aus('Quelle liefert keine Erwägungen');
  return { beginne, eltern, befunde: [] };
}

/**
 * Zählung: aufsteigend, ab 1, ohne übersprungene Hauptziffer (GR ZR1 26 142: «…, 4. Aufl. 2024» ⇒ «E. 4» nach
 * E. 1.3); und keine Folgenummer am Zeilenanfang INNERHALB einer Erwägung (übersehene Überschrift). BGE-
 * Auszüge drucken nur einzelne Erwägungen — dort nur aufsteigend.
 */
function pruefeZaehlung(q: Quelle, e: Spanne, beginne: readonly Beginn[], eltern: ReadonlySet<number>, sammlung: boolean): string[] {
  let vor: number[] = [0];
  for (const [x, { zeile, marke }] of beginne.entries()) {
    const n = marke.split('.').map(Number);
    const i = n.findIndex((y, k) => y !== vor[k]);
    if (n.some(Number.isNaN) || i < 0 || n[i] <= (vor[i] ?? -1) || (!sammlung && n[0] > vor[0] + 1)) return [`Zählung springt: E. ${marke} nach ${vor.join('.')}`];
    for (let z = zeile; z < (beginne[x + 1]?.zeile ?? e.bis); z++) {
      if (q.seiten.has(z) || eltern.has(z)) continue;
      const innen = z === zeile ? nummerAmZeilenanfang(q.zeilen[z].replace(/^[\d.]+[.)]?\s*/, '')) : q.nummer(z);
      if (innen && istFolge(n, innen)) return [`E. ${marke} enthält die nächste Nummer ${innen.join('.')} am Zeilenanfang`];
    }
    vor = n;
  }
  return [];
}

// ── Aufbau ───────────────────────────────────────────────────────────────────
/** Neuer Absatz, wo nach einer solchen Zeile die nächste mit Ziffer, Strich oder «dass/que» neu ansetzt. Reiner Umbruch, kein Wort ändert sich. */
const ZEILE_NEU = /^(?:\d{1,2}(?:\.\d{1,2})*\.?[a-z]?(?:\s+[^\d\s%].*)?|[a-z]\)(?:\s.*)?|[-–−•\uF02D](?:\s.*)?|(?:dass|que|qu['’]).*)$/;

/** Fliesstext in Absätze: Leerzeilen der Quelle, sonst Zeilen, die erkennbar neu ansetzen (PDF-Zeilenumbrüche heilen). */
function absaetze(zeilen: readonly string[]): string[] {
  let out = '';
  zeilen.forEach((z, i) => { out += (i ? (ZEILE_ZU.test(zeilen[i - 1]) && ZEILE_NEU.test(z) ? '\n\n' : '\n') : '') + z; });
  return bereinigeFliesstext(out).split('\n\n').filter(Boolean);
}
const ohneMarken = (zeilen: readonly string[]): EntscheidBlock[] => absaetze(zeilen).map((text) => ({ marke: null, text }));

/**
 * Verlust-Abgleich: Der gezeigte Text muss den UNGEKÜRZTEN Volltext ab dem ersten gezeigten Teil bis zum
 * Ende wiedergeben, Zeichen für Zeichen und in Reihenfolge. Ausgenommen sind nur belegte Paginierung, die
 * nackten Abschnittstitel und die Elternnummer, die in der Marke steckt. null = kein Verlust.
 */
function verlust(q: Quelle, von: number, titel: ReadonlySet<number>, abschnitte: readonly EntscheidAbschnitt[], ref: string): string | null {
  // Gegenprobe zu `belegteSeiten`, aus den entfernten Zeilen selbst: eine Zahl je Seite, lückenlos aufsteigend.
  const zahlen = [...q.seiten].sort((a, b) => a - b).map((i) => SEITENFORMEN.map((re) => re.exec(q.zeilen[i])?.[1]).find(Boolean)).filter(Boolean).map(Number);
  if (zahlen.some((n, i) => i > 0 && n !== zahlen[i - 1] + 1)) return `entfernte Seitenzahlen nicht lückenlos: ${zahlen.join(', ').slice(0, 80)}`;
  const soll = kern(ohneKolumnentitel(q.zeilen.filter((_z, i) => i >= von && !q.seiten.has(i) && !titel.has(i)).join('\n'), ref));
  let pos = 0;
  for (const b of abschnitte.flatMap((a) => a.bloecke)) {
    const segmente = (b.marke ?? '').replace(/^E\.\s*(?=\d)/, '').split('.').filter(Boolean);
    const ist = kern(segmente.join('')) + kern(ohneKolumnentitel(b.text, ref));
    const eltern = ['', ...segmente.slice(0, -1).map((_s, i) => segmente.slice(0, i + 1).join(''))];
    const vorsatz = eltern.flatMap((_x, i) => eltern.slice(i).map((_y, j) => eltern.slice(i, i + j + 1).join(''))).find((v) => soll.startsWith(v + ist, pos));
    if (vorsatz === undefined) return `Anzeige weicht ab bei «${soll.slice(pos, pos + 50)}»`;
    pos += vorsatz.length + ist.length;
  }
  return pos === soll.length ? null : `Anzeige endet vor «${soll.slice(pos, pos + 50)}»`;
}

export type Quelltreu =
  | { abschnitte: EntscheidAbschnitt[]; gliederung: Gliederungsstand; befunde: string[]; entfernt: string[]; seitenBelassen?: string }
  | { abschnitte: null; grund: string };

/** Gründe für Einträge, die bei der Quelle gar kein (einzelnes) Urteil sind: kein Ausfall (entscheide-additiv.ts). */
export const NUR_ZUSAMMENFASSUNG = 'nur Zusammenfassung in der Quelle'; // SG, Aargauer Anwaltskommission
export const AGVE_AUSZUG = 'Auszug aus der Aargauer Sammlung (AGVE), kein einzelnes Urteil der Quelle';
export const SAMMLUNGSSEITE = 'Sammlungsseite mit mehreren Fällen';
export const KEIN_URTEIL: readonly string[] = [NUR_ZUSAMMENFASSUNG, AGVE_AUSZUG, SAMMLUNGSSEITE];
/**
 * Ohne Link kann der Leser den Text nicht an der Amtsquelle prüfen (§7/§8). Beurteilt wird nur die Form (`zeigtAufEntscheid`).
 * Nicht in `KEIN_URTEIL`: Fällt ein ganzes Gericht so durch, hat die Quelle ihre Links geändert, und das ist ein Ausfall.
 */
export const KEIN_LINK = 'kein Link auf den Entscheid bei der Amtsquelle';
/** Kein Link auf die blosse Startseite eines Portals (GR SR2 26 44: «https://entscheidsuche.gr.ch/»); GR nennt den Entscheid in `dec=`. */
export function zeigtAufEntscheid(url: unknown): boolean {
  if (typeof url !== 'string' || !URL.canParse(url)) return false;
  const { hostname, pathname, searchParams } = new URL(url);
  return hostname === 'entscheidsuche.gr.ch' ? !!searchParams.get('dec') : pathname !== '/' || searchParams.size > 0;
}
/**
 * Aargauer Sammlung, nur `ag_gerichte`. SAMMLUNGSSEITE: ganze Buchseiten samt Nachbarfällen (AVV.2019.45, AVV.2018.54);
 * Beleg sind zwei Fallköpfe «Aus dem Entscheid des … (Nummer)» mit verschiedenen Nummern oder der Kolumnentitel «Jahr /
 * Rechtsgebiet / Seite» als allererster Text (im Text zählt er nicht: «2019 / Einkommen / 30» steht auch in Tabellen).
 * AGVE_AUSZUG: Kennung bzw. Bandzeile «AGVE 2019 …»; ein einzelner Fall, aber Leitsatz und Auszug statt des Urteils.
 */
function sammlungsGrund(volltext: string, docket: string): string | null {
  const z = new Quelle(volltext, docket, false).zeilen.filter(Boolean);
  const nummern = z.flatMap((x, i) => (/^Aus dem (?:Entscheid|Urteil) de[sr] /.test(x) ? [/\(([^()]*\d{4}[^()]*)\)/.exec(z.slice(i, i + 3).join(' '))?.[1] ?? ''] : [])).filter(Boolean);
  if (new Set(nummern).size > 1) return SAMMLUNGSSEITE;
  if (/^AGVE \d{4} \d+$/.test(docket) || z.slice(0, 8).some((x) => /^AGVE \d{4} - Band \d+$/.test(x))) return AGVE_AUSZUG;
  const kopf = z.slice(0, 3);
  return /^(?:(?:19|20)\d{2} \p{Lu}[^\d]{3,80} \d{1,3}|\d{1,3} \p{Lu}[^\d]{3,80} (?:19|20)\d{2})(?: |$)/u.test(kopf.join(' '))
    && kopf.some((x) => /^(?:19|20)\d{2}(?: \p{Lu}[^\d]+ \d{1,3})?$/u.test(x)) ? SAMMLUNGSSEITE : null;
}
/**
 * «Nur Zusammenfassung», eng und positiv belegt: Portalkopf der Kurzfassung (die ersten drei Zeilen «Ort Gericht Datum Nummer» auf DE/FR/IT,
 * gleiches Ende), keine Erwägungs-Absätze, und höchstens 1700 Buchstaben/Ziffern. Gemessen 26.12.2026: die 9 SG-
 * Einträge haben 704–1396, das kürzeste Urteil mit Erwägungen 1725. Jeder andere Text ohne Erwägungen ist KEINE
 * Zusammenfassung, auch ein kurzer: dann hat womöglich die Quelle ihre Form geändert.
 */
function istZusammenfassung(q: Quelle, docket: string, paras: readonly OclParagraph[]): boolean {
  const kopf = q.zeilen.filter(Boolean).slice(0, 3).map((z) => / \d{2}\.\d{2}\.\d{4} .+$/.exec(z)?.[0]);
  return !!docket && !paras.length && kopf.length === 3 && !!kopf[0]?.endsWith(` ${docket}`) && kopf.every((k) => k === kopf[0])
    && kern(q.zeilen.join('')).length <= 1700;
}

/** Dispositiv unter «I.», «II.» … auf eigener Zeile (BStGer SK.2025.57): je Teil eigene Ziffern. Sonst ein einziger Teil. */
function roemischeTeile(spruch: readonly string[]): { kopf: string[]; zeilen: string[] }[] {
  const ab = spruch.flatMap((z, i) => (/^[IVX]+\.$/.test(z) ? [i] : []));
  const gezaehlt = ab.length > 1 && !kern(spruch.slice(0, ab[0]).join('')) && ab.every((i, k) => spruch[i] === `${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][k]}.`);
  return gezaehlt ? ab.map((i, k) => ({ kopf: [spruch[i]], zeilen: spruch.slice(i + 1, ab[k + 1]) })) : [{ kopf: [], zeilen: [...spruch] }];
}

function baue(
  q: Quelle, paras: readonly OclParagraph[], teileDispositiv: (roh: string) => EntscheidBlock[] | null, ref: string, gliedern: boolean, docket: string,
): Quelltreu {
  const sammlung = !!ref;
  const t = teile(q, sammlung);
  if (!t.erwaegungen && !t.ohneBegruendung) {
    const zusammenfassung = !t.dispositiv && istZusammenfassung(q, docket, paras);
    return { abschnitte: null, grund: zusammenfassung ? NUR_ZUSAMMENFASSUNG : 'kein Erwägungsteil erkannt und nicht als Entscheid ohne Begründung belegt' };
  }
  const abschnitte: EntscheidAbschnitt[] = [];
  if (t.vorspann) abschnitte.push({ typ: 'sachverhalt', titel: q.spanne(t.vorspann).some((z) => !GEGENSTAND.test(z) && ANTRAG.test(z)) ? TITEL_VORSPANN : TITEL_NEUTRAL, vollstaendig: true, bloecke: ohneMarken(q.spanne(t.vorspann)) });
  if (t.sachverhalt) {
    const flach = ohneMarken(q.spanne(t.sachverhalt)).map((b) => (ref ? { ...b, text: ohneKolumnentitel(b.text, ref).replace(/\s{2,}/g, ' ').trim() } : b)).filter((b) => b.text);
    const geteilt = teileSachverhalt(flach.map((b) => b.text).join('\n\n'));
    const gleich = kern(geteilt.map((b) => `${b.marke ?? ''} ${b.text}`).join(' ')) === kern(flach.map((b) => b.text).join(' '));
    abschnitte.push({ typ: 'sachverhalt', vollstaendig: true, bloecke: gleich ? geteilt : flach });
  }

  let befunde: string[] = [];
  let gliederung: Gliederungsstand = 'ohne-begruendung';
  if (t.erwaegungen) {
    const e = t.erwaegungen;
    const ocl = normalisiereErwaegung(paras.map((p) => ({ ...p, text: ohneLinks(String(p.text ?? p.text_excerpt ?? '')) })), []);
    const m = belegeMarken(q, { von: t.nachTitel, bis: e.bis }, ref, ocl);
    befunde = [...(gliedern ? [] : ['ohne Gliederung aufgebaut']), ...t.befunde, ...m.befunde,
      ...(m.befunde.length ? [] : pruefeZaehlung(q, e, m.beginne, m.eltern, sammlung)),
      ...(sammlung || t.dispositiv ? [] : ['keine Spruchformel erkannt — das Dispositiv steckt womöglich in einer Erwägung'])];
    gliederung = befunde.length ? 'ungegliedert' : 'am-volltext-geprueft';
    const bloecke = befunde.length ? ohneMarken(q.spanne(e, t.titel)) : [...ohneMarken(q.spanne({ von: e.von, bis: t.nachTitel })), ...m.beginne.map(({ zeile, marke }, i): EntscheidBlock => {
      const [erste, ...rest] = q.spanne({ von: zeile, bis: m.beginne[i + 1]?.zeile ?? e.bis }, m.eltern);
      return { marke: `E. ${marke}`, tiefe: marke.split('.').length, text: absaetze([erste.slice(marke.length).replace(/^[.)]?\s*/, ''), ...rest]).join('\n\n') };
    })];
    abschnitte.push({ typ: 'erwaegung', bloecke });
  }

  if (t.dispositiv) {
    const formel = q.spanne({ von: t.dispositiv.von, bis: t.nachFormel });
    let s = t.nachFormel;
    while (s < t.dispositiv.bis && !SCHLUSS.test(q.zeilen[s])) s++;
    const spruch = q.spanne({ von: t.nachFormel, bis: s });
    const ziffern = roemischeTeile(spruch).flatMap(({ kopf, zeilen }) => [...ohneMarken(kopf), ...(teileDispositiv(zeilen.join('\n')) ?? ohneMarken(zeilen))]);
    const treu = kern(ziffern.map((b) => `${b.marke ?? ''} ${b.text}`).join(' ')) === kern(spruch.join(' '));
    abschnitte.push({ typ: 'dispositiv', bloecke: [...ohneMarken(formel), ...(treu ? ziffern : ohneMarken(spruch)), ...ohneMarken(q.spanne({ von: s, bis: t.dispositiv.bis }))] });
  }
  const von = Math.min(...[t.vorspann, t.sachverhalt, t.erwaegungen, t.dispositiv].map((x) => x?.von ?? Infinity));
  const weg = verlust(q, von, t.titel, abschnitte, ref);
  if (weg) return { abschnitte: null, grund: `Verlust-Abgleich: ${weg}` };
  return { abschnitte, gliederung, befunde, entfernt: [...q.seiten].sort((a, b) => a - b).filter((i) => i >= von).map((i) => q.zeilen[i]) };
}

/**
 * Abschnitte eines Urteils aus dem Volltext. Besteht der Aufbau den Verlust-Abgleich nicht, zweiter Versuch
 * aus dem unveränderten Volltext (Seitenzahlen bleiben stehen) ohne Gliederung; sonst nicht aufnehmen.
 */
export function quelltreueAbschnitte(
  det: { full_text?: string; docket_number?: string; court?: string },
  paras: readonly OclParagraph[], teileDispositiv: (roh: string) => EntscheidBlock[] | null,
): Quelltreu {
  const volltext = String(det.full_text ?? '');
  const docket = String(det.docket_number ?? '');
  const ref = det.court === 'bge' ? docket.replace(/^(?:BGE|ATF|DTF)\s+/i, '') : '';
  const auszug = det.court === 'ag_gerichte' ? sammlungsGrund(volltext, docket) : null;
  if (auszug) return { abschnitte: null, grund: auszug };
  const erster = baue(new Quelle(volltext, docket, true), paras, teileDispositiv, ref, true, docket);
  if (erster.abschnitte || !erster.grund.startsWith('Verlust')) return erster;
  const zweiter = baue(new Quelle(volltext, docket, false), paras, teileDispositiv, ref, false, docket);
  return zweiter.abschnitte ? { ...zweiter, seitenBelassen: erster.grund } : erster;
}
