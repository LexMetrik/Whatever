import { parseISO, addDays, addYears, differenceInCalendarDays, isAfter, isBefore } from 'date-fns';
import type { Berechnungsergebnis, Rechenschritt, Normverweis, Kanton } from '../types/legal';
import { formatDatum, formatISO } from './datumsUtils';
import { hinweisBedingteFeiertage, naechsterWerktag } from '../data/zpoFeiertage';
import { rechtsprechung } from '../data/verifikation';

// ─── Verjährung (Art. 60, 67, 127–142 OR, Stand Revision 1.1.2020) ─────────
//
// Vier Hauptregime mit je definiertem Fristbeginn und Dauer; einheitliche
// Berechnungs- (Art. 132 i.V.m. 77/78) und Modifikationsregeln:
// Stillstand (Art. 134) hängt gehemmte Tage hinten an, Unterbrechung
// (Art. 135/137/138) setzt die Frist neu. Zwei-Fristen-Logik: relative und
// absolute Frist laufen parallel; massgeblich ist das frühere Ende. Eine
// Unterbrechung setzt BEIDE Fristen neu an (Beleg bei UNTERBRECHUNG_ABSOLUT);
// Urkunde/Urteil ersetzt sie durch EINE Frist von zehn Jahren (Art. 137 Abs. 2 OR),
// und eine hängige Klage lässt keine Frist ablaufen (Art. 138 Abs. 1 OR).
//
// Bewusst NICHT modelliert (Warnung/Annahme im Ergebnis): strafrechtliche
// Längerfrist (Art. 60 Abs. 2, StGB-abhängig), Spezialgesetze (SVG, VG, PrHG),
// Verlustscheinforderung (Art. 149a Abs. 1 SchKG: 20 Jahre ab Ausstellung,
// gegenüber Erben 1 Jahr ab Eröffnung des Erbgangs — kein Regime, Befund F5-07).
// Übergangsrecht für Altfälle vor 1.1.2020 (Art. 49 SchlT ZGB): abgebildet, samt
// Unterbrechung und Stillstand vor 2020 (RV-182, 25.12.2026), siehe ALTRECHT.
// Die Fristen von Art. 127/128 OR hat die Revision nicht geändert. Offen bleibt nur
// die strafrechtliche Längerfrist nach aArt. 60 Abs. 2 OR («unsicher»).

export type VerjaehrungRegime =
  | 'ordentlich'      // Art. 127: 10 Jahre ab Fälligkeit
  | 'kurz'            // Art. 128: 5 Jahre ab Fälligkeit (Katalogforderungen)
  | 'delikt'          // Art. 60 Abs. 1: 3 Jahre ab Kenntnis / 10 Jahre ab Verhalten
  | 'delikt_person'   // Art. 60 Abs. 1bis: 3 Jahre / 20 Jahre (Tötung/Körperverletzung)
  | 'vertrag_person'  // Art. 128a: 3 Jahre ab Kenntnis / 20 Jahre ab Pflichtverletzung
  | 'bereicherung';   // Art. 67 Abs. 1: 3 Jahre ab Kenntnis / 10 Jahre ab Entstehung

export type UnterbrechungsTyp =
  | 'anerkennung'        // Art. 135 Ziff. 1 (formlos; z. B. Abschlagszahlung) → gleiche Dauer wie zuvor
  | 'urkunde_urteil'     // Art. 137 Abs. 2: Anerkennung durch Urkunde / Urteil → stets 10 Jahre
  | 'betreibungsakt'     // Art. 135 Ziff. 2 / 138 Abs. 2: jeder Betreibungsakt → gleiche Dauer wie zuvor
  | 'klage_schlichtung'; // Art. 135 Ziff. 2 / 138 Abs. 1: Hemmung bis Abschluss der Instanz

export type Unterbrechung = {
  typ: UnterbrechungsTyp;
  datum: string;        // yyyy-MM-dd
  prozessEnde?: string;  // nur klage_schlichtung: Abschluss vor der befassten Instanz (BGE 147 III 419)
  mitUrteil?: boolean;   // Abschluss durch Urteil → Art. 137 Abs. 2 (10 Jahre)
};

export type Stillstand = { von: string; bis: string; grund?: string }; // Art. 134 Abs. 1

export type VerjaehrungInput = {
  regime: VerjaehrungRegime;
  beginnRelativ: string;   // dies a quo der (relativen) Frist: Fälligkeit bzw. Kenntnis
  beginnAbsolut?: string;  // Delikt: schädigendes Verhalten (Ende); Bereicherung: Entstehung
  stichtag: string;        // Prüfdatum
  kanton: Kanton;          // Feiertagsverschiebung am Erfüllungsort (Art. 78)
  strafbareHandlung?: boolean;       // Art. 60 Abs. 2 → Hinweis (externe StGB-Frist)
  stillstaende?: Stillstand[];
  unterbrechungen?: Unterbrechung[];
  /** Einredeverzicht (Art. 141 OR) als Overlay. `datum` = Datum der
   *  Erklärung; Wirkungsende entweder als Enddatum der Erklärung (`bis`,
   *  massgeblich, wenn gesetzt) oder als Dauer in Jahren (`jahre`), je ab
   *  Erklärung gerechnet (W-06 a, offengelegte Lesart); höchstens 10 Jahre. */
  verzicht?: { datum: string; jahre?: number; bis?: string };
};

export type VerjaehrungErgebnis = Berechnungsergebnis & {
  relativEndeISO?: string;   // Ende der relativen/einheitlichen Frist (nach Modifikatoren)
  absolutEndeISO?: string;   // Ende der absoluten Frist (falls Regime eine kennt; entfällt nach Art. 137 Abs. 2 OR)
  verjaehrungISO?: string;   // massgebliches Ende (frühere der beiden, werktagsverschoben)
  massgeblicheFrist?: 'relativ' | 'absolut'; // welche Frist das Ende bestimmt
  verjaehrtAmStichtag?: boolean;
  verzichtBisISO?: string;   // Einredeverzicht wirkt bis (Art. 141)
  /** Verjährt am Stichtag, die Einrede ist aber durch einen am Stichtag
   *  wirksamen Verzicht ausgeschlossen (Art. 141 Abs. 1 / 142 OR). */
  einredeAusgeschlossenAmStichtag?: boolean;
  gehemmtTage?: number;
  /** Verjährt am Stichtag nur nach der gerechneten Lesart einer nicht geklärten Rechtsfrage;
   *  nach der anderen nicht. `ergebnis` nennt beide Daten (§8). */
  verdiktOffen?: true;
  /** Nur bei Altfällen (Fristbeginn vor 1.1.2020) der Regime mit Altrecht:
   *  welches Recht nach Art. 49 SchlT ZGB massgeblich ist. `bisheriges_recht`
   *  ⇒ verjaehrungISO IST das Altrecht-Ende, gestützt auf `absatz` 1 (vor 2020
   *  abgelaufen) oder 2 (längere bisherige Frist bleibt); `unsicher` ⇒ Verdikt nicht
   *  eindeutig abbildbar (Ergebnis-Text + Warnung nennen beide Daten).
   *  `altrechtEndeISO`: Ende der am 1.1.2020 laufenden bzw. vorher abgelaufenen
   *  Frist nach bisherigem Recht; fehlt, wenn damals ein Verfahren hängig war. */
  uebergangsrecht?: { art: 'bisheriges_recht' | 'neues_recht' | 'unsicher'; absatz?: 1 | 2; altrechtEndeISO?: string };
};

/** Wovon die ausgewiesenen Fristen tatsächlich laufen (Eckdaten der Anzeige). `beginn` =
 *  eingegebener Beginn, `neubeginn` = Unterbrechung bzw. Abschluss des Verfahrens,
 *  `stillstand` = die Frist beginnt erst nach dem Stillstand (Art. 134 Abs. 2 OR),
 *  `inkrafttreten` = relative Frist von Art. 128a OR in Altfällen (Art. 49 Abs. 4 SchlT ZGB). */
export type Fristbeginn = { abISO: string; grund: 'beginn' | keyof typeof BEGINN_LABEL };
/** `relativ`/`absolut` fehlen, solange ein Verfahren hängig ist. `stetsZehnJahre`: statt beider
 *  Fristen läuft eine zehnjährige (Art. 137 Abs. 2 OR), ab `relativ`. */
export type Fristbeginne = { relativ?: Fristbeginn; absolut?: Fristbeginn; stetsZehnJahre?: boolean };
export const BEGINN_LABEL = { neubeginn: 'Neubeginn durch Unterbrechung', stillstand: 'Ende des Stillstands', inkrafttreten: 'Inkrafttreten des neuen Rechts' } as const;

// ─── Regime-Tabelle ─────────────────────────────────────────────────────────

export const REGIME: Record<VerjaehrungRegime, {
  label: string; relativJahre: number; absolutJahre: number | null;
  beginnLabel: string; absolutLabel?: string; normen: Normverweis[];
}> = {
  ordentlich: {
    label: 'Ordentliche Frist – 10 Jahre (Art. 127 OR)', relativJahre: 10, absolutJahre: null,
    beginnLabel: 'Fälligkeit der Forderung',
    normen: [{ artikel: 'Art. 127 OR', bemerkung: 'Auffangnorm: 10 Jahre' }, { artikel: 'Art. 130 Abs. 1 OR', bemerkung: 'Beginn mit Fälligkeit' }],
  },
  kurz: {
    label: 'Kurze Frist – 5 Jahre (Art. 128 OR)', relativJahre: 5, absolutJahre: null,
    beginnLabel: 'Fälligkeit der Forderung',
    normen: [{ artikel: 'Art. 128 OR', bemerkung: 'Katalogforderungen: 5 Jahre' }, { artikel: 'Art. 130 Abs. 1 OR', bemerkung: 'Beginn mit Fälligkeit' }],
  },
  delikt: {
    label: 'Unerlaubte Handlung – 3 / 10 Jahre (Art. 60 Abs. 1 OR)', relativJahre: 3, absolutJahre: 10,
    beginnLabel: 'Kenntnis von Schaden und Person des Ersatzpflichtigen',
    absolutLabel: 'schädigendes Verhalten (bzw. dessen Ende)',
    normen: [{ artikel: 'Art. 60 Abs. 1 OR', bemerkung: 'relativ 3 Jahre / absolut 10 Jahre' }],
  },
  delikt_person: {
    label: 'Unerlaubte Handlung, Personenschaden – 3 / 20 Jahre (Art. 60 Abs. 1bis OR)', relativJahre: 3, absolutJahre: 20,
    beginnLabel: 'Kenntnis von Schaden und Person des Ersatzpflichtigen',
    absolutLabel: 'schädigendes Verhalten (bzw. dessen Ende)',
    normen: [{ artikel: 'Art. 60 Abs. 1bis OR', bemerkung: 'Tötung/Körperverletzung: absolut 20 Jahre' }],
  },
  vertrag_person: {
    label: 'Vertraglicher Personenschaden – 3 / 20 Jahre (Art. 128a OR)', relativJahre: 3, absolutJahre: 20,
    beginnLabel: 'Kenntnis des Schadens',
    absolutLabel: 'Pflichtverletzung (bzw. deren Ende)',
    normen: [{ artikel: 'Art. 128a OR', bemerkung: 'Körperverletzung/Tötung aus Vertrag: 3 / 20 Jahre' }],
  },
  bereicherung: {
    label: 'Ungerechtfertigte Bereicherung – 3 / 10 Jahre (Art. 67 Abs. 1 OR)', relativJahre: 3, absolutJahre: 10,
    beginnLabel: 'Kenntnis des Bereicherungsanspruchs',
    absolutLabel: 'Entstehung des Anspruchs',
    normen: [{ artikel: 'Art. 67 Abs. 1 OR', bemerkung: 'relativ 3 Jahre / absolut 10 Jahre' }],
  },
};

const N_132: Normverweis = { artikel: 'Art. 132 OR', bemerkung: 'Beginntag zählt nicht; Ende am zahlengleichen Tag' };
const N_78: Normverweis = { artikel: 'Art. 78 OR', bemerkung: 'Sonn-/Feiertag → nächster Werktag; Samstag gleichgestellt' };
const N_134: Normverweis = { artikel: 'Art. 134 OR', bemerkung: 'Stillstand: gehemmte Tage werden angehängt' };
const N_135: Normverweis = { artikel: 'Art. 135 OR', bemerkung: 'Unterbrechung: Frist beginnt neu' };
const N_137_1: Normverweis = { artikel: 'Art. 137 Abs. 1 OR', bemerkung: 'neue Frist mit Ursprungsdauer' };
const N_137_2: Normverweis = { artikel: 'Art. 137 Abs. 2 OR', bemerkung: 'Urkunde/Urteil: neue Frist stets 10 Jahre' };
const N_138_1: Normverweis = { artikel: 'Art. 138 Abs. 1 OR', bemerkung: 'Hemmung bis Abschluss vor der befassten Instanz' };
const N_138_2: Normverweis = { artikel: 'Art. 138 Abs. 2 OR', bemerkung: 'jeder Betreibungsakt unterbricht neu' };
const N_141: Normverweis = { artikel: 'Art. 141 OR', bemerkung: 'Einredeverzicht: schriftlich, max. 10 Jahre' };
const N_142: Normverweis = { artikel: 'Art. 142 OR', bemerkung: 'Verjährung nur auf Einrede zu beachten' };
const N_60_2: Normverweis = { artikel: 'Art. 60 Abs. 2 OR', bemerkung: 'strafrechtliche Längerfrist vorbehalten' };

const N_49: Normverweis = { artikel: 'Art. 49 SchlT ZGB', bemerkung: 'Übergangsrecht Verjährung: bisher eingetretene Verjährung bleibt' };

// ─── Übergangsrecht Revision 2020 (Art. 49 SchlT ZGB) ──────────────────────
// Art. 49 SchlT ZGB, Fassung gemäss Anhang Ziff. 3 BG vom 15.6.2018 (Revision
// des Verjährungsrechts, AS 2018 5343, BBl 2014 235), in Kraft seit 1.1.2020.
// Wortlaut geprüft 23.9.2026 (RL-08) an Fedlex SR 210, Fassung 1.7.2026:
// https://www.fedlex.admin.ch/eli/cc/24/233_245_233/de
//   Abs. 1: «Bestimmt das neue Recht eine längere Frist als das bisherige
//   Recht, so gilt das neue Recht, sofern die Verjährung nach bisherigem Recht
//   noch nicht eingetreten ist.» Abs. 2: «Bestimmt das neue Recht eine kürzere
//   Frist, so gilt das bisherige Recht.» Abs. 3: Beginn einer laufenden
//   Verjährung bleibt unberührt. Abs. 4: «Im Übrigen gilt das neue Recht für die
//   Verjährung ab dem Zeitpunkt seines Inkrafttretens.»
// Daraus (RV-182, 25.12.2026):
//  1. Bis zum 31.12.2019 laufen die bisherigen Fristen; Unterbrechung (Art. 135, 137, 138 OR,
//     seit 2011 unverändert) und Stillstand wirken auf sie. Endet eine davon vor 2020, bleibt die
//     Forderung verjährt (BBl 2014 235 S. 269; BGE 152 III 319 E. 5.2).
//  2. Läuft am 1.1.2020 noch eine Frist, dauert sie ab ihrem bisherigen Beginn so lange wie nach
//     neuem Recht (BGer 9C_429/2022 E. 5.1.2), nach einer Unterbrechung also ab dieser.
//  3. Neue Stillstandsgründe wirken erst ab dem 1.1.2020 (BBl 2014 235 S. 269): Art. 134 Abs. 1
//     Ziff. 8 OR. Ziff. 7 galt schon als aArt. 586 Abs. 2 ZGB (BBl a.a.O., zu Art. 134).
const INKRAFT_REVISION_2020 = '2020-01-01';
// Bisheriges Recht — Wortlaut geprüft 23.9.2026 an Fedlex SR 220, Fassung
// 1.11.2019 (letzte Fassung vor dem 1.1.2020), PDF/A:
// https://fedlex.data.admin.ch/filestore/fedlex.data.admin.ch/eli/cc/27/317_321_377/20191101/de/pdf-a/fedlex-data-admin-ch-eli-cc-27-317_321_377-20191101-de-pdf-a.pdf
//   aArt. 60 Abs. 1 OR: «in einem Jahre von dem Tage hinweg, wo der Geschädigte
//   Kenntnis vom Schaden und von der Person des Ersatzpflichtigen erlangt hat,
//   jedenfalls aber mit dem Ablaufe von zehn Jahren, vom Tage der schädigenden
//   Handlung an gerechnet» (keine Sonderfrist für Personenschäden).
//   aArt. 60 Abs. 2 OR: längere strafrechtliche Verjährung gilt auch zivil.
//   aArt. 67 Abs. 1 OR: «mit Ablauf eines Jahres, nachdem der Verletzte von
//   seinem Anspruch Kenntnis erhalten hat, in jedem Fall aber mit Ablauf von
//   zehn Jahren seit der Entstehung des Anspruchs».
//   Art. 127 / 130 Abs. 1 OR (unverändert): 10 Jahre ab Fälligkeit — für
//   vertragliche Personenschäden galt vor Art. 128a OR nur diese Frist.
//   Art. 132 OR (unverändert) und Art. 78 OR: Fristberechnung wie heute.
const ALTRECHT: Partial<Record<VerjaehrungRegime, { relativJahre: 1 | null; absolutJahre: 10; norm: string }>> = {
  delikt: { relativJahre: 1, absolutJahre: 10, norm: 'aArt. 60 Abs. 1 OR: 1 Jahr ab Kenntnis / 10 Jahre ab schädigender Handlung' },
  delikt_person: { relativJahre: 1, absolutJahre: 10, norm: 'aArt. 60 Abs. 1 OR: 1 Jahr ab Kenntnis / 10 Jahre ab schädigender Handlung' },
  bereicherung: { relativJahre: 1, absolutJahre: 10, norm: 'aArt. 67 Abs. 1 OR: 1 Jahr ab Kenntnis / 10 Jahre ab Entstehung' },
  vertrag_person: { relativJahre: null, absolutJahre: 10, norm: 'Art. 127/130 Abs. 1 OR: 10 Jahre ab Fälligkeit (= Pflichtverletzung)' },
};

const fmt = formatDatum;
const iso = formatISO;

const TYP_LABEL: Record<UnterbrechungsTyp, string> = {
  anerkennung: 'Anerkennung (Art. 135 Ziff. 1 OR)',
  urkunde_urteil: 'Anerkennung durch Urkunde / gerichtliche Feststellung (Art. 137 Abs. 2 OR)',
  betreibungsakt: 'Betreibungsakt (Art. 135 Ziff. 2 / 138 Abs. 2 OR)',
  klage_schlichtung: 'Schlichtungsgesuch / Klage / Einrede (Art. 135 Ziff. 2 / 138 Abs. 1 OR)',
};

// ─── Berechnungskern ────────────────────────────────────────────────────────

// Art. 132: Beginntag nicht mitrechnen; Jahresfrist endet am zahlengleichen Tag
// (fehlt der Tag, am Monatsletzten – addYears bildet 29.02. → 28.02. ab).
// V3-Inventur 10.6.2026 (FAHRPLAN-VEREINHEITLICHUNG): rohesEnde/mitStillstand
// sind KEINE Dublette der fristenEngine-Bausteine, sondern bewusste
// Regime-Kopie — die OR-Verjährung ruht über BENANNTE Hemmungs-Intervalle
// (Art. 134 OR, abschliessend) statt über die fixen Gerichtsferien-Fenster
// der ZPO/SchKG (§1: lieber Duplikat als eine Abstraktion, die zwei
// rechtlich verschiedene Regimes gleich behandelt). Die fachNEUTRALE
// Werktags-Arithmetik kommt bereits aus data/zpoFeiertage.naechsterWerktag.
function rohesEnde(start: Date, jahre: number): Date {
  return addYears(start, jahre);
}

// Stillstandsperioden normalisieren: ungültige/invertierte Einträge verwerfen,
// überlappende oder anstossende Perioden zur Union verschmelzen – sonst würden
// sich überschneidende Eingaben doppelt gezählt und die Frist zu lang.
type HemmIntervall = { von: Date; bis: Date };
function normalisiereStillstaende(stillstaende: Stillstand[]): { intervalle: HemmIntervall[]; verworfen: number } {
  const gueltig = stillstaende
    .map((s) => ({ von: parseISO(s.von), bis: parseISO(s.bis) }))
    .filter((s) => !isNaN(s.von.getTime()) && !isNaN(s.bis.getTime()) && !isAfter(s.von, s.bis))
    .sort((a, b) => a.von.getTime() - b.von.getTime());
  const intervalle: HemmIntervall[] = [];
  for (const s of gueltig) {
    const letzte = intervalle[intervalle.length - 1];
    if (letzte && !isAfter(s.von, addDays(letzte.bis, 1))) {
      if (isAfter(s.bis, letzte.bis)) letzte.bis = s.bis; // überlappend/anstossend → verschmelzen
    } else {
      intervalle.push({ ...s });
    }
  }
  return { intervalle, verworfen: stillstaende.length - gueltig.length };
}

// Art. 134 OR. Steht die Verjährung schon an ihrem ersten Tag still, «beginnt» sie nicht
// (Abs. 1) und nimmt ihren Anfang erst nach dem Stillstand (Abs. 2): die Jahresfrist zählt
// ab dessen letztem Tag. Beginnt ein Stillstand später, aber spätestens am letzten Tag der
// (bereits verlängerten) Frist, steht sie während seiner ganzen Dauer still; seine Tage
// werden angehängt. Die Intervalle sind sortiert und disjunkt (normalisiereStillstaende):
// ein Durchlauf genügt; er endet am ersten Stillstand nach Fristende. RV-165: vorher
// Annäherung mit höchstens 24 Runden, die lange Stillstände still abschnitt.
// `verlaengertAufWerktag` = andere Lesart zu RV-169, siehe LESARTEN.
type Frist = { jahre: number; ab: Date; roh: Date; ende: Date; tage: number };
function berechneFrist(
  start: Date, jahre: number, intervalle: HemmIntervall[], kanton: Kanton, verlaengertAufWerktag: boolean,
): Frist {
  const ersterTag = addDays(start, 1);
  const ab = intervalle.find((s) => !isAfter(s.von, ersterTag) && !isBefore(s.bis, ersterTag))?.bis ?? start;
  const roh = rohesEnde(ab, jahre);
  let ende = roh;
  for (const s of intervalle) {
    if (!isAfter(s.von, ab)) continue; // vor Fristbeginn vorbei oder schon in `ab` enthalten
    const nachFristende = isAfter(s.von, ende);
    if (nachFristende && !(verlaengertAufWerktag && !isAfter(s.von, werktagsEnde(ende, kanton)))) break; // Frist vorher abgelaufen
    // Andere Lesart: die Frist selbst ist voll abgelaufen, still steht nur der auf den
    // Werktag verschobene letzte Tag; er fällt auf den ersten Tag nach dem Stillstand.
    ende = addDays(ende, differenceInCalendarDays(s.bis, nachFristende ? ende : s.von) + 1);
  }
  return { jahre, ab, roh, ende, tage: differenceInCalendarDays(ab, start) + differenceInCalendarDays(ende, roh) };
}
const spaeter = (a: Date, b: Date): Date => (isAfter(a, b) ? a : b);

// Art. 78 (über Art. 132 Abs. 2): Sonntag/Feiertag am Erfüllungsort → nächster
// Werktag; der Samstag ist nach dem BG über den Fristenlauf an Samstagen gleichgestellt.
// Exportiert für Module mit derselben Fristend-Mechanik (z. B. Gewährleistung).
export function werktagsEnde(d: Date, kanton: Kanton): Date {
  return naechsterWerktag(d, kanton);
}

// ─── Hauptfunktion ──────────────────────────────────────────────────────────

// ── Unterbrechung und absolute Frist (RV-180, 25.12.2026) ──
// Art. 135 und 137 Abs. 1 OR unterscheiden nicht zwischen relativer und absoluter Frist.
// BGE 112 II 231 E. 3e/aa: die zehnjährige Frist von Art. 60 Abs. 1 OR kann unterbrochen
// werden; «un nouveau délai de 10 ans commence alors à courir dès l'interruption». BGE 123 III
// 213 E. 6a: ebenso, da es sich bei ihr, «beruhe sie auf Art. 127 OR, auf Art. 60 Abs. 1 OR oder
// auf Art. 67 Abs. 1 OR», nicht um eine absolute Frist handelt. BGer 4C.298/2000 E. 4: ebenso
// für die Betreibung (Art. 760 OR). Für die 20-jährige Frist (Art. 60 Abs. 1bis, 128a OR, seit
// 2020) kein Entscheid gefunden; die Botschaft spricht sich gegen eine «Höchstfrist» aus, «die
// weder gehemmt noch unterbrochen werden kann» (BBl 2014 235 S. 253).
// Dauer: «de même durée que celui qui a été interrompu» (BGer 4A_671/2016 E. 2.4, zu einem
// Schlichtungsgesuch). War es die zehnjährige nach Art. 137 Abs. 2 OR, sind es wieder zehn Jahre:
// Folgerung aus Art. 137 OR, der Entscheid betrifft keine Urkunde und kein Urteil. Die relative Frist beginnt
// nie vor der Kenntnis, die Frist nach Art. 127/128 OR nie vor der Fälligkeit (Art. 130 Abs. 1 OR).
// Vorher kappte der Rechner eine spätere Frist an der ursprünglichen absoluten und liess nach
// Urteil/Urkunde wieder die kurze Frist laufen: «verjährt» vor einer wirksamen Unterbrechung.
const UNTERBRECHUNG_ABSOLUT =
  'Die Unterbrechung setzt auch die absolute Frist neu in Gang, mit gleicher Dauer (Art. 135 und 137 Abs. 1 OR; BGE 112 II 231 E. 3e/aa und BGE 123 III 213 E. 6a zur zehnjährigen Frist nach Art. 60 und 67 OR).';
const UNTERBRECHUNG_ABSOLUT_20 =
  ' Für die 20-jährige Frist haben wir keinen Entscheid gefunden; die Botschaft spricht sich gegen eine Höchstfrist aus, die nicht unterbrochen werden kann (BBl 2014 235 S. 253).';
const NACH_EINTRITT = ' liegt nach dem Verjährungseintritt (';
const jahreText = (n: number): string => `${n} ${n === 1 ? 'Jahr' : 'Jahre'}`;

// ── Nicht geklärte Rechtsfragen ──
// Gerechnet wird das frühere Ende; nur wenn das Ergebnis davon abhängt, nennen Ergebnis und
// Hinweis beide Daten (§8). OR, Fedlex SR 220, Fassung 1.10.2026:
// https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de
type Lesart = 'stillstandNachWochenende' | 'urkundeVorFaelligkeit' | 'laengereFristBleibt' | PersonenschadenLesart;
const LESARTEN: { code: Exclude<Lesart, PersonenschadenLesart>; frage: string; hinweis: (ende: string, anderesEnde: string) => string }[] = [
  // RV-169: Fällt der letzte Tag auf Sa/So/Feiertag, gilt «als letzter Tag der Frist der
  // nächstfolgende Werktag» (Art. 78 Abs. 1 i.V.m. Art. 132 Abs. 2 OR; Samstag: SR 173.110.3).
  // Erfasst ein Stillstand, der erst nach dem rechnerischen Ende, aber spätestens an diesem
  // Werktag beginnt, die Frist noch?
  //  - Dafür: beendigt ist die Verjährung erst, «wenn der letzte Tag unbenützt verstrichen
  //    ist» (Art. 132 Abs. 1 OR). Für Art. 45/46 BGG rechnet das Bundesgericht so: Sa 24.3.2018
  //    → Mo 26.3. = erster Ferientag → Ende am Tag nach den Ferien (BGer 4A_193/2018 E. 1;
  //    ebenso 4A_195/2016 E. 1.1, 4A_196/2016 E. 1.1).
  //  - Dagegen: die Frist ist am Wochenende «streng genommen zweifellos schon» vollendet (BGE 42 II 331
  //    S. 334, zur Klagefrist); Art. 78 OR hilft nur dem Handelnden über den Feiertag hinweg.
  // Kein Entscheid zu dieser Frage gefunden (Volltextsuche entscheidsuche.ch, 25.12.2026).
  {
    code: 'stillstandNachWochenende',
    frage: 'Zählt ein Stillstand, der erst nach dem rechnerischen Fristende am Wochenende oder Feiertag beginnt, {anders} (Art. 134 i.V.m. Art. 78 OR, siehe Hinweise).',
    hinweis: (ende, anderesEnde) =>
      'Stillstand kurz nach dem rechnerischen Fristende: Der letzte Tag fällt auf einen Samstag, Sonntag oder Feiertag; '
      + 'als letzter Tag gilt der nächste Werktag (Art. 78 Abs. 1 i.V.m. Art. 132 Abs. 2 OR). Der Stillstand beginnt erst '
      + `danach, aber spätestens an diesem Werktag. Berechnet ist das frühere Ende (${ende}): Der Stillstand wirkt nicht mehr. `
      + 'Nach der anderen Lesart ist die Verjährung erst beendigt, wenn der verschobene letzte Tag unbenützt verstrichen ist '
      + `(Art. 132 Abs. 1 OR), und der Stillstand erfasst sie noch (Art. 134 Abs. 1 OR); dann ${anderesEnde}. `
      + 'Wir haben keinen Entscheid gefunden, der diese Frage für die Verjährung beantwortet. Bei der Frist für die Beschwerde '
      + 'an das Bundesgericht liess es eine Frist, die an einem Samstag endete und deren nächster Werktag in die Gerichtsferien '
      + 'fiel, erst nach den Ferien enden (BGer 4A_193/2018 E. 1).',
  },
  // RV-180: Nach fünf Jahren verjährende Forderungen fallen nur unter Art. 137 Abs. 2 OR, wenn
  // sie beim Urteil schon fällig waren (BGer 5C.171/2000 E. 6a). Für die Urkunde kein Entscheid gefunden.
  {
    code: 'urkundeVorFaelligkeit',
    frage: 'Gilt die zehnjährige Frist auch für eine Urkunde, die vor der Fälligkeit ausgestellt wurde, {anders} (Art. 137 Abs. 2 OR, siehe Hinweise).',
    hinweis: (ende, anderesEnde) =>
      'Urkunde vor der Fälligkeit: Für Forderungen mit fünfjähriger Frist gilt die zehnjährige Frist nach einem Urteil nur, '
      + 'wenn sie im Zeitpunkt des Urteils schon fällig waren (BGer 5C.171/2000 E. 6a). Für die Anerkennung durch Urkunde haben '
      + `wir keinen Entscheid gefunden; gerechnet ist gleich, das ergibt das frühere Ende (${ende}). `
      + `Nach der anderen Lesart ${anderesEnde}.`,
  },
  // RV-180: BGer 5A_730/2018 E. 3.2.1 f.: zehn Jahre, «auch wenn die bisherige Frist kürzer oder
  // länger war»; abweichende Lehre dort zitiert. Trifft nur zu, wenn die Kenntnis erst Jahre nach
  // Urkunde/Urteil eintritt (Regime mit 20-jähriger absoluter Frist).
  {
    code: 'laengereFristBleibt',
    frage: 'Verkürzen Urkunde oder Urteil eine längere Frist nicht auf zehn Jahre, {anders} (Art. 137 Abs. 2 OR, siehe Hinweise).',
    hinweis: (ende, anderesEnde) =>
      'Urkunde oder Urteil lange vor der Kenntnis des Schadens: Die neue Frist ist «stets die zehnjährige» (Art. 137 Abs. 2 OR), '
      + `auch wenn die bisherige länger war (BGer 5A_730/2018 E. 3.2, zu einem Urteil); berechnet ist dieses Ende (${ende}). Nach `
      + `der dort zitierten abweichenden Lehre bleibt die längere Frist; dann ${anderesEnde}.`,
  },
];

// ── Vertraglicher Personenschaden, Altfälle (RV-182) ──
// Art. 128a OR ersetzt die zehnjährige Frist (Art. 127 OR) durch 3 Jahre ab Kenntnis und 20 Jahre ab
// Pflichtverletzung: die eine Frist ist kürzer (Art. 49 Abs. 2 SchlT ZGB), die andere länger (Abs. 1).
// Ob und ab wann die relative Frist gilt, wenn die zehnjährige am 1.1.2020 noch lief, ist umstritten;
// kein Entscheid des Bundesgerichts gefunden (Volltextsuche entscheidsuche.ch, 25.12.2026):
//  - ohne Code: ab Kenntnis, frühestens ab Inkrafttreten (OGer ZH LA220029 vom 16.3.2023 E. 4, mit
//    Hinweis auf BK-Wildhaber/Dede, Art. 128a N 101; die Frage blieb offen).
//  - `zehnJahreBleiben`: ab Kenntnis, aber nie vor dem bisherigen Ende (Carron/Favre, La révision de la
//    prescription, 2019, N 169, 172 f.; BBl 2014 235 S. 269: keine Verkürzung einer laufenden Frist).
//  - `ohneRelativeFrist`: nur die 20 Jahre (so Pichonnaz, Krauskopf nach BSV, Verjährung, 2022, Fn. 30).
// Gerechnet wird das früheste Ende; die anderen nennt das Ergebnis.
type PersonenschadenLesart = 'zehnJahreBleiben' | 'ohneRelativeFrist';
const PERSONENSCHADEN: { code?: PersonenschadenLesart; text: string }[] = [
  { text: 'Läuft die relative Frist ab Kenntnis, aber frühestens ab dem 01.01.2020 (dazu neigt OGer ZH LA220029 vom 16.03.2023 E. 4)' },
  { code: 'zehnJahreBleiben', text: 'Darf sie die laufende zehnjährige Frist nicht verkürzen (Art. 49 Abs. 2 SchlT ZGB; so Carron/Favre, La révision de la prescription, 2019, N 173)' },
  { code: 'ohneRelativeFrist', text: 'Gilt sie für Altfälle gar nicht, sondern nur die Frist von 20 Jahren' },
];
const lesartenVon = (code?: PersonenschadenLesart): Lesart[] => (code ? [code] : []);
/** Vertretene Auffassungen mit ihrem Ergebnis, die gerechnete (früheste) zuerst; sonst nur eine. */
function auffassungen(input: VerjaehrungInput) {
  const strittig = input.regime === 'vertrag_person' && isBefore(parseISO(input.beginnAbsolut ?? ''), parseISO(INKRAFT_REVISION_2020));
  return PERSONENSCHADEN.slice(0, strittig ? undefined : 1)
    .map((p) => ({ ...p, r: rechne(input, lesartenVon(p.code)) }))
    .sort((a, b) => (a.r.verjaehrungISO ?? '9999').localeCompare(b.r.verjaehrungISO ?? '9999'));
}
const endeText = (e: VerjaehrungErgebnis): string => (e.verjaehrungISO
  ? `endet die Frist erst am ${fmt(parseISO(e.verjaehrungISO))}` : 'steht die Verjährung wegen des hängigen Verfahrens still');

/** Weist neben dem gerechneten Ende die Enden nach den anderen Lesarten aus (§8). */
function mitAnderen(
  ergebnis: VerjaehrungErgebnis, andere: VerjaehrungErgebnis[], frage: string, hinweis: string,
): VerjaehrungErgebnis {
  const unsicher = ergebnis.uebergangsrecht?.art === 'unsicher';
  const offen = !!ergebnis.verjaehrtAmStichtag && andere.some((a) => !a.verjaehrtAmStichtag);
  const handeln = !ergebnis.verjaehrtAmStichtag
    ? ` Wer die Verjährung unterbrechen will, handelt sicherheitshalber bis ${fmt(parseISO(ergebnis.verjaehrungISO!))}.`
    : offen
      ? ` Am Stichtag ist das berechnete Ende vorbei; nach ${andere.length > 1 ? 'mindestens einer anderen' : 'der anderen'} Lesart ist die Forderung noch nicht verjährt.`
      : unsicher || ergebnis.verdiktOffen ? '' : ` Am Stichtag ist die Frist nach ${andere.length > 1 ? 'allen' : 'beiden'} Lesarten abgelaufen.`;
  // «wirkungslos» gilt nur nach der gerechneten Lesart, wenn eine andere die Handlung zulässt.
  const warnungen = ergebnis.warnungen.map((w) => {
    const [akt, rest] = w.split(NACH_EINTRITT);
    return rest && !w.includes('hier gerechneten Lesart') && andere.some((a) => !a.warnungen.some((x) => x.startsWith(akt + NACH_EINTRITT)))
      ? `${w} Das gilt nur nach der hier gerechneten Lesart; nach der anderen ist die Handlung rechtzeitig.` : w;
  });
  return {
    ...ergebnis,
    ergebnis: `${offen
      ? ergebnis.ergebnis.replace(/^Verjährt( nach bisherigem Recht[^:]*)?:/, 'Verjährt nach der hier gerechneten Lesart, aber nicht geklärt:')
      : ergebnis.ergebnis} Nicht geklärt: ${frage}`,
    warnungen: [hinweis + handeln, ...warnungen],
    ...(offen ? { verdiktOffen: true as const } : {}),
  };
}

export function berechneVerjaehrung(input: VerjaehrungInput): VerjaehrungErgebnis {
  const [gerechnet, ...uebrige] = auffassungen(input);
  let ergebnis = gerechnet.r;
  const andere = uebrige.filter((x) => x.r.verjaehrungISO !== ergebnis.verjaehrungISO);
  if (andere.length > 0) {
    const enden = [...new Set(andere.map((x) => x.r.verjaehrungISO))];
    const daten = enden.filter((e) => e !== undefined).map((e) => fmt(parseISO(e)));
    ergebnis = mitAnderen(ergebnis, andere.map((x) => x.r),
      `Ob und ab wann die neue Frist von 3 Jahren ab Kenntnis für Altfälle gilt, ist umstritten; nach ${enden.length > 1 ? 'anderen Auffassungen' : 'anderer Auffassung'} ${[
        ...(daten.length ? [`endet die Frist erst am ${daten.join(' oder am ')}`] : []),
        ...(daten.length < enden.length ? [endeText({ ...ergebnis, verjaehrungISO: undefined })] : []),
      ].join(' oder ')} (Art. 128a OR, Art. 49 SchlT ZGB, siehe Hinweise).`,
      'Vertraglicher Personenschaden aus der Zeit vor 2020: Umstritten ist, ob und ab wann die neue relative Frist von 3 Jahren ab Kenntnis '
      + 'gilt (Art. 128a OR, Art. 49 SchlT ZGB); wir haben keinen Entscheid des Bundesgerichts dazu gefunden. Berechnet ist das früheste Ende. '
      + `${gerechnet.text}, endet die Frist am ${fmt(parseISO(ergebnis.verjaehrungISO!))}. `
      + andere.map((x) => `${x.text}, ${endeText(x.r)}.`).join(' '));
  }
  for (const { code, frage, hinweis } of LESARTEN) {
    if (!ergebnis.verjaehrungISO) break;
    if (code === 'stillstandNachWochenende' ? !input.stillstaende?.length : !input.unterbrechungen?.length) continue;
    const zweite = rechne(input, [...lesartenVon(gerechnet.code), code]);
    if (zweite.verjaehrungISO === ergebnis.verjaehrungISO) continue;
    ergebnis = mitAnderen(ergebnis, [zweite], frage.replace('{anders}', endeText(zweite)),
      hinweis(fmt(parseISO(ergebnis.verjaehrungISO)), endeText(zweite)));
  }
  return ergebnis;
}

/** Fristbeginne zum Ergebnis von `berechneVerjaehrung` (gleiche Eingabe, gleiche Rechnung). */
export function fristbeginne(input: VerjaehrungInput): Fristbeginne {
  const beginne: Fristbeginne = {};
  rechne(input, lesartenVon(auffassungen(input)[0].code), beginne);
  return beginne;
}

function rechne(input: VerjaehrungInput, lesarten: Lesart[] = [], beginne: Fristbeginne = {}): VerjaehrungErgebnis {
  const R = REGIME[input.regime];
  const rechenweg: Rechenschritt[] = [];
  const annahmen: string[] = [];
  const warnungen: string[] = [];
  const grenze = parseISO(INKRAFT_REVISION_2020);
  // Art. 134 Abs. 1 Ziff. 8 OR gilt erst seit dem 1.1.2020, nicht rückwirkend (Art. 49 Abs. 4 SchlT ZGB).
  const ziffer = (s: Stillstand) => /Ziff\. (\d)/.exec(s.grund ?? '')?.[1];
  const vor2020 = (s: Stillstand) => isBefore(parseISO(s.von), grenze) && !isBefore(parseISO(s.bis), parseISO(s.von));
  const zuFrueh = (input.stillstaende ?? []).filter((s) => ziffer(s) === '8' && vor2020(s));
  const { intervalle: hemmungen, verworfen } = normalisiereStillstaende((input.stillstaende ?? [])
    .filter((s) => !zuFrueh.includes(s) || !isBefore(parseISO(s.bis), grenze))
    .map((s) => (zuFrueh.includes(s) ? { ...s, von: INKRAFT_REVISION_2020 } : s)));
  if (zuFrueh.length > 0) {
    warnungen.push('Vereinbarte aussergerichtliche Streitbeilegung: Dieser Stillstandsgrund gilt erst seit dem 01.01.2020 (Art. 134 Abs. 1 Ziff. 8 OR, Art. 49 Abs. 4 SchlT ZGB); die Zeit davor ist nicht als Stillstand gerechnet.');
  }
  if ((input.stillstaende ?? []).some((s) => ziffer(s) === '6' && vor2020(s))) {
    annahmen.push('Stillstand nach Art. 134 Abs. 1 Ziff. 6 OR: Bis zum 31.12.2019 genügte, dass die Forderung vor keinem schweizerischen Gericht geltend gemacht werden konnte; seither darf sie objektiv vor gar keinem Gericht einklagbar sein.');
  }
  if (verworfen > 0) {
    warnungen.push(
      `${verworfen} Stillstandsperiode${verworfen > 1 ? 'n' : ''} mit ungültigen Daten (z. B. Ende vor Beginn) bleibt unberücksichtigt.`,
    );
  }

  const beginn = parseISO(input.beginnRelativ);
  const stichtag = parseISO(input.stichtag);

  const basis = (): VerjaehrungErgebnis => ({
    ergebnis: '', status: 'ok', rechenweg, annahmen, warnungen, normverweise: [],
  });

  if (isNaN(beginn.getTime()) || isNaN(stichtag.getTime())) {
    return { ...basis(), ergebnis: 'Ungültige Eingabe: Beginn- und Stichtag prüfen.', status: 'unzulaessig' };
  }
  if (R.absolutJahre != null && !input.beginnAbsolut) {
    return {
      ...basis(),
      ergebnis: `Für dieses Regime ist zusätzlich der Beginn der absoluten Frist anzugeben (${R.absolutLabel}).`,
      status: 'unzulaessig',
    };
  }

  // Schritt 1 – Regime & Fristen
  rechenweg.push({
    beschreibung: 'Schritt 1 – Anspruchstyp und Fristdauer',
    zwischenergebnis: `${R.label}. ${R.absolutJahre != null
      ? `Relative Frist ${R.relativJahre} Jahre, absolute Frist ${R.absolutJahre} Jahre; massgeblich ist das frühere Ende.`
      : `Einheitliche Frist von ${R.relativJahre} Jahren.`}`,
    normen: R.normen,
  });

  // Schritt 2 – Fristbeginn
  const kenntnisRegime = ['delikt', 'delikt_person', 'vertrag_person', 'bereicherung'].includes(input.regime);
  rechenweg.push({
    beschreibung: 'Schritt 2 – Fristbeginn (dies a quo)',
    zwischenergebnis: `${R.beginnLabel}: ${fmt(beginn)}. Der Beginntag wird nicht mitgerechnet (Art. 132 Abs. 1 OR).${
      input.beginnAbsolut ? ` Absolute Frist ab ${R.absolutLabel}: ${fmt(parseISO(input.beginnAbsolut))}.` : ''}`,
    normen: kenntnisRegime ? [N_132] : [{ artikel: 'Art. 130 Abs. 1 OR' }, N_132],
    rechtsprechung: input.regime === 'bereicherung'
      ? [rechtsprechung('BGE_135_III_289')]
      : input.regime === 'delikt' || input.regime === 'delikt_person'
        ? [rechtsprechung('BGE_131_III_61'), rechtsprechung('BGE_111_II_55')]
        : input.regime === 'ordentlich'
          ? [rechtsprechung('BGE_137_III_16')]
          : undefined,
  });
  if (kenntnisRegime) {
    annahmen.push(
      'Der Kenntniszeitpunkt (tatsächliche Kenntnis, kein Kennenmüssen) ist eine Tatfrage und wird als Eingabe übernommen – das Ergebnis ist insoweit annahmegestützt.',
    );
  }

  // ── Relative / einheitliche Frist mit Unterbrechungs-Kette ──
  const unterbrechungen = [...(input.unterbrechungen ?? [])]
    .filter((u) => !isNaN(parseISO(u.datum).getTime()))
    .sort((a, b) => parseISO(a.datum).getTime() - parseISO(b.datum).getTime());

  const beginnAbs = R.absolutJahre != null ? parseISO(input.beginnAbsolut!) : null;
  // Letzter Neubeginn (Unterbrechung bzw. Abschluss des Verfahrens); null = nie unterbrochen.
  let neustart: Date | null = null;
  // Forderung durch Urkunde anerkannt oder durch Urteil festgestellt (Art. 137 Abs. 2 OR):
  // ab dann läuft statt relativer und absoluter Frist EINE Frist von zehn Jahren, auch nach
  // jeder weiteren Unterbrechung (gleiche Dauer wie die unterbrochene Frist).
  let titel = false;
  let offeneHemmungSeit: Date | null = null;

  // ── Übergangsrecht (Art. 49 SchlT ZGB), siehe ALTRECHT ──
  const A = ALTRECHT[input.regime];
  const altfall = !!A && beginnAbs != null
    && (isBefore(beginnAbs, grenze) || (A.relativJahre != null && isBefore(beginn, grenze)));
  type AltFrist = Frist & { norm: string; titel: boolean };
  // Ziff. 8 kannte das bisherige Recht nicht: für das Ende «nach bisherigem Recht» bleibt sie weg.
  const hemmungenAlt = normalisiereStillstaende((input.stillstaende ?? []).filter((s) => ziffer(s) !== '8')).intervalle;
  /** Massgebliche Frist nach bisherigem Recht, beim jetzigen Stand der Unterbrechungen. */
  const altFrist = (stillstand = hemmungen): AltFrist => {
    if (titel) return { ...frist(beginnAbs!, 10, stillstand), titel, norm: 'Art. 137 Abs. 2 OR: stets 10 Jahre nach Urkunde oder Urteil' };
    const absolut = frist(beginnAbs!, A!.absolutJahre, stillstand);
    const relativ = A!.relativJahre != null ? frist(beginn, A!.relativJahre, stillstand) : null;
    return { ...(relativ && isBefore(relativ.ende, absolut.ende) ? relativ : absolut), titel, norm: A!.norm };
  };
  /** Letzter Tag spätestens am 31.12.2019 unbenützt verstrichen (Art. 132 Abs. 1 OR)? */
  const vorherAbgelaufen = (f: Frist): boolean => isBefore(werktagsEnde(f.ende, input.kanton), grenze);
  let altAbgelaufen: AltFrist | null = null; // vor 2020 eingetretene Verjährung
  let altLaufend: AltFrist | null = null;    // am 1.1.2020 laufende Frist; null = Verfahren hängig
  let altAnzeige: AltFrist | null = null;    // dieselbe, nur mit Stillstandsgründen des bisherigen Rechts
  let stand2020 = false;
  const haltStand2020 = () => {
    if (!altfall || stand2020) return;
    stand2020 = true;
    if (offeneHemmungSeit || (neustart && !isBefore(neustart, grenze))) return;
    altLaufend = altFrist();
    altAnzeige = altFrist(hemmungenAlt);
  };
  // aArt. 60 Abs. 2 OR: längere strafrechtliche Frist, hier nicht berechnet → «unsicher» statt verjährt.
  const strafrechtOffen = !!input.strafbareHandlung && (input.regime === 'delikt' || input.regime === 'delikt_person');

  const frist = (start: Date, jahre: number, stillstand = hemmungen): Frist =>
    berechneFrist(neustart ? spaeter(start, neustart) : start, jahre, stillstand, input.kanton, lesarten.includes('stillstandNachWochenende'));
  // Vertraglicher Personenschaden: Altfall, dessen laufende Frist vor 2020 begann (siehe PERSONENSCHADEN).
  const personenschadenAlt = (): boolean => altfall && input.regime === 'vertrag_person' && !titel
    && (!neustart || isBefore(neustart, grenze));
  const vortagInkraft = addDays(grenze, -1); // der 1.1.2020 zählt als erster Tag mit
  const relativStart = (): Date => (personenschadenAlt() && !lesarten.includes('zehnJahreBleiben')
    ? spaeter(beginn, vortagInkraft) : beginn);
  const laufendeFristen = (): { relativ: Frist; absolut: Frist | null; massgeblich: 'relativ' | 'absolut'; bisherige?: AltFrist } => {
    if (altfall && !titel && lesarten.includes('ohneRelativeFrist')) {
      return { relativ: frist(beginnAbs!, R.absolutJahre!), absolut: null, massgeblich: 'relativ' };
    }
    const relativ = frist(relativStart(), R.relativJahre);
    const absolut = beginnAbs ? frist(beginnAbs, R.absolutJahre!) : null;
    const absolutFrueher = absolut != null && isBefore(absolut.ende, relativ.ende);
    if (titel) {
      const zehn = frist(beginnAbs ?? beginn, 10);
      if (!lesarten.includes('laengereFristBleibt') || !isAfter((absolutFrueher ? absolut : relativ).ende, zehn.ende)) {
        return { relativ: zehn, absolut: null, massgeblich: 'relativ' };
      }
    }
    // Auch nach einer Unterbrechung ab 2020 bleibt das Ende der am 1.1.2020 laufenden Frist die Untergrenze.
    const bisherige = altfall && !titel && lesarten.includes('zehnJahreBleiben')
      ? (personenschadenAlt() ? altFrist() : altLaufend) : null;
    return {
      relativ, absolut, massgeblich: absolutFrueher ? 'absolut' : 'relativ',
      ...(bisherige && !isBefore(bisherige.ende, (absolutFrueher ? absolut : relativ).ende) ? { bisherige } : {}),
    };
  };

  const laufAb = (start: Date, f: Frist): Fristbeginn => ({
    abISO: iso(f.ab),
    grund: isAfter(f.ab, neustart ? spaeter(start, neustart) : start) ? 'stillstand'
      : neustart && isAfter(neustart, start) ? 'neubeginn' : 'beginn',
  });
  const relativAb = (f: Frist): Fristbeginn => {
    const b = laufAb(relativStart(), f);
    return b.grund === 'beginn' && isAfter(relativStart(), beginn) ? { abISO: INKRAFT_REVISION_2020, grund: 'inkrafttreten' } : b;
  };
  const abText = (b: Fristbeginn, label: string): string => (b.grund === 'beginn' ? label : BEGINN_LABEL[b.grund]);

  for (const u of unterbrechungen) {
    const d = parseISO(u.datum);
    if (!isBefore(d, grenze)) haltStand2020();
    if (altfall && !altAbgelaufen) {
      const alt = altFrist();
      if (vorherAbgelaufen(alt) && isAfter(d, werktagsEnde(alt.ende, input.kanton))) altAbgelaufen = alt;
    }
    const laufend = laufendeFristen();
    // Bug-Check 10.6.2026 (HOCH, deklarierte fachliche Änderung): Fällt der
    // letzte Tag auf Sa/So/Feiertag, läuft die Frist erst am nächsten
    // Werktag ab (Art. 78 i.V.m. Art. 132 Abs. 2 OR) — eine Unterbrechung
    // an DIESEM Werktag ist rechtzeitig.
    const wirksamBis = werktagsEnde((altAbgelaufen && !strafrechtOffen
      ? altAbgelaufen : laufend.bisherige ?? laufend[laufend.massgeblich]!).ende, input.kanton);
    if (isAfter(d, wirksamBis)) {
      warnungen.push(
        `${TYP_LABEL[u.typ]} vom ${fmt(d)}${NACH_EINTRITT}${fmt(wirksamBis)}) und bleibt wirkungslos${input.strafbareHandlung
          ? ', ausser die längere strafrechtliche Frist lief noch (Art. 60 Abs. 2 OR; hier nicht berechnet).'
          : ' – eine verjährte Forderung wird nicht wiederbelebt.'}`,
      );
      continue;
    }
    const abschluss = u.typ === 'klage_schlichtung' && u.prozessEnde ? parseISO(u.prozessEnde) : null;
    // Plausibilität: Abschluss kann nicht vor der Unterbrechung liegen
    if (abschluss && (isNaN(abschluss.getTime()) || isBefore(abschluss, d))) {
      warnungen.push(
        `Abschlussdatum ${isNaN(abschluss.getTime()) ? '(ungültig)' : fmt(abschluss)} der Unterbrechung vom ${fmt(d)} liegt vor der Unterbrechung oder ist ungültig – der Eintrag bleibt unberücksichtigt.`,
      );
      continue;
    }
    if (u.typ === 'klage_schlichtung') {
      // aArt. 138 Abs. 1 OR (bis 31.12.2010): während des Verfahrens begann die Verjährung mit jeder
      // gerichtlichen Handlung neu und konnte dazwischen ablaufen (BGE 147 III 419 E. 5.3.1).
      const jahreAlt = titel ? 10 : A ? A.relativJahre ?? A.absolutJahre : R.relativJahre;
      const ab = spaeter(d, A?.relativJahre === null && beginnAbs ? beginnAbs : beginn);
      const ende2010 = parseISO('2010-12-31');
      const bis2010 = abschluss && isBefore(abschluss, ende2010) ? abschluss : ende2010;
      if (isBefore(addYears(ab, jahreAlt), bis2010)) {
        warnungen.push(`Verfahren vom ${fmt(d)}: Bis zum 31.12.2010 begann die Verjährung während des Verfahrens mit jeder gerichtlichen Handlung neu und konnte dazwischen ablaufen (aArt. 138 Abs. 1 OR; BGE 147 III 419 E. 5.3.1). Gerechnet ist, dass bis ${fmt(bis2010)} zwischen zwei Handlungen nie mehr als ${jahreText(jahreAlt)} lagen.`);
      }
    }
    if (u.typ === 'klage_schlichtung' && !abschluss) {
      offeneHemmungSeit = d;
      rechenweg.push({
        beschreibung: `Unterbrechung – ${TYP_LABEL.klage_schlichtung}`,
        zwischenergebnis: `Am ${fmt(d)} unterbrochen; der Rechtsstreit ist noch nicht abgeschlossen – die Verjährung beginnt erst mit dem Abschluss vor der befassten Instanz neu zu laufen (Ausschöpfung des Instanzenzugs).`,
        normen: [N_135, N_138_1],
        rechtsprechung: [rechtsprechung('BGE_147_III_419')],
      });
      break;
    }
    // Während eines hängigen Verfahrens beginnt die Frist erst mit dessen Abschluss
    // (Art. 138 Abs. 1 OR); eine Handlung in dieser Zeit verlegt den Beginn nicht vor.
    const wirkungAb: Date = abschluss ?? d;
    neustart = neustart ? spaeter(neustart, wirkungAb) : wirkungAb;
    const stelltFest = u.typ === 'urkunde_urteil' || (abschluss != null && !!u.mitUrteil);
    // Fünfjährige Frist: Art. 137 Abs. 2 OR nur für bereits fällige Forderungen (siehe LESARTEN).
    const vorFaelligkeit = input.regime === 'kurz' && isBefore(wirkungAb, beginn);
    if (stelltFest && (!vorFaelligkeit || (u.typ === 'urkunde_urteil' && lesarten.includes('urkundeVorFaelligkeit')))) titel = true;

    const jahre = titel ? 10 : R.relativJahre;
    const beide = beginnAbs && !titel; // relative und absolute Frist beginnen neu
    // Neubeginn vor 2020: es laufen die bisherigen Fristen (Art. 49 SchlT ZGB).
    const altNeu = altfall && !titel && !altAbgelaufen && isBefore(neustart, grenze)
      ? `beginnt die Verjährung nach bisherigem Recht neu (${A!.norm})` : null;
    const zusatz = [
      titel && !stelltFest ? ' Die Forderung ist schon durch Urkunde oder Urteil festgestellt; die neue Frist dauert wieder 10 Jahre (Art. 137 OR).' : '',
      stelltFest && !titel ? ` Die Forderung war noch nicht fällig; es bleibt bei der Frist von ${R.relativJahre} Jahren.` : '',
      isAfter(neustart, wirkungAb) ? ` Das zuvor eingeleitete Verfahren ist erst am ${fmt(neustart)} abgeschlossen; die Frist beginnt erst dann (Art. 138 Abs. 1 OR).` : '',
      !beginnAbs && isBefore(neustart, beginn) ? ` Vor der Fälligkeit (${fmt(beginn)}) läuft keine Verjährung; die Frist beginnt erst dann (Art. 130 Abs. 1 OR).` : '',
      beide && isBefore(neustart, beginn) ? ` Die relative Frist beginnt erst mit der Kenntnis (${fmt(beginn)}).` : '',
    ].join('');
    rechenweg.push(abschluss
      ? {
        beschreibung: `Unterbrechung – ${TYP_LABEL.klage_schlichtung}`,
        zwischenergebnis: `Am ${fmt(d)} unterbrochen (Postaufgabe genügt)${isBefore(d, parseISO('2011-01-01')) ? '' : '; während des Verfahrens stand die Verjährung still'}. Mit Abschluss vor der befassten Instanz am ${fmt(abschluss)} ${
          altNeu ?? (beide ? `beginnen die relative Frist von ${jahre} Jahren und die absolute Frist von ${R.absolutJahre} Jahren neu` : `beginnt eine neue Frist von ${jahre} Jahren`)}${
          stelltFest && titel ? ' (gerichtliche Feststellung, Art. 137 Abs. 2 OR)' : ''}.${zusatz}`,
        normen: titel ? [N_135, N_138_1, N_137_2] : [N_135, N_138_1, N_137_1],
        rechtsprechung: [rechtsprechung('BGE_147_III_419'), rechtsprechung('BGE_114_II_335')],
      }
      : {
        beschreibung: `Unterbrechung – ${TYP_LABEL[u.typ]}`,
        zwischenergebnis: `Am ${fmt(d)} unterbrochen; ${
          altNeu ? `damit ${altNeu}` : beide ? `die relative Frist von ${jahre} Jahren und die absolute Frist von ${R.absolutJahre} Jahren beginnen neu` : `die Verjährung beginnt neu mit einer Frist von ${jahre} Jahren`}${
          stelltFest && titel ? ' (stets 10 Jahre, Art. 137 Abs. 2 OR)' : ''}.${zusatz}`,
        normen: [N_135, ...(u.typ === 'betreibungsakt' ? [N_138_2] : []), titel ? N_137_2 : N_137_1],
      });
  }

  // ── Fristende der laufenden Frist(en) inkl. Stillstand; massgeblich ist das frühere Ende ──
  let relativEnde: Date | null = null;
  let absolutEnde: Date | null = null;
  let gehemmtTage = 0;
  let verjaehrung: Date | null = null; // null = steht prozessbedingt still
  let massgeblicheFrist: 'relativ' | 'absolut' | undefined;
  haltStand2020();
  if (altfall && !altAbgelaufen && !offeneHemmungSeit) {
    const alt = altFrist();
    if (vorherAbgelaufen(alt)) altAbgelaufen = alt;
  }
  const lauf = laufendeFristen();
  /** Bisherige Frist, die das Ende bestimmt: vor 2020 abgelaufen (Abs. 1) oder länger als die neue (Abs. 2). */
  const bisherige: AltFrist | null = altAbgelaufen
    ? (strafrechtOffen ? null : altAbgelaufen)
    : offeneHemmungSeit ? null : lauf.bisherige ?? null;
  beginne.stetsZehnJahre = titel && !bisherige;
  if (bisherige) {
    verjaehrung = bisherige.ende;
    gehemmtTage = bisherige.tage;
    if (neustart && !bisherige.titel) annahmen.push(UNTERBRECHUNG_ABSOLUT);
  } else if (!offeneHemmungSeit) {
    const { relativ, absolut, massgeblich } = lauf;
    relativEnde = relativ.ende;
    gehemmtTage = relativ.tage;
    massgeblicheFrist = massgeblich;
    beginne.relativ = titel && beginnAbs ? laufAb(beginnAbs, relativ) : relativAb(relativ);
    const angehaengt = differenceInCalendarDays(relativ.ende, relativ.roh);
    const beginntSpaeter = relativ.tage > angehaengt
      ? `Am ersten Tag der Frist steht die Verjährung still; sie beginnt erst nach dem Ende des Stillstands am ${fmt(relativ.ab)} (Art. 134 OR). ` : '';
    rechenweg.push({
      beschreibung: 'Fristende der laufenden Frist (Art. 132 OR)',
      zwischenergebnis: `${beginntSpaeter}${relativ.jahre} Jahre ab ${beginne.relativ.grund === 'inkrafttreten'
        ? `${BEGINN_LABEL.inkrafttreten} (der ${fmt(grenze)} zählt mit)` : fmt(relativ.ab)} → Ende am zahlengleichen Tag: ${fmt(relativ.roh)}${
        angehaengt > 0 ? `; zuzüglich ${angehaengt} stillgestandene Tage (Art. 134 OR) → ${fmt(relativ.ende)}` : ''}.`,
      normen: relativ.tage > 0 ? [N_132, N_134] : [N_132],
    });
    if (absolut) {
      absolutEnde = absolut.ende;
      beginne.absolut = laufAb(beginnAbs!, absolut);
      const absolutTage = differenceInCalendarDays(absolut.ende, absolut.roh);
      rechenweg.push({
        beschreibung: 'Absolute Frist',
        zwischenergebnis: `${R.absolutJahre} Jahre ab ${abText(beginne.absolut, R.absolutLabel!)} (${fmt(absolut.ab)}) → ${fmt(absolut.ende)}${
          absolutTage > 0 ? ` (inkl. ${absolutTage} stillgestandene Tage)` : ''}. Sie läuft unabhängig von Kenntnis und Schadenseintritt.`,
        normen: R.normen,
        rechtsprechung: input.regime === 'delikt' || input.regime === 'delikt_person'
          ? [rechtsprechung('BGE_146_III_25')] : undefined,
      });
      if (neustart) annahmen.push(UNTERBRECHUNG_ABSOLUT + (R.absolutJahre === 20 ? UNTERBRECHUNG_ABSOLUT_20 : ''));
    } else if (beginnAbs) {
      annahmen.push(
        'Nach Anerkennung durch Urkunde oder Feststellung durch Urteil ist die neue Frist stets die zehnjährige (Art. 137 Abs. 2 OR); sie tritt an die Stelle der relativen und der absoluten Frist.',
      );
    }
    verjaehrung = massgeblich === 'absolut' ? absolut!.ende : relativ.ende;
    // Expliziter Vergleichsschritt, sobald beide Fristen parallel laufen
    if (absolut) {
      rechenweg.push({
        beschreibung: 'Massgebliches Fristende – relative vs. absolute Frist',
        zwischenergebnis: `Relative Frist endet am ${fmt(relativ.ende)}, absolute Frist am ${fmt(absolut.ende)}. ` +
          `Massgeblich ist das frühere Ende – hier die ${massgeblich === 'absolut' ? 'absolute' : 'relative'} Frist (${fmt(verjaehrung)}). ` +
          'Die relative Frist kann nie über die absolute hinauslaufen.',
        normen: R.normen,
      });
    }
  } else if (beginnAbs) {
    rechenweg.push({
      beschreibung: 'Fristenlauf während des hängigen Verfahrens (Art. 138 Abs. 1 OR)',
      zwischenergebnis: 'Die rechtzeitige Klage/das Schlichtungsgesuch unterbricht die GANZE Verjährung: Während des hängigen Verfahrens ruht ' +
        'auch die absolute Frist; ein Fristablauf ist bis zum Abschluss vor der befassten Instanz ausgeschlossen (Art. 138 Abs. 1 OR).',
      normen: [...R.normen, N_138_1],
      rechtsprechung: [rechtsprechung('BGE_147_III_419')],
    });
  }

  // ── Übergangsrecht: welches Recht gilt (Art. 49 SchlT ZGB) ──
  // (Die Zuweisung in `haltStand2020` sieht die Typverengung nicht.)
  const alt = altAbgelaufen ?? (altAnzeige as AltFrist | null);
  const altEnde = alt ? werktagsEnde(alt.ende, input.kanton) : null;
  const ue = !altfall ? null : {
    art: altAbgelaufen && strafrechtOffen ? 'unsicher' as const : bisherige ? 'bisheriges_recht' as const : 'neues_recht' as const,
    absatz: bisherige && !altAbgelaufen ? 2 as const : 1 as const,
  };
  const STRAFRECHT_OFFEN = 'Bei strafbarer Handlung galt schon nach bisherigem Recht die längere strafrechtliche Verjährung (aArt. 60 Abs. 2 OR); ob diese über den 1.1.2020 hinaus lief, ist StGB-abhängig und hier nicht berechnet.';
  if (ue) {
    const person = input.regime === 'vertrag_person';
    // Die am 1.1.2020 laufende Frist bestimmt das Ende, verlängert um Tage nach Ziff. 8 (neues Recht).
    const mitZiffer8 = alt && verjaehrung && verjaehrung.getTime() === (altLaufend as AltFrist | null)?.ende.getTime() && verjaehrung.getTime() !== alt.ende.getTime()
      ? ` Mit dem seit 2020 geltenden Stillstandsgrund von Art. 134 Abs. 1 Ziff. 8 OR endet sie am ${fmt(werktagsEnde(verjaehrung, input.kanton))}.` : '';
    const altText = alt && altEnde ? `${jahreText(alt.jahre)} ab ${fmt(alt.ab)}${alt.ende.getTime() !== alt.roh.getTime() ? ', zuzüglich Stillstand,' : ''} → ${fmt(altEnde)}${
      alt.ende.getTime() !== altEnde.getTime() ? ` (letzter Tag ${fmt(alt.ende)} arbeitsfrei → nächster Werktag, Art. 78 OR)` : ''}` : '';
    rechenweg.push({
      beschreibung: 'Übergangsrecht – Vergleich mit dem bisherigen Recht (Art. 49 SchlT ZGB)',
      zwischenergebnis: !alt
        ? 'Am 01.01.2020 war das Verfahren hängig; die Verjährung war nach bisherigem Recht nicht eingetreten (Art. 138 Abs. 1 OR). Die Frist, die mit dem Abschluss neu beginnt, richtet sich nach neuem Recht (Art. 49 Abs. 1 und 4 SchlT ZGB).'
        : ue.art === 'unsicher'
          ? `Nach bisherigem Recht (${alt.norm}): ${altText}. ${STRAFRECHT_OFFEN} Die übrigen Daten sind nach neuem Recht berechnet; das Verdikt ist unsicher.`
          : ue.art === 'bisheriges_recht' && ue.absatz === 1
            ? `Nach bisherigem Recht (${alt.norm}): ${altText}, also vor Inkrafttreten der Revision am 01.01.2020. Die Verjährung ist damit nach bisherigem Recht eingetreten; die längeren neuen Fristen gelten nicht (Art. 49 Abs. 1 SchlT ZGB).`
            : `Nach bisherigem Recht (${alt.norm}): ${altText}, also nicht vor dem 01.01.2020. ${
              alt.titel ? `Die Dauer dieser Frist hat die Revision nicht geändert.${mitZiffer8}`
                : ue.art === 'bisheriges_recht' ? `Die neue Frist von 3 Jahren ab Kenntnis endet nicht später; sie verkürzt die laufende Frist nicht (Art. 49 Abs. 2 SchlT ZGB).${mitZiffer8}`
                  : person ? `Neu gelten 3 Jahre ab Kenntnis und 20 Jahre ab Pflichtverletzung (Art. 128a OR); die Frist von 3 Jahren ${
                    lesarten.includes('zehnJahreBleiben') ? 'endet hier später als die bisherige und geht ihr deshalb vor (Art. 49 Abs. 1 SchlT ZGB).' : 'läuft frühestens ab Inkrafttreten (Art. 49 Abs. 4 SchlT ZGB).'}`
                    : 'Es gilt das neue Recht mit den längeren Fristen (Art. 49 Abs. 1 SchlT ZGB); der Beginn der laufenden Verjährung bleibt unberührt (Art. 49 Abs. 3 SchlT ZGB).'}`,
      normen: [N_49, ...(person ? [{ artikel: 'Art. 127 OR' }, { artikel: 'Art. 130 Abs. 1 OR' }] : [])],
      rechtsprechung: person ? [rechtsprechung('BGE_137_III_16')] : undefined,
    });
    if (person) {
      annahmen.push('Übergangsrecht: Nach bisherigem Recht verjährte der vertragliche Personenschaden in 10 Jahren ab Fälligkeit (Art. 127/130 Abs. 1 OR); als Fälligkeit wird der eingegebene Zeitpunkt der Pflichtverletzung übernommen (BGE 137 III 16).');
    }
    if (ue.art === 'unsicher') {
      warnungen.push(`Übergangsrecht (Art. 49 SchlT ZGB) nicht eindeutig abbildbar: ${STRAFRECHT_OFFEN} Ende nach bisherigem Recht ohne diese Umstände: ${fmt(altEnde!)}. Ergebnis fachlich prüfen.`);
    }
  }

  let verschoben: Date | null = null;
  if (bisherige) {
    // Keine der neuen Fristen ist massgeblich; das Ende steht im Schritt zum Übergangsrecht.
    verschoben = werktagsEnde(bisherige.ende, input.kanton);
    annahmen.push(`Feiertagsverschiebung nach den im Kanton ${input.kanton} staatlich anerkannten Feiertagen (Erfüllungsort als Eingabe).`);
  } else if (verjaehrung) {
    verschoben = werktagsEnde(verjaehrung, input.kanton);
    // RL-22-Nachzug: Art. 78 OR («staatlich anerkannter Feiertag») — kantonale
    // Sonderfeiertage nur für bestimmte Verfahren (NE-Schliesstage, SO 1. Mai)
    // zählen nicht; Warnung, wenn einer das Ende verschieben würde.
    const bedingtHinweis = hinweisBedingteFeiertage(verjaehrung, input.kanton);
    if (bedingtHinweis) warnungen.push(bedingtHinweis);
    if (verschoben.getTime() !== verjaehrung.getTime()) {
      rechenweg.push({
        beschreibung: 'Werktagsregel (Art. 78 OR i.V.m. Art. 132 Abs. 2 OR)',
        zwischenergebnis: `Der letzte Tag (${fmt(verjaehrung)}) fällt auf einen Samstag, Sonntag oder anerkannten Feiertag (${input.kanton}) – die Frist läuft erst am nächsten Werktag ab: ${fmt(verschoben)}.`,
        normen: [N_78],
      });
    }
    annahmen.push(`Feiertagsverschiebung nach den im Kanton ${input.kanton} staatlich anerkannten Feiertagen (Erfüllungsort als Eingabe).`);
  }

  // ── Ergebnis am Stichtag ──
  const verjaehrt = verschoben ? isAfter(stichtag, verschoben) : false;
  const unsicher = ue?.art === 'unsicher';
  rechenweg.push({
    beschreibung: 'Ergebnis am Stichtag (Art. 142 OR)',
    zwischenergebnis: (unsicher ? 'Nur nach neuem Recht gerechnet; ob es gilt, ist unsicher (Art. 49 SchlT ZGB): ' : '') + (verschoben
      ? verjaehrt
        ? `Am Stichtag ${fmt(stichtag)} ist die Forderung verjährt (letzter Tag: ${fmt(verschoben)}). Die Verjährung wird nur auf Einrede hin beachtet; die Forderung besteht als Naturalobligation weiter.`
        : `Am Stichtag ${fmt(stichtag)} ist die Forderung nicht verjährt; die Verjährung tritt mit unbenütztem Ablauf des ${fmt(verschoben)} ein.`
      : `Die Verjährung steht seit ${fmt(offeneHemmungSeit!)} prozessbedingt still (Art. 138 Abs. 1 OR); während des Verfahrens ruht auch eine allfällige absolute Frist – ein Fristende lässt sich erst nach dessen Abschluss bestimmen.`),
    normen: [N_142],
  });

  // ── Verzicht (Art. 141) als Overlay ──
  // RL-14 (Prüfung Rechtslogik 23.9.2026, F5-03/F5-04/S3-e/UI-04; Entscheid
  // David W-06 a, 24.9.2026). Art. 141 Abs. 1 OR (Fedlex SR 220, Konsolidierung
  // 1.1.2026, geprüft 24.9.2026): «Der Schuldner kann ab Beginn der Verjährung
  // jeweils für höchstens zehn Jahre auf die Erhebung der Verjährungseinrede
  // verzichten.» — «ab Beginn» regelt die Zulässigkeit (kein Vorausverzicht),
  // «höchstens zehn Jahre» die Dauer je Verzicht. Ab wann die Dauer läuft,
  // regelt das Gesetz bewusst nicht (Botschaft BBl 2014 235 S. 262: Moment des
  // Verzichts oder Verjährungseintritt, Auslegung der Erklärung). Der Rechner
  // rechnet ab Erklärung und legt das samt Alternative als Annahme offen; eine
  // zu lange Dauer wird gekürzt (Art. 20 Abs. 2 OR, BBl a.a.O.); eine
  // gesetzliche Ersatzdauer gibt es nicht (keine stille Vorgabe). Jahresgrenze
  // nach Art. 77 Abs. 1 Ziff. 3 OR (date-fns addYears: fehlt der zahlengleiche
  // Tag, letzter Tag des Monats).
  let verzichtBis: Date | null = null;
  let verzichtDatum: Date | null = null;
  if (input.verzicht && verschoben) {
    const vd = parseISO(input.verzicht.datum);
    const hoechst = addYears(vd, 10);
    const roh = input.verzicht.jahre;
    const bisEingabe = input.verzicht.bis ? parseISO(input.verzicht.bis) : null;
    const bis = bisEingabe && !isNaN(bisEingabe.getTime()) ? bisEingabe : null;
    let ende: Date | null = null;
    let dauerText = '';
    if (isBefore(vd, beginn)) {
      warnungen.push(`Verzicht vom ${fmt(vd)} liegt vor Beginn der Verjährung – ein Vorausverzicht ist nicht zulässig (Art. 141 Abs. 1 OR); der Verzicht bleibt unberücksichtigt.`);
    } else if (bis) {
      if (!isAfter(bis, vd)) {
        warnungen.push(`Das Enddatum des Verzichts (${fmt(bis)}) liegt nicht nach der Erklärung vom ${fmt(vd)}; der Verzicht bleibt unberücksichtigt.`);
      } else {
        ende = bis;
        dauerText = `bis ${fmt(bis)}`;
        if (roh !== undefined) annahmen.push('Einredeverzicht: Enddatum und Dauer in Jahren angegeben – massgeblich ist das Enddatum der Erklärung; die Jahresangabe bleibt unberücksichtigt.');
      }
    } else if (roh === undefined) {
      ende = hoechst;
      dauerText = 'ohne Dauerangabe';
      warnungen.push(`Einredeverzicht ohne Dauer: Das Gesetz kennt keine Ersatzdauer; die Dauer ist durch Auslegung der Erklärung zu ermitteln (Botschaft BBl 2014 235 S. 262). Ein unbefristeter Verzicht wird auf die Höchstdauer von 10 Jahren gekürzt (Art. 141 Abs. 1 i.V.m. Art. 20 Abs. 2 OR) – berechnet ist daher die Höchstdauer, 10 Jahre ab Erklärung (${fmt(hoechst)}); ein kürzerer Verzicht ist möglich. Nennt die Erklärung eine Dauer oder ein Enddatum, dieses eingeben.`);
    } else if (!Number.isFinite(roh) || roh <= 0) {
      warnungen.push('Die eingegebene Verzichtsdauer ist ungültig (mindestens 1 Jahr, oder ein Enddatum nach der Erklärung); der Verzicht bleibt unberücksichtigt.');
    } else {
      ende = addYears(vd, roh);
      dauerText = `für ${roh} ${roh === 1 ? 'Jahr' : 'Jahre'}`;
    }
    if (ende && isAfter(ende, hoechst)) {
      warnungen.push(
        `Ein Einredeverzicht über mehr als 10 Jahre wird auf die Höchstdauer gekürzt (Art. 141 Abs. 1 i.V.m. Art. 20 Abs. 2 OR; Botschaft BBl 2014 235 S. 262): ` +
        `wirksam bis ${fmt(hoechst)} statt ${fmt(ende)} (10 Jahre ab der Erklärung vom ${fmt(vd)}).` +
        (isBefore(vd, verschoben)
          ? ` Nach der anderen Lesart (Laufbeginn mit dem Verjährungseintritt am ${fmt(verschoben)}) läge die Grenze erst am ${fmt(addYears(verschoben, 10))}.`
          : ''),
      );
      ende = hoechst;
    }
    if (ende) {
      verzichtBis = ende;
      verzichtDatum = vd;
      const ohneWirkung = !isAfter(ende, verschoben);
      rechenweg.push({
        beschreibung: 'Einredeverzicht (Art. 141 OR)',
        zwischenergebnis: `Schriftlicher Verzicht vom ${fmt(vd)} ${dauerText}: Die Einrede kann bis ${fmt(ende)} nicht erhoben werden ` +
          '(je Verzicht höchstens 10 Jahre, Art. 141 Abs. 1 OR; Laufbeginn ab Erklärung angenommen – siehe Annahmen; Kettenverzichte bleiben möglich).' +
          (ohneWirkung ? ` Der Verzicht endet vor dem Verjährungseintritt (${fmt(verschoben)}) und bleibt ohne Auswirkung auf das Ergebnis.` : ''),
        normen: [N_141],
        rechtsprechung: [rechtsprechung('BGE_132_III_226')],
      });
      if (bis) {
        annahmen.push(`Einredeverzicht: Wirkungsende aus der Erklärung übernommen (${fmt(bis)}${isAfter(bis, ende) ? `, gekürzt auf ${fmt(ende)}` : ''}). Die Höchstdauer von 10 Jahren ist ab dem Datum der Verzichtserklärung gemessen; ab wann ein Verzicht gilt, regelt das Gesetz bewusst nicht (Botschaft BBl 2014 235 S. 262).`);
      } else {
        const alternative = isBefore(vd, verschoben) && roh !== undefined && Number.isFinite(roh) && roh > 0
          ? ` In Betracht kommt auch der Verjährungseintritt (${fmt(verschoben)}); dann wirkte der Verzicht bis ${fmt(addYears(verschoben, Math.min(roh, 10)))}.`
          : isBefore(vd, verschoben)
            ? ` In Betracht kommt auch der Verjährungseintritt (${fmt(verschoben)}) als Laufbeginn.`
            : '';
        annahmen.push(`Laufbeginn der Verzichtsdauer: gerechnet ab dem Datum der Verzichtserklärung (${fmt(vd)}). Ab wann ein Verzicht gilt, regelt das Gesetz bewusst nicht (Botschaft BBl 2014 235 S. 262).${alternative} Massgeblich ist die Auslegung der Erklärung.`);
      }
      if (isBefore(vd, parseISO(INKRAFT_REVISION_2020))) {
        // Art. 49 Abs. 4 SchlT ZGB: neues Recht erst ab 1.1.2020. aArt. 141
        // Abs. 1 OR (Fedlex SR 220, Fassung 1.11.2019, PDF/A-Filestore, geprüft
        // 24.9.2026): «Auf die Verjährung kann nicht zum voraus verzichtet
        // werden.» Dauer/Grenze nach BGE 132 III 226 E. 3.3.8.
        warnungen.push(`Verzicht vom ${fmt(vd)} vor dem 1.1.2020: Es galt aArt. 141 Abs. 1 OR («Auf die Verjährung kann nicht zum voraus verzichtet werden»); die Dauer richtete sich nach dem Parteiwillen, höchstens 10 Jahre (BGE 132 III 226 E. 3.3.8), ein gesetzliches Schriftformerfordernis bestand noch nicht. Gerechnet ist nach denselben Regeln wie für das geltende Recht – fachlich prüfen.`);
      } else {
        annahmen.push('Schriftform des Verzichts (Art. 141 Abs. 1bis OR) wird als erfüllt unterstellt; in AGB kann nur der Verwender verzichten.');
      }
    }
  }
  // F5-03: verjährt, aber die Einrede ist am Stichtag durch einen bereits
  // erklärten, noch laufenden Verzicht ausgeschlossen (Art. 141 Abs. 1 / 142 OR).
  const einredeAusgeschlossen = verjaehrt && verzichtBis != null && verzichtDatum != null
    && !isAfter(verzichtDatum, stichtag) && !isAfter(stichtag, verzichtBis);
  const verzichtAbgelaufen = verjaehrt && verzichtBis != null && verschoben != null
    && isAfter(verzichtBis, verschoben) && isAfter(stichtag, verzichtBis);
  const verzichtZusatzVerjaehrt = einredeAusgeschlossen
    ? ` Einrede durch Verzicht bis ${fmt(verzichtBis!)} ausgeschlossen (Art. 141 Abs. 1 OR).`
    : verzichtAbgelaufen
      ? ` Sie ist als Einrede geltend zu machen (Art. 142 OR); der Einredeverzicht wirkte bis ${fmt(verzichtBis!)} und ist abgelaufen.`
      : ' Sie ist als Einrede geltend zu machen (Art. 142 OR).';

  if (input.strafbareHandlung) {
    warnungen.push(
      'Strafbare Handlung (Art. 60 Abs. 2 OR): Der Anspruch verjährt frühestens mit Eintritt der strafrechtlichen Verfolgungsverjährung (Art. 97 StGB) – diese Längerfrist ist StGB-abhängig und hier nicht berechnet; das ausgewiesene Datum kann sich nach hinten verschieben.',
    );
  }
  if (!A && isBefore(beginn, grenze)) {
    annahmen.push('Fristbeginn vor dem 1.1.2020: Die Fristen von 10 und 5 Jahren (Art. 127 und 128 OR) hat die Revision des Verjährungsrechts nicht geändert (Art. 49 SchlT ZGB).');
  }

  const normverweise: Normverweis[] = [
    ...R.normen, N_132, N_78,
    ...(hemmungen.length ? [N_134] : []),
    ...(unterbrechungen.length ? [N_135, N_137_1] : []),
    ...(unterbrechungen.some((u) => u.typ === 'urkunde_urteil' || (u.typ === 'klage_schlichtung' && u.mitUrteil)) ? [N_137_2] : []),
    ...(unterbrechungen.some((u) => u.typ === 'klage_schlichtung') ? [N_138_1] : []),
    ...(unterbrechungen.some((u) => u.typ === 'betreibungsakt') ? [N_138_2] : []),
    ...(input.verzicht ? [N_141] : []),
    ...(input.strafbareHandlung ? [N_60_2] : []),
    ...(ue ? [N_49] : []),
    N_142,
  ];

  // Bei Zwei-Fristen-Regimes die massgebliche Frist im Ergebnis benennen; nach einer
  // Unterbrechung läuft sie nicht mehr ab Kenntnis bzw. Verhalten (§8).
  const fristZusatz = R.absolutJahre != null && massgeblicheFrist
    ? !beginne.absolut
      ? ' Massgeblich ist die durch Unterbrechung neu angesetzte Frist (stets 10 Jahre, Art. 137 Abs. 2 OR).'
      : ` Massgeblich ist die ${massgeblicheFrist === 'absolut'
        ? `absolute Frist (${R.absolutJahre} Jahre ab ${abText(beginne.absolut, R.absolutLabel!)})`
        : `relative Frist (${R.relativJahre} Jahre ab ${abText(beginne.relativ!, R.beginnLabel)})`}.`
    : '';
  const ergebnisText = bisherige && verschoben
    ? ue?.absatz === 1
      ? verjaehrt
        ? `Verjährt nach bisherigem Recht (Art. 49 Abs. 1 SchlT ZGB): Die Verjährung ist nach bisherigem Recht (${bisherige.norm}) mit Ablauf des ${fmt(verschoben)} eingetreten, also vor Inkrafttreten der Revision am 01.01.2020; die längeren neuen Fristen gelten nicht (Stichtag ${fmt(stichtag)}).${verzichtZusatzVerjaehrt}`
        : `Nicht verjährt am Stichtag ${fmt(stichtag)}: Nach bisherigem Recht (${bisherige.norm}) tritt die Verjährung mit unbenütztem Ablauf des ${fmt(verschoben)} ein, also vor dem 01.01.2020; die längeren neuen Fristen gelten nicht (Art. 49 Abs. 1 SchlT ZGB).`
      : verjaehrt
        ? `Verjährt: Die Verjährung ist mit Ablauf des ${fmt(verschoben)} eingetreten (Stichtag ${fmt(stichtag)}). Massgeblich ist die längere bisherige Frist (${bisherige.norm}; Art. 49 Abs. 2 SchlT ZGB).${verzichtZusatzVerjaehrt}`
        : `Nicht verjährt: Die Verjährung tritt mit unbenütztem Ablauf des ${fmt(verschoben)} ein. Massgeblich ist die längere bisherige Frist (${bisherige.norm}; Art. 49 Abs. 2 SchlT ZGB).${verzichtBis && isAfter(verzichtBis, verschoben) ? ` Zufolge Einredeverzichts ist die Einrede bis ${fmt(verzichtBis)} ausgeschlossen.` : ''}`
    : ue?.art === 'unsicher'
      ? `Unsicher (Übergangsrecht, Art. 49 SchlT ZGB): Ende nach bisherigem Recht (${alt!.norm}) ${fmt(altEnde!)}; Ende nach neuem Recht ${verschoben ? fmt(verschoben) : 'offen (Verfahren hängig)'}. ${STRAFRECHT_OFFEN} Ergebnis fachlich prüfen.`
      : verschoben
    ? verjaehrt
      ? `Verjährt: Die Verjährung ist mit Ablauf des ${fmt(verschoben)} eingetreten (Stichtag ${fmt(stichtag)}).${fristZusatz}${verzichtZusatzVerjaehrt}`
      : `Nicht verjährt: Die Verjährung tritt mit unbenütztem Ablauf des ${fmt(verschoben)} ein.${fristZusatz}${verzichtBis && isAfter(verzichtBis, verschoben) ? ` Zufolge Einredeverzichts ist die Einrede bis ${fmt(verzichtBis)} ausgeschlossen.` : ''}`
    : `Die Verjährung steht prozessbedingt still (Art. 138 Abs. 1 OR); während des hängigen Verfahrens läuft auch eine allfällige absolute Frist nicht weiter – ein Fristende lässt sich erst nach Abschluss des Verfahrens bestimmen.`;

  return {
    ergebnis: ergebnisText,
    status: 'ok',
    rechenweg,
    annahmen,
    warnungen,
    normverweise,
    relativEndeISO: relativEnde ? iso(werktagsEnde(relativEnde, input.kanton)) : undefined,
    absolutEndeISO: absolutEnde ? iso(werktagsEnde(absolutEnde, input.kanton)) : undefined,
    verjaehrungISO: verschoben ? iso(verschoben) : undefined,
    massgeblicheFrist,
    verjaehrtAmStichtag: verjaehrt,
    verzichtBisISO: verzichtBis ? iso(verzichtBis) : undefined,
    ...(verzichtBis ? { einredeAusgeschlossenAmStichtag: einredeAusgeschlossen } : {}),
    gehemmtTage: gehemmtTage || undefined,
    ...(ue ? { uebergangsrecht: { ...ue, ...(altEnde ? { altrechtEndeISO: iso(altEnde) } : {}) } } : {}),
  };
}
