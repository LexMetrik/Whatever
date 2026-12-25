// scripts/materialien/nachzug.ts — Kern des Materialien-Nachzug-Bots (MONITOR, Auftrag David
// 6.10.2026 «mach die materialien»). Aufrufer: nachzug-run.ts (CLI) ← .github/workflows/
// materialien-nachzug.yml (montags 02:43 UTC). Rein bis auf die injizierten Werkzeuge
// (Muster lik/vergleich-kern.ts), damit Reihenfolge, Rauschschutz und Fehlerpfade testbar sind.
//
// ABLAUF (Bauplan .claude/notizen/2026-10-06-materialien-bot-bauplan.md, Befunde 1–4):
//   1. `check:materialien-netz` — Exit 0 ⇒ nichts zu tun. Exit 1 ⇒ stderr-Zeilen
//      «ROT   materialien-netz: <QUELLE>: …» auswerten. Das Tor kennt KEINEN eigenen Exit-Code für
//      «Quelle nicht erreichbar»: Netzfehler, Count-Gate und echte Drift sind alle Exit 1. Darum
//      zählt hier nur als DRIFT, was eine POSITIV-Liste von Befund-Formen trifft (neues Dokument ·
//      entlistet · drift_token abweichend · Stand-Probe «Publiziert-am ≠ committeter Stand»).
//      Alles andere (Live-Crawl/Live-Inventar ROT, Arbiter-Fehler, Kurz-URL-Stichprobe, tote
//      Stand-Probe, Struktur-Drift, unbekannte Form) ist ein HINWEIS ohne Snapshot und ohne PR —
//      ein Netz-Wackler darf weder einen 3118-Abrufe-Vollcrawl auf ESTV-MWST auslösen (Grenze
//      David 6.10.2026: Vollabruf nur bei erkannter Änderung) noch den Lauf rot färben.
//   2. Je driftender Quelle in fester Reihenfolge: `materialien:snapshot` und SOFORT danach
//      `materialien` (Bauplan Befund 2: der Snapshot der nächsten Quelle seedet die Kanten aus den
//      Shards im Arbeitsbaum — ohne Projektion dazwischen gingen die frischen Kanten der vorigen
//      Quelle verloren, die Vollständigkeits-Wache in soft-law-projektion-run.ts bräche Exit 1).
//   3. Einmal `materialien:kaskade --ohne-revisionen` (Begründung in kaskade-run.ts: Soft-Law
//      bewegt die Revisions-Sidecars nie; das Fedlex-Glied zöge sachfremde Änderungen in den PR).
//   4. Pfad-Wache: jede geänderte Datei ausserhalb ERLAUBTE_PFADE ⇒ Werkzeugfehler.
//   5. Rauschschutz (Befund 4): gezählt werden die an soft-law-zustand.jsonl ANGEHÄNGTEN
//      `{"typ":"dok"`-Zeilen — die `lauf`-Kopfzeile entsteht bei jedem Snapshot, auch ohne
//      Änderung, und `abgerufen` erzeugt nie eine dok-Zeile. 0 ⇒ Arbeitsbaum verwerfen, kein PR.
//      Nur NEU ⇒ «anfuegung» (normaler PR). GEÄNDERT / ENTLISTET / WIEDER GELISTET ⇒ «pruefen»
//      (PR als Entwurf).
//   6. WIDERSPRUCH: meldet das Netz-Tor für eine Quelle Drift, der Snapshot derselben Quelle
//      schreibt aber keine dok-Zeile, widersprechen sich Detektor und Reparatur — genau die
//      Fehlerklasse vom 5.9.2026 (soft-law-snapshot.ts, «0 Zustandsänderung(en)» trotz ROT) ⇒ rot.
//
//   7. STÖRUNG ODER DEFEKT (Vorgabe David 6.10.2026: Werkzeug-/Netzfehler färben nicht rot, der Bot
//      arbeitet weiter). STÖRUNG = die Quelle antwortet nicht oder ist umgebaut (istStoerung,
//      adapter-typen.ts), dazu jeder Hinweis des Netz-Tors: Lauf grün, übrige Quellen und
//      Publikationen laufen weiter, der committete Stand bleibt, EIN Störungs-Zettel wird angelegt,
//      je Lauf fortgeschrieben und beim ersten Lauf ohne Störung geschlossen. DEFEKT = Programmfehler,
//      Schlüssel-Kollision («Arbiter-Fehler» des Netz-Tors), Widerspruch, rote Tore ⇒ Lauf rot und
//      Rot-Zettel. Trifft ein Programmfehler nur einzelne ESTV-MWST-Publikationen, bleiben sie offen und
//      der Lauf wird rot, die übrigen landen; je Lauf wird nur dieser Rest neu versucht.
//      Fünf Programmfehler in Folge: der Abruf setzt einmal weiter hinten an, dann ist Schluss; die
//      Stelle rückt je Woche vor (crawleEstvMwst), sodass jede gesunde an die Reihe kommt.
//   8. ESTV-MWST-VOLLABRUF nur bei NEUER Drift (Grenze David 6.10.2026). Er braucht über zwei Stunden
//      (Lauf 43880908675, 16.11.2026: Schritt-Timeout nach 34 von 48 Publikationen, alles verworfen).
//      MWST_LADEN_BIS_MINUTE lässt ihn in EINEM Lauf fertig werden (ein PR). Was wegen Zeit oder
//      Störung fehlt, steht als `offen` in der lauf-Zeile und landet auch ohne geändertes Dokument;
//      der nächste Lauf lädt nur diesen Rest. Bleibt der Rest gleich, entsteht kein PR.
//   9. RÜCKSTELLUNG von ESTV-MWST (bis 25.12.2026 übersprang ein roter Lauf alle folgenden, und diese
//      waren grün: fünf Wochen Stillstand, #1440). Ging ein begonnener MWST-Abruf durch einen Defekt
//      verloren (Abruf, Vergleich, Projektion, Tore), trägt der Rot-Zettel zusätzlich das Label
//      RUECKSTELL_LABEL (nachzug-stufen.sh, zettel-rot). Der nächste geplante Lauf versucht es genau
//      einmal, aber höchstens MWST_PROBE_MINUTEN lang: Drift und Rest zuerst. Lädt er etwas, fällt
//      die Rückstellung weg, der Zettel schliesst sich, und der Rest folgt im Lauf danach; lädt er wegen
//      einer Störung nichts, bleibt beides stehen; scheitert er am Defekt, bleibt der Lauf rot.
//      Ein Fehler, der den MWST-Abruf nicht berührt (gh, npm ci, andere Quelle), stellt nichts zurück.
//      Kein Zustand braucht einen Handlauf.
//
// VORPRÜFUNG (Gegenprüfung 6.10.2026, B1) — vor JEDEM Netz-Abruf, im Runner: offener Bot-PR
// (Kopf-Präfix NACHZUG_ZWEIG_PRAEFIX) ⇒ kein Abruf, sonst meldete das Netz-Tor dieselbe Drift jede
// Woche erneut (Vollcrawl ESTV-MWST + zweiter, kollidierender PR). Der Lauf ist dann grün, schreibt aber
// das Alter des PR in den Störungs-Zettel und die Lauf-Zusammenfassung. Ein geschlossener, nicht
// gemergter Bot-PR gibt frei (Schliessen = Entscheid). Ist zugleich der Rot-Zettel offen, endet
// auch der übersprungene Lauf ROT: ein PR mit roten Toren darf den Bot nicht grün stilllegen.

import { istStoerung } from './adapter-typen.ts';
import { offenerRest } from './soft-law-zustand.ts';

export const QUELLEN = ['seco', 'edoeb', 'estv-ks', 'estv-mwst'] as const;
export type Quelle = (typeof QUELLEN)[number];

/** Präfix im Befundtext (check-materialien-netz.ts) → --quelle-Wert von materialien:snapshot. */
const PRAEFIX: Readonly<Record<string, Quelle>> = {
  SECO: 'seco',
  'EDÖB': 'edoeb',
  'ESTV-KS': 'estv-ks',
  'ESTV-MWST': 'estv-mwst',
  // «${a.quelle}: Arbiter-Fehler — …» trägt den kleingeschriebenen Arbiter-Namen.
  seco: 'seco',
  edoeb: 'edoeb',
  'estv-ks': 'estv-ks',
  'estv-mwst': 'estv-mwst',
};

/** Befund-Formen, die ein Snapshot heilen kann (Vertrag mit check-materialien-netz.ts, Test koppelt). */
const DRIFT_FORMEN: readonly RegExp[] = [
  /^neues Dokument '[^']+' live, fehlt im Manifest/,
  /^Dokument '[^']+' im Manifest, aber live nicht mehr/,
  /^drift_token '[^']+' abweichend/,
  /^Stand-Probe \S+ Publiziert-am \S+ ≠ committeter Stand/,
];

/** Werkzeugdefekt im Netz-Tor (Programmfehler, Schlüssel-Kollision; Kopf Ziff. 7). */
const DEFEKT = /: Arbiter-Fehler — /;
/** Das Netz-Tor konnte über ESTV-MWST gar nichts sagen ⇒ keine Fortsetzung in diesem Lauf. */
const MWST_BLIND = /^estv-mwst: (?:Live-Inventar ROT|Arbiter-Fehler) — /i;

/** ESTV-MWST-Dokument in einem Drift-Befund. */
const MWST_ID = /\bESTV-MWST-(?:BRANCHEN-)?INFO-\d+\b/;

/**
 * Minuten ab Laufbeginn, bis zu denen ESTV-MWST laden darf (Schritt-Timeout 270, Rest für die Kaskade).
 * Bedarf eines Vollabrufs rund 190 min (Lauf 43880908675, 16.11.2026: Netz-Prüfung 11,5 min, 1819 von
 * 3118 Abrufen in 94 min; der Rest sind Branchen-Infos zu 15,3 Abrufen/min, also weitere 85 min). Der
 * Normen-Monitor fragt dieselbe Quelle ab; darum startet der Nachzug 4 h 34 min vor ihm.
 */
export const MWST_LADEN_BIS_MINUTE = 240;

/** Dauer des einen Versuchs bei Rückstellung (Ziff. 9): rund 600 Abrufe statt 3118. */
export const MWST_PROBE_MINUTEN = 30;

const ROT_ZEILE = /^ROT\s+materialien-netz: (.*)$/;
const QUELL_KOPF = /^(ESTV-MWST|ESTV-KS|SECO|EDÖB|estv-mwst|estv-ks|seco|edoeb): (.*)$/;
const ZUSAMMENFASSUNG = /check:materialien-netz — (\d+) Drift-Befund\(e\)/;

export class Werkzeugfehler extends Error {
  constructor(m: string) {
    super(m);
    this.name = 'Werkzeugfehler';
  }
}

export interface Hinweis {
  quelle: Quelle | null;
  text: string;
}

export interface NetzAuswertung {
  /** Quellen mit heilbarer Drift, in QUELLEN-Reihenfolge. */
  drift: Quelle[];
  /** Drift-Befunde je Quelle (für den PR-Text). */
  befunde: Map<Quelle, string[]>;
  /** Nicht heilbare / nicht unterscheidbare Befunde — Warnung, kein Snapshot, kein PR. */
  hinweise: Hinweis[];
}

/**
 * Wertet die Ausgabe (stdout+stderr) eines `check:materialien-netz`-Laufs mit Exit 1 aus.
 * Wirft Werkzeugfehler, wenn das Tor rot ist, ohne einen einzigen Befund in der vereinbarten Form
 * zu nennen, oder wenn Befundzahl und Zusammenfassungszeile auseinanderlaufen (Format verschoben).
 */
export function werteNetzAus(ausgabe: string): NetzAuswertung {
  const befunde = new Map<Quelle, string[]>();
  const hinweise: Hinweis[] = [];
  let rotZeilen = 0;
  for (const roh of ausgabe.split('\n')) {
    const m = ROT_ZEILE.exec(roh.normalize('NFC').replace(/\r$/, ''));
    if (!m) continue;
    rotZeilen++;
    const text = m[1];
    const k = QUELL_KOPF.exec(text);
    if (!k) {
      hinweise.push({ quelle: null, text });
      continue;
    }
    const quelle = PRAEFIX[k[1]];
    if (DRIFT_FORMEN.some((re) => re.test(k[2]))) {
      const liste = befunde.get(quelle) ?? [];
      liste.push(text);
      befunde.set(quelle, liste);
    } else {
      hinweise.push({ quelle, text });
    }
  }
  if (rotZeilen === 0) {
    throw new Werkzeugfehler(
      'check:materialien-netz endete rot, nannte aber keinen Befund der Form «ROT   materialien-netz: …» — ' +
        'Absturz des Tors oder geändertes Ausgabeformat.',
    );
  }
  const z = ZUSAMMENFASSUNG.exec(ausgabe);
  if (!z || Number(z[1]) !== rotZeilen) {
    throw new Werkzeugfehler(
      `check:materialien-netz: ${rotZeilen} Befundzeile(n) gelesen, Zusammenfassung meldet ${z ? z[1] : 'keine Zahl'} — Ausgabeformat verschoben.`,
    );
  }
  return { drift: QUELLEN.filter((q) => befunde.has(q)), befunde, hinweise };
}

// ── Vorprüfung (B1): vor jedem Netz-Abruf ────────────────────────────────────────────────────

/** Kopf-Präfix der Bot-Zweige; der Workflow hängt das Abrufdatum an (Test koppelt). */
export const NACHZUG_ZWEIG_PRAEFIX = 'chore/materialien-nachzug-';
/** Label des Rot-Zettels (Workflow fragt/legt an/schliesst; Test koppelt). */
export const ROT_ZETTEL_LABEL = 'alarm:materialien-nachzug';
/** Zweites Label am Rot-Zettel: ESTV-MWST zurückgestellt (Kopf Ziff. 9; Test koppelt). */
export const RUECKSTELL_LABEL = 'materialien-nachzug:mwst-zurueckgestellt';

/**
 * Abbruchgrund (kein Netz-Abruf) oder null = Nachzug fahren. `offenePrs`: je offenem PR
 * «<headRefName> <Anlagedatum>»; `datum`: Lauftag.
 */
export function vorpruefung(offenePrs: string[], datum: string): string | null {
  const offen = offenePrs.map((k) => k.trim().split(' ')).filter(([kopf]) => kopf.startsWith(NACHZUG_ZWEIG_PRAEFIX));
  if (offen.length === 0) return null;
  const je = offen.map(([kopf, seit]) => `${kopf}, seit ${Math.round((Date.parse(datum) - Date.parse(seit)) / 86_400_000)} Tagen`);
  return `Nachzug-PR noch offen (${je.join('; ')}) — erst prüfen und landen oder schliessen; bis dahin ruht der Nachzug aller Quellen.`;
}

// ── Störung im Snapshot (K1) ─────────────────────────────────────────────────────────────────

/** Schlusszeile von soft-law-snapshot.ts bei Abbruch (Test koppelt). */
const SNAPSHOT_ROT = /^soft-law-snapshot ROT: (.*)$/;

/**
 * Der Grund, wenn ein roter Snapshot an einer Störung der Quelle scheiterte (stderr), sonst null
 * (⇒ Werkzeugfehler). Verlangt genau eine ROT-Schlusszeile.
 */
export function stoerungAus(stderr: string): string | null {
  const rot = stderr
    .split('\n')
    .map((z) => SNAPSHOT_ROT.exec(z.normalize('NFC').replace(/\r$/, '')))
    .filter((m): m is RegExpExecArray => m !== null);
  if (rot.length !== 1) return null;
  return istStoerung({ message: rot[0][1] }) ? rot[0][1] : null;
}

/** Übersprungene Publikationen eines sonst grünen ESTV-MWST-Snapshots (stderr; Test koppelt). */
const SNAPSHOT_NETZ = /^soft-law-snapshot NETZ: (.*)$/gm;
/** Publikationen, an denen das Programm scheiterte (stderr; Test koppelt) ⇒ rot, die übrigen landen. */
const SNAPSHOT_DEFEKT = /^soft-law-snapshot DEFEKT: (.*)$/gm;
/** ESTV-MWST-Snapshot ohne eine einzige geladene Publikation (stderr; Test koppelt). */
const SNAPSHOT_LEER = /^soft-law-snapshot LEER: /m;

// ── Rauschschutz: angehängte Zustandszeilen klassifizieren ────────────────────────────────────

export type NachzugStatus = 'keine' | 'anfuegung' | 'pruefen';

export interface QuellAenderung {
  neu: string[];
  geaendert: string[];
  entlistet: string[];
  wiedergelistet: string[];
}

export interface Klassifikation {
  status: NachzugStatus;
  /** Je Quelle, die in diesem Lauf einen Snapshot geschrieben hat (lauf-Kopfzeile). */
  jeQuelle: Map<Quelle, QuellAenderung>;
  dokZeilen: number;
}

interface Zeilenkern {
  typ: 'lauf' | 'dok';
  id?: string;
  status?: string;
  quelle?: string;
  offen?: string[];
}

function parseZeilen(text: string, wo: string): Zeilenkern[] {
  const out: Zeilenkern[] = [];
  text.split('\n').forEach((linie, i) => {
    const t = linie.trim();
    if (t === '') return;
    let o: unknown;
    try {
      o = JSON.parse(t);
    } catch {
      throw new Werkzeugfehler(`soft-law-zustand.jsonl (${wo}) Z.${i + 1}: kein gültiges JSON.`);
    }
    const z = o as Zeilenkern;
    if (z?.typ === 'lauf') {
      if (!QUELLEN.includes(z.quelle as Quelle)) {
        throw new Werkzeugfehler(`soft-law-zustand.jsonl (${wo}) Z.${i + 1}: lauf-Zeile mit unbekannter Quelle «${String(z.quelle)}».`);
      }
    } else if (z?.typ === 'dok') {
      if (typeof z.id !== 'string' || (z.status !== 'gelistet' && z.status !== 'entlistet')) {
        throw new Werkzeugfehler(`soft-law-zustand.jsonl (${wo}) Z.${i + 1}: dok-Zeile ohne id oder mit Status «${String(z.status)}».`);
      }
    } else {
      throw new Werkzeugfehler(`soft-law-zustand.jsonl (${wo}) Z.${i + 1}: unbekannter typ «${String(z?.typ)}».`);
    }
    out.push(z);
  });
  return out;
}

function mwstRest(text: string, wo: string): string[] {
  return offenerRest(parseZeilen(text, wo).filter((z) => z.typ === 'lauf'), 'estv-mwst');
}

/**
 * Vergleicht den committeten Zustand (alt, HEAD) mit dem Arbeitsbaum (neu). Das Manifest ist
 * append-only: neu MUSS mit alt beginnen, sonst Werkzeugfehler. Jede angehängte dok-Zeile gehört
 * zur vorangehenden lauf-Kopfzeile (soft-law-snapshot.ts schreibt «lauf, dann dessen doks»).
 */
export function klassifiziereZustand(alt: string, neu: string): Klassifikation {
  if (!neu.startsWith(alt)) {
    throw new Werkzeugfehler('soft-law-zustand.jsonl ist nicht append-only fortgeschrieben (Arbeitsbaum beginnt nicht mit HEAD).');
  }
  const letzter = new Map<string, string>();
  for (const z of parseZeilen(alt, 'HEAD')) if (z.typ === 'dok') letzter.set(z.id!, z.status!);

  const jeQuelle = new Map<Quelle, QuellAenderung>();
  let aktuell: QuellAenderung | null = null;
  let dokZeilen = 0;
  for (const z of parseZeilen(neu.slice(alt.length), 'angehängt')) {
    if (z.typ === 'lauf') {
      const q = z.quelle as Quelle;
      aktuell = jeQuelle.get(q) ?? { neu: [], geaendert: [], entlistet: [], wiedergelistet: [] };
      jeQuelle.set(q, aktuell);
      continue;
    }
    if (!aktuell) throw new Werkzeugfehler('soft-law-zustand.jsonl: angehängte dok-Zeile vor jeder lauf-Kopfzeile.');
    dokZeilen++;
    const vorher = letzter.get(z.id!);
    if (z.status === 'entlistet') aktuell.entlistet.push(z.id!);
    else if (vorher === 'gelistet') aktuell.geaendert.push(z.id!);
    else if (vorher === 'entlistet') aktuell.wiedergelistet.push(z.id!);
    else aktuell.neu.push(z.id!);
    letzter.set(z.id!, z.status!);
  }
  let status: NachzugStatus = 'keine';
  if (dokZeilen > 0) {
    const nurNeu = [...jeQuelle.values()].every((a) => a.geaendert.length + a.entlistet.length + a.wiedergelistet.length === 0);
    status = nurNeu ? 'anfuegung' : 'pruefen';
  }
  return { status, jeQuelle, dokZeilen };
}

// ── Pfad-Wache ─────────────────────────────────────────────────────────────────────────────────

/**
 * Was ein Soft-Law-Nachzug ändern darf (Bauplan Befund 3, ohne die Revisions-Pfade — s. kaskade-run.ts
 * `--ohne-revisionen`). Ordner enden auf «/». Der Workflow staged GENAU diese Pfade (Test koppelt).
 */
export const ERLAUBTE_PFADE: readonly string[] = [
  'bibliothek/register/soft-law-zustand.jsonl',
  'public/materialien/',
  'src/data/startseiteZaehler.generated.ts',
  'daten-manifest.json',
];

/** Pfade aus `git status --porcelain=v1 -uall` (core.quotePath=false), Umbenennungen beidseitig. */
export function geaendertePfade(porcelain: string): string[] {
  const out: string[] = [];
  for (const z of porcelain.split('\n')) {
    if (z.trim() === '') continue;
    for (const p of z.slice(3).split(' -> ')) out.push(p.replace(/^"(.*)"$/, '$1'));
  }
  return out;
}

export function fremdePfade(porcelain: string): string[] {
  return geaendertePfade(porcelain).filter(
    (p) => !ERLAUBTE_PFADE.some((e) => (e.endsWith('/') ? p.startsWith(e) : p === e)),
  );
}

// ── Ablauf ─────────────────────────────────────────────────────────────────────────────────────

export interface Lauf {
  status: number;
  ausgabe: string;
}

/** Seiteneffekte, injiziert (CLI: echte Prozesse/git; Test: Attrappen). */
export interface Werkzeuge {
  /**
   * `npm run <skript> -- <args>`; erfasst=true ⇒ stdout+stderr in `ausgabe`; sonst stdout live
   * durchgereicht und nur stderr in `ausgabe` (Störungs-Erkennung K1).
   */
  npm(skript: string, args: string[], erfasst?: boolean): Lauf;
  gitStatus(): string;
  /** Inhalt des Zustands-Manifests in HEAD bzw. im Arbeitsbaum. */
  zustandHead(): string;
  zustandArbeitsbaum(): string;
  /** Minuten seit Laufbeginn (Zeitbudget ESTV-MWST). */
  minutenSeitStart(): number;
  /** Arbeitsbaum auf HEAD zurück (nur ERLAUBTE_PFADE). */
  verwerfe(): void;
  log(s: string): void;
  warnung(s: string): void;
}

export interface NachzugErgebnis {
  status: NachzugStatus;
  /** Quellen, für die ein Snapshot gefahren wurde. */
  quellen: Quelle[];
  hinweise: Hinweis[];
  /** Fällig, aber ausgelassen: Filter (workflow_dispatch-Eingabe «quellen»). */
  ausgelassen: Quelle[];
  /** Drift gemeldet, Snapshot ohne dok-Zeile ⇒ Lauf rot (Kopf Ziff. 6). */
  widerspruch: Quelle[];
  befunde: Map<Quelle, string[]>;
  klassifikation: Klassifikation | null;
  /** Programmfehler an einzelnen ESTV-MWST-Publikationen ⇒ Lauf rot (Ziff. 7). */
  defekte: string[];
  /** Beim Nachladen gestörte Quelle(n) oder Publikation(en) (K1) ⇒ nächster Lauf erneut. */
  gestoert: string | null;
  /** ESTV-MWST-Publikationen, die der begonnene Vollabruf noch nicht erreicht hat (Ziff. 8). */
  offen: string[];
  /** ESTV-MWST versucht, aber nichts geladen: hebt eine Rückstellung nicht auf (Ziff. 9). */
  mwstLeer: boolean;
}

export function parseQuellenFilter(roh: string | undefined): Quelle[] | null {
  if (roh === undefined || roh.trim() === '') return null;
  const teile = roh.split(',').map((s) => s.trim()).filter(Boolean);
  for (const t of teile) {
    if (!QUELLEN.includes(t as Quelle)) throw new Werkzeugfehler(`--quellen: unbekannte Quelle «${t}» (erlaubt: ${QUELLEN.join(', ')}).`);
  }
  return teile as Quelle[];
}

export function nachzug(datum: string, filter: Quelle[] | null, w: Werkzeuge, mwstZurueckgestellt = false): NachzugErgebnis {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) throw new Werkzeugfehler('--datum=YYYY-MM-DD erforderlich (§2, kein Date.now).');
  const leer: NachzugErgebnis = {
    status: 'keine', quellen: [], hinweise: [], ausgelassen: [], widerspruch: [], befunde: new Map(), klassifikation: null,
    defekte: [], gestoert: null, offen: [], mwstLeer: false,
  };
  const vorher = w.gitStatus();
  if (vorher.trim() !== '') throw new Werkzeugfehler(`Arbeitsbaum nicht sauber vor dem Nachzug:\n${vorher}`);

  const restVorher = mwstRest(w.zustandHead(), 'HEAD');
  w.log('── check:materialien-netz ──');
  const netz = w.npm('check:materialien-netz', [], true);
  if (netz.status !== 0 && netz.status !== 1) throw new Werkzeugfehler(`check:materialien-netz endete mit Exit ${netz.status} (erwartet 0 oder 1).`);
  if (netz.status === 0 && restVorher.length === 0) {
    w.log('Keine Drift — nichts zu tun.');
    return leer;
  }
  const a: NetzAuswertung = netz.status === 0 ? { drift: [], befunde: new Map(), hinweise: [] } : werteNetzAus(netz.ausgabe);
  for (const h of a.hinweise) w.warnung(`Materialien-Netz (${h.quelle ?? '?'}) nicht per Snapshot heilbar — Hinweis, kein PR: ${h.text}`);
  // Begonnener ESTV-MWST-Vollabruf: Rest holen, sofern die Quelle antwortet (Ziff. 8).
  const fortsetzen = restVorher.length > 0 && !a.hinweise.some((h) => MWST_BLIND.test(h.text));
  const faellig = QUELLEN.filter((q) => a.drift.includes(q) || (q === 'estv-mwst' && fortsetzen));
  const quellen = faellig.filter((q) => !filter || filter.includes(q));
  const ausgelassen = faellig.filter((q) => !quellen.includes(q));
  for (const q of ausgelassen) w.warnung(`${q} fällig, aber ausgelassen (Eingabe «quellen»).`);
  const basis: NachzugErgebnis = { ...leer, hinweise: a.hinweise, ausgelassen, befunde: a.befunde, offen: restVorher };
  if (quellen.length === 0) {
    w.log('Keine per Snapshot heilbare Drift — kein PR.');
    return basis;
  }

  const zuerst = (a.befunde.get('estv-mwst') ?? []).flatMap((t) => MWST_ID.exec(t)?.[0] ?? []);
  const geladen: Quelle[] = [];
  const gestoert: string[] = [];
  const defekte: string[] = [];
  let mwstLeer = false;
  for (const q of quellen) {
    const ladezeit = Math.max(5, Math.floor(MWST_LADEN_BIS_MINUTE - w.minutenSeitStart()));
    w.log(`── Quelle ${q}: materialien:snapshot, dann materialien ──`);
    const portion = q === 'estv-mwst'
      ? [`--budget-minuten=${mwstZurueckgestellt ? Math.min(MWST_PROBE_MINUTEN, ladezeit) : ladezeit}`, ...(zuerst.length ? [`--zuerst=${[...new Set(zuerst)].join(',')}`] : [])]
      : [];
    const s = w.npm('materialien:snapshot', [`--datum=${datum}`, `--quelle=${q}`, ...portion]);
    if (s.status !== 0) {
      const grund = stoerungAus(s.ausgabe);
      if (grund === null) throw new Werkzeugfehler(`materialien:snapshot --quelle=${q} rot (Exit ${s.status}).`);
      w.warnung(`Störung beim Nachladen (${q}) — nächster Lauf versucht erneut, übrige Quellen laufen weiter: ${grund}`);
      gestoert.push(`${q}: ${grund}`);
      if (q === 'estv-mwst') mwstLeer = true;
      continue;
    }
    for (const m of s.ausgabe.matchAll(SNAPSHOT_NETZ)) {
      w.warnung(`Störung beim Nachladen (${q}) — Publikation bleibt offen, nächster Lauf versucht erneut: ${m[1]}`);
      gestoert.push(`${q}: ${m[1]}`);
    }
    if (SNAPSHOT_LEER.test(s.ausgabe)) mwstLeer = true;
    for (const m of s.ausgabe.matchAll(SNAPSHOT_DEFEKT)) defekte.push(`${q}: ${m[1]}`);
    const p = w.npm('materialien', [`--datum=${datum}`]);
    if (p.status !== 0) throw new Werkzeugfehler(`materialien (Projektion nach ${q}) rot (Exit ${p.status}).`);
    geladen.push(q);
  }
  if (geladen.length === 0) {
    verwirf(w);
    return { ...basis, gestoert: gestoert.join(' · '), mwstLeer };
  }
  w.log('── materialien:kaskade --ohne-revisionen ──');
  const k = w.npm('materialien:kaskade', [`--datum=${datum}`, '--ohne-revisionen']);
  if (k.status !== 0) throw new Werkzeugfehler(`materialien:kaskade rot (Exit ${k.status}).`);

  const fremd = fremdePfade(w.gitStatus());
  if (fremd.length) throw new Werkzeugfehler(`Nachzug änderte Dateien ausserhalb der erlaubten Pfade: ${fremd.join(', ')}`);

  const zustandNeu = w.zustandArbeitsbaum();
  const kl = klassifiziereZustand(w.zustandHead(), zustandNeu);
  const offen = geladen.includes('estv-mwst') ? mwstRest(zustandNeu, 'Arbeitsbaum') : restVorher;
  if (offen.length) w.warnung(`ESTV-MWST: ${offen.length} Publikation(en) noch nicht nachgeladen, folgen im nächsten Lauf: ${offen.join(', ')}`);
  // Gleicher Rest in anderer Reihenfolge landet nicht, sonst entstünde bei Dauerstörung jede Woche ein PR.
  const restBewegt = offen.length !== restVorher.length || offen.some((id) => !restVorher.includes(id));
  if (geladen.includes('estv-mwst') && offen.length && !restBewegt && gestoert.length + defekte.length === 0) {
    gestoert.push('estv-mwst: Zeitbudget reichte für keine offene Publikation');
  }
  const widerspruch = geladen.filter((q) => {
    // Drift gemeldet UND geladen: eine Fortsetzung ohne Drift oder eine nicht erreichte Publikation ist keiner.
    if (!a.drift.includes(q) || (q === 'estv-mwst' && zuerst.every((id) => offen.includes(id)))) return false;
    const x = kl.jeQuelle.get(q);
    return !x || x.neu.length + x.geaendert.length + x.entlistet.length + x.wiedergelistet.length === 0;
  });
  for (const q of widerspruch) {
    w.warnung(`WIDERSPRUCH ${q}: check:materialien-netz meldet Drift, der Snapshot schrieb keine Zustandsänderung — Detektor oder Snapshot defekt (Lauf wird rot).`);
  }
  // Ohne geändertes Dokument muss der neue Rest trotzdem landen, sonst lüde jeder Lauf dasselbe erneut.
  const status = kl.status === 'keine' && restBewegt ? 'anfuegung' : kl.status;
  if (status === 'keine') {
    verwirf(w);
    w.log('Nur Lauf-Kopfzeilen/Datumsstempel — Arbeitsbaum verworfen, kein PR.');
  }
  return { ...basis, status, quellen: geladen, widerspruch, klassifikation: kl, defekte, gestoert: gestoert.join(' · ') || null, offen, mwstLeer };
}

// ── Störungs-Zettel und Rot-Gründe (Kopf Ziff. 7 und 9) ───────────────────────────────────────

/** Label des einen Störungs-Zettels (Workflow fragt/legt an; Test koppelt). */
export const NETZ_ZETTEL_LABEL = 'alarm:materialien-nachzug-netz';

/** Alles, was der Lauf wegen einer Störung nicht prüfen oder laden konnte; null = keine. */
export function stoerung(e: NachzugErgebnis): string | null {
  const t = [...(e.gestoert ? [e.gestoert] : []), ...e.hinweise.filter((h) => !DEFEKT.test(h.text)).map((h) => h.text)];
  return t.length ? t.join(' · ').replace(/\s+/g, ' ') : null;
}

/** Warum der Lauf rot endet (die Tore prüft der Workflow getrennt); '' = nicht rot. */
export function rotGrund(e: NachzugErgebnis): string {
  return [
    ...e.hinweise.filter((h) => DEFEKT.test(h.text)).map((h) => h.text),
    ...(e.widerspruch.length ? [`Widerspruch ${e.widerspruch.join(', ')}: Drift gemeldet, aber keine Zustandsänderung geschrieben — Detektor oder Snapshot defekt`] : []),
    ...e.defekte.map((d) => `Programmfehler ${d}`),
  ].join(' · ').replace(/\s+/g, ' ');
}

/** Was der Workflow mit dem Störungs-Zettel tut. */
export type ZettelAktion = 'anlegen' | 'kommentieren' | 'schliessen' | '';
export function netzZettelAktion(e: NachzugErgebnis, zettelOffen: boolean): ZettelAktion {
  if (stoerung(e) !== null) return zettelOffen ? 'kommentieren' : 'anlegen';
  return zettelOffen && echtesErgebnis(e) ? 'schliessen' : '';
}

/**
 * Der Lauf hat alles Fällige wirklich versucht: nichts ausgelassen, ESTV-MWST war lesbar, und nicht
 * jede fällige Quelle war gestört. Nur dann darf ein grüner Lauf die Zettel schliessen. Ist ESTV-MWST
 * zurückgestellt, muss der Versuch etwas geladen haben, sonst folgte darauf ungeprüft ein Vollabruf (A2).
 */
export function echtesErgebnis(e: NachzugErgebnis, zurueckgestellt = false): boolean {
  return !(zurueckgestellt && e.mwstLeer) && e.ausgelassen.length === 0 && !e.hinweise.some((h) => MWST_BLIND.test(h.text))
    && (e.quellen.length > 0 || e.gestoert === null);
}

function verwirf(w: Werkzeuge): void {
  w.verwerfe();
  const rest = w.gitStatus();
  if (rest.trim() !== '') throw new Werkzeugfehler(`Verwerfen liess Änderungen stehen:\n${rest}`);
}

// ── PR-Text ────────────────────────────────────────────────────────────────────────────────────

/** `verweise`: fehlendeFassungsVerweise() auf dem nachgeführten Stand. */
export function prText(e: NachzugErgebnis, datum: string, verweise: readonly string[] = []): string {
  const z: string[] = [];
  z.push(`Automatischer Lauf \`materialien-nachzug.yml\` (\`scripts/materialien/nachzug.ts\`), Abrufdatum ${datum}, Bot-Tor: **${e.status}**.`);
  z.push('');
  if (e.status === 'pruefen') {
    z.push('**ENTWURF:** mindestens ein bestehendes Dokument wurde geändert, entlistet oder wieder gelistet — Inhalt und Kanten gegen die Amtsquelle prüfen, bevor der Entwurf freigegeben wird.');
    z.push('');
  }
  z.push('| Quelle | neu | geändert | entlistet | wieder gelistet |');
  z.push('|---|---|---|---|---|');
  const f = (l: string[] | undefined) => (l && l.length ? l.join(', ') : '—');
  for (const q of e.quellen) {
    const x = e.klassifikation?.jeQuelle.get(q);
    z.push(`| ${q} | ${f(x?.neu)} | ${f(x?.geaendert)} | ${f(x?.entlistet)} | ${f(x?.wiedergelistet)} |`);
  }
  z.push('');
  z.push('Drift-Befunde von `check:materialien-netz`:');
  for (const q of e.quellen) for (const b of e.befunde.get(q) ?? []) z.push(`- ${b}`);
  if (e.hinweise.length) {
    z.push('');
    z.push('Hinweise ohne Snapshot (nicht per Snapshot heilbar oder Störung):');
    for (const h of e.hinweise) z.push(`- ${h.text}`);
  }
  if (verweise.length) {
    z.push('');
    z.push('**Von Hand gepflegte Einträge mit überholtem Fassungs-Verweis** (kein Fehler des Nachzugs, hält diesen PR nicht auf):');
    for (const v of verweise) z.push(`- ${v}`);
  }
  if (e.gestoert) {
    z.push('');
    z.push(`**Nicht nachgeladen (Störung, nächster Lauf erneut):** ${e.gestoert}`);
  }
  if (e.defekte.length) {
    z.push('');
    z.push(`**Programmfehler (Lauf rot, Publikation bleibt offen):** ${e.defekte.join(' · ')}`);
  }
  if (e.offen.length) {
    z.push('');
    z.push(`**ESTV-MWST noch offen** (committeter Stand unverändert, folgt im nächsten Lauf): ${e.offen.join(', ')}`);
  }
  if (e.widerspruch.length) {
    z.push('');
    z.push(`**Widerspruch Detektor ↔ Snapshot:** ${e.widerspruch.join(', ')} — Drift gemeldet, aber keine Zustandsänderung geschrieben (Lauf rot).`);
  }
  z.push('');
  z.push('Kaskade: je Quelle `materialien:snapshot` → `materialien`, dann `materialien:kaskade --ohne-revisionen` (Revisions-Sidecars führt fedlex-frische.yml nach). NIE Auto-Merge: Risikopfad (istRisikoPfad), Gegenprüfung nachgelagert.');
  return z.join('\n') + '\n';
}
