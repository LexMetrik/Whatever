// Dossier: bibliothek/normen/feiertage-kantone-bj.md
import { addDays, addMonths, addYears, isAfter, isBefore } from 'date-fns';
import type { Kanton } from '../types/legal';
import { dauerTageInklusiv } from './datumsUtils';
import {
  bedingteFeiertageSatz, istArbeitsfreierTag, naechsterWerktag, strengeLesart, unsichereFeiertageSatz,
  type FeiertagsKontext, type FeiertagsLesart,
} from '../data/zpoFeiertage';

// ─── Generische Fristen-Engine ────────────────────────────────────────────
//
// Modus-agnostischer Kern für Fristberechnungen. Die Unterschiede zwischen
// ZPO (Ruhen/Herausschneiden des Stillstands) und SchKG (kein Ruhen, sondern
// Verlängerung um 3 Werktage nach Art. 63) werden über die `Stillstand`-
// Strategie abgebildet. So nutzen beide Rechner dieselbe Datums-Arithmetik.
//
//   Endregel 'ruhen_weiter'      – ZPO Art. 145/146: Stillstand pausiert die
//                                  Frist; Ende in Stillstand → Tag nach Periode.
//   Endregel 'verlaengerung_3wt' – SchKG Art. 63: Frist läuft durch; nur wenn
//                                  das Ende in die geschlossene Zeit fällt,
//                                  Verlängerung auf den 3. Werktag danach.
//   Endregel 'nur_werktag'       – kein Stillstand; nur Art. 142 Abs. 3 ZPO
//                                  (Ende auf Sa/So/Feiertag → nächster Werktag).

export type Periode = { key: string; von: Date; bis: Date };

type Endregel = 'ruhen_weiter' | 'verlaengerung_3wt' | 'nur_werktag';

export type Einheit = 'tage' | 'wochen' | 'monate' | 'jahre';

export interface Stillstand {
  /** Geschlossene Periode, in die `d` fällt – oder null. */
  periodeFuer(d: Date): Periode | null;
  /** Alle geschlossenen Perioden, die in diesem Jahr beginnen, nach Beginn geordnet (für kumulative Ruhen-Verlängerung). */
  perioden(jahr: number): Periode[];
  /** Pausieren geschlossene Tage die Tageszählung (Ruhen)? */
  ruhenZaehlung: boolean;
  /** Wie wird ein Fristende in/an geschlossener Zeit behandelt? */
  endregel: Endregel;
}

/**
 * Technische Sicherung der Zählschleifen (RV-166/RV-167, 25.12.2026): Darüber
 * gibt es eine Meldung statt eines Datums, nie ein abgeschnittenes Ergebnis.
 * 200 Jahre liegen weit über jeder verfahrensrechtlichen Frist. Vorher brachen
 * die Schleifen nach 50 Stillstandsperioden bzw. 4000 Tagen ab.
 */
const HOECHSTDAUER_JAHRE = 200;
const ZU_LANG = `Die Frist dauert mit Stillstand länger als ${HOECHSTDAUER_JAHRE} Jahre; dafür wird kein Fristende berechnet.`;

/** Strategie ohne jede geschlossene Zeit (nur Werktagsverschiebung am Ende). */
export const OHNE_STILLSTAND: Stillstand = {
  periodeFuer: () => null,
  perioden: () => [],
  ruhenZaehlung: false,
  endregel: 'nur_werktag',
};

/** Dauer einer Periode in Kalendertagen (inklusiv). */
function dauerTage(p: Periode): number {
  return dauerTageInklusiv(p);
}

/**
 * Der n-te Werktag NACH `d`. Samstag, Sonntag und anerkannte Feiertage am
 * Gerichtsort zählen nicht mit (Art. 63 SchKG; BGE 108 III 49).
 * `kontext`: Feiertags-Kontext (RL-22-Nachzug, zpoFeiertage.ts «Bedingte
 * kantonale Feiertage»); Voreinstellung 'allgemein' = sichere Richtung.
 */
export function nthWerktagNach(d: Date, n: number, kanton: Kanton, kontext: FeiertagsLesart = 'allgemein'): Date {
  let c = d;
  let gezaehlt = 0;
  for (let guard = 0; guard < 100 && gezaehlt < n; guard++) {
    c = addDays(c, 1);
    if (!istArbeitsfreierTag(c, kanton, kontext)) gezaehlt += 1;
  }
  return c;
}

// ─── Tagesfristen ─────────────────────────────────────────────────────────
// Beginn am Folgetag (Art. 142 Abs. 1 ZPO). Geschlossene Tage werden nur dann
// nicht mitgezählt, wenn die Strategie ruhen lässt (ZPO). Die Endnormalisierung
// erfolgt separat über normalisiereEnde().

export function fristendeTage(
  ereignis: Date,
  laenge: number,
  st: Stillstand,
): { diesAQuo: Date; ende: Date } {
  let cursor = addDays(ereignis, 1);
  let gezaehlt = 0;
  let diesAQuo: Date | null = null;
  const grenze = addYears(ereignis, HOECHSTDAUER_JAHRE);
  if (isAfter(addDays(ereignis, laenge), grenze)) throw new Error(ZU_LANG);
  while (+cursor <= +grenze) {
    const geschlossen = st.ruhenZaehlung && st.periodeFuer(cursor) !== null;
    if (!geschlossen) {
      gezaehlt += 1;
      if (gezaehlt === 1) diesAQuo = cursor;
      if (gezaehlt === laenge) return { diesAQuo: diesAQuo!, ende: cursor };
    }
    cursor = addDays(cursor, 1);
  }
  throw new Error(ZU_LANG);
}

// ─── Wochen-/Monats-/Jahresfristen (gleichbezeichneter Tag) ───────────────

function naivesEnde(ref: Date, einheit: Einheit, N: number): Date {
  switch (einheit) {
    case 'wochen': return addDays(ref, 7 * N);
    case 'monate': return addMonths(ref, N);
    case 'jahre':  return addYears(ref, N);
    case 'tage':   return addDays(ref, N);
  }
}

export function fristendeKalender(
  ereignis: Date,
  einheit: Einheit,
  laenge: number,
  st: Stillstand,
  beginnFolgetag: boolean,
): { diesAQuo: Date; fristbeginn: Date; ende: Date; verlaengerungTage: number } {
  // diesAQuo = ZÄHL-ANKER (gleichbezeichneter Tag): Ereignistag selbst, bzw.
  // letzter Tag der Stillstandsperiode, falls das Ereignis in eine ruhende
  // Periode fällt. Nicht zur Anzeige als «Fristbeginn» (RV-63): der Lauf beginnt
  // dann erst am ersten Tag nach dem Stillstand (Art. 146 Abs. 1 ZPO; BGE 138 III
  // 610 E. 2.8) — das ist `fristbeginn`. Ausserhalb des Stillstands ist es der
  // Ereignistag (Art. 142 Abs. 2 ZPO; BGE 150 III 367 E. 5).
  const p0 = st.ruhenZaehlung ? st.periodeFuer(ereignis) : null;
  const diesAQuo = p0 ? p0.bis : ereignis;

  let ref = diesAQuo;
  if (beginnFolgetag) ref = addDays(ref, 1);

  let ende = naivesEnde(ref, einheit, laenge);

  // Kumulative Stillstandsverlängerung – nur bei echtem Ruhen (ZPO). Jede Periode,
  // die spätestens am (bereits verlängerten) Ende beginnt, wird ganz angehängt; die
  // Perioden liegen zeitlich geordnet, darum genügt ein Durchlauf. Er endet an der
  // ersten Periode nach Fristende (RV-166: vorher nach höchstens 50 Perioden).
  let verlaengerungTage = 0;
  if (st.endregel === 'ruhen_weiter') {
    const grenze = addYears(ref, HOECHSTDAUER_JAHRE);
    for (let jy = ref.getFullYear() - 1; jy <= ende.getFullYear(); jy++) {
      if (isAfter(ende, grenze)) throw new Error(ZU_LANG);
      for (const p of st.perioden(jy)) {
        // BK-Abgleich-Fix 10.6.2026 (B-1, deklarierte fachliche Änderung —
        // normen/zpo-fristen-bk-abgleich.md): p.von ≥ ref statt strikt >.
        // Im Mindermeinungs-Modus ist ref = diesAQuo + 1; fällt dieser
        // Folgetag exakt auf den Periodenbeginn (15.7./18.12./7. Tag vor
        // Ostern), ging die Verlängerung verloren (Ende einen Monat zu
        // früh). Im BGer-Modus ist p.von = ref unerreichbar (Ereignis IM
        // Stillstand verschiebt diesAQuo ans Periodenende) — byte-golden.
        if (isBefore(p.von, ref)) continue;
        if (isAfter(p.von, ende)) break;
        const d = dauerTage(p);
        ende = addDays(ende, d);
        verlaengerungTage += d;
      }
    }
  }

  const fristbeginn = p0 || beginnFolgetag ? addDays(diesAQuo, 1) : diesAQuo;
  return { diesAQuo, fristbeginn, ende, verlaengerungTage };
}

// ─── Endnormalisierung ────────────────────────────────────────────────────

export function normalisiereEnde(
  ende: Date,
  kanton: Kanton,
  st: Stillstand,
  kontext: FeiertagsLesart = 'allgemein',
): { tag: Date; verschoben: boolean } {
  // SchKG Art. 63: Ende IN geschlossener Zeit → 3. Werktag danach. Liegt das
  // Ende nur auf einem Sa/So/Feiertag (nicht in der Periode), gilt nicht die
  // Dreitagesregel, sondern Art. 31 SchKG i.V.m. Art. 142 Abs. 3 ZPO
  // (Verschiebung auf den nächsten Werktag) – BSK-Schmid/Bauer, Art. 63 N. 5.
  if (st.endregel === 'verlaengerung_3wt') {
    // Schleife bis zum stabilen Ergebnis (Review-Befund M-1, 6.6.2026): JEDES
    // Zwischenergebnis ist das massgebliche Fristende und wird erneut geprüft —
    // (a) die Werktagsverschiebung (Art. 31 SchKG i.V.m. Art. 142 Abs. 3 ZPO)
    //     darf nicht in geschlossene Zeit hineinführen (Sa/So vor Ferienbeginn),
    // (b) der 3. Werktag nach Periodenende (Art. 63 SchKG) kann in einen NICHT
    //     angrenzenden Rechtsstillstand fallen (die Verbund-Hülle merged nur
    //     angrenzende Perioden) — dann greift Art. 63 erneut.
    let d = ende;
    let verschoben = false;
    for (let guard = 0; guard < 12; guard++) {
      const p = st.periodeFuer(d);
      if (p) { d = nthWerktagNach(p.bis, 3, kanton, kontext); verschoben = true; continue; }
      const w = naechsterWerktag(d, kanton, kontext);
      if (+w !== +d) { d = w; verschoben = true; continue; }
      break;
    }
    return { tag: d, verschoben };
  }

  // ruhen_weiter (ZPO) und nur_werktag: gemeinsame Schleife. Bei ruhen_weiter
  // springt das Ende über eine ruhende Periode auf den Tag nach deren Ende.
  let d = ende;
  let verschoben = false;
  for (let guard = 0; guard < 400; guard++) {
    const p = st.endregel === 'ruhen_weiter' ? st.periodeFuer(d) : null;
    if (p) { d = addDays(p.bis, 1); verschoben = true; continue; }
    if (istArbeitsfreierTag(d, kanton, kontext)) { d = addDays(d, 1); verschoben = true; continue; }
    break;
  }
  return { tag: d, verschoben };
}

/**
 * RL-22-Nachzug: Warnsatz, wenn ein bedingter kantonaler Feiertag (NE-Schliess-
 * tag, SO 1. Mai), der im `kontext` NICHT zählt, das Fristende verändern würde.
 * Vergleicht die Endnormalisierung im Kontext mit der weitesten Lesart.
 * RL-23 (Q5, W-11 a): sonst Warnsatz, wenn ein im Kontext GEZÄHLTER, aber
 * unsicherer Tag (GL 2.1.) das Ende verschoben hat (Vergleich mit der
 * strengen Lesart ohne diesen Tag).
 * `richtung` 'frueher' = Handlungsfrist (Engine wählt das frühere Ende),
 * 'spaeter' = frühestes zulässiges Datum (Engine wählt das spätere).
 */
export function hinweisBedingteFeiertageEnde(
  ende: Date,
  kanton: Kanton,
  st: Stillstand,
  kontext: FeiertagsKontext,
  richtung: 'frueher' | 'spaeter' = 'frueher',
): string | null {
  const eng = normalisiereEnde(ende, kanton, st, kontext).tag;
  const weit = normalisiereEnde(ende, kanton, st, 'weitest').tag;
  const streng = normalisiereEnde(ende, kanton, st, strengeLesart(kontext)).tag;
  return bedingteFeiertageSatz(ende, eng, weit, kanton, kontext, richtung)
    ?? unsichereFeiertageSatz([[ende, eng]], eng, streng, kanton, kontext, richtung);
}
