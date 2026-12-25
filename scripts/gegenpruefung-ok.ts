// scripts/gegenpruefung-ok.ts
//
// Baustein c — Quittier-Helfer `npm run gegenpruefung:ok` (kein Hand-Hashing).
// Berechnet den aktuellen Risiko-Diff-Hash über DIESELBE Kernfunktion wie das
// Tor (eine Quelle der Wahrheit), übernimmt Verdikt + Quelle-Pin + Datum,
// schreibt bibliothek/.gegenpruefung-pending (LOKAL, nicht getrackt — die Datei
// war von 28.7. bis 8.8.2026 versehentlich committet, siehe kern.ts) und hängt einen
// Eintrag ans Register bibliothek/register/gegenpruefung-register.md.
//
// Aufruf (vom Skill »gegenpruefung« bei Verdikt bestanden):
//   npm run gegenpruefung:ok -- --verdikt=bestanden \
//     --engine="OR.json" --quelle="fedlex or 20260701" --notiz="15/15 Werte nachgerechnet"
//
// --verdikt  nur «bestanden» (Default); jedes andere ⇒ Exit 1, nichts geschrieben.
// --engine   frei, Default = die geänderten Risiko-Dateien.
// --quelle   Quelle-Pin, Form «fedlex <name> <YYYYMMDD>» (für den WARN-Burn-down).
// --notiz    Beleg/Notiz fürs Register.
// --modell, --linsen, --befunde  (nur zusammen) bauen die Trailer-Zeile
//            `Gegenpruefung: <verdikt> (<modell>, <linsen>) — <befunde>` für Commit
//            UND PR-Body; verfehlt sie die Form, Exit 1, bevor etwas geschrieben ist.
//
// ZWEITER EINGANG seit 8.8.2026 (QS-GP-BEREICH):
//   npm run gegenpruefung:ok -- --bereich                 (= origin/main..HEAD)
//   npm run gegenpruefung:ok -- --bereich=<A>..<B>
//   npm run gegenpruefung:ok -- --bereich <A>..<B>
// quittiert den COMMITTETEN Bereich statt des Working Tree. Anlass: nach dem
// Commit ist `git status` sauber, und dieses Werkzeug antwortete «nichts zu
// quittieren» (Exit 1) — viermal binnen fünf Tagen musste der Hash darum von
// HAND gerechnet werden (Register 3.8.2026 ×3, 7.8.2026 ×1).
//
// WAS DIE QUITTUNG BINDET (Auflage B1, Herleitung im Kopf von kern.ts): die
// DATEI-MENGE und ihren Endinhalt an der Spitze — NICHT die eingegebene Spanne.
// Eine enge `--bereich=HEAD~1..HEAD`-Quittung kann darum den Voll-Bereich
// mitdecken, wenn beide dieselbe Datei-Menge ergeben. Das Werkzeug rechnet das
// aus und schreibt es in Ausgabe UND Register-Zeile, statt es zu verschweigen.
//
// Das Hash-Schema ist UNVERÄNDERT (kern.ts) — der Hand-Hash-Weg bleibt darum
// als Rückfall gültig und die bestehenden Register-Zeilen bleiben nachrechenbar.
// Die Pending-Datei trägt jetzt eine LISTE mit je einem Eintrag pro Eingang:
// wer erst den Baum und dann den Bereich quittiert, verliert die erste Quittung
// nicht (beide Eingänge des Tors brauchen ihre eigene).

import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { risikoDiffHash, risikoBereichHash, type DiffErgebnis } from './gegenpruefung/kern';
import { baueVerdiktZeile } from './gegenpruefung/squash-trailer';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PENDING = resolve(ROOT, 'bibliothek/.gegenpruefung-pending');
const REGISTER = resolve(ROOT, 'bibliothek/register/gegenpruefung-register.md');

const ARGUMENTE = ['bereich', 'verdikt', 'engine', 'quelle', 'notiz', 'modell', 'linsen', 'befunde'];

/**
 * EIN Leser für alle Argumente: `--x=wert` und `--x wert` gelten gleich. Nur
 * `--bereich` darf ohne Wert stehen ('' = Default-Bereich). Unbekanntes, Doppeltes
 * und lose Werte werfen: ein still ignoriertes Argument quittierte sonst den
 * falschen Diff oder machte aus `--verdikt widerlegt` ein «bestanden»
 * (Gegenprüfung #1473, 25.12.2026).
 */
function leseArgumente(argv: string[]): Map<string, string> {
  const aus = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const [, name, mitGleich] = /^--([a-z]+)(?:=([\s\S]*))?$/.exec(argv[i]) ?? [];
    if (!name || !ARGUMENTE.includes(name)) throw new Error(`unbekanntes Argument «${argv[i]}»`);
    if (aus.has(name)) throw new Error(`--${name} doppelt`);
    let wert = mitGleich;
    if (wert === undefined && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) wert = argv[++i];
    if (wert === undefined && name !== 'bereich') throw new Error(`--${name} ohne Wert`);
    aus.set(name, wert ?? '');
  }
  return aus;
}

function heute(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Markdown-Tabellenzelle: Pipes/Zeilenumbrüche entschärfen. */
function zelle(s: string): string {
  return s.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim() || '—';
}

const verdikt = 'bestanden';
let args: Map<string, string>;
let trailerZeile: string | null = null;
try {
  args = leseArgumente(process.argv.slice(2));
  const eingabe = args.get('verdikt') ?? verdikt;
  if (eingabe !== verdikt) throw new Error(`Verdikt «${eingabe}» wird nicht quittiert, nur «${verdikt}»`);
  const teile = ['modell', 'linsen', 'befunde'].map((n) => args.get(n)?.trim());
  if (teile.some((t) => t !== undefined)) {
    const [modell, linsen, befunde] = teile;
    if (!modell || !linsen || !befunde) throw new Error('--modell, --linsen und --befunde nur zusammen und nicht leer');
    trailerZeile = baueVerdiktZeile(verdikt, modell, linsen, befunde);
  }
} catch (e) {
  console.error(`gegenpruefung:ok: nichts geschrieben — ${(e as Error).message}.`);
  process.exit(1);
}

const bereichArg = args.get('bereich');
const modus: 'baum' | 'bereich' = bereichArg === undefined ? 'baum' : 'bereich';

let r: DiffErgebnis;
try {
  r = modus === 'bereich' ? risikoBereichHash({ bereich: bereichArg }) : risikoDiffHash();
} catch (e) {
  console.error(`gegenpruefung:ok: ${(e as Error).message}`);
  process.exit(1);
}
if (!r.kontext) {
  console.error(
    r.grund === 'keine-basis'
      ? `gegenpruefung:ok: Bereichs-Basis «${r.bereich}» nicht auflösbar — erst 'git fetch origin'.`
      : 'gegenpruefung:ok: kein Git/HEAD (oder CI) — nichts zu quittieren.',
  );
  process.exit(1);
}
if (r.hash === null) {
  console.error(
    modus === 'bereich'
      ? `gegenpruefung:ok: keine Risiko-Datei im committeten Bereich ${r.bereich} — nichts zu quittieren.`
      : 'gegenpruefung:ok: keine Risiko-Datei im Working-Tree geändert — nichts zu quittieren. ' +
        'Schon committet? Dann  npm run gegenpruefung:ok -- --bereich  (QS-GP-BEREICH).',
  );
  process.exit(1);
}

// ─── B1: ehrliche Bereichs-Semantik ────────────────────────────────────────
// Der Hash bindet die Datei-MENGE und deren Endinhalt an der Spitze — NICHT die
// eingegebene Spanne (Herleitung im Kopf von kern.ts). Wer eine enge Spanne
// eingibt, quittiert darum unter Umständen auch den Voll-Bereich mit. Statt das
// zu verschweigen, wird es hier ausgerechnet und benannt: Nutzer-Eingabe,
// effektiv gedeckter Voll-Bereich und — falls dieser MEHR Dateien enthält —
// eine ausdrückliche Warnung, dass das Tor dafür rot bleibt.
let deckung = '';
let vollHinweis: string[] = [];
if (modus === 'bereich') {
  const voll = risikoBereichHash(); // Default: merge-base(origin/main)..HEAD
  if (voll.kontext && voll.hash === r.hash) {
    deckung = `deckt ${voll.bereich} vollständig (gleiche Datei-Menge, gleicher Endinhalt)`;
    vollHinweis = [
      `  Gedeckt ist damit auch der Voll-Bereich ${voll.bereich} — der Hash bindet die`,
      '  Datei-Menge und ihren Endinhalt, NICHT die eingegebene Spanne.',
    ];
  } else if (voll.kontext && voll.hash !== null) {
    const mehr = voll.dateien.filter((d) => !r.dateien.includes(d));
    deckung = `deckt NUR die genannten Dateien; Voll-Bereich ${voll.bereich} hat ${voll.dateien.length} Risiko-Datei(en)`;
    vollHinweis = [
      `  ACHTUNG: der Voll-Bereich ${voll.bereich} enthält ${voll.dateien.length} Risiko-Datei(en)` +
        (mehr.length ? `, davon ${mehr.length} hier NICHT quittiert:` : ' mit anderem Endinhalt.'),
      ...mehr.slice(0, 8).map((d) => `    - ${d}`),
      '  Das Tor bleibt für den Voll-Bereich ROT, bis auch er quittiert ist.',
    ];
  } else {
    deckung = 'Voll-Bereich nicht bestimmbar (keine origin/main-Referenz)';
  }
}

const engine = args.get('engine') ?? r.dateien.join(', ');
const quelle = args.get('quelle') ?? '';
const notiz = args.get('notiz') ?? '';
const datum = heute();

// (1) Pending-Türsteher schreiben (vom Tor gelesen) — LISTE, ein Eintrag je Eingang.
//     Die Quittung des anderen Eingangs bleibt erhalten; sie löst sich weiterhin
//     von selbst auf, sobald ihr Hash nicht mehr zum Diff passt.
type PendingEintrag = {
  hash: string;
  verdikt: string;
  quellePin: string;
  datum: string;
  dateien: string[];
  modus: 'baum' | 'bereich';
  bereich?: string;
  bereichEingabe?: string;
  deckung?: string;
};
function bestandLesen(): PendingEintrag[] {
  if (!existsSync(PENDING)) return [];
  try {
    const j = JSON.parse(readFileSync(PENDING, 'utf8')) as
      | { eintraege?: PendingEintrag[] }
      | PendingEintrag;
    if (j && typeof j === 'object' && Array.isArray((j as { eintraege?: PendingEintrag[] }).eintraege)) {
      return (j as { eintraege: PendingEintrag[] }).eintraege;
    }
    // Alt-Form (ein Objekt, vor 8.8.2026) = Working-Tree-Quittung.
    const alt = j as PendingEintrag;
    return alt?.hash ? [{ ...alt, modus: alt.modus ?? 'baum' }] : [];
  } catch {
    return []; // korrupt = kein Bestand, wird überschrieben
  }
}
const neu: PendingEintrag = {
  hash: r.hash,
  verdikt,
  quellePin: quelle,
  datum,
  dateien: r.dateien,
  modus,
  ...(modus === 'bereich'
    ? { bereich: r.bereich, bereichEingabe: bereichArg || 'origin/main..HEAD', deckung }
    : {}),
};
const eintraege = [...bestandLesen().filter((e) => (e.modus ?? 'baum') !== modus), neu];
writeFileSync(PENDING, JSON.stringify({ eintraege }, null, 2) + '\n', 'utf8');

// (2) Register-Zeile anhängen (dauerhafter Historien-Vermerk).
if (!existsSync(REGISTER)) {
  console.error(`gegenpruefung:ok: Register fehlt (${REGISTER}).`);
  process.exit(1);
}
// Die Register-Zeile nennt den EFFEKTIV gedeckten Bereich, nicht bloss die
// Nutzer-Eingabe (Auflage B1): «HEAD~1..HEAD» im Register liest sich wie EIN
// Commit, gedeckt ist aber der Endinhalt der genannten Dateien am Branch-Kopf.
const engineZelle =
  modus === 'bereich'
    ? `${engine} (committeter Bereich, Eingabe «${bereichArg || 'origin/main..HEAD'}», aufgelöst ${r.bereich}; ` +
      `Hash bindet Datei-Menge + Endinhalt, nicht die Spanne — ${deckung})`
    : engine;
const zeile = `| ${datum} | ${zelle(engineZelle)} | ${r.hash} | ${zelle(verdikt)} | ${zelle(quelle)} | ${zelle(notiz)} |\n`;
// Sicherstellen, dass die Tabelle auf einer neuen Zeile beginnt.
const bestand = readFileSync(REGISTER, 'utf8');
appendFileSync(REGISTER, (bestand.endsWith('\n') ? '' : '\n') + zeile, 'utf8');

console.log(
  `gegenpruefung:ok — quittiert (${modus === 'bereich' ? `committeter Bereich ${r.bereich}` : 'Working Tree'}): ` +
    `Verdikt «${verdikt}», Hash ${r.hash.slice(0, 12)}…, ${r.dateien.length} Datei(en).`,
);
console.log(`  Pending: ${PENDING} (${eintraege.length} Eintrag/Einträge)`);
console.log(`  Register-Zeile angehängt (${datum} · ${engineZelle}).`);
if (modus === 'bereich') {
  for (const z of vollHinweis) console.log(z);
  console.log(
    '  Hinweis: check:merge-schutz (CI) verlangt zusätzlich einen «Gegenpruefung:»-Trailer\n' +
      '  im Commit und die committete Register-Zeile — andere Beweisform, gleicher Klassifizierer.' +
    (trailerZeile ? '' : '\n  Die Zeile baut und prüft dieses Werkzeug mit --modell, --linsen und --befunde.'),
  );
}
if (trailerZeile) {
  console.log(`  Wortgleich in den letzten Absatz von Commit UND PR-Body:\n${trailerZeile}`);
}
