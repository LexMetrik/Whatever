// scripts/normtext/churn-reset-run.ts — CLI: setzt geänderte JSON-Dateien zurück, deren einzige
// Abweichung zu HEAD reiner Datums-Churn ist (Logik: churn-reset.ts, §17 Befund (a2)).
//
// Aufruf: npm run normtext:churn-reset [-- --pfad=public/normtext[,public/materialien]] [--trocken]
// Exit 0 immer, wenn die Prüfung selbst lief (das ist ein Aufräumer, kein Tor); Exit 1 nur bei
// git-Fehlern. Ausgabe: je Datei ein Verdikt, am Ende Zähler.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { istReinerDatumsChurn, zurueckzusetzen } from './churn-reset.ts';
import { REGISTER_PFAD, REGISTER_I18N_PFAD, REGISTER_PROVENIENZ_PFAD } from '../materialien/material-manifest.ts';

/** Die drei Register-Projektionen der Materialien (soft-law-projektion-run.ts, check:materialien). */
const VERBUENDE = [[REGISTER_PFAD, REGISTER_I18N_PFAD, REGISTER_PROVENIENZ_PFAD]];

function arg(name: string): string | undefined {
  return process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
}

const pfade = (arg('pfad') ?? 'public/normtext').split(',').map((p) => p.trim()).filter(Boolean);
const trocken = process.argv.includes('--trocken');

function git(args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
}

const geaendert = git(['diff', '--name-only', '--diff-filter=M', '--', ...pfade])
  .split('\n').map((s) => s.trim()).filter((s) => s.endsWith('.json'));

const befund = geaendert.map((datei) => {
  let alt: string;
  try {
    alt = git(['show', `HEAD:${datei}`]);
  } catch {
    return { datei, churn: false }; // in HEAD unbekannt ⇒ nie zurücksetzen
  }
  return { datei, churn: istReinerDatumsChurn(alt, readFileSync(datei, 'utf8')) };
});
const zurueck = zurueckzusetzen(befund, VERBUENDE);
const substanz = befund.filter((b) => !b.churn).length;
const gehalten = befund.filter((b) => b.churn && !zurueck.includes(b.datei)).map((b) => b.datei);

if (zurueck.length && !trocken) {
  // In Blöcken, damit die Argumentliste nie die Shell-Grenze reisst.
  for (let i = 0; i < zurueck.length; i += 200) {
    git(['checkout', '--', ...zurueck.slice(i, i + 200)]);
  }
}
for (const d of gehalten) console.log(`  verbund  ${d} (belassen: gleicher Stempel wie ein Mitglied mit Substanz)`);
for (const d of zurueck) console.log(`  churn    ${d}${trocken ? ' (trocken, nicht zurückgesetzt)' : ''}`);
console.log(
  `normtext:churn-reset — ${geaendert.length} geänderte JSON-Datei(en) unter ${pfade.join(', ')}: ` +
  `${zurueck.length} reiner Datums-Churn ${trocken ? 'erkannt' : 'zurückgesetzt'}, ${substanz} mit Substanz belassen` +
  `${gehalten.length ? `, ${gehalten.length} im Verbund belassen` : ''}.`,
);
