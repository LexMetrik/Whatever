// ─── Fedlex-Versions-Monitoring: erkennen, wenn gepinnte Stände veralten ────
//
// fedlex-cache.sh prüft nur, ob die GEPINNTEN Konsolidierungen abrufbar sind
// und die Pflicht-Anker enthalten — es erkennt NICHT, wenn Fedlex eine
// neuere (oder angekündigte künftige) Konsolidierung publiziert hat.
// Dieses Skript schliesst die Lücke per SPARQL (amtlicher Endpoint):
//
//   je gepinntem ELI alle jolux:Consolidation-Daten (dateApplicability)
//   → neueste GELTENDE Konsolidierung (≤ heute)  vs.  gepinnter Stand
//   → ANGEKÜNDIGTE künftige Fassungen (> heute) als Vorwarnung
//   → GANZ-AUFHEBUNG des Erlasses (jolux:dateNoLongerInForce, Abstract-Ebene):
//     ≤ heute ⇒ Erlass ausser Kraft, Snapshot nicht mehr geltend (ROT);
//     > heute ⇒ Ablösung angekündigt (WARN). (G-AUFH: Aufhebungs-Blindheit)
//   → AUSSER-KRAFT OHNE dateNoLongerInForce (Gegenprüfung Opus 7.10.2026, B1): Fedlex
//     setzt bei ausser Kraft getretenen Erlassen oft nur `jolux:inForceStatus
//     …/vocabulary/enforcement-status/N` (0 «In Kraft»; 1 «Nicht mehr in der SR
//     publiziert», 2 «Gegenstandslos», 3 «Nicht mehr in Kraft», 4 «Noch nicht in
//     Kraft», 5 «Sistiert» — amtliches Vokabular, abgerufen 7.10.2026) plus
//     `jolux:dateEndApplicability` auf dem Abstract (live: SR 172.220.111.323.2 →
//     cc/2023/787, SR 0.142.114.239 → cc/2016/678). Regel (gemessen 25.12.2026 über alle
//     13'423 Abstracts mit SR-Nummer): das DATUM entscheidet, der Status bestätigt nur.
//     dateEndApplicability < heute ⇒ ROT wie die Ganz-Aufhebung; widersprechen sich Status
//     und Datum ⇒ PRÜFEN (ROT, ohne Rat zum Entfernen). 0 UND 3 am selben Abstract (12
//     befristete, geltende Erlasse, z. B. SR 818.102) ist kein Aufhebungs-Beleg, nur ein
//     Vermerk. Die anerkannte Aufhebung (nächster Absatz) bleibt davon
//     UNBERÜHRT: sie wird über dateNoLongerInForce verifiziert, bevor dieser
//     Zweig erreicht wird (bmv: Verhalten unverändert, im Test festgehalten).
//     AUSNAHME: ist die Aufhebung in src/lib/normtext/aufhebungen.ts ANERKANNT
//     (bewusst historisch geführt), wird der Repeal LIVE gegen das amtliche
//     dateNoLongerInForce verifiziert und zu einem ehrlichen OK gehoben — ein
//     UNDEKLARIERTER Repeal bleibt ROT (§8-ehrlich).
//
// SSoT §5: Die Liste der Gesetze/Pins wird aus scripts/fedlex-cache.sh
// geparst — sie wird hier NICHT dupliziert.
//
//   npm run check:fedlex-versionen
//
// Exit 1 → mindestens ein Pin ist ÜBERHOLT (neuere geltende Konsolidierung
//          existiert) ODER der Erlass ist ganz AUFGEHOBEN (ohne anerkannte
//          Deklaration bzw. mit widersprüchlicher Deklaration) ODER zu PRÜFEN: Caches neu
//          pinnen bzw. Snapshot entfernen/ersetzen oder aufhebungen.ts
//          nachführen, Anker/Wortlaute neu verifizieren (§7), Quellen-Register
//          nachführen.
//          Eigener Befund OHNE HTML (rot, 26.12.2026): neuere geltende Konsolidierung, aber
//          KEINE davon als HTML ausgeliefert — unser Text ist nicht der geltende, neu pinnen
//          aber unmöglich. Einzige Ausnahme vom Rot: der Schalter --ohne-html-meldet (unten).
// Exit 0 → alle Pins aktuell; künftige Fassungen/Aufhebungen nur als HINWEIS;
//          anerkannte Aufhebungen als ehrliches OK «bewusst historisch».
// Exit 2 → Endpoint/Netz-Fehler (keine Aussage möglich) — NUR wenn kein Rot-Befund vorliegt:
//          Drift (1) hat Vorrang vor «keine Aussage» (2), `verbindeExits` (drift-logik.ts).
//          Netzfehler = NetzFehler aus netzFetch (fetch-Wurf, Timeout, 429/5xx, Abbruch beim
//          Lesen). Struktur-/Programmfehler (leere Pin-Liste, 4xx, HTML statt JSON, Parse- und
//          Code-Fehler) sind KEIN Netzausfall ⇒ Exit 1 (Gegenprüfung Runde 2, 5.10.2026).
//
// --ohne-html-meldet (NUR fedlex-frische.yml): OHNE HTML wird gemeldet, zählt aber nicht als
// Rot, damit der Wochen-Bot die übrigen Pins hebt. Alles andere bleibt rot, auch OHNE HTML mit
// angekündigter Aufhebung (dort ÜBERHOLT). Meldeweg des Bots: Handschritt-Zettel + Register.
//
// --kanonik-textvergleich (nur im Normen-Monitor, `check:netz:kette`; Entscheid David
// 5.10.2026 «wichtig ist gesetzestext»): ein nicht-kanonischer Pin wird gegen die kanonische
// Revision TEXTUELL verglichen (Tags weg, Leerraum normiert). Gleicher Text ⇒ nur HINWEIS
// (Fedlex hat nur das Markup neu publiziert, z. B. OR html-2→3 am 5.10.2026: 36 Diff-Zeilen,
// alle <i>→<span class="man-link-no-link">; fedlex-frische.yml re-pint das von selbst);
// anderer Text ⇒ ROT wie bisher; Abruf scheitert am Netz ⇒ «keine Aussage» (Exit 2, nur
// ohne Rot-Befund). OHNE Flag bleibt jeder
// nicht-kanonische Pin ROT — darauf baut die Selbstheilung in fedlex-frische.yml
// («Arbiter rot ⇒ repin-kanonik»).
// SSoT §5: die Pin-Liste wird aus scripts/fedlex-cache.sh geparst — die
// Parse-Logik liegt einmal in scripts/fedlex-pins.ts (auch vom Gegenprüfungs-Tor genutzt).
import { lesePins, lesePinsVoll, type Pin } from './fedlex-pins';
import { loeseHtmlManifeste, ohneHtml, type HtmlStand, type ManifestBefund } from './fedlex-manifest';
import { PDF_EMBED_QUELLEN } from '../src/lib/normtext/pdf-embed.ts';
import { anerkannteAufhebungNachEli } from '../src/lib/normtext/aufhebungen.ts';
import { istWiederholbarerStatus } from './normtext/netz-retry';
import { verbindeExits } from './normtext/drift-logik';

const ENDPOINT = 'https://fedlex.data.admin.ch/sparqlendpoint';
const FILESTORE = 'https://fedlex.data.admin.ch/filestore/fedlex.data.admin.ch/eli';

/** Sichtbarer Text einer Fedlex-HTML-Manifestation: Tags weg, Leerraum normiert. */
export function sichtbarerText(html: string): string {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** URL des gepinnten html-N, wie fedlex-cache.sh sie baut (n=0 ⇒ Alias ohne Suffix). */
export function gepinnteHtmlUrl(p: { eli: string; konsKompakt: string; n: number }): string {
  const pfad = p.eli.replace(/\//g, '-');
  const basis = `${FILESTORE}/${p.eli}/${p.konsKompakt}/de/html/fedlex-data-admin-ch-eli-${pfad}-${p.konsKompakt}-de-html`;
  return p.n === 0 ? `${basis}.html` : `${basis}-${p.n}.html`;
}

/** Quelle nicht erreichbar — keine Aussage (Exit 2). Alles andere, was wirft, ist Exit 1. */
export class NetzFehler extends Error {}

const meldung = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/**
 * fetch-Hülle mit Netz-Klassifikation an EINER Stelle (Befund 2, Gegenprüfung 5.10.2026):
 * Wurf von fetch (DNS, Verbindung, Timeout/Abort) und wiederholbare Status (429/5xx,
 * istWiederholbarerStatus aus netz-retry.ts) ⇒ NetzFehler. Der Body wird gepuffert, damit ein
 * Abbruch beim Lesen ebenfalls als NetzFehler gilt. 4xx, HTML statt JSON und Parse-Fehler
 * bleiben gewöhnliche Fehler ⇒ Exit 1 (löst sich nicht von selbst).
 */
export function netzFetch(fetchImpl: typeof fetch): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    let res: Response;
    try {
      res = await fetchImpl(input, init);
    } catch (e) {
      throw new NetzFehler(`${url}: ${meldung(e)}`);
    }
    if (istWiederholbarerStatus(res.status)) throw new NetzFehler(`HTTP ${res.status} auf ${url}`);
    let body: ArrayBuffer;
    try {
      body = await res.arrayBuffer();
    } catch (e) {
      throw new NetzFehler(`${url}: Abbruch beim Lesen (${meldung(e)})`);
    }
    return new Response([204, 205, 304].includes(res.status) ? null : body, {
      status: res.status,
      statusText: res.statusText,
      headers: res.headers,
    });
  }) as typeof fetch;
}

async function holeText(url: string, fetchImpl: typeof fetch): Promise<string> {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(90_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} auf ${url}`);
  return sichtbarerText(await res.text());
}

// P1-b (QS-CURRENCY): die 'pdf-embed'-Erlasse (EMRK, NYÜ) waren im Versions-
// Monitoring strukturell blind — check:fedlex-versionen sah nur lesePins()
// (cache.sh). Zweite Quelle additiv aus PDF_EMBED_QUELLEN (trägt eli+kons als
// YYYYMMDD) in dieselbe SPARQL-Currency-Prüfung mergen; die Filestore-Integrität
// bleibt zusätzlich in check:pdf(-netz). lesePins()-Signatur unverändert
// (auch vom Gegenprüfungs-Tor genutzt).
function lesePdfEmbedPins(): Pin[] {
  return PDF_EMBED_QUELLEN.map((q) => ({
    name: `${q.key.toLowerCase()} [pdf-embed]`,
    eli: q.eli,
    kons: `${q.kons.slice(0, 4)}-${q.kons.slice(4, 6)}-${q.kons.slice(6, 8)}`,
  }));
}

// ─── SPARQL-Antwort → Befund je Erlass (reine, testbare Parse-Logik) ─────────
// G-AUFH: `noLonger` = jolux:dateNoLongerInForce auf der ConsolidationAbstract
// (Ganz-Aufhebung des Erlasses). Die OPTIONAL-Klausel liefert denselben
// noLonger-Wert auf jeder date-Zeile eines aufgehobenen Abstracts — wir halten
// das früheste Datum (defensiv; je Abstract sollte es eindeutig sein).
type SparqlBinding = {
  abstract: { value: string };
  date: { value: string };
  noLonger?: { value: string };
  status?: { value: string };
  endApp?: { value: string };
};
/**
 * `status` = Codes von jolux:inForceStatus (Vokabular enforcement-status, Abstract-Ebene),
 * `endApp` = spätestes jolux:dateEndApplicability des Abstracts (Endtag inklusive).
 */
export type KonsBefund = { daten: string[]; noLonger: string | null; status: string[]; endApp: string | null };
const STATUS_BASIS = 'https://fedlex.data.admin.ch/vocabulary/enforcement-status/';

export function parseKonsolidierungen(bindings: SparqlBinding[]): Map<string, KonsBefund> {
  const map = new Map<string, KonsBefund>();
  for (const b of bindings) {
    const eli = b.abstract.value.replace('https://fedlex.data.admin.ch/eli/', '');
    const befund = map.get(eli) ?? { daten: [], noLonger: null, status: [], endApp: null };
    const datum = b.date.value.slice(0, 10);
    if (!befund.daten.includes(datum)) befund.daten.push(datum); // Mehrfach-Status vervielfacht die Zeilen
    if (b.status?.value) {
      const code = b.status.value.replace(STATUS_BASIS, '');
      if (!befund.status.includes(code)) befund.status.push(code);
    }
    if (b.endApp?.value) {
      const ea = b.endApp.value.slice(0, 10);
      if (befund.endApp === null || ea > befund.endApp) befund.endApp = ea;
    }
    if (b.noLonger?.value) {
      const nl = b.noLonger.value.slice(0, 10);
      if (befund.noLonger === null || nl < befund.noLonger) befund.noLonger = nl;
    }
    map.set(eli, befund);
  }
  for (const befund of map.values()) {
    befund.daten.sort();
    befund.status.sort();
  }
  return map;
}

async function frageKonsolidierungen(pins: Pin[], fetchImpl: typeof fetch): Promise<Map<string, KonsBefund>> {
  const werte = pins.map((p) => `<https://fedlex.data.admin.ch/eli/${p.eli}>`).join(' ');
  // G-AUFH: dateNoLongerInForce (Ganz-Aufhebung) additiv per OPTIONAL abfragen —
  // liegt auf der ConsolidationAbstract (?abstract), nicht auf der Consolidation.
  const query = `
PREFIX jolux: <http://data.legilux.public.lu/resource/ontology/jolux#>
SELECT ?abstract ?date ?noLonger ?status ?endApp WHERE {
  VALUES ?abstract { ${werte} }
  ?c jolux:isMemberOf ?abstract ; jolux:dateApplicability ?date .
  OPTIONAL { ?abstract jolux:dateNoLongerInForce ?noLonger }
  OPTIONAL { ?abstract jolux:inForceStatus ?status }
  OPTIONAL { ?abstract jolux:dateEndApplicability ?endApp }
}`;
  const res = await fetchImpl(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/sparql-results+json',
    },
    body: `query=${encodeURIComponent(query)}`,
  });
  if (!res.ok) throw new Error(`SPARQL-Endpoint antwortet ${res.status}`);
  const json = (await res.json()) as { results: { bindings: SparqlBinding[] } };
  return parseKonsolidierungen(json.results.bindings);
}

// ─── Entscheidungslogik je Pin (rein, testbar) ──────────────────────────────
// Reihenfolge/Wortlaut für nicht-aufgehobene Erlasse byte-gleich zum Altstand;
// die zwei Aufhebungs-Zweige (AUFGEHOBEN / AUFHEBUNG) sind additiv.
export type Verdikt =
  | { art: 'OK'; text: string }
  | { art: 'ÜBERHOLT'; text: string }
  | { art: 'OHNE HTML'; text: string }
  | { art: 'HINWEIS'; text: string }
  | { art: 'AUFGEHOBEN'; text: string }
  | { art: 'AUFHEBUNG'; text: string }
  | { art: 'PRÜFEN'; text: string }
  | { art: 'FEHLER'; text: string };

/** Amtliche Abstract-Angaben ausser dateNoLongerInForce (B1): inForceStatus-Codes + dateEndApplicability. */
export type AmtlichStatus = { status: string[]; endApp: string | null };

/**
 * Signal aus Status und Anwendbarkeitsende; null = keines. Das Datum entscheidet, der Status
 * bestätigt nur (Regel im Dateikopf; Zwilling im Resolver: `stufeEin`, Gleichlauf im Test).
 */
export function ausserKraftSignal(
  a: AmtlichStatus | undefined,
  heute: string,
): { art: 'AUFGEHOBEN' | 'PRÜFEN'; grund: string } | null {
  if (!a) return null;
  const abgelaufen = a.endApp !== null && a.endApp < heute;
  const sagtNichtInKraft = a.status.length > 0 && !a.status.includes('0');
  if (!abgelaufen && !sagtNichtInKraft) return null;
  const teile: string[] = [];
  if (a.status.length) teile.push(`inForceStatus enforcement-status/${a.status.join(',')}`);
  teile.push(abgelaufen ? `Anwendbarkeit endete am ${a.endApp} (dateEndApplicability)` : 'kein abgelaufenes Enddatum');
  return { art: abgelaufen && a.status.join(',') !== '0' ? 'AUFGEHOBEN' : 'PRÜFEN', grund: teile.join('; ') };
}

export function bewerte(
  pin: Pin,
  daten: string[] | undefined,
  noLonger: string | null,
  heute: string,
  amtlich?: AmtlichStatus,
  /** html-Stände des Erlasses; fehlen sie (pdf-embed, Abruf gescheitert), bleibt ÜBERHOLT rot. */
  html: readonly HtmlStand[] = [],
): Verdikt {
  if (!daten || daten.length === 0) {
    // Kein Treffer kann auch heissen: ELI-Schreibweise weicht ab → laut melden.
    return {
      art: 'FEHLER',
      text: `FEHLER     ${pin.name}: keine Konsolidierungen via SPARQL gefunden (ELI ${pin.eli} prüfen!)`,
    };
  }
  // ─── G-AUFH · Anerkannte Aufhebung (§8-ehrlich, PR #287) ───────────────────
  // Ein von Fedlex GANZ aufgehobener Erlass bleibt bei uns als HISTORISCHE
  // Fassung nutzbar (Juristinnen brauchen aufgehobene Fassungen), nie als
  // geltend. Ist die Aufhebung in aufhebungen.ts DEKLARIERT (anerkannt), wird
  // sie hier LIVE gegen das amtliche dateNoLongerInForce verifiziert und zu
  // einem ehrlichen OK gehoben — statt den Check für immer ROT zu halten:
  //   • Fedlex bestätigt die Aufhebung (noLonger ≤ heute) UND das Datum stimmt
  //     mit der Deklaration ⇒ OK «bewusst historisch geführt».
  //   • Fedlex bestätigt sie, aber das Datum weicht ab ⇒ ROT (Deklaration
  //     nachführen).
  //   • Fedlex bestätigt KEINE geltende Aufhebung (kein/künftiges noLonger) ⇒
  //     die Deklaration ist falsch (wir würden einen geltenden Erlass als
  //     aufgehoben zeigen) ⇒ ROT.
  // Ein UNDEKLARIERTER Repeal fällt durch auf die AUFGEHOBEN-Blindheitsprüfung
  // unten und bleibt ROT (Sinn von G-AUFH, PR #285).
  const anerkannt = anerkannteAufhebungNachEli(pin.eli);
  if (anerkannt) {
    const nf = anerkannt.nachfolger
      ? ` — Nachfolger SR ${anerkannt.nachfolger.sr} (${anerkannt.nachfolger.eli})`
      : '';
    if (noLonger && noLonger <= heute && noLonger === anerkannt.seit) {
      return {
        art: 'OK',
        text: `OK (aufgehoben) ${pin.name}: ${pin.eli} amtlich aufgehoben per ${noLonger}, bewusst als historische Fassung geführt${nf}.`,
      };
    }
    if (noLonger && noLonger <= heute) {
      return {
        art: 'AUFGEHOBEN',
        text: `AUFGEHOBEN ${pin.name}: Deklaration seit=${anerkannt.seit}, Fedlex dateNoLongerInForce=${noLonger} → Deklaration in aufhebungen.ts nachführen!`,
      };
    }
    return {
      art: 'AUFGEHOBEN',
      text: `AUFGEHOBEN ${pin.name}: als aufgehoben DEKLARIERT (seit ${anerkannt.seit}), aber Fedlex meldet KEINE geltende Aufhebung (${noLonger ?? 'kein noLonger'}) → Deklaration entfernen (Erlass geltend)!`,
    };
  }
  // G-AUFH: Ganz-Aufhebung hat VORRANG vor der Datums-Prüfung. Ein aufgehobener
  // Erlass ist nie „geltend geprüft", egal wie die dateApplicability-Daten liegen
  // — sonst bliebe er still als grün stehen (§7/§8-Verstoss).
  if (noLonger && noLonger <= heute) {
    return {
      art: 'AUFGEHOBEN',
      text: `AUFGEHOBEN ${pin.name}: Erlass (${pin.eli}) aufgehoben per ${noLonger} — Snapshot nicht mehr geltend, Massnahme nötig (Erlass entfernen/ersetzen, Verweise prüfen)!`,
    };
  }
  // B1: Ausser-Kraft OHNE dateNoLongerInForce. Steht NACH der anerkannten Aufhebung (bmv).
  const signal = ausserKraftSignal(amtlich, heute);
  if (signal?.art === 'AUFGEHOBEN') {
    return {
      art: 'AUFGEHOBEN',
      text: `AUFGEHOBEN ${pin.name}: Erlass (${pin.eli}) nicht mehr in Kraft — ${signal.grund} — Snapshot nicht mehr geltend, Massnahme nötig (Erlass entfernen/ersetzen, Verweise prüfen)!`,
    };
  }
  if (signal) {
    return {
      art: 'PRÜFEN',
      text: `PRÜFEN     ${pin.name}: OFFEN, Fedlex-Angaben zu ${pin.eli} widersprechen sich — ${signal.grund} → Geltung von Hand an der Quelle klären, Pin bis dahin behalten!`,
    };
  }
  const vermerk = amtlich && amtlich.status.length > 1
    ? ` [inForceStatus ${amtlich.status.join(',')} widersprüchlich, massgeblich sind die Daten]`
    : '';
  const geltend = daten.filter((d) => d <= heute);
  const kuenftig = daten.filter((d) => d > heute);
  const neuesteGeltende = geltend[geltend.length - 1] ?? '(keine)';

  // Bei angekündigter Ganz-Aufhebung NICHT nachsichtig: dort ist Warten auf HTML nicht das
  // Mittel (womöglich kommt keines mehr), sondern ein Entscheid von Hand ⇒ bleibt ÜBERHOLT.
  const fehltHtml = neuesteGeltende > pin.kons && ohneHtml(html, pin.kons, heute);
  if (fehltHtml && !noLonger) {
    return {
      art: 'OHNE HTML',
      text: `OHNE HTML  ${pin.name}: gepinnt ${pin.kons}, Fedlex führt ${neuesteGeltende} als geltend, liefert sie aber noch nicht als HTML → neu pinnen, sobald sie vorliegt${vermerk}`,
    };
  }
  if (neuesteGeltende > pin.kons) {
    return {
      art: 'ÜBERHOLT',
      text: `ÜBERHOLT   ${pin.name}: gepinnt ${pin.kons}, geltend ist ${neuesteGeltende} → neu pinnen + §7-Verifikation!${fehltHtml ? ` (noch ohne HTML; Aufhebung per ${noLonger} angekündigt → von Hand entscheiden)` : ''}${vermerk}`,
    };
  }
  // G-AUFH: künftige Ganz-Aufhebung ⇒ WARN-Vorwarnung mit Datum (blockiert nicht).
  if (noLonger && noLonger > heute) {
    return {
      art: 'AUFHEBUNG',
      text: `AUFHEBUNG  ${pin.name}: gepinnt ${pin.kons} (aktuell) — Erlass wird AUFGEHOBEN per ${noLonger} → Ablösung/Entfernung einplanen!${vermerk}`,
    };
  }
  if (kuenftig.length > 0) {
    return {
      art: 'HINWEIS',
      text: `HINWEIS    ${pin.name}: gepinnt ${pin.kons} (aktuell) — künftige Fassung(en) angekündigt: ${kuenftig.join(', ')}${vermerk}`,
    };
  }
  return {
    art: 'OK',
    text: `OK         ${pin.name}: gepinnt ${pin.kons} = neueste Konsolidierung${vermerk}`,
  };
}

// ─── Lauf ────────────────────────────────────────────────────────────────────
// Erst ALLE Pins prüfen, dann entscheiden (Befund 1, Gegenprüfung 5.10.2026): früher brach ein
// Netzfehler im Kanonik-Teil mit Exit 2 ab, BEVOR der Rot-Exit erreicht war — ein überholter
// Pin verschwand dann hinter dem Netz-Zettel. Jetzt zählt ein Netzfehler je Pin/Abfrage als
// «ohne Aussage», und am Ende entscheidet verbindeExits: Rot (1) vor Netz (2) vor Grün (0).
export type LaufOptionen = {
  /** Injizierbar für Tests; wird immer in netzFetch gehüllt. */
  fetchImpl?: typeof fetch;
  /** ISO-Datum; Default: heutiges Lokaldatum. */
  heute?: string;
  textvergleich?: boolean;
  /** Schalter --ohne-html-meldet: OHNE HTML nicht als Rot zählen (nur Wochen-Bot). */
  ohneHtmlMeldet?: boolean;
  /** Inhalt von fedlex-cache.sh (Tests); Default: die Datei. */
  shText?: string;
};

async function lauf(opt: LaufOptionen = {}): Promise<number> {
  const f = netzFetch(opt.fetchImpl ?? fetch);
  const cachePins = lesePins(opt.shText);
  if (cachePins.length === 0) {
    // Strukturfehler, kein Netzausfall (Befund 2): Exit 1, nie «keine Aussage».
    console.error('FEHLER: keine EINTRAEGE in scripts/fedlex-cache.sh gefunden (Format geändert?) — Strukturfehler, Exit 1.');
    return 1;
  }
  // cache.sh-Pins UND PDF-Embed-Pins gemeinsam prüfen (DoD: beide Pin-Quellen).
  const pins = [...cachePins, ...lesePdfEmbedPins()];

  const jetzt = new Date();
  const heute = opt.heute ?? `${jetzt.getFullYear()}-${String(jetzt.getMonth() + 1).padStart(2, '0')}-${String(jetzt.getDate()).padStart(2, '0')}`;

  let konsolidierungen: Map<string, KonsBefund>;
  try {
    konsolidierungen = await frageKonsolidierungen(pins, f);
  } catch (e) {
    if (!(e instanceof NetzFehler)) throw e; // Struktur-/Programmfehler ⇒ Exit 1 (Aufrufer)
    // Ohne Konsolidierungsdaten liegt noch KEIN Befund vor — reine Netzlage.
    console.error(`FEHLER: Fedlex-SPARQL nicht erreichbar (${e.message}) — keine Aussage möglich.`);
    return 2;
  }

  let ueberholt = 0;
  let angekuendigt = 0;
  let aufgehoben = 0;
  let zuPruefen = 0;
  let aufhebungAngekuendigt = 0;
  let ohneHtmlFassung = 0;
  let ohneAussage = 0; // Netzfehler im Kanonik-Teil

  // html-Manifestationen VOR der Datums-Prüfung holen: sie trennen ÜBERHOLT von OHNE HTML.
  // Scheitert der Abruf, bleibt jeder überholte Pin ÜBERHOLT (rot vor «keine Aussage»).
  const vollPins = lesePinsVoll(opt.shText);
  let manifeste: Map<string, ManifestBefund> | null = null;
  try {
    manifeste = await loeseHtmlManifeste(vollPins, f);
  } catch (e) {
    if (!(e instanceof NetzFehler)) throw e;
    console.error(`FEHLER: Kanonik-Auflösung nicht möglich (${e.message}) — Kanonik-Arbiter ohne Aussage.`);
    ohneAussage++;
  }

  console.log(`Fedlex-Versions-Monitoring: ${pins.length} gepinnte Gesetze (${cachePins.length} cache.sh + ${pins.length - cachePins.length} pdf-embed; heute: ${heute}${opt.ohneHtmlMeldet ? '; --ohne-html-meldet' : ''})\n`);
  for (const pin of pins) {
    const befund = konsolidierungen.get(pin.eli);
    const v = bewerte(pin, befund?.daten, befund?.noLonger ?? null, heute, befund ? { status: befund.status, endApp: befund.endApp } : undefined, manifeste?.get(pin.name)?.html);
    console.log(v.text);
    if (v.art === 'FEHLER' || v.art === 'ÜBERHOLT') ueberholt++;
    else if (v.art === 'OHNE HTML') ohneHtmlFassung++;
    else if (v.art === 'AUFGEHOBEN') aufgehoben++;
    else if (v.art === 'PRÜFEN') zuPruefen++;
    else if (v.art === 'AUFHEBUNG') aufhebungAngekuendigt++;
    else if (v.art === 'HINWEIS') angekuendigt++;
  }

  // ─── P1-a/b Kanonik-Arbiter: gepinntes html-N == kanonische isExemplifiedBy ──
  // Der Datums-Check oben erkennt eine NEUERE Konsolidierung, aber NICHT, wenn ein
  // Pin auf einer nicht-kanonischen html-Manifestation (Alias-URL / veraltete
  // Revision) desselben Datums klebt (Querschnitts-Wurzel: Alt-Generations-Dumps
  // + Soft-404-Shells). Darum je cache.sh-Pin das kanonische html-N via
  // isExemplifiedBy auflösen und gegen das gepinnte n prüfen. Fedlex re-issued
  // dieselbe Konsolidierung (Fussnoten/Soft-Hyphen), das -N inkrementiert → ein
  // Pin unter der neuesten Revision ist die einzige treue Fassung (§7).
  const textvergleich = opt.textvergleich ?? false;
  let unkanonisch = 0;
  let nurMarkup = 0;
  if (manifeste) {
    console.log('\n── Kanonik-Arbiter (html-N vs. isExemplifiedBy) ──');
    for (const p of vollPins) {
      const b = manifeste.get(p.name);
      if (!b || b.n === null || !b.file) continue; // keine html-Manifestation → Alias+Sonde, s. cache.sh
      if (b.n !== p.n) {
        if (textvergleich) {
          let alt: string;
          let neu: string;
          try {
            [alt, neu] = [await holeText(gepinnteHtmlUrl(p), f), await holeText(b.file, f)];
          } catch (e) {
            // Nur ein NetzFehler ist «keine Aussage»; 4xx/Programmfehler ⇒ Exit 1 (Aufrufer).
            if (!(e instanceof NetzFehler)) throw e;
            console.log(`KEINE AUSSAGE ${p.name}: gepinnt html-${p.n}, kanonisch html-${b.n} — Textvergleich nicht möglich (${e.message}).`);
            ohneAussage++;
            continue;
          }
          if (alt === neu) {
            console.log(`HINWEIS    ${p.name}: gepinnt html-${p.n}, kanonisch html-${b.n} — sichtbarer Text GLEICH (${neu.length} Zeichen), nur Markup neu publiziert → fedlex-frische re-pinnt.`);
            nurMarkup++;
            continue;
          }
          console.log(`TEXT-DRIFT ${p.name}: html-${p.n} ≠ html-${b.n} im sichtbaren Text (${alt.length} vs. ${neu.length} Zeichen).`);
        }
        console.log(`NICHT-KANONISCH  ${p.name}: gepinnt html-${p.n}, kanonisch html-${b.n} (${b.file}) → re-pinnen (fedlex-repin-kanonik.ts) + regenerieren!`);
        unkanonisch++;
      }
    }
    if (unkanonisch === 0 && nurMarkup === 0 && ohneAussage === 0) console.log('Alle Pins docken an der kanonischen html-Manifestation (isExemplifiedBy).');
  }

  console.log('');
  const rot = ueberholt > 0 || unkanonisch > 0 || aufgehoben > 0 || zuPruefen > 0
    || (ohneHtmlFassung > 0 && !opt.ohneHtmlMeldet);
  if (rot) {
    if (aufgehoben > 0) console.log(`${aufgehoben} Pin(s) AUFGEHOBEN — der Erlass ist ganz ausser Kraft bzw. die Aufhebungs-Deklaration stimmt nicht mit der amtlichen Quelle überein: Snapshot entfernen/ersetzen oder aufhebungen.ts nachführen (§7/§8).`);
    if (zuPruefen > 0) console.log(`${zuPruefen} Pin(s) zu PRÜFEN — Status und Daten von Fedlex widersprechen sich: Geltung von Hand klären (§7).`);
    if (ueberholt > 0) console.log(`${ueberholt} Pin(s) überholt oder unauffindbar — Caches/Quellen-Register nachführen, betroffene Anker und Wortlaute neu verifizieren (§7).`);
    if (unkanonisch > 0) console.log(`${unkanonisch} Pin(s) nicht-kanonisch (html-N ≠ isExemplifiedBy) — Alias-/Alt-Revisions-Wurzel: re-pinnen + Snapshots/Struktur regenerieren.`);
  }
  if (ohneAussage > 0) {
    console.log(`${ohneAussage} Kanonik-Prüfung(en) ohne Aussage (Quelle nicht erreichbar)${rot ? ' — echter Befund hat Vorrang, Exit 1.' : ' — Exit 2.'}`);
  }
  if (ohneHtmlFassung > 0) {
    console.log(`${ohneHtmlFassung} Pin(s) OHNE HTML — Fedlex führt eine neuere geltende Fassung, liefert sie aber noch nicht als HTML; unser Text ist dort NICHT der geltende Stand${opt.ohneHtmlMeldet ? ' — hier nicht rot (--ohne-html-meldet), gemeldet über Zettel «Fedlex-Re-Pin Handschritt» und Verfallsregister' : ''}.`);
  }
  const exit = verbindeExits([rot ? 1 : 0, ohneAussage > 0 ? 2 : 0]);
  if (exit !== 0) return exit;
  // G-AUFH: künftige Ganz-Aufhebung(en) sind eine Vorwarnung, blockieren nicht.
  if (aufhebungAngekuendigt > 0) {
    console.log(`${aufhebungAngekuendigt} Gesetz(e) mit ANGEKÜNDIGTER Ganz-Aufhebung — Ablösung/Entfernung im Verfallsregister/Gesetzgebungs-Monitoring einplanen.`);
  }
  const aktuell = ohneHtmlFassung > 0 ? 'Übrige Pins aktuell' : 'Alle Pins aktuell';
  if (angekuendigt > 0) {
    console.log(`${aktuell}. ${angekuendigt} Gesetz(e) mit ANGEKÜNDIGTEN künftigen Fassungen — Inkrafttreten im Verfallsregister/Gesetzgebungs-Monitoring einplanen.`);
  } else {
    console.log(`${aktuell}, keine künftigen Fassungen angekündigt.`);
  }
  return 0;
}

/** Exit-Code des Laufs: Struktur-/Programmfehler (alles ausser NetzFehler) ⇒ 1, nie 2 (Befund 2). */
export async function fuehreAus(opt: LaufOptionen = {}): Promise<number> {
  try {
    return await lauf(opt);
  } catch (e) {
    console.error(`FEHLER (Struktur/Programm, Exit 1): ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
    return 1;
  }
}

if (!process.env.VITEST) {
  void fuehreAus({
    textvergleich: process.argv.includes('--kanonik-textvergleich'),
    ohneHtmlMeldet: process.argv.includes('--ohne-html-meldet'),
  }).then((code) => process.exit(code));
}
