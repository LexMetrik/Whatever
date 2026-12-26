// ─── P1-c/P1-d · Fedlex-Wiedervorlage + Currency-Sidecar (Netz-Generator) ────
//
// Fedlex publiziert ZUKUNFTS-datierte Konsolidierungen (dateApplicability > heute)
// bereits im Triplestore. Dieser Generator erntet je Bund-Volltext-Erlass die
// NÄCHSTE künftige Fassung und schreibt sie
//   (a) als datierte Wiedervorlage in das Verfallsregister (markierter AUTO-Block,
//       bibliothek/register/parameter-verfall.md, bestehende 5-Spalten-Grammatik) —
//       check:verfall liest sie offline mit, fällige Einträge werden automatisch rot;
//   (b) als Sidecar public/normtext/currency.json ({erlassKey:{geprueftAm,
//       naechsteFassungAb?}} bzw. {neuereFassungSeit} für überholte Erlasse) für den
//       Erlass-Kopf (P1-d, «geltend geprüft am …»).
//
//   npm run gen:fedlex-wiedervorlage -- --datum=$(date +%F)   (Netz, manuell)
//
// Quelle: ausschliesslich der amtliche Fedlex-SPARQL-Endpunkt (§0c). Grundmenge =
// register.json, ebene='bund' & status='snapshot' (die kanonische 218er-Menge,
// §0c) — nicht die lesePins()-Basis, deren Namens-Regex 11 Ziffern-Pins verfehlt.
//
// §8-Ehrlichkeit: «geltend geprüft am» wird NUR für Erlasse geschrieben, deren
// gepinnte Fassung == der geltenden Fedlex-Konsolidierung ist. Erlasse, die der
// Lauf als ÜBERHOLT erkennt (P1-a-Rückstand), erhalten KEINEN geprüft-Chip —
// eine falsche Freshness-Aussage wäre §8-widrig. Sie tragen stattdessen
// `neuereFassungSeit`: der Leser sagt, dass eine neuere Fassung gilt (26.12.2026).
//
// §0b Regel 5: reine erhebe()-Funktion (deterministisch, injizierbare fetchImpl)
// getrennt vom Schreiben. §2: kein Date.now() in der Erhebung — --datum aus der Shell.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sparqlBatch, type FetchImpl } from './fedlex-sparql.ts';
import { lesePinsVoll, type PinVoll } from './fedlex-pins.ts';
import { loeseHtmlManifeste, ohneHtml, type HtmlStand } from './fedlex-manifest.ts';
import { anerkannteAufhebungNachEli } from '../src/lib/normtext/aufhebungen.ts';

const wurzel = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REGISTER_JSON = resolve(wurzel, 'public/normtext/register.json');
const CURRENCY_JSON = resolve(wurzel, 'public/normtext/currency.json');
const VERFALL_MD = resolve(wurzel, 'bibliothek/register/parameter-verfall.md');

const MARKE_START = '<!-- AUTO fedlex-wiedervorlage -->';
const MARKE_ENDE = '<!-- /AUTO fedlex-wiedervorlage -->';

export type ErlassBasis = {
  key: string; sr: string | null; kuerzel: string;
  ebene: string; status: string; quelleUrl: string; fassungsToken: string;
};
export type WiedervorlageEintrag = {
  key: string; sr: string; kuerzel: string; gepinnt: string; naechste: string; // ISO
};
/** Entweder geprüft-aktuell (`geprueftAm`) ODER überholt (`neuereFassungSeit`), nie beides. */
export type CurrencyEintrag =
  | { geprueftAm: string; naechsteFassungAb?: string }
  | { neuereFassungSeit: string };
export type UeberholtEintrag = { key: string; gepinnt: string; geltend: string };
// G-AUFH-Follow-up (#259): ganz aufgehobener Erlass (jolux:dateNoLongerInForce
// auf der ConsolidationAbstract). `aufgehobenSeit` = amtliches Aufhebungsdatum
// (ISO); `kuenftig` = Aufhebung erst nach dem Laufdatum angekündigt.
//
// SSoT-Anschluss (#287-Nachzug, David-Entscheid 3.8.2026 «führe die BMV nach»):
// `anerkannt` = der Repeal ist in src/lib/normtext/aufhebungen.ts DEKLARIERT und
// deckt sich mit dem amtlichen Datum — der Erlass wird bewusst als historische
// Fassung geführt (§8), die Massnahme ist ERLEDIGT. Ohne diesen Anschluss meldete
// der Register-Block auch nachgeführte Aufhebungen unverändert als «Massnahme
// nötig» — eine zweite, widersprechende Wahrheit neben check:fedlex-versionen,
// das denselben Erlass zeitgleich als «OK (aufgehoben)» führt (§5). Die
// Anerkennungs-Bedingung ist WÖRTLICH dieselbe wie im Tor
// (fedlex-versionen-pruefen.ts): deklariert UND bereits wirksam UND Datums-
// Identität. Ein UNDEKLARIERTER Repeal bleibt roh und laut (Sinn von G-AUFH).
export type AufhebungEintrag = {
  key: string; sr: string; kuerzel: string; gepinnt: string; aufgehobenSeit: string; kuenftig: boolean;
  /** Repeal in aufhebungen.ts deklariert UND wirksam UND datumsgleich (§5/§8). */
  anerkannt: boolean;
  /** Nachfolge-Erlass aus der Deklaration (nur bei `anerkannt`). */
  nachfolger?: { sr: string; eli: string };
};
// Nachzug C (Gegenprüfung #414, Befund 4): ein Pin, der auf einer NICHT-
// KANONISCHEN html-Manifestation klebt (Alias-URL / Alt-Revision desselben
// Konsolidierungsdatums), ist datumsmässig aktuell — der Frische-Chip hielt ihn
// darum für «geltend geprüft», während check:fedlex-versionen ihn zeitgleich
// ROT meldete. Zwei Wahrheiten über denselben Erlass (§5). Die Kanonik ist jetzt
// zweite Ausschluss-Dimension neben istUeberholt.
export type NichtKanonischEintrag = { key: string; gepinntN: number; kanonischN: number };
/** Überholt, aber Fedlex liefert die geltende Fassung noch nicht als HTML (Re-Pin unmöglich). */
export type OhneHtmlEintrag = { key: string; sr: string; kuerzel: string; gepinnt: string; geltend: string;
  /** Inkrafttreten der ersten Fassung nach dem Pin: seither ist unser Text überholt. */
  seit: string;
};
export type Erhebung = {
  wiedervorlage: WiedervorlageEintrag[];
  currency: Record<string, CurrencyEintrag>;
  ueberholt: UeberholtEintrag[];
  /** Teilmenge von `ueberholt`. */
  ohneHtml: OhneHtmlEintrag[];
  aufhebungen: AufhebungEintrag[];
  nichtKanonisch: NichtKanonischEintrag[];
  ohneDaten: string[];
};

/** Abstract-ELI aus register.quelleUrl (…/eli/cc/…/de → cc/…). null = kein cc-ELI. */
export function abstraktEli(quelleUrl: string): string | null {
  const m = quelleUrl.match(/\/eli\/(cc\/[^?#]+?)(?:\/(?:de|fr|it))?$/);
  return m ? m[1] : null;
}

/** «20260701» → «2026-07-01» (ISO, als String vergleichbar). */
export function isoAusToken(t: string): string {
  return `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`;
}

/** «2026-10-01» → «1.10.2026» (Verfall-Grammatik-parsbar, ohne führende Nullen). */
export function deDatum(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${Number(d)}.${Number(m)}.${y}`;
}

/**
 * Reine Erhebung (deterministisch, testbar): fragt je Erlass die
 * Konsolidierungs-Daten und leitet Wiedervorlage + Currency + Überholt-Befund ab.
 * `datum` = Laufdatum (ISO); geltend = max(date ≤ datum), künftig = min(date > datum).
 */
// `nichtKanonischeElis`: Abstract-ELIs, deren gepinntes html-N nicht der
// kanonischen isExemplifiedBy-Manifestation entspricht. Wird INJIZIERT statt
// hier aufgelöst — die Erhebung bleibt rein/deterministisch (§0b Regel 5), und
// die Kanonik-Wahrheit stammt aus derselben Quelle wie das Tor
// (loeseHtmlManifeste, scripts/fedlex-manifest.ts), nicht aus einer zweiten
// Ableitung (§5). Default leer: die bestehenden 3-Argument-Aufrufer
// (fedlex-repin-batch.ts, Unit-Tests) verhalten sich unverändert.
export async function erhebe(
  erlasse: ErlassBasis[], datum: string, fetchImpl: FetchImpl,
  nichtKanonischeElis: ReadonlyMap<string, { gepinntN: number; kanonischN: number }> = new Map(),
  htmlProEli: ReadonlyMap<string, readonly HtmlStand[]> = new Map(),
): Promise<Erhebung> {
  const bund = erlasse.filter((e) => e.ebene === 'bund' && e.status === 'snapshot' && e.quelleUrl && e.sr);
  const perEli = new Map<string, ErlassBasis>();
  const werte: string[] = [];
  for (const e of bund) {
    const eli = abstraktEli(e.quelleUrl);
    if (!eli) continue;
    perEli.set(eli, e);
    werte.push(`<https://fedlex.data.admin.ch/eli/${eli}>`);
  }

  // G-AUFH-Follow-up (#259): dateNoLongerInForce (Ganz-Aufhebung) additiv per
  // OPTIONAL abfragen — sie liegt auf der ConsolidationAbstract (?abstract),
  // nicht auf der Consolidation (?c). Ein aufgehobener Erlass darf NIE als
  // «geltend geprüft» durchgehen (§8) — er wird zum Aufhebungs-Posten.
  const baueQuery = (values: string) => `
PREFIX jolux: <http://data.legilux.public.lu/resource/ontology/jolux#>
SELECT ?abstract ?date ?noLonger WHERE {
  VALUES ?abstract { ${values} }
  ?c jolux:isMemberOf ?abstract ; jolux:dateApplicability ?date .
  OPTIONAL { ?abstract jolux:dateNoLongerInForce ?noLonger }
}`;
  const bindings = await sparqlBatch(werte, baueQuery, { fetchImpl });

  const datenProEli = new Map<string, string[]>();
  // dateNoLongerInForce steht auf jeder date-Zeile eines aufgehobenen Abstracts;
  // wir halten das früheste Datum (defensiv — je Abstract sollte es eindeutig sein).
  const noLongerProEli = new Map<string, string>();
  for (const b of bindings) {
    if (!b.abstract || !b.date) continue;
    const eli = b.abstract.value.replace('https://fedlex.data.admin.ch/eli/', '');
    const liste = datenProEli.get(eli) ?? [];
    liste.push(b.date.value.slice(0, 10));
    datenProEli.set(eli, liste);
    const nl = (b as { noLonger?: { value: string } }).noLonger?.value;
    if (nl) {
      const kurz = nl.slice(0, 10);
      const bisher = noLongerProEli.get(eli);
      if (bisher === undefined || kurz < bisher) noLongerProEli.set(eli, kurz);
    }
  }

  const wiedervorlage: WiedervorlageEintrag[] = [];
  const currency: Record<string, CurrencyEintrag> = {};
  const ueberholt: UeberholtEintrag[] = [];
  const ohneHtmlListe: OhneHtmlEintrag[] = [];
  const aufhebungen: AufhebungEintrag[] = [];
  const nichtKanonisch: NichtKanonischEintrag[] = [];
  const ohneDaten: string[] = [];

  for (const [eli, e] of perEli) {
    const daten = [...(datenProEli.get(eli) ?? [])].sort();
    const gepinnt = isoAusToken(e.fassungsToken);
    // G-AUFH-Follow-up: Ganz-Aufhebung hat VORRANG — der Erlass wird als
    // Aufhebungs-Posten geführt, nicht als Frische-Wiedervorlage, und erhält
    // KEINEN geprüft-Chip (§8). Der SSoT-Anschluss (#287-Nachzug) entscheidet
    // nur über die DARSTELLUNG (erledigt vs. Massnahme nötig) — die Zeile bleibt
    // in beiden Fällen sichtbar (§8: nicht wegglätten, nicht stillschweigend
    // entfernen). Der geprüft-Chip bleibt in beiden Fällen aus.
    const noLonger = noLongerProEli.get(eli) ?? null;
    // Überholt VOR dem Aufhebungs-Zweig: bis zum Aufhebungstag gilt der Erlass, eine neuere
    // Fassung ist also fällig (sonst fehlte er im Re-Pin, im Zettel und im Register).
    const geltend = daten.filter((d) => d <= datum).at(-1);
    const istUeberholt = !!geltend && geltend > gepinnt && !(noLonger && noLonger <= datum);
    if (istUeberholt) {
      ueberholt.push({ key: e.key, gepinnt, geltend });
      // Erste Fassung nach dem Pin, nicht die jüngste: seither ist unser Text überholt.
      const seit = daten.find((d) => d > gepinnt)!;
      currency[e.key] = { neuereFassungSeit: seit };
      if (ohneHtml(htmlProEli.get(eli) ?? [], gepinnt, datum)) {
        ohneHtmlListe.push({ key: e.key, sr: e.sr!, kuerzel: e.kuerzel, gepinnt, geltend, seit });
      }
    }
    if (noLonger) {
      const kuenftig = noLonger > datum;
      // Identische Bedingung wie im Tor (fedlex-versionen-pruefen.ts): eine
      // Deklaration, die vom amtlichen Datum abweicht oder eine noch nicht
      // wirksame Aufhebung behauptet, gilt NICHT als anerkannt — sie ist dort
      // ROT und darf hier nicht als «erledigt» erscheinen.
      const dekl = anerkannteAufhebungNachEli(eli);
      const anerkannt = !!dekl && !kuenftig && noLonger === dekl.seit;
      aufhebungen.push({
        key: e.key, sr: e.sr!, kuerzel: e.kuerzel, gepinnt,
        aufgehobenSeit: noLonger, kuenftig, anerkannt,
        ...(anerkannt && dekl?.nachfolger
          ? { nachfolger: { sr: dekl.nachfolger.sr, eli: dekl.nachfolger.eli } }
          : {}),
      });
      continue;
    }
    if (daten.length === 0) { ohneDaten.push(e.key); continue; }
    const naechste = daten.find((d) => d > datum); // sortiert asc → früheste künftige

    // Kanonik als ZWEITE Ausschluss-Dimension (Gegenprüfung #414, Befund 4):
    // aktuelles Datum, aber nicht-kanonische Manifestation ⇒ die gepinnte
    // Fassung ist nicht die treue — kein Frische-Chip. Sonst behauptete der
    // Chip «geprüft», während check:fedlex-versionen denselben Pin rot meldet.
    const kanonikBefund = nichtKanonischeElis.get(eli);
    if (kanonikBefund) {
      nichtKanonisch.push({ key: e.key, ...kanonikBefund });
    }

    if (naechste) wiedervorlage.push({ key: e.key, sr: e.sr!, kuerzel: e.kuerzel, gepinnt, naechste });
    // §8: geprüft-Chip nur für aktuelle (nicht überholte) UND kanonisch
    // gepinnte Erlasse.
    if (!istUeberholt && !kanonikBefund) {
      currency[e.key] = { geprueftAm: datum, ...(naechste ? { naechsteFassungAb: naechste } : {}) };
    }
  }

  wiedervorlage.sort((a, b) => a.naechste.localeCompare(b.naechste) || a.sr.localeCompare(b.sr));
  aufhebungen.sort((a, b) => a.aufgehobenSeit.localeCompare(b.aufgehobenSeit) || a.sr.localeCompare(b.sr));
  nichtKanonisch.sort((a, b) => a.key.localeCompare(b.key));
  ohneHtmlListe.sort((a, b) => a.sr.localeCompare(b.sr));
  return { wiedervorlage, currency, ueberholt, ohneHtml: ohneHtmlListe, aufhebungen, nichtKanonisch, ohneDaten };
}

// ─── Schreiben ───────────────────────────────────────────────────────────────

/** ISO-Datum + 7 Tage (nächster Wochenlauf). */
function inSiebenTagen(iso: string): string {
  return new Date(Date.parse(iso) + 7 * 86_400_000).toISOString().slice(0, 10);
}

/** Baut den markierten AUTO-Block (inkl. Marken) aus Wiedervorlage- und
 *  (G-AUFH-Follow-up #259) Aufhebungs-Einträgen. */
export function baueAutoBlock(
  eintraege: WiedervorlageEintrag[], datum: string, aufhebungen: AufhebungEintrag[] = [],
  ohneHtmlListe: OhneHtmlEintrag[] = [],
): string {
  const zeilen = eintraege.map((e) =>
    `| Künftige Fassung ${e.kuerzel} (SR ${e.sr}) | \`scripts/fedlex-cache.sh\` (${e.key}) | gepinnt ${deDatum(e.gepinnt)} | einmalig — Fedlex-Konsolidierung, dann re-pinnen (§7) | ${deDatum(e.naechste)} |`,
  );
  // Ohne diese Zeilen verschwände ein solcher Erlass aus dem Register, sobald sein Stichtag
  // erreicht ist (oben stehen nur künftige Fassungen). Der Termin ist der nächste Wochenlauf:
  // läuft der nicht, wird check:verfall rot.
  const ohneHtmlSektion = ohneHtmlListe.length === 0 ? [] : [
    '',
    '### Geltende Fassung noch ohne HTML (Re-Pin noch nicht möglich)',
    '',
    '| Erlass (überholt, ohne HTML) | Fundstelle | Aktuell gepinnt | Rhythmus | Nächste Prüfung |',
    '|---|---|---|---|---|',
    ...ohneHtmlListe.map((e) =>
      `| Fassung ohne HTML: ${e.kuerzel} (SR ${e.sr}) | \`scripts/fedlex-cache.sh\` (${e.key}) | gepinnt ${deDatum(e.gepinnt)}; Fedlex führt die Fassung ${deDatum(e.geltend)} als geltend, liefert sie aber noch nicht als HTML (geprüft ${deDatum(datum)}); unser Text ist seit ${deDatum(e.seit)} überholt | wöchentlich — re-pinnen, sobald HTML vorliegt (§7) | ${deDatum(inSiebenTagen(datum))} |`,
    ),
  ];
  // Aufhebungs-Sektion: eine bereits erfolgte Aufhebung trägt in der letzten
  // Spalte KEIN Datum (→ verfall-parse: manueller Eintrag, nie «verfallen» —
  // die Massnahme ist Snapshot-Ersatz, nicht eine terminierte Frische-Prüfung);
  // eine künftig angekündigte Aufhebung trägt ihr Datum (→ terminierte Vorwarnung).
  // #287-Nachzug: eine ANERKANNTE Aufhebung ist nachgeführt — Fundstelle ist die
  // Deklaration (aufhebungen.ts), Rhythmus «erledigt», letzte Spalte ohne Datum
  // und ohne «Massnahme nötig». Sie bleibt sichtbar (§8), behauptet aber keine
  // offene Pflicht mehr — sonst stünde sie im Widerspruch zu check:fedlex-
  // versionen, das denselben Erlass als «OK (aufgehoben)» führt (§5).
  const aufhebungsZeilen = aufhebungen.map((a) => {
    if (a.anerkannt) {
      const nf = a.nachfolger ? ` — Nachfolger SR ${a.nachfolger.sr} (\`${a.nachfolger.eli}\`)` : ' — kein Nachfolge-Erlass';
      return `| Aufgehoben (anerkannt): ${a.kuerzel} (SR ${a.sr}) | \`src/lib/normtext/aufhebungen.ts\` (${a.key}) | aufgehoben seit ${deDatum(a.aufgehobenSeit)} | einmalig — erledigt | Nachgeführt: als historische Fassung geführt (§8)${nf} |`;
    }
    return `| ${a.kuenftig ? 'Aufhebung angekündigt' : 'Aufgehoben'}: ${a.kuerzel} (SR ${a.sr}) | \`scripts/fedlex-cache.sh\` (${a.key}) | ${a.kuenftig ? `Aufhebung angekündigt per ${deDatum(a.aufgehobenSeit)}` : `aufgehoben seit ${deDatum(a.aufgehobenSeit)}`} | einmalig — Snapshot ersetzen/entfernen (§7/§8), Nachfolge prüfen | ${a.kuenftig ? `Aufhebung angekündigt ab ${deDatum(a.aufgehobenSeit)}` : 'Aufhebung erfolgt — Massnahme nötig'} |`;
  });
  const aufhebungsSektion = aufhebungen.length === 0 ? [] : [
    '',
    '### Aufgehobene und zur Aufhebung angekündigte Erlasse (Aufhebungs-Posten, G-AUFH-Follow-up #259)',
    '',
    'Aus dem amtlichen Fedlex-SPARQL-Graphen (`jolux:dateNoLongerInForce` auf der',
    'ConsolidationAbstract) geerntet. Diese Erlasse werden GANZ aufgehoben — je',
    'Zeile entweder bereits erfolgt («aufgehoben seit») oder erst amtlich',
    'angekündigt und bis dahin geltend («Aufhebung angekündigt per», §8). Der',
    'Snapshot bleibt allenfalls als historische Fassung nutzbar, darf aber nie mehr',
    'als geltend dargestellt werden, sobald das Datum erreicht ist.',
    '',
    'Zwei Klassen, gefiltert über die SSoT `src/lib/normtext/aufhebungen.ts`',
    '(#287-Nachzug):',
    '',
    '- **«Aufgehoben (anerkannt)»** — der Repeal ist deklariert und deckt sich mit',
    '  dem amtlichen `dateNoLongerInForce`. Der Erlass wird bewusst als historische',
    '  Fassung geführt (§8), Katalog/Reader zeigen das Aufgehoben-Badge und den',
    '  Nachfolge-Link. Die Massnahme ist ERLEDIGT — dieselbe Beurteilung wie in',
    '  `check:fedlex-versionen` («OK (aufgehoben)»), damit nicht zwei Register',
    '  Gegenteiliges über denselben Erlass sagen (§5).',
    '- **«Aufgehoben» / «Aufhebung angekündigt»** — noch NICHT deklariert. Massnahme',
    '  offen: Snapshot ersetzen/entfernen, Nachfolge-Erlass prüfen, danach eine Zeile',
    '  in `aufhebungen.ts` ergänzen.',
    '',
    '| Erlass (Aufhebungs-Posten) | Fundstelle | Aufhebungsdatum | Rhythmus | Nächste Prüfung |',
    '|---|---|---|---|---|',
    ...aufhebungsZeilen,
  ];
  return [
    MARKE_START,
    '',
    '## Künftige Fedlex-Konsolidierungen (datierte Wiedervorlage, P1-c)',
    '',
    'Maschinell aus dem amtlichen Fedlex-SPARQL-Graphen (`dateApplicability` >',
    'Laufdatum) je Bund-Volltext-Erlass geerntet — Fedlex führt künftige Fassungen',
    'bereits im Triplestore. Jede Zeile ist eine angekündigte künftige Fassung; am',
    'genannten Tag `scripts/fedlex-cache.sh` neu pinnen + §7-Verifikation. Massgeblich',
    'bleibt stets die amtliche Quelle. NICHT von Hand editieren — Block wird von',
    '`npm run gen:fedlex-wiedervorlage` regeneriert. Stand des Laufs: ' + datum + '.',
    '',
    '| Erlass (künftige Fassung) | Fundstelle | Aktuell gepinnt | Rhythmus | Nächste Prüfung |',
    '|---|---|---|---|---|',
    ...zeilen,
    ...ohneHtmlSektion,
    ...aufhebungsSektion,
    '',
    MARKE_ENDE,
  ].join('\n');
}

/** Ersetzt den AUTO-Block idempotent (nie appenden), sonst vor «## Konventionen». */
export function schreibeVerfallMd(md: string, block: string): string {
  const start = md.indexOf(MARKE_START);
  const ende = md.indexOf(MARKE_ENDE);
  if (start !== -1 && ende !== -1 && ende > start) {
    const vor = md.slice(0, start);
    const nach = md.slice(ende + MARKE_ENDE.length);
    return vor + block + nach;
  }
  const anker = md.indexOf('## Konventionen');
  if (anker !== -1) return md.slice(0, anker) + block + '\n\n' + md.slice(anker);
  return md.trimEnd() + '\n\n' + block + '\n';
}

/** currency.json: Schlüssel sortiert, deterministisch. */
export function currencyJson(currency: Record<string, CurrencyEintrag>): string {
  const sortiert: Record<string, CurrencyEintrag> = {};
  for (const key of Object.keys(currency).sort()) sortiert[key] = currency[key];
  return JSON.stringify(sortiert, null, 2) + '\n';
}

/**
 * Netz-Teil des Laufs: Kanonik + html-Stände auflösen, erheben, AUTO-Block bauen. `main()`
 * schreibt nur noch — so ist die Verdrahtung «ohne HTML → Register-Zeile» testbar.
 */
export async function erhebeLauf(
  erlasse: ErlassBasis[], vollPins: PinVoll[], datum: string, fetchImpl: FetchImpl,
): Promise<{ erhebung: Erhebung; block: string }> {
  // ─── Kanonik-Dimension (Gegenprüfung #414, Befund 4) ───────────────────────
  // DIESELBE Quelle wie der Kanonik-Arbiter in check:fedlex-versionen:
  // lesePinsVoll() (SSoT = scripts/fedlex-cache.sh) + loeseHtmlManifeste()
  // (isExemplifiedBy). Keine dritte Ableitung (§5). Der Join läuft über den
  // Abstract-ELI, weil die beiden Schlüsselräume verschieden schreiben
  // (register.json «ZGB» vs. cache.sh «zgb»); über den ELI decken sich beide
  // Mengen exakt (227/227, gemessen 3.8.2026).
  //
  // Scheitert die Auflösung, wird NICHT weitergemacht: ohne Kanonik-Wissen
  // würden wieder Frische-Chips für womöglich nicht-kanonische Pins geschrieben
  // — genau der Zustand, den dieser Nachzug beseitigt. Lieber kein Sidecar als
  // ein zu optimistisches (§8).
  const htmlProEli = new Map<string, HtmlStand[]>();
  const nichtKanonischeElis = new Map<string, { gepinntN: number; kanonischN: number }>();
  let manifeste: Awaited<ReturnType<typeof loeseHtmlManifeste>>;
  try {
    manifeste = await loeseHtmlManifeste(vollPins, fetchImpl);
  } catch (e) {
    throw new Error(
      `Kanonik-Auflösung (isExemplifiedBy) nicht möglich (${e instanceof Error ? e.message : e}).\n` +
        'Ohne sie liesse sich nicht entscheiden, welche Erlasse einen Frische-Chip verdienen — Abbruch statt Rateschluss.',
      { cause: e },
    );
  }
  for (const p of vollPins) {
    const b = manifeste.get(p.name);
    if (b) htmlProEli.set(p.eli, b.html);
    // n === null ⇒ keine html-Manifestation via isExemplifiedBy auflösbar;
    // dann trägt die Inhalts-Sonde in cache.sh die Verifikation (gleiche
    // Auslassung wie im Tor, fedlex-versionen-pruefen.ts:259).
    if (!b || b.n === null) continue;
    if (b.n !== p.n) nichtKanonischeElis.set(p.eli, { gepinntN: p.n, kanonischN: b.n });
  }
  const erhebung = await erhebe(erlasse, datum, fetchImpl, nichtKanonischeElis, htmlProEli);
  return { erhebung, block: baueAutoBlock(erhebung.wiedervorlage, datum, erhebung.aufhebungen, erhebung.ohneHtml) };
}

// ─── CLI ─────────────────────────────────────────────────────────────────────

function heute(): string {
  const j = new Date();
  return `${j.getFullYear()}-${String(j.getMonth() + 1).padStart(2, '0')}-${String(j.getDate()).padStart(2, '0')}`;
}

async function main() {
  const arg = process.argv.find((a) => a.startsWith('--datum='));
  const datum = arg ? arg.slice('--datum='.length) : heute();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) {
    console.error(`FEHLER: --datum=${datum} ist kein ISO-Datum (YYYY-MM-DD).`);
    process.exit(2);
  }
  const erlasse = (JSON.parse(readFileSync(REGISTER_JSON, 'utf8')) as { erlasse: ErlassBasis[] }).erlasse;

  let erhebung: Erhebung;
  let block: string;
  try {
    ({ erhebung, block } = await erhebeLauf(erlasse, lesePinsVoll(), datum, fetch));
  } catch (e) {
    console.error(`FEHLER: Fedlex-Erhebung gescheitert: ${e instanceof Error ? e.message : e}`);
    process.exit(2);
    return;
  }

  const { wiedervorlage, currency, ueberholt, aufhebungen, nichtKanonisch, ohneDaten } = erhebung;

  const md = readFileSync(VERFALL_MD, 'utf8');
  writeFileSync(VERFALL_MD, schreibeVerfallMd(md, block), 'utf8');
  writeFileSync(CURRENCY_JSON, currencyJson(currency), 'utf8');

  console.log(`gen:fedlex-wiedervorlage (Laufdatum ${datum}):`);
  console.log(`  ${wiedervorlage.length} künftige Fassungen → AUTO-Block in parameter-verfall.md`);
  const geprueft = Object.values(currency).filter((c) => 'geprueftAm' in c);
  console.log(`  ${geprueft.length} Erlasse mit geprüft-Chip → public/normtext/currency.json`);
  console.log(`  davon ${geprueft.filter((c) => c.naechsteFassungAb).length} mit naechsteFassungAb`);
  if (aufhebungen.length > 0) {
    const offen = aufhebungen.filter((a) => !a.anerkannt);
    const nachgefuehrt = aufhebungen.filter((a) => a.anerkannt);
    console.log(`  ⚠ ${aufhebungen.length} GANZ AUFGEHOBEN (Aufhebungs-Posten, kein geprüft-Chip; §8):`);
    for (const a of offen) {
      console.log(`      ${a.key}: aufgehoben ${a.kuenftig ? 'ab' : 'seit'} ${a.aufgehobenSeit} (SR ${a.sr}) — Massnahme OFFEN`);
    }
    for (const a of nachgefuehrt) {
      const nf = a.nachfolger ? `, Nachfolger SR ${a.nachfolger.sr} (${a.nachfolger.eli})` : '';
      console.log(`      ${a.key}: aufgehoben seit ${a.aufgehobenSeit} (SR ${a.sr}) — anerkannt/nachgeführt${nf}`);
    }
  }
  if (ueberholt.length > 0) {
    console.log(`  ⚠ ${ueberholt.length} ÜBERHOLT (Leser zeigt «gilt eine neuere Fassung»; P1-a-Rückstand, check:fedlex-versionen rot):`);
    for (const u of ueberholt) console.log(`      ${u.key}: gepinnt ${u.gepinnt} < geltend ${u.geltend}`);
  }
  if (erhebung.ohneHtml.length > 0) {
    console.log(`      davon ${erhebung.ohneHtml.length} ohne HTML bei Fedlex (→ Register-Zeile): ${erhebung.ohneHtml.map((o) => o.key).join(', ')}`);
  }
  if (nichtKanonisch.length > 0) {
    console.log(`  ⚠ ${nichtKanonisch.length} NICHT-KANONISCH (kein geprüft-Chip; check:fedlex-versionen rot):`);
    for (const n of nichtKanonisch) {
      console.log(`      ${n.key}: gepinnt html-${n.gepinntN}, kanonisch html-${n.kanonischN} → fedlex:repin-kanonik`);
    }
  }
  if (ohneDaten.length > 0) console.log(`  ⚠ ${ohneDaten.length} ohne SPARQL-Daten: ${ohneDaten.join(', ')}`);
  console.log('\nNachlauf: `npm run gen:verfall` (UI-Datenmodul), `npm run datenhaltung:manifest` (Paritäts-Dump).');
}

// Als CLI ausführen; beim Import aus dem Unit-Test (VITEST gesetzt) NICHT laufen —
// ebenso wenig, wenn ein anderes Skript nur die reinen Funktionen (`erhebe`,
// `abstraktEli`) importiert und dazu FEDLEX_NUR_IMPORT setzt (fedlex-repin-batch),
// sonst schriebe der Import ungewollt parameter-verfall.md + currency.json.
if (!process.env.VITEST && !process.env.FEDLEX_NUR_IMPORT) void main();
