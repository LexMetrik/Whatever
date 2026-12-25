/**
 * Resolver: SR-Nummer → Fedlex-ELI + GELTENDE Konsolidierung (§7), für das
 * Nachladen weiterer Bund-Volltexte. Fragt den amtlichen Fedlex-SPARQL-Endpoint
 * (gleicher wie check:fedlex-versionen) und gibt fertige `fedlex-cache.sh`-
 * Zeilen im 6-Feld-Pin-Format aus:  name|eli|YYYYMMDD|html-N|art_1|sr
 *
 * Auswahl in DREI getrennten, je deterministischen Schritten (B-07, A1-FUNDAMENT):
 *   1. ABSTRACT: genau ein ConsolidationAbstract der SR im Currency-Fenster
 *      (dateEntryInForce ≤ heute UND kein dateNoLongerInForce ≤ heute — wie
 *      scripts/normtext/abk-aliase-generieren.ts, bibliothek/recherche/
 *      fedlex-abkuerzungen-titleshort.md Regel 2). Vorgänger/Nachfolger tragen
 *      DIESELBE SR (BV 1874 ↔ BV, AVG 1951 ↔ AVG 1991): ohne Fenster wählte die
 *      alte Abfrage «die erste Zeile». Bei 0 oder >1 Kandidaten: laut OFFEN, nie raten.
 *      Die Notation ist über die Typ-IRI id-systematique festgelegt — ohne sie
 *      trifft `skos:notation "220"` auch die Typen id/id-amt (fremde Erlasse).
 *      Tragen mehrere Abstracts das Fenster (Fedlex pflegt dateNoLongerInForce
 *      nicht überall: RPG SR 700, PüG SR 942.20, MWSTV SR 641.201 live 7.10.2026),
 *      entscheidet das zweite, ebenfalls amtliche Kriterium: nur ein Abstract mit
 *      einer jüngsten Konsolidierung ≤ heute, deren Anwendbarkeitsfenster `heute`
 *      enthält (dateEndApplicability fehlt oder ≥ heute).
 *      Bleibt auch dann nicht genau einer, ist die SR OFFEN.
 *      JEDER Kandidat im Fenster wird eingestuft (`stufeEin`), auch der einzige: Fedlex setzt
 *      bei ausser Kraft getretenen Erlassen oft kein dateNoLongerInForce, sondern nur
 *      dateEndApplicability und inForceStatus 3 (SR 172.220.111.323.2 → cc/2023/787).
 *      REGEL (gemessen 25.12.2026 über alle 13'423 Abstracts mit SR-Nummer): die DATEN
 *      entscheiden (dateEndApplicability < Stichtag oder jüngste Konsolidierung abgelaufen ⇒
 *      zu Ende). Der Status bestätigt nur; widerspricht er den Daten, ist die SR OFFEN.
 *      Trägt ein Abstract 0 UND 3 (12 befristete, geltende Erlasse, z. B. SR 818.102), sagt der
 *      Status nichts aus. Er hinkt nach: 29 per dateNoLongerInForce aufgehobene tragen noch 0.
 *      Gewählt wird nur, wenn genau einer gilt und KEINER widersprüchlich ist.
 *   2. KONSOLIDIERUNG: grösste dateApplicability ≤ heute dieses einen Abstracts
 *      (künftige Fassungen werden NICHT gepinnt, §7). Liste ohne LIMIT, mit
 *      ORDER BY und COUNT-Zähltor (stille Teilergebnisse des Endpoints).
 *   3. html-N: kanonisch via isExemplifiedBy (scripts/fedlex-manifest.ts) — NICHT
 *      konstruiert. `fedlex-cache.sh` probiert seit 3.8.2026 KEINE -N-Varianten
 *      mehr durch («KEIN FALLBACK»-Block dort): ein falsches N ist ein roter Pin.
 *
 * Stand der Auswahl-Regel: die alte Fassung (`LIMIT 200` ohne `ORDER BY`,
 * `bindings[0]`) war vom Endpoint-Zufall abhängig; SR 211.435.1 → NAG 1891,
 * SR 823.11 → AVG 1951, SR 0.101 → Stand 1983 statt 2022 (live reproduziert
 * 7.10.2026). Regressionstest: src/tests/fedlex-eli-aufloesen.test.ts.
 *
 * Aufruf:
 *   npx vite-node scripts/fedlex-eli-aufloesen.ts -- 830.1 831.10 …   (SR-Liste)
 *   npx vite-node scripts/fedlex-eli-aufloesen.ts -- --register       (alle nur-live-link-Bund-Erlasse des Registers)
 *   optional: --datum=YYYY-MM-DD  (Stichtag statt heute; inForceStatus kennt kein Datum und
 *   bleibt der Status am Abruftag — ein anderer Stichtag kann darum OFFEN ergeben)
 *   Ein Stichtag nach heute verlangt zusätzlich --vorschau (Zeilen: «nicht pinnen vor …»).
 * Exit 1, wenn mindestens eine SR OFFEN bleibt; Exit 2 bei unzulässigen Argumenten.
 */
import { sparqlSelect, type FetchImpl, type SparqlBinding } from './fedlex-sparql';
import { loeseHtmlManifeste } from './fedlex-manifest';

const ELI_BASIS = 'https://fedlex.data.admin.ch/eli/';
const NOTATION_TYP = 'https://fedlex.data.admin.ch/vocabulary/notation-type/id-systematique';
const PREFIXE = `PREFIX jolux: <http://data.legilux.public.lu/resource/ontology/jolux#>
PREFIX skos: <http://www.w3.org/2004/02/skos/core#>`;
/** Anläufe, bis ein Zähltor-Widerspruch (stilles Teilergebnis) als Abbruch gilt. */
const MAX_ANLAEUFE = 3;

export type AbstractKandidat = {
  eli: string;
  von: string | null;
  bis: string | null;
  /** jolux:inForceStatus als Code (0–5) des Vokabulars enforcement-status; mehrere Werte kommagetrennt, sortiert. */
  status?: string | null;
  /** jolux:dateEndApplicability auf dem Abstract (spätestes, falls mehrere). */
  endApp?: string | null;
};
export type Aufloesung =
  | { ok: true; sr: string; eli: string; geltend: string; n: number; anzahl: number; naechste: string | null; hinweis?: string }
  | { ok: false; sr: string; grund: string };

const isoTag = (v: string): string => v.slice(0, 10);
const STATUS_BASIS = 'https://fedlex.data.admin.ch/vocabulary/enforcement-status/';
/** Amtliche Bezeichnungen des Vokabulars enforcement-status (Fedlex-Triplestore, abgerufen 7.10.2026). */
const STATUS_TEXT: Record<string, string> = {
  '0': 'In Kraft',
  '1': 'Nicht mehr in der SR publiziert',
  '2': 'Gegenstandslos',
  '3': 'Nicht mehr in Kraft',
  '4': 'Noch nicht in Kraft',
  '5': 'Sistiert',
};

/** Gruppiert die Roh-Bindings (?cc ?von ?bis ?status ?endApp) zu je einem Kandidaten pro Abstract. */
export function gruppiereAbstracts(bindings: SparqlBinding[]): AbstractKandidat[] {
  const je = new Map<string, { von: string[]; bis: string[]; status: Set<string>; endApp: string[] }>();
  for (const b of bindings) {
    const eli = b.cc.value.replace(ELI_BASIS, '');
    const e = je.get(eli) ?? { von: [], bis: [], status: new Set<string>(), endApp: [] };
    if (b.von) e.von.push(isoTag(b.von.value));
    if (b.bis) e.bis.push(isoTag(b.bis.value));
    if (b.status) e.status.add(b.status.value.replace(STATUS_BASIS, ''));
    if (b.endApp) e.endApp.push(isoTag(b.endApp.value));
    je.set(eli, e);
  }
  return [...je.entries()]
    .map(([eli, e]) => ({
      eli,
      von: e.von.length ? e.von.sort()[0] : null, // frühestes Inkrafttreten
      bis: e.bis.length ? e.bis.sort()[0] : null, // frühestes Ausserkrafttreten
      status: e.status.size ? [...e.status].sort().join(',') : null,
      endApp: e.endApp.length ? e.endApp.sort()[e.endApp.length - 1] : null, // spätestes Anwendbarkeitsende
    }))
    .sort((a, b) => (a.eli < b.eli ? -1 : a.eli > b.eli ? 1 : 0));
}

/** Eine Konsolidierung eines Abstracts: Anwendbarkeitsbeginn und (falls vorhanden) -ende. */
export type Konsolidierung = { date: string; end: string | null };

/** Fenster-Stufe 1: in Kraft ≤ heute und nicht ausser Kraft ≤ heute. */
export function imAbstractFenster(k: AbstractKandidat, heute: string): boolean {
  return k.von !== null && k.von <= heute && !(k.bis !== null && k.bis <= heute);
}

/**
 * Fenster-Stufe 2: die jüngste Konsolidierung ≤ heute (genau die, die gepinnt würde) deckt `heute`
 * (end fehlt oder ≥ heute). Eine ältere ohne Enddatum genügt nicht.
 */
export function deckt(kons: Konsolidierung[], heute: string): boolean {
  const { geltend } = waehleKonsolidierung(kons, heute);
  return kons.some((c) => c.date === geltend && (c.end === null || c.end >= heute));
}

export type Einstufung = { lage: 'gilt' | 'ausser-kraft' | 'widerspruch'; grund: string };

/**
 * Fenster-Stufe 3: gilt der Abstract am Stichtag? Die Daten entscheiden, der Status bestätigt nur
 * (Regel im Dateikopf; Zwilling im Wächter: `ausserKraftSignal`, Gleichlauf im Test).
 * dateEndApplicability gilt inklusive des Endtags (wie in `deckt`).
 */
export function stufeEin(k: AbstractKandidat, kons: Konsolidierung[], heute: string): Einstufung {
  const codes = k.status ? k.status.split(',') : [];
  const status = codes.length
    ? [`inForceStatus enforcement-status/${codes.map((c) => `${c} «${STATUS_TEXT[c] ?? '?'}»`).join(', ')}`]
    : [];
  const ende: string[] = [];
  if (k.endApp != null && k.endApp < heute) ende.push(`Anwendbarkeit endete am ${k.endApp} (dateEndApplicability)`);
  const ohneFassung = waehleKonsolidierung(kons, heute).geltend === null;
  if (!ohneFassung && !deckt(kons, heute)) ende.push(`keine Konsolidierung deckt ${heute}`);

  if (ende.length) {
    const belege = [...status, ...ende].join('; ');
    if (k.status === '0') return { lage: 'widerspruch', grund: `Fedlex-Angaben widersprechen sich: ${belege}` };
    return { lage: 'ausser-kraft', grund: `nicht mehr in Kraft: ${belege}` };
  }
  if (codes.length && !codes.includes('0')) {
    return { lage: 'widerspruch', grund: `Fedlex-Angaben widersprechen sich: ${status[0]}, aber kein abgelaufenes Enddatum per ${heute}` };
  }
  if (ohneFassung) return { lage: 'widerspruch', grund: `in Kraft seit ${k.von}, aber keine Konsolidierung ≤ ${heute}` };
  return { lage: 'gilt', grund: codes.length > 1 ? `${status[0]}: widersprüchlich, massgeblich sind die Daten` : '' };
}

/**
 * Wählt den EINEN geltenden Abstract. `konsOf` liefert die Konsolidierungen je ELI
 * (nur für Kandidaten im Abstract-Fenster nötig). Reihenfolge der Eingabe ist ohne
 * Wirkung (alles wird sortiert) — das ist die Determinismus-Eigenschaft, die der
 * Test über Permutationen beweist.
 */
export function waehleAbstract(
  kandidaten: AbstractKandidat[],
  heute: string,
  konsOf: (eli: string) => Konsolidierung[],
): { ok: true; eli: string; hinweis?: string } | { ok: false; grund: string } {
  if (!kandidaten.length) return { ok: false, grund: 'keine ConsolidationAbstract' };
  const liste = kandidaten
    .map((k) => `${k.eli} [${k.von ?? '?'} … ${k.bis ?? 'offen'}]`)
    .sort()
    .join('; ');
  const fenster = kandidaten.filter((k) => imAbstractFenster(k, heute));
  if (fenster.length === 0) {
    return { ok: false, grund: `kein ConsolidationAbstract im Currency-Fenster (in Kraft ≤ ${heute}, nicht ausser Kraft): ${liste}` };
  }
  const bewertet = fenster.map((k) => ({ eli: k.eli, ...stufeEin(k, konsOf(k.eli), heute) }));
  const geltend = bewertet.filter((b) => b.lage === 'gilt');
  const unklar = bewertet.some((b) => b.lage === 'widerspruch');
  if (geltend.length === 1 && !unklar) return { ok: true, eli: geltend[0].eli, hinweis: geltend[0].grund || undefined };
  const gruende = bewertet.map((b) => `${b.eli}: ${b.grund || 'gilt nach Status und Daten'}`).sort().join('; ');
  if (geltend.length === 0 && !unklar) {
    return { ok: false, grund: `${gruende} — Erlass nicht geltend, nichts zu pinnen (${liste})` };
  }
  return { ok: false, grund: `Auswahl nicht eindeutig, von Hand klären — ${gruende} (${liste})` };
}

/** Geltend = grösste dateApplicability ≤ heute; `naechste` = früheste künftige (Staleness-TTL). */
export function waehleKonsolidierung(
  kons: Konsolidierung[],
  heute: string,
): { geltend: string | null; naechste: string | null; anzahl: number } {
  const sortiert = [...new Set(kons.map((c) => c.date))].sort();
  const bisHeute = sortiert.filter((d) => d <= heute);
  const kuenftig = sortiert.filter((d) => d > heute);
  return { geltend: bisHeute.length ? bisHeute[bisHeute.length - 1] : null, naechste: kuenftig[0] ?? null, anzahl: sortiert.length };
}

function pruefeSr(sr: string): void {
  if (!/^\d+(\.\d+)*$/.test(sr)) throw new Error(`SR-Nummer «${sr}» hat kein gültiges Format (Ziffern, Punkte)`);
}

const abstractRumpf = (sr: string): string => `{
  ?e skos:notation "${sr}"^^<${NOTATION_TYP}> .
  ?cc a jolux:ConsolidationAbstract ; jolux:classifiedByTaxonomyEntry ?e .
  OPTIONAL { ?cc jolux:dateEntryInForce ?von }
  OPTIONAL { ?cc jolux:dateNoLongerInForce ?bis }
  OPTIONAL { ?cc jolux:inForceStatus ?status }
  OPTIONAL { ?cc jolux:dateEndApplicability ?endApp }
}`;
export function abstractAbfrage(sr: string): string {
  pruefeSr(sr);
  return `${PREFIXE}
SELECT DISTINCT ?cc ?von ?bis ?status ?endApp WHERE ${abstractRumpf(sr)} ORDER BY ?cc ?von ?bis ?status ?endApp`;
}
/** Zähltor über DIESELBE DISTINCT-Projektion (B4: auch die Abstract-Abfrage kann still gekappt werden). */
export function abstractZaehlAbfrage(sr: string): string {
  pruefeSr(sr);
  return `${PREFIXE}
SELECT (COUNT(*) AS ?n) WHERE { SELECT DISTINCT ?cc ?von ?bis ?status ?endApp WHERE ${abstractRumpf(sr)} }`;
}

const konsRumpf = (eli: string): string => `{
  ?c jolux:isMemberOf <${ELI_BASIS}${eli}> ; jolux:dateApplicability ?date .
  OPTIONAL { ?c jolux:dateEndApplicability ?end }
}`;
export const konsAbfrage = (eli: string): string =>
  `${PREFIXE}\nSELECT DISTINCT ?date ?end WHERE ${konsRumpf(eli)} ORDER BY ?date ?end`;
/** Zähltor über DIESELBE DISTINCT-Projektion (nicht über eine andere, §6.7). */
export const konsZaehlAbfrage = (eli: string): string =>
  `${PREFIXE}\nSELECT (COUNT(*) AS ?n) WHERE { SELECT DISTINCT ?date ?end WHERE ${konsRumpf(eli)} }`;

/** Zeilenliste mit COUNT-Zähltor über dieselbe Projektion; frisches Paar je Anlauf, sonst Abbruch. */
async function mitZaehltor(was: string, zaehlQ: string, zeilenQ: string, fetchImpl: FetchImpl): Promise<SparqlBinding[]> {
  for (let versuch = 1; versuch <= MAX_ANLAEUFE; versuch += 1) {
    const zaehl = await sparqlSelect(zaehlQ, fetchImpl);
    const zeilen = await sparqlSelect(zeilenQ, fetchImpl);
    const soll = Number(zaehl[0]?.n?.value);
    if (Number.isFinite(soll) && soll === zeilen.length) return zeilen;
  }
  throw new Error(`${was}: COUNT-Zähltor widerspricht der Zeilenliste (${MAX_ANLAEUFE} Anläufe) — stilles Teilergebnis des Endpoints`);
}

/** Konsolidierungen eines Abstracts mit COUNT-Zähltor. */
async function konsMitZaehltor(eli: string, fetchImpl: FetchImpl): Promise<Konsolidierung[]> {
  const zeilen = await mitZaehltor(`Konsolidierungen von ${eli}`, konsZaehlAbfrage(eli), konsAbfrage(eli), fetchImpl);
  return zeilen.filter((z) => z.date).map((z) => ({ date: isoTag(z.date.value), end: z.end ? isoTag(z.end.value) : null }));
}

/** Löst EINE SR-Nummer auf. Wirft nur bei Netz-/Zähltor-Fehlern, alles Fachliche wird `ok:false`. */
export async function loeseSr(sr: string, heute: string, fetchImpl: FetchImpl = fetch): Promise<Aufloesung> {
  const kandidaten = gruppiereAbstracts(
    await mitZaehltor(`Abstracts der SR ${sr}`, abstractZaehlAbfrage(sr), abstractAbfrage(sr), fetchImpl),
  );
  // Konsolidierungen nur für Kandidaten im Abstract-Fenster (meist genau einer).
  const konsMap = new Map<string, Konsolidierung[]>();
  for (const k of kandidaten.filter((c) => imAbstractFenster(c, heute))) {
    konsMap.set(k.eli, await konsMitZaehltor(k.eli, fetchImpl));
  }
  const wahl = waehleAbstract(kandidaten, heute, (eli) => konsMap.get(eli) ?? []);
  if (!wahl.ok) return { ok: false, sr, grund: wahl.grund };

  const k = waehleKonsolidierung(konsMap.get(wahl.eli) ?? [], heute);
  if (!k.geltend) return { ok: false, sr, grund: `ELI ${wahl.eli}, aber keine geltende Konsolidierung ≤ ${heute}` };

  const konsKompakt = k.geltend.replace(/-/g, '');
  const manifest = (await loeseHtmlManifeste([{ name: sr, eli: wahl.eli, konsKompakt }], fetchImpl)).get(sr);
  if (!manifest || manifest.n === null) {
    return { ok: false, sr, grund: `ELI ${wahl.eli} @ ${k.geltend}: keine kanonische html-Manifestation (isExemplifiedBy) — Pin von Hand klären` };
  }
  return { ok: true, sr, eli: wahl.eli, geltend: k.geltend, n: manifest.n, anzahl: k.anzahl, naechste: k.naechste, hinweis: wahl.hinweis };
}

/** Pin-Zeile im 6-Feld-Format von fedlex-cache.sh. */
export const pinZeile = (key: string, a: Extract<Aufloesung, { ok: true }>): string =>
  `  "${key.toLowerCase()}|${a.eli}|${a.geltend.replace(/-/g, '')}|${a.n}|art_1|${a.sr}"`;

function lokalesDatum(): string {
  const j = new Date();
  return `${j.getFullYear()}-${String(j.getMonth() + 1).padStart(2, '0')}-${String(j.getDate()).padStart(2, '0')}`;
}

export type Argumente = { stichtag: string; vorschau: boolean; srs: string[] };

/** Liest die Aufruf-Argumente; `heute` kommt von aussen (§2). Wirft bei allem Unzulässigen. */
export function leseArgumente(argv: string[], heute: string): Argumente {
  const args = argv.filter((a) => a !== '--');
  const unbekannt = args.find((a) => a.startsWith('--') && !/^--(datum=.*|vorschau|register)$/.test(a));
  if (unbekannt) throw new Error(`unbekannte Option ${unbekannt} (erlaubt: --datum=JJJJ-MM-TT, --vorschau, --register)`);
  const stichtag = args.find((a) => a.startsWith('--datum='))?.slice('--datum='.length) ?? heute;
  const t = new Date(`${stichtag}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(stichtag) || Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== stichtag) {
    throw new Error(`--datum=${stichtag} ist kein gültiges Datum (JJJJ-MM-TT)`);
  }
  const kuenftig = stichtag > heute;
  if (kuenftig && !args.includes('--vorschau')) {
    throw new Error(`Stichtag ${stichtag} liegt nach heute (${heute}): gepinnt wird nur Stand ≤ heute (§7). Nur zur Ansicht: zusätzlich --vorschau`);
  }
  return { stichtag, vorschau: kuenftig, srs: args.filter((a) => !a.startsWith('--')) };
}

export async function main(): Promise<void> {
  let arg: Argumente;
  try {
    arg = leseArgumente(process.argv.slice(2), lokalesDatum());
  } catch (e) {
    console.error(`FEHLER: ${(e as Error).message}`);
    process.exit(2);
  }
  const heute = arg.stichtag;
  const sperre = arg.vorschau ? `VORSCHAU: nicht pinnen vor ${heute}` : '';

  // SR-Liste: entweder direkt als Argumente, oder (--register) alle nur-live-link-Bund-Erlasse.
  let ziele: { sr: string; key: string }[];
  if (arg.srs.length) {
    ziele = arg.srs.map((sr) => ({ sr, key: sr }));
  } else {
    const { ERLASS_REGISTER } = await import('../src/lib/normtext/register.ts');
    ziele = (ERLASS_REGISTER as ReadonlyArray<{ ebene: string; status: string; sr: string; key: string }>)
      .filter((r) => r.ebene === 'bund' && r.status === 'nur-live-link')
      .map((r) => ({ sr: String(r.sr), key: r.key }));
  }

  const ok: string[] = [];
  let geloest = 0;
  const fehler: string[] = [];
  for (const z of ziele) {
    try {
      const r = await loeseSr(z.sr, heute);
      if (r.ok) {
        if (r.hinweis) ok.push(`  # HINWEIS SR ${z.sr}: ${r.hinweis}`);
        ok.push(pinZeile(z.key, r) + (sperre && ` # ${sperre}`));
        geloest += 1;
      } else fehler.push(`${z.key} (SR ${z.sr}): ${r.grund}`);
    } catch (e) {
      fehler.push(`${z.key} (SR ${z.sr}): ${e instanceof Error ? e.message : e}`);
    }
  }

  console.log(`\n# ${geloest}/${ziele.length} aufgelöst (Stand ${heute}). ${sperre || 'Zeilen für scripts/fedlex-cache.sh'}:\n`);
  console.log(ok.join('\n'));
  if (fehler.length) {
    console.log(`\n# ${fehler.length} OFFEN (manuell prüfen):`);
    for (const f of fehler) console.log(`#   ${f}`);
    process.exitCode = 1;
  }
}

// Als CLI ausführen; beim Import aus dem Unit-Test (VITEST gesetzt) NICHT laufen.
if (!process.env.VITEST) void main();
