// Dossier: bibliothek/recherche/mietrecht-ausbau.md
import { parseISO, addDays, addMonths, differenceInMonths, lastDayOfMonth, isBefore, isAfter } from 'date-fns';
import type { Normverweis, Rechenschritt } from '../types/legal';
import { formatDatum, formatISO } from './datumsUtils';
import type { Kuendigungsart, MietInput, MietErgebnis, Mietobjekt, MietPartei, TerminQuelle } from '../types/mietrecht';
import { ORTSUEBLICHE_TERMINE } from '../data/mietTermine';
import { hinweisBedingteFeiertage, naechsterWerktag } from '../data/zpoFeiertage';
import { rechtsprechung } from '../data/verifikation';

// ─── Mietrecht: Kündigungstermine und -fristen (Art. 253 ff. OR) ──────────
//
// Kernalgorithmus (Konzept-Empfehlung 1): Objekttyp → Mindestfrist;
// Termin-Hierarchie Vertrag → Ortsgebrauch → gesetzliche Auffangregel;
// Zieltermin = frühester Termin mit Zugang ≤ (Termin − Frist); bei Verfehlen
// nächstmöglicher Termin (Art. 266a Abs. 2 OR).
//
// Art. 78 OR (Werktagsverschiebung) gilt WEDER für den spätesten Zustelltag
// NOCH für den Endtermin des Mietverhältnisses (F4-01, W2·30-RL-W1; Detail
// bei spaetesterZugangFuer). Angewandt wird er nur auf echte Fristenden
// (Zahlungsfrist Art. 257d, Anfechtung/Erstreckung Art. 273 OR).
//
// VERIFY: Wortlaute der zitierten OR-Artikel vor Produktivschaltung auf
// Fedlex SR 220 endkontrollieren; ortsübliche Termine sind Tatfrage.

const N_266a: Normverweis = { artikel: 'Art. 266a OR', bemerkung: 'Fristen/Termine; bei Verfehlen Wirkung auf den nächstmöglichen Termin (Abs. 2)' };
const N_266b: Normverweis = { artikel: 'Art. 266b OR', bemerkung: 'Unbewegliche Sachen/Fahrnisbauten: 3 Monate' };
const N_266c: Normverweis = { artikel: 'Art. 266c OR', bemerkung: 'Wohnungen: 3 Monate' };
const N_266d: Normverweis = { artikel: 'Art. 266d OR', bemerkung: 'Geschäftsräume: 6 Monate' };
const N_266e: Normverweis = { artikel: 'Art. 266e OR', bemerkung: 'Möblierte Zimmer/Einstellplätze: 2 Wochen auf Ende einer einmonatigen Mietdauer' };
const N_266f: Normverweis = { artikel: 'Art. 266f OR', bemerkung: 'Bewegliche Sachen: 3 Tage auf beliebigen Zeitpunkt' };
const N_266g: Normverweis = { artikel: 'Art. 266g OR', bemerkung: 'Wichtige Gründe: gesetzliche Frist auf beliebigen Zeitpunkt' };
const N_266i: Normverweis = { artikel: 'Art. 266i OR', bemerkung: 'Tod des Mieters: Erben mit gesetzlicher Frist auf nächsten gesetzlichen Termin' };
const N_266k: Normverweis = { artikel: 'Art. 266k OR', bemerkung: 'Bewegliche Sache zum privaten Gebrauch, gewerblich vermietet: Mieter mit 30 Tagen auf Ende einer dreimonatigen Mietdauer' };
const N_266l: Normverweis = { artikel: 'Art. 266l OR', bemerkung: 'Schriftform; Vermieter: amtlich genehmigtes Formular' };
const N_266m: Normverweis = { artikel: 'Art. 266m OR', bemerkung: 'Familienwohnung: Kündigung des Mieters nur mit Zustimmung des Ehegatten' };
const N_266n: Normverweis = { artikel: 'Art. 266n OR', bemerkung: 'Familienwohnung: separate Zustellung an beide Ehegatten' };
const N_266o: Normverweis = { artikel: 'Art. 266o OR', bemerkung: 'Nichtigkeit bei Formverstoss' };
const N_257d: Normverweis = { artikel: 'Art. 257d OR', bemerkung: 'Zahlungsverzug: Zahlungsfrist mindestens 10 Tage, bei Wohn- und Geschäftsräumen 30; Kündigung erst nach ihrem Ablauf' };
const N_257f: Normverweis = { artikel: 'Art. 257f OR', bemerkung: 'Pflichtverletzung: ≥ 30 Tage auf Monatsende (Abs. 3); fristlos bei vorsätzlich schwerer Schädigung (Abs. 4)' };
const N_261: Normverweis = { artikel: 'Art. 261 OR', bemerkung: 'Eigentümerwechsel: dringender Eigenbedarf, gesetzliche Frist auf nächsten gesetzlichen Termin' };
const N_273: Normverweis = { artikel: 'Art. 273 OR', bemerkung: 'Anfechtung/Erstreckung: 30 Tage ab Empfang (Schlichtungsbehörde)' };
const N_273a: Normverweis = { artikel: 'Art. 273a OR', bemerkung: 'Wohnung der Familie: auch der Ehegatte kann anfechten und die Erstreckung verlangen' };
const N_272a: Normverweis = { artikel: 'Art. 272a OR', bemerkung: 'Erstreckung ausgeschlossen (u.a. Art. 257d/257f/266h)' };
const N_77: Normverweis = { artikel: 'Art. 77 OR', bemerkung: 'Fristberechnung (Tage/Wochen/Monate)' };
const N_78: Normverweis = { artikel: 'Art. 78 OR', bemerkung: 'Letzter Fristtag an Sa/So/Feiertag → nächster Werktag (nur Fristwahrung)' };

const fmt = formatDatum;
const iso = formatISO;
const leq = (a: Date, b: Date) => !isAfter(a, b);

// Gesetzliche Mindestfrist je Objekt (Konzept-Übersichtstabelle).
const FRIST: Record<Mietobjekt, { monate?: number; tage?: number; norm: Normverweis }> = {
  wohnung: { monate: 3, norm: N_266c },
  geschaeftsraum: { monate: 6, norm: N_266d },
  unbewegliche_sache: { monate: 3, norm: N_266b },
  moebliertes_zimmer: { tage: 14, norm: N_266e },
  einstellplatz: { tage: 14, norm: N_266e },
  bewegliche_sache: { tage: 3, norm: N_266f },
};

// Gesetzliche Auffangregel: Ende einer X-monatigen Mietdauer ab Mietbeginn.
const AUFFANG_MONATE: Record<Mietobjekt, number> = {
  wohnung: 3, geschaeftsraum: 3, unbewegliche_sache: 6, moebliertes_zimmer: 1, einstellplatz: 1, bewegliche_sache: 0,
};

const OBJEKT_LABEL: Record<Mietobjekt, string> = {
  wohnung: 'Wohnräume', geschaeftsraum: 'Geschäftsräume', unbewegliche_sache: 'Unbewegliche Sache/Fahrnisbaute',
  moebliertes_zimmer: 'Möbliertes Zimmer', einstellplatz: 'Einstellplatz / ähnliche Einrichtung (gesondert vermietet)',
  bewegliche_sache: 'Bewegliche Sache',
};

/** Wohn- und Geschäftsräume im Sinn von Art. 253a, 257d, 257f, 266l–266o, 271 ff. OR.
 *  Das möblierte Zimmer ist Wohnraum: Art. 266e OR verkürzt nur Frist und Termin,
 *  keine der Schutznormen nimmt es aus. Die Botschaft vom 27.3.1985 (FF 1985 I 1402)
 *  zählt möblierte und unmöblierte Zimmer zu den Wohnräumen; so entschieden in GE
 *  (Mietkammer der Cour de justice, 9.11.2015, E. 2.1.2/2.2). Der gesondert
 *  vermietete Einstellplatz ist kein Raum zum Wohnen oder Arbeiten. */
export function istWohnOderGeschaeftsraum(objekt: Mietobjekt): boolean {
  return objekt === 'wohnung' || objekt === 'geschaeftsraum' || objekt === 'moebliertes_zimmer';
}

/** Kündigungsarten, die das Gesetz nur EINER Partei gibt: Vermieter (Art. 257d
 *  Abs. 2, 257f Abs. 3 OR), neuer Eigentümer (Art. 261 Abs. 2 OR), Erben des
 *  Mieters (Art. 266i OR), Mieter (Art. 266k OR). */
export const KUENDIGENDE_PARTEI: Partial<Record<Kuendigungsart, MietPartei>> = {
  zahlungsverzug: 'vermieter', pflichtverletzung: 'vermieter', eigenbedarf: 'vermieter',
  tod_mieter: 'mieter', konsumgueter: 'mieter',
};

// Art. 78 OR: fällt der LETZTE Tag einer Frist auf Sa/So/Feiertag, gilt der
// nächste Werktag (Samstag gleichgestellt, SR 173.110.3).
function werktagOderNaechster(d: Date, kanton: MietInput['kanton']): { tag: Date; verschoben: boolean } {
  const tag = naechsterWerktag(d, kanton);
  return { tag, verschoben: +tag !== +d };
}

// Spätester rechtzeitiger Zugang für einen Termin T — OHNE Art. 78 OR.
// Art. 78 Abs. 1 OR verschiebt nur den «Zeitpunkt der Erfüllung oder den
// letzten Tag einer Frist». Die Kündigungsfrist (Art. 266a Abs. 1, 266b–266e
// OR) endet am Termin; der späteste Zugangstag ist der Tag VOR ihrem Beginn,
// kein Fristende. Fällt er auf Sa/So/Feiertag, muss die Kündigung trotzdem an
// diesem Tag (bzw. früher) zugehen; ein Zugang am nächsten Werktag verkürzt
// die gesetzliche Mindestfrist und wirkt auf den nächstmöglichen Termin
// (Art. 266a Abs. 2 OR). BGE 148 III 126 E. 5.2.9 lässt die Anwendung von
// Art. 78 OR selbst auf ein vorwärts laufendes Probezeitende offen; eine
// BGer-Stütze für die Verschiebung des Zugangstags gibt es nicht (Prüfung
// Rechtslogik 23.9.2026, Befund F4-01 + Zweitprüfung V1).
// Quelle: Fedlex SR 220, Art. 77/78/266a–266e OR, Stand 1.1.2026,
// https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de (Wortlaut aus dem Repo-Cache public/normtext/bund/OR.json, abgerufen 14.9.2026).
// Monatsfristen: Es müssen FRIST volle Monate vor dem Termin liegen (Beispiel
// Konzept §E: Termin 31.12., 3 Monate → Zugang spätestens 30.9.). Gerechnet
// wird deshalb vom Folgetag des Termins zurück (Termin 30.6., 3 Monate →
// 31.3., NICHT 30.3. – addMonths allein klemmt am kürzeren Monat).
// Massgebend bleibt Art. 77 Abs. 1 Ziff. 3 OR vorwärts: Rechtzeitig ist jeder
// Zugang, ab dem die Monatsfrist spätestens am Termin endet. Bei Terminen am
// 29./30. klemmt die Rückrechnung an einem kurzen Monat einen Tag zu früh
// (Termin 29.5.: Zugang 28.2. + 3 Monate = 28.5., also rechtzeitig).
function spaetesterZugangFuer(T: Date, frist: { monate?: number; tage?: number }): Date {
  if (frist.monate == null) return addDays(T, -(frist.tage ?? 0));
  let tag = addDays(addMonths(addDays(T, 1), -frist.monate), -1);
  while (leq(addMonths(addDays(tag, 1), frist.monate), T)) tag = addDays(tag, 1);
  return tag;
}

// Ende der k-ten Mietdauer-Periode ab Mietbeginn: Tag vor dem gleichbezeichneten
// Tag (BGE 131 III 566 E. 3.3: Beginn 1.11. → 31.1., 30.4., 31.7., 31.10.).
// Bei Mietbeginn am 31. endet die Periode am Monatsende (31.1. + 3 Monate →
// 30.4.). Bis 25.12.2026 galt das auch für den 28.2. und den 30.4.: Aus dem
// 28.2. wurde so ein «Monat» bis 31.3. (32 Tage) statt bis 27.3.
function periodenEnde(beginn: Date, monate: number): Date {
  return beginn.getDate() === 31
    ? lastDayOfMonth(addMonths(beginn, monate))
    : addDays(addMonths(beginn, monate), -1);
}

// Offenlegung (§8): Für Mietbeginne ab dem 29. und am Monatsletzten gibt es,
// soweit ersichtlich, keine Rechtsprechung (Suche 25.12.2026).
function mietdauerAnnahme(beginn: Date): string | null {
  if (beginn.getDate() < 29 && +beginn !== +lastDayOfMonth(beginn)) return null;
  return `Mietbeginn ${fmt(beginn)} am Monatsende: Das Gesetz regelt nicht ausdrücklich, an welchem Tag eine Mietdauer dann endet; gerichtlich geklärt ist es, soweit ersichtlich, nicht. ` +
    (beginn.getDate() === 31
      ? 'Gerechnet ist bis zum letzten Tag des Monats; '
      : 'Gerechnet ist bis zum Tag vor dem gleichbezeichneten Tag (Art. 77 Abs. 1 Ziff. 3 OR sinngemäss); ') +
    'das Mietende kann um einzelne Tage abweichen. Ein vertraglich vereinbarter Termin geht vor (Art. 266a Abs. 1 OR).';
}

// Sicherung gegen Endlosschleifen bei der Terminsuche: Wird sie erreicht, kommt eine
// Meldung und nie ein Datum. Die längste Eingabe des Formulars (Frist 9999 Monate,
// ein Vertragstermin im Jahr) braucht rund 10 000 Schritte.
const MAX_SCHRITTE = 20_000;
/** Längste vereinbarte Frist, die gerechnet wird (über 800 Jahre). Ab einigen Millionen
 *  Monaten fiele die Rechnung aus dem Bereich gültiger Daten und käme nicht zum Ende (RV-177). */
export const HOECHSTE_FRIST_MONATE = 9999;
const nichtBerechenbar = () => new Error('Der Kündigungstermin ist mit diesen Angaben nicht berechenbar. Bitte Daten und vereinbarte Frist prüfen.');

/** Erstes Ende einer Mietdauer-Periode am oder nach dem Tag `ab`, als Zahl der Perioden. */
function ersteMietdauerAb(beginn: Date, periode: number, ab: Date): number {
  let k = Math.max(1, Math.floor(differenceInMonths(ab, beginn) / periode) - 1);
  while (isBefore(periodenEnde(beginn, k * periode), ab)) k++;
  return k;
}

// Kandidaten-Termine gemäss Quelle (aufsteigend, ab dem Zugangsmonat): so viele, bis
// der letzte rechtzeitig gekündigt ist, mindestens vier (Anzeige im Rechenweg). Bis
// 25.12.2026 brach die Liste nach 24 Terminen, 60 Monaten oder 600 Mietdauern ab: Ein
// Einstellplatz mit Mietbeginn vor mehr als 50 Jahren blieb ohne Ergebnis (RV-162).
function kandidaten(input: MietInput, quelle: TerminQuelle, zugang: Date, frist: { monate?: number; tage?: number }): Date[] {
  const out: Date[] = [];
  const genug = () => out.length >= 4 && leq(zugang, spaetesterZugangFuer(out[out.length - 1], frist));
  if (quelle === 'gesetzlich') {
    if (!input.mietbeginn) throw new Error('Für die gesetzliche Auffangregel wird der Mietbeginn benötigt.');
    const beginn = parseISO(input.mietbeginn);
    const periode = AUFFANG_MONATE[input.objekt] || 3;
    const k0 = ersteMietdauerAb(beginn, periode, zugang);
    for (let i = 0; i < MAX_SCHRITTE; i++) {
      out.push(periodenEnde(beginn, (k0 + i) * periode));
      if (genug()) return out;
    }
    throw nichtBerechenbar();
  }
  // Monatsenden-Quellen
  let erlaubt: (monat: number) => boolean;
  if (quelle === 'vertraglich_monate') {
    const set = new Set(input.vertragsTermineMonate ?? []);
    if (set.size === 0) throw new Error('Bitte die vertraglich vereinbarten Kündigungstermine (Monate) angeben.');
    erlaubt = (m) => set.has(m);
  } else if (quelle === 'jedes_monatsende') {
    erlaubt = (m) => !(input.dezemberAusgeschlossen && m === 12);
  } else {
    // ortsüblich
    const o = ORTSUEBLICHE_TERMINE[input.kanton];
    if (o.typ === 'monatsenden') { const set = new Set(o.monate); erlaubt = (m) => set.has(m); }
    else if (o.typ === 'monatsende_ausser_dez') erlaubt = (m) => m !== 12;
    else throw new Error('ORTSGEBRAUCH_UNBEKANNT');
  }
  for (let i = 0; i < MAX_SCHRITTE; i++) {
    const t = lastDayOfMonth(addMonths(zugang, i));
    if (erlaubt(t.getMonth() + 1)) out.push(t);
    if (genug()) return out;
  }
  throw nichtBerechenbar();
}

const UNGEPRUEFT = ' Vorausgesetzt ist, dass die Zahlungsfrist beim Aussprechen der Kündigung abgelaufen war (Art. 257d OR); ohne Zugang der Zahlungsaufforderung ist das nicht geprüft.';

// ─── Hauptfunktion ────────────────────────────────────────────────────────

export function berechneMietkuendigung(eingabe: MietInput): MietErgebnis {
  const r = rechneMietkuendigung(eingabe);
  if (r.status !== 'ok' || !geschaeftsraumOhneSeparateZustellung(eingabe)) return r;
  // Weder das Mietende noch die Nichtigkeit steht fest: kein Datum als Feld (Kachel,
  // Kalender, Export), das bedingte Ende nur im Satz.
  return {
    ...r,
    status: 'gueltigkeit_offen',
    ergebnis:
      'Gültigkeit offen: Die Kündigung wurde den Ehegatten oder Partnern nicht separat zugestellt (Art. 266n OR). ' + NICHTIG_JE_NACH_ANZEIGE +
      ` Der Mieter sollte sie vorsorglich bis ${r.anfechtungBis} anfechten (Art. 273 OR). Ist sie gültig, endet das Mietverhältnis am ${r.endtermin}.` +
      (r.ergebnis.endsWith(UNGEPRUEFT) ? UNGEPRUEFT : ''),
    normverweise: [N_266n, N_266o, N_273, ...r.normverweise.filter((n) => n !== N_273)],
    endtermin: undefined, endterminISO: undefined, spaetesterZugang: undefined, verfehlterTermin: undefined,
  };
}

// BGE 137 III 208 E. 2.4/2.5: Die Kündigung ohne separate Zustellung ist nach Art. 266o
// OR nichtig. Wer die Familienwohnung während der Mietdauer verlegt, muss das dem
// Vermieter anzeigen; ohne Anzeige war die Berufung auf die Nichtigkeit im beurteilten
// Fall (Geschäftsräume, Erwerb in der Zwangsversteigerung) rechtsmissbräuchlich.
const NICHTIG_JE_NACH_ANZEIGE =
  'Wusste der Vermieter, dass die Familie in den Räumen wohnt, ist sie nichtig (Art. 266o OR). Ist die Familie erst während der Mietdauer eingezogen und hat der Mieter ' +
  'das nicht angezeigt, kann es rechtsmissbräuchlich sein, sich auf die Nichtigkeit zu berufen (BGE 137 III 208 E. 2.4 und 2.5).';

const geschaeftsraumOhneSeparateZustellung = (input: MietInput): boolean =>
  input.objekt === 'geschaeftsraum' && input.familienwohnung === true && input.separateZustellung === false
  && (KUENDIGENDE_PARTEI[input.kuendigungsart] ?? input.partei) === 'vermieter';

function rechneMietkuendigung(eingabe: MietInput): MietErgebnis {
  // Kündigt nach Gesetz nur eine Partei, gilt sie — auch bei anderer Eingabe.
  const input: MietInput = { ...eingabe, partei: KUENDIGENDE_PARTEI[eingabe.kuendigungsart] ?? eingabe.partei };
  const rechenweg: Rechenschritt[] = [];
  const annahmen: string[] = [];
  const warnungen: string[] = [];

  const zugang = parseISO(input.zugang);
  if ([input.zugang, input.mietbeginn].some((d) => d && isNaN(+parseISO(d)))) throw nichtBerechenbar();
  const istRaum = istWohnOderGeschaeftsraum(input.objekt);

  // Art. 266m Abs. 1 / 273a Abs. 1 OR: «Dient die gemietete Sache als Wohnung der
  // Familie». Massgebend ist der Gebrauch, nicht die Objektart: Geschäftsräume, in
  // denen die Familie auch wohnt, sind geschützt (BGE 137 III 208 E. 2.3).
  const istFamilienwohnung = istRaum && input.familienwohnung === true;

  // ── Form / Nichtigkeit (Wohn-/Geschäftsräume, Art. 266l–266o) ──
  if (istRaum && ['ordentlich', 'zahlungsverzug', 'pflichtverletzung', 'wichtige_gruende', 'eigenbedarf'].includes(input.kuendigungsart)) {
    const maengel: string[] = [];
    if (input.partei === 'vermieter' && input.amtlichesFormular === false) {
      maengel.push('Vermieterkündigung ohne amtlich genehmigtes Formular (Art. 266l Abs. 2 OR)');
    }
    // Bei Geschäftsräumen steht die Nichtigkeit unter Vorbehalt (berechneMietkuendigung).
    const zustellungOffen = geschaeftsraumOhneSeparateZustellung(input);
    const ohneSeparateZustellung = istFamilienwohnung && input.partei === 'vermieter' && input.separateZustellung === false;
    if (ohneSeparateZustellung && !zustellungOffen) {
      maengel.push('Familienwohnung: keine separate Zustellung an beide Ehegatten/Partner (Art. 266n OR)');
    }
    if (istFamilienwohnung && input.partei === 'mieter' && input.zustimmungEhegatte === false) {
      maengel.push('Familienwohnung: Kündigung des Mieters ohne ausdrückliche Zustimmung des Ehegatten/Partners (Art. 266m OR)');
    }
    if (maengel.length > 0) {
      rechenweg.push({
        beschreibung: 'Formprüfung (Art. 266l–266o OR)',
        zwischenergebnis: `Formverstoss: ${maengel.join('; ')}. Die Kündigung ist NICHTIG (Art. 266o OR) und entfaltet keine Wirkung.`,
        normen: [N_266l, N_266m, N_266n, N_266o],
        rechtsprechung: [rechtsprechung('BGE_137_III_208')],
      });
      warnungen.push('Eine nichtige Kündigung kann formgerecht wiederholt werden; Fristen laufen erst ab der neuen, gültigen Kündigung.');
      if (zustellungOffen) {
        warnungen.push('Ausserdem fehlt die separate Zustellung an beide Ehegatten/Partner (Art. 266n OR). Bei einer neuen Kündigung ist auch sie nötig, weil die Familie in den Räumen wohnt (BGE 137 III 208 E. 2.3).');
      }
      if (ohneSeparateZustellung && maengel.length === 1 && !zustellungOffen) {
        warnungen.push(
          'Ist die Familie erst während der Mietdauer eingezogen und hat der Mieter das dem Vermieter nicht angezeigt, kann es rechtsmissbräuchlich sein, sich auf die Nichtigkeit zu berufen ' +
          `(BGE 137 III 208 E. 2.4 und 2.5, zu Geschäftsräumen). Vorsorglich die Kündigung bis ${fmt(werktagOderNaechster(addDays(zugang, 30), input.kanton).tag)} anfechten (Art. 273 OR).`,
        );
      }
      return {
        ergebnis: 'Die Kündigung ist NICHTIG (Art. 266o OR): ' + maengel.join('; ') + '.',
        status: 'nichtig',
        rechenweg, annahmen, warnungen,
        normverweise: [N_266l, N_266o],
        zugangISO: iso(zugang),
      };
    }
    if (zustellungOffen) {
      rechenweg.push({
        beschreibung: 'Formprüfung (Art. 266l–266o OR)',
        zwischenergebnis:
          'Die Familie wohnt in den Geschäftsräumen; der Schutz der Familienwohnung gilt auch dort (BGE 137 III 208 E. 2.3). Die separate Zustellung an beide Ehegatten/Partner fehlt (Art. 266n OR). ' +
          NICHTIG_JE_NACH_ANZEIGE + ' Die folgenden Schritte gelten für den Fall, dass die Kündigung gültig ist.',
        normen: [N_266n, N_266o],
        rechtsprechung: [rechtsprechung('BGE_137_III_208')],
      });
    }
  }

  rechenweg.push({
    beschreibung: 'Zugang der Kündigung',
    zwischenergebnis:
      `Zugang am ${fmt(zugang)} (absolute Empfangstheorie: massgeblich ist der Eintritt in den Machtbereich des Empfängers; ` +
      'bei eingeschriebener Sendung mit Abholungseinladung in der Regel der Folgetag der Einladung. Die zivilprozessuale ' +
      '7-Tage-Zustellfiktion gilt im materiellen Recht NICHT).',
    normen: [],
    rechtsprechung: [rechtsprechung('BGE_137_III_208'), rechtsprechung('BGE_140_III_244')],
  });

  // ── Sonderpfade ohne Terminsuche ──
  const frist = FRIST[input.objekt];

  if (input.kuendigungsart === 'wichtige_gruende') {
    const ende = frist.monate != null ? addMonths(zugang, frist.monate) : addDays(zugang, frist.tage ?? 0);
    rechenweg.push({
      beschreibung: 'Ausserordentliche Kündigung aus wichtigen Gründen (Art. 266g OR)',
      zwischenergebnis:
        `Kündigung mit der GESETZLICHEN Frist (${frist.monate != null ? `${frist.monate} Monate` : `${frist.tage} Tage`}) auf einen ` +
        `BELIEBIGEN Zeitpunkt: Ende am ${fmt(ende)} (Art. 77 OR: gleichbezeichneter Tag; Praxis BGer 5A_691/2023: Anknüpfung am Ereignistag). ` +
        'Voraussetzung ist die Unzumutbarkeit der Vertragserfüllung – die Rechtsprechung ist streng; der Richter regelt die vermögensrechtlichen Folgen (Abs. 2).',
      normen: [N_266g, N_77],
      rechtsprechung: [rechtsprechung('BGer_4C_375_2000'), rechtsprechung('BGer_5A_691_2023')],
    });
    warnungen.push('Wichtige Gründe (Art. 266g OR) sind restriktiv anerkannt (z. B. ernsthafte Krankheit); blosse berufliche Versetzung genügt nach der Praxis nicht.');
    return abschluss(input, zugang, ende, undefined, undefined, rechenweg, annahmen, warnungen, [N_266g, N_77]);
  }

  if (input.kuendigungsart === 'zahlungsverzug' || input.kuendigungsart === 'pflichtverletzung') {
    let zahlungsfristEnde: Date | undefined;
    let zahlungsfristRoh: Date | undefined;
    if (input.kuendigungsart === 'zahlungsverzug' && input.zahlungsaufforderungZugang) {
      const za = parseISO(input.zahlungsaufforderungZugang);
      // Bug-Audit 19.6.2026 (H4): Art. 257d Abs. 1 OR — «mindestens zehn Tage, bei
      // Wohn- und Geschäftsräumen mindestens 30 Tage». Nicht-Raum-Objekte: 10 Tage.
      const zfTage = istRaum ? 30 : 10;
      const zfRoh = addDays(za, zfTage);
      const zf = werktagOderNaechster(zfRoh, input.kanton);
      zahlungsfristEnde = zf.tag;
      zahlungsfristRoh = zfRoh;
      rechenweg.push({
        beschreibung: 'Stufe 1 – Zahlungsfrist (Art. 257d Abs. 1 OR)',
        zwischenergebnis:
          `Zugang der Zahlungsaufforderung am ${fmt(za)} (RELATIVE Empfangstheorie – der ganze Fristbeginn muss dem Mieter zugutekommen). ` +
          `Zahlungsfrist mindestens ${zfTage} Tage: läuft bis ${fmt(zahlungsfristEnde)}${zf.verschoben ? ' (Art. 78 OR: Verschiebung auf den nächsten Werktag)' : ''}. ` +
          `Mit Androhung der Kündigung${istRaum ? '; bei Familienwohnung separat an beide Ehegatten (Art. 266n OR)' : ''}.`,
        normen: [N_257d, N_77, N_78],
        rechtsprechung: [rechtsprechung('BGE_119_II_147')],
      });
      annahmen.push(
        `Gerechnet ist die gesetzliche Mindestfrist von ${zfTage} Tagen; hat der Vermieter eine längere Zahlungsfrist gesetzt, gilt diese.`,
        leq(zugang, zahlungsfristEnde)
          ? 'Der Vermieter hat die Kündigung vor Ablauf der Zahlungsfrist ausgesprochen; das folgt aus den eingegebenen Daten.'
          : 'Der Mieter hat innert der Zahlungsfrist nicht bezahlt, und der Vermieter hat die Kündigung erst nach ihrem Ablauf ausgesprochen, nicht nur zugestellt.',
      );
      if (input.objekt === 'moebliertes_zimmer') {
        annahmen.push('Möbliertes Zimmer: Als Wohnraum gilt die Zahlungsfrist von 30 Tagen (Art. 257d Abs. 1 OR). Ob wegen der kurzen Kündigungsfrist von Art. 266e OR zehn Tage genügen, hat ein kantonales Gericht offengelassen; höchstrichterlich geklärt ist es, soweit ersichtlich, nicht.');
      }
    }
    const norm = input.kuendigungsart === 'zahlungsverzug' ? N_257d : N_257f;
    warnungen.push('Die Erstreckung des Mietverhältnisses ist bei Kündigung nach Art. 257d/257f OR ausgeschlossen (Art. 272a OR).');

    // Art. 257d Abs. 2 OR: gekündigt werden kann erst, wenn der Mieter «innert der
    // gesetzten Frist» nicht bezahlt hat. BGE 119 II 147 E. 3: Ablauf abwarten;
    // BGE 121 III 156 E. 1c/aa (Änderung von BGE 119 II 147 E. 4): fehlt eine
    // Voraussetzung, ist die Kündigung unwirksam, nicht bloss anfechtbar.
    if (zahlungsfristEnde && leq(zugang, zahlungsfristEnde)) {
      const ab = fmt(addDays(zahlungsfristEnde, 1));
      rechenweg.push({
        beschreibung: 'Stufe 2 – Kündigung vor Ablauf der Zahlungsfrist (Art. 257d Abs. 2 OR)',
        zwischenergebnis:
          `Zugang der Kündigung ${fmt(zugang)}, Zahlungsfrist bis ${fmt(zahlungsfristEnde)}: Der Vermieter muss den Ablauf der Zahlungsfrist abwarten, bevor er kündigt. ` +
          'Die verfrühte Kündigung ist unwirksam und gilt auch nicht für einen späteren Termin. Der Mieter kann das ohne Anfechtung innert 30 Tagen geltend machen. ' +
          (istRaum ? 'Die Anfechtungsfrist im nächsten Schritt gilt für andere Einwände und ist vorsorglich zu beachten. ' : '') +
          `Hat er bis zum Ablauf der Frist nicht bezahlt, kann der Vermieter ab dem ${ab} neu kündigen.`,
        normen: [N_257d],
        rechtsprechung: [rechtsprechung('BGE_119_II_147'), rechtsprechung('BGE_121_III_156')],
      });
      warnungen.push('Hat der Mieter den Rückstand auch später nicht bezahlt, kann es rechtsmissbräuchlich sein, sich auf die verfrühte Kündigung zu berufen (Art. 2 ZGB; BGer 4A_333/2022 E. 4.3).');
      return {
        ...abschluss(input, zugang, undefined, undefined, zahlungsfristEnde, rechenweg, annahmen, warnungen, [norm, N_272a, N_77], true, undefined, zahlungsfristRoh),
        status: 'unwirksam',
        ergebnis:
          `Die Kündigung ist UNWIRKSAM: Sie ging am ${fmt(zugang)} zu, vor Ablauf der Zahlungsfrist am ${fmt(zahlungsfristEnde)} (Art. 257d OR). ` +
          `Das Mietverhältnis dauert fort; eine neue Kündigung ist ab dem ${ab} möglich, wenn der Mieter bis dahin nicht bezahlt hat.`,
      };
    }
    const fristUngeprueft = input.kuendigungsart === 'zahlungsverzug' && !zahlungsfristEnde;
    if (fristUngeprueft) {
      warnungen.push(`Ohne den Zugang der Zahlungsaufforderung ist nicht geprüft, ob die Zahlungsfrist von mindestens ${istRaum ? 30 : 10} Tagen abgelaufen war. Eine vorher ausgesprochene Kündigung ist unwirksam (Art. 257d OR; BGE 119 II 147 E. 3, BGE 121 III 156 E. 1c).`);
    }

    // Andere Sachen: «fristlos» (Art. 257d Abs. 2, 257f Abs. 3 OR) — Ende mit dem Zugang.
    if (!istRaum) {
      rechenweg.push({
        beschreibung: `Fristlose Kündigung (${input.kuendigungsart === 'zahlungsverzug' ? 'Art. 257d Abs. 2' : 'Art. 257f Abs. 3'} OR)`,
        zwischenergebnis: `Kein Wohn- oder Geschäftsraum: Der Vermieter kann fristlos kündigen. Das Mietverhältnis endet mit dem Zugang am ${fmt(zugang)}.`,
        normen: [norm],
      });
      const r = abschluss(input, zugang, zugang, undefined, zahlungsfristEnde, rechenweg, annahmen, warnungen, [norm, N_77], true, undefined, zahlungsfristRoh);
      return fristUngeprueft ? { ...r, ergebnis: r.ergebnis + UNGEPRUEFT } : r;
    }
    const basis = addDays(zugang, 30);
    const ende = lastDayOfMonth(basis); // stets ≥ basis → «30 Tage auf Ende eines Monats» gewahrt
    rechenweg.push({
      beschreibung: input.kuendigungsart === 'zahlungsverzug'
        ? 'Stufe 2 – Kündigung (Art. 257d Abs. 2 OR)'
        : 'Kündigung nach schriftlicher Mahnung (Art. 257f Abs. 3 OR)',
      zwischenergebnis:
        `Bei Wohn-/Geschäftsräumen: Kündigung mit mindestens 30 Tagen auf das Ende eines Monats. ` +
        `Zugang ${fmt(zugang)} + 30 Tage = ${fmt(basis)} → wirksam auf ${fmt(ende)}.` +
        (input.kuendigungsart === 'pflichtverletzung' ? ' Bei vorsätzlicher schwerer Schädigung ist die fristlose Kündigung möglich (Abs. 4).' : ''),
      normen: [norm, N_77],
    });
    const r = abschluss(input, zugang, ende, undefined, zahlungsfristEnde, rechenweg, annahmen, warnungen, [norm, N_272a, N_77], true, undefined, zahlungsfristRoh);
    return fristUngeprueft ? { ...r, ergebnis: r.ergebnis + UNGEPRUEFT } : r;
  }

  if (input.kuendigungsart === 'konsumgueter') {
    if (input.objekt !== 'bewegliche_sache') {
      throw new Error('Art. 266k OR gilt nur für bewegliche Sachen, die dem privaten Gebrauch des Mieters dienen und gewerblich vermietet werden, nicht für Wohnungen und andere unbewegliche Sachen.');
    }
    if (!input.mietbeginn) throw new Error('Art. 266k OR: Bitte den Mietbeginn angeben (Ende einer dreimonatigen Mietdauer).');
    const beginn = parseISO(input.mietbeginn);
    const fruehestens = addDays(zugang, 30);
    const ende = periodenEnde(beginn, ersteMietdauerAb(beginn, 3, fruehestens) * 3);
    rechenweg.push({
      beschreibung: 'Konsumgütermiete (Art. 266k OR)',
      zwischenergebnis:
        `Der Mieter kann mit mindestens 30 Tagen auf das Ende einer dreimonatigen Mietdauer kündigen – auch bei längerer vereinbarter Dauer; ` +
        `der Vermieter hat keinen Entschädigungsanspruch. Zugang ${fmt(zugang)} + 30 Tage = ${fmt(fruehestens)} → Ende am ${fmt(ende)}.`,
      normen: [N_266k, N_77],
    });
    annahmen.push('Die Sache dient dem privaten Gebrauch des Mieters und wird vom Vermieter im Rahmen seiner gewerblichen Tätigkeit vermietet (Art. 266k OR); sonst gilt Art. 266f OR (drei Tage).');
    const dauer = mietdauerAnnahme(beginn);
    if (dauer) annahmen.push(dauer);
    return abschluss(input, zugang, ende, undefined, undefined, rechenweg, annahmen, warnungen, [N_266k, N_77], true);
  }

  // ── Ordentliche Kündigung / Tod / Eigenbedarf (Terminsuche) ──

  // Frist bestimmen (Art. 266a Abs. 1: länger zulässig, kürzer nichtig).
  let fristEff = { ...frist };
  const sonderGesetzlich = input.kuendigungsart === 'tod_mieter' || input.kuendigungsart === 'eigenbedarf';
  if (!sonderGesetzlich && frist.monate != null && input.vereinbarteFristMonate != null) {
    if (!Number.isInteger(input.vereinbarteFristMonate)) throw new Error('Bitte die vereinbarte Kündigungsfrist in ganzen Monaten angeben.');
    if (input.vereinbarteFristMonate > HOECHSTE_FRIST_MONATE) throw nichtBerechenbar();
    if (input.vereinbarteFristMonate < frist.monate) {
      warnungen.push(
        `Die vereinbarte Frist von ${input.vereinbarteFristMonate} Monaten unterschreitet das gesetzliche Minimum von ${frist.monate} Monaten ` +
        'und ist insoweit NICHTIG (Art. 266a Abs. 1 OR) – gerechnet wird mit dem Minimum.',
      );
    } else if (input.vereinbarteFristMonate > frist.monate) {
      fristEff = { ...frist, monate: input.vereinbarteFristMonate };
      annahmen.push(`Vereinbarte (längere) Kündigungsfrist: ${input.vereinbarteFristMonate} Monate (zulässig, Art. 266a Abs. 1 OR); Symmetrie für beide Parteien unterstellt.`);
    }
  }
  const sonderNorm = input.kuendigungsart === 'tod_mieter' ? N_266i : input.kuendigungsart === 'eigenbedarf' ? N_261 : null;
  if (sonderGesetzlich && sonderNorm) {
    annahmen.push(`Es gilt die GESETZLICHE Frist auf den nächsten GESETZLICHEN Termin – auch bei längerer Vertragsdauer/-frist (${sonderNorm.artikel}); Vertragstermine bleiben unbeachtlich.`);
  }
  rechenweg.push({
    beschreibung: 'Objekt und Kündigungsfrist',
    zwischenergebnis:
      `${OBJEKT_LABEL[input.objekt]}: Frist ${fristEff.monate != null ? `${fristEff.monate} Monate` : `${fristEff.tage} Tage`} ` +
      `(gesetzliches Minimum ${frist.monate != null ? `${frist.monate} Monate` : `${frist.tage} Tage`}, ${frist.norm.artikel}).`,
    normen: sonderNorm ? [sonderNorm, frist.norm, N_266a] : [frist.norm, N_266a],
  });

  // Bewegliche Sachen: kein Termin (Art. 266f).
  if (input.objekt === 'bewegliche_sache') {
    const ende = addDays(zugang, 3);
    rechenweg.push({
      beschreibung: 'Bewegliche Sachen (Art. 266f OR)',
      zwischenergebnis: `Kündigung mit 3 Tagen auf einen beliebigen Zeitpunkt: Ende am ${fmt(ende)} (Tag des Zugangs wird nicht mitgezählt, Art. 77 Abs. 1 Ziff. 1 OR).`,
      normen: [N_266f, N_77],
    });
    return abschluss(input, zugang, ende, undefined, undefined, rechenweg, annahmen, warnungen, [N_266f, N_77], true);
  }

  // Termin-Quelle (Hierarchie: Vertrag → Ortsgebrauch → Auffangregel).
  let quelle: TerminQuelle = sonderGesetzlich
    ? (ORTSUEBLICHE_TERMINE[input.kanton].typ === 'unbekannt' || ORTSUEBLICHE_TERMINE[input.kanton].typ === 'keine' ? 'gesetzlich' : 'ortsueblich')
    : input.terminQuelle ?? 'ortsueblich';
  if (frist.norm === N_266e && quelle === 'ortsueblich') quelle = 'gesetzlich'; // Art. 266e: Ende einer einmonatigen Mietdauer

  let liste: Date[];
  try {
    liste = kandidaten(input, quelle, zugang, fristEff);
  } catch (e) {
    if ((e as Error).message === 'ORTSGEBRAUCH_UNBEKANNT') {
      const o = ORTSUEBLICHE_TERMINE[input.kanton];
      warnungen.push(
        (o.typ === 'keine'
          ? `Kanton ${input.kanton}: keine ortsüblichen Kündigungstermine` +
            (o.hinweis ? ` (${o.hinweis})` : '')
          : `Kanton ${input.kanton}: ortsübliche Termine in der hinterlegten Tabelle nicht belegt${o.hinweis ? ` (${o.hinweis})` : ''}`) +
        ' – es gilt die gesetzliche Auffangregel.',
      );
      quelle = 'gesetzlich';
      liste = kandidaten(input, quelle, zugang, fristEff);
    } else {
      throw e;
    }
  }

  if (quelle === 'gesetzlich' && input.mietbeginn) {
    const dauer = mietdauerAnnahme(parseISO(input.mietbeginn));
    if (dauer) annahmen.push(dauer);
  }
  if (!sonderGesetzlich && input.vereinbarteFristMonate == null && !['wohnung', 'geschaeftsraum'].includes(input.objekt)) {
    annahmen.push('Gerechnet mit der gesetzlichen Frist; eine vereinbarte längere Frist oder ein anderer vereinbarter Termin geht vor (Art. 266a Abs. 1 OR).');
  }

  const quelleText =
    quelle === 'vertraglich_monate' ? `vertraglich vereinbarte Termine (Monatsenden: ${(input.vertragsTermineMonate ?? []).join(', ')})`
    : quelle === 'jedes_monatsende' ? `Vertragsklausel «auf jedes Monatsende»${input.dezemberAusgeschlossen ? ' (ausser 31. Dezember)' : ''} – verdrängt den Ortsgebrauch`
    : quelle === 'ortsueblich' ? `ortsübliche Termine im Kanton ${input.kanton} (Tatfrage – verbindliche Auskunft: Schlichtungsbehörde/Gemeinde)`
    : `gesetzliche Auffangregel: Ende einer ${AUFFANG_MONATE[input.objekt]}-monatigen Mietdauer ab Mietbeginn ${input.mietbeginn ? input.mietbeginn.split('-').reverse().join('.') : ''}`;
  const ortHinweis = quelle === 'ortsueblich' ? ORTSUEBLICHE_TERMINE[input.kanton] : null;

  rechenweg.push({
    beschreibung: 'Kündigungstermine (Hierarchie: Vertrag → Ortsgebrauch → Gesetz)',
    zwischenergebnis:
      `Massgebend: ${quelleText}.` + (ortHinweis && 'hinweis' in ortHinweis && ortHinweis.hinweis ? ` Hinweis: ${ortHinweis.hinweis}` : '') +
      ` Nächste Termine: ${liste.slice(0, 4).map(fmt).join(', ')} …`,
    normen: [N_266a, frist.norm],
  });

  // Frühester Termin, für den der Zugang rechtzeitig war.
  let endtermin: Date | null = null;
  let spaetester: Date | null = null;
  let verfehlter: Date | null = null; // letzter verpasster Termin, unmittelbar vor dem Ersatztermin (RV-40)
  for (const T of liste) {
    const s = spaetesterZugangFuer(T, fristEff);
    if (leq(zugang, s)) { endtermin = T; spaetester = s; break; }
    verfehlter = T;
  }
  if (!endtermin || !spaetester) throw nichtBerechenbar();
  const spaetesterRuhetag = werktagOderNaechster(spaetester, input.kanton).verschoben;

  rechenweg.push({
    beschreibung: 'Fristwahrung und wirksamer Endtermin',
    zwischenergebnis:
      (verfehlter
        ? `Für den vorangehenden Termin ${fmt(verfehlter)} wäre der Zugang spätestens am ${fmt(spaetesterZugangFuer(verfehlter, fristEff))} nötig gewesen – verfehlt. ` +
          `Die Kündigung ist deswegen NICHT ungültig, sie wirkt auf den nächstmöglichen Termin (Art. 266a Abs. 2 OR). `
        : '') +
      `Wirksamer Endtermin: ${fmt(endtermin)}. Spätester rechtzeitiger Zugang dafür: ${fmt(spaetester)}` +
      (spaetesterRuhetag ? ' (fällt auf Sa/So/Feiertag – die Kündigung muss trotzdem spätestens an diesem Tag zugehen)' : '') +
      '. Art. 78 OR verschiebt diesen Zugangstag NICHT auf den nächsten Werktag: Er liegt vor Beginn der Kündigungsfrist und ist weder Erfüllungszeitpunkt noch letzter Tag einer Frist (Art. 266a Abs. 1 OR). ' +
      'Auch der ENDTERMIN wird nicht verschoben, wenn er auf ein Wochenende fällt.',
    normen: verfehlter ? [N_266a, N_77, N_78] : [N_77, N_78],
  });

  return abschluss(input, zugang, endtermin, spaetester, undefined, rechenweg, annahmen, warnungen,
    [...(sonderNorm ? [sonderNorm] : []), frist.norm, N_266a, N_77, N_78], false, verfehlter ?? undefined);
}

// ─── Gemeinsamer Abschluss: Anfechtung/Erstreckung + Ergebnisobjekt ───────

function abschluss(
  input: MietInput,
  zugang: Date,
  endtermin: Date | undefined,
  spaetesterZugang: Date | undefined,
  zahlungsfristEnde: Date | undefined,
  rechenweg: Rechenschritt[],
  annahmen: string[],
  warnungen: string[],
  normverweise: Normverweis[],
  erstreckungAusgeschlossen = false,
  verfehlter?: Date,
  zahlungsfristRoh?: Date,
): MietErgebnis {
  const istRaum = istWohnOderGeschaeftsraum(input.objekt);
  let anfechtungBis: Date | undefined;
  let anfechtungRoh: Date | undefined;
  let erstreckungBis: Date | undefined;

  if (istRaum && input.partei === 'vermieter') {
    const familienwohnung = input.familienwohnung === true;
    anfechtungRoh = addDays(zugang, 30);
    const grenze = werktagOderNaechster(anfechtungRoh, input.kanton).tag;
    anfechtungBis = grenze;
    if (!erstreckungAusgeschlossen) erstreckungBis = grenze;
    rechenweg.push({
      beschreibung: 'Rechte des Mieters: Anfechtung und Erstreckung (Art. 273 OR)',
      zwischenergebnis:
        `Anfechtung der Kündigung bei der Schlichtungsbehörde innert 30 Tagen nach Empfang: bis ${fmt(grenze)} (Verwirkungsfrist; Art. 78 OR angewandt). ` +
        (erstreckungAusgeschlossen
          ? 'Eine ERSTRECKUNG ist bei dieser Kündigungsart ausgeschlossen (Art. 272a OR).'
          : `Erstreckungsbegehren (unbefristetes Verhältnis) ebenfalls innert 30 Tagen: bis ${fmt(grenze)} (Höchstdauer: Wohnräume 4, Geschäftsräume 6 Jahre, Art. 272b OR).`) +
        (familienwohnung
          ? ' Bei der Wohnung der Familie stehen diese Rechte auch dem Ehegatten und bei eingetragener Partnerschaft der Partnerin oder dem Partner zu (Art. 273a OR).'
          : ''),
      normen: [N_273, ...(erstreckungAusgeschlossen ? [N_272a] : []), ...(familienwohnung ? [N_273a] : [])],
      rechtsprechung: [rechtsprechung('BGer_5A_691_2023')],
    });
    if (familienwohnung) normverweise.push(N_273a);
  }

  annahmen.push(
    'Unbefristetes Mietverhältnis (befristete enden ohne Kündigung durch Zeitablauf, Art. 266 OR).',
    `Kündigende Partei: ${input.partei === 'vermieter' ? 'Vermieter' : 'Mieter'}; Kanton ${input.kanton} (Feiertage für Art. 78 OR).`,
    'Zugang nach absoluter Empfangstheorie; A-Post-Plus-Zustellung ist auch samstags möglich.',
  );
  // Einordnung, die vom Sachverhalt abhängt (§8).
  if (input.objekt === 'wohnung' || input.objekt === 'moebliertes_zimmer') {
    annahmen.push(
      (input.objekt === 'moebliertes_zimmer' ? 'Das möblierte Zimmer dient zum Wohnen und gilt als Wohnraum. ' : '') +
      'Keine Ferienwohnung, die für höchstens drei Monate gemietet ist: Für sie gelten die Bestimmungen über Wohn- und Geschäftsräume nicht (Art. 253a Abs. 2 OR).',
    );
  }
  if (input.objekt === 'einstellplatz') {
    annahmen.push('Der Platz ist gesondert vermietet. Überlässt ihn der Vermieter zusammen mit Wohn- oder Geschäftsräumen, gelten deren Bestimmungen, auch bei getrennten Verträgen (Art. 253a Abs. 1 OR; BGE 125 III 231 E. 2).');
  }
  warnungen.push(
    'Ortsübliche Termine sind eine TATFRAGE und variieren teils nach Gemeinde – verbindliche Auskunft erteilt die Schlichtungsbehörde bzw. die Gemeinde.',
    'Bei Wohn-/Geschäftsräumen: Schriftform; Vermieterkündigung nur mit amtlich genehmigtem Formular; Familienwohnung mit Sonderschutz (Art. 266l–266n OR) – Verstoss macht die Kündigung nichtig (Art. 266o OR).',
  );
  // RL-22-Nachzug: Art. 78 OR («staatlich anerkannter Feiertag») — kantonale
  // Sonderfeiertage nur für bestimmte Verfahren (NE-Schliesstage, SO 1. Mai)
  // zählen nicht; Warnung, wenn einer ein berechnetes Fristende verschieben würde.
  // RL-23 (Q5): ab dem ROHEN Ende gerechnet — nur so ist auch ein gezählter, aber
  // unsicherer Tag (GL 2.1.) erkennbar, über den Art. 78 OR schon verschoben hat.
  for (const ende of [zahlungsfristRoh ?? zahlungsfristEnde, anfechtungRoh ?? anfechtungBis]) {
    const h = ende ? hinweisBedingteFeiertage(ende, input.kanton) : null;
    if (h && !warnungen.includes(h)) warnungen.push(h);
  }

  const ergebnisText = endtermin
    ? `Das Mietverhältnis endet am ${fmt(endtermin)}.` +
      (spaetesterZugang ? ` Spätester rechtzeitiger Zugang für diesen Termin: ${fmt(spaetesterZugang)}.` : '') +
      (verfehlter ? ` Für den vorangehenden Termin ${fmt(verfehlter)} ging die Kündigung zu spät zu (Art. 266a Abs. 2 OR).` : '')
    : 'Kein Endtermin berechnet (fristlose Konstellation bzw. fehlende Angaben – siehe Rechenweg).';

  return {
    ergebnis: ergebnisText,
    status: 'ok',
    rechenweg,
    annahmen,
    warnungen,
    normverweise,
    endtermin: endtermin ? fmt(endtermin) : undefined,
    endterminISO: endtermin ? iso(endtermin) : undefined,
    spaetesterZugang: spaetesterZugang ? fmt(spaetesterZugang) : undefined,
    verfehlterTermin: verfehlter ? fmt(verfehlter) : undefined,
    zahlungsfristEnde: zahlungsfristEnde ? fmt(zahlungsfristEnde) : undefined,
    anfechtungBis: anfechtungBis ? fmt(anfechtungBis) : undefined,
    erstreckungBis: erstreckungBis ? fmt(erstreckungBis) : undefined,
    zugangISO: iso(zugang),
  };
}
