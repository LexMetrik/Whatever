// scripts/materialien/nachzug-run.ts — dünner CLI-Runner des Materialien-Nachzug-Bots
// (Kern + Begründungen: nachzug.ts). Aufrufer: .github/workflows/materialien-nachzug.yml.
//
// Aufruf: npm run materialien:nachzug -- --datum=$(date +%F) [--quellen=seco,estv-mwst]
// Vorprüfung (B1, nachzug.ts Kopf): gesetzt `AUSLOESER` (github.event_name) ⇒ Pflicht auch
// `OFFENE_KOEPFE` (headRefName je Zeile), `ROT_ZETTEL` und `NETZ_ZETTEL` (Nummer oder leer). Offener
// Bot-PR ⇒ Abbruch VOR jedem Netz-Abruf: ::notice::, status=keine, Exit 0 — bei offenem Rot-Zettel
// Exit 1. Ohne AUSLOESER (Handlauf) entfällt sie.
// Rot-Zettel + Auslöser `schedule` ⇒ ESTV-MWST bleibt zurückgestellt (nachzug.ts Kopf Ziff. 9).
// Ausgaben auf stdout und nach $GITHUB_OUTPUT: status, quellen, rot=<Grund|''>, zettel=<netzZettelAktion>,
// netzzettel, stoerung, ergebnis=echt|'', rotzettel. Der Workflow pflegt die Zettel;
// PR-Text nach $NACHZUG_TMP/pr-body.md (Default .gate/materialien-nachzug, gitignoriert).
// Exit 1 = Werkzeugfehler (Lauf rot). Drift, Hinweise und «nichts zu tun» = Exit 0.
// KEIN lokaler Voll-Lauf nötig, um die Logik zu prüfen: src/tests/materialien-nachzug.test.ts.
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ZUSTAND_PFAD } from './soft-law-zustand.ts';
import { ERLAUBTE_PFADE, Werkzeugfehler, nachzug, parseQuellenFilter, prText, vorpruefung, netzZettelAktion, stoerung, rotGrund, echtesErgebnis, type Werkzeuge } from './nachzug.ts';

function arg(name: string): string | undefined {
  return process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
}

function git(args: string[]): string {
  const r = spawnSync('git', ['-c', 'core.quotePath=false', ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Werkzeugfehler(`git ${args.join(' ')} rot (Exit ${r.status}): ${r.stderr}`);
  return r.stdout;
}

const werkzeuge: Werkzeuge = {
  npm(skript, args, erfasst = false) {
    const voll = ['run', skript, ...(args.length ? ['--', ...args] : [])];
    if (!erfasst) {
      // stdout live (langer ESTV-Crawl), stderr erfasst und danach ausgegeben (stoerungAus, K1).
      const r = spawnSync('npm', voll, { stdio: ['inherit', 'inherit', 'pipe'], encoding: 'utf8', env: process.env, maxBuffer: 64 * 1024 * 1024 });
      process.stderr.write(r.stderr ?? '');
      return { status: r.status ?? 1, ausgabe: r.stderr ?? '' };
    }
    const r = spawnSync('npm', voll, { encoding: 'utf8', env: process.env, maxBuffer: 64 * 1024 * 1024 });
    process.stdout.write(r.stdout ?? '');
    process.stderr.write(r.stderr ?? '');
    return { status: r.status ?? 1, ausgabe: `${r.stdout ?? ''}\n${r.stderr ?? ''}` };
  },
  gitStatus: () => git(['status', '--porcelain=v1', '-uall']),
  zustandHead: () => git(['show', `HEAD:${ZUSTAND_PFAD}`]),
  zustandArbeitsbaum: () => readFileSync(ZUSTAND_PFAD, 'utf8'),
  minutenSeitStart: () => performance.now() / 60_000,
  verwerfe() {
    git(['checkout', 'HEAD', '--', ...ERLAUBTE_PFADE]);
    git(['clean', '-fdq', '--', ...ERLAUBTE_PFADE]);
  },
  log: (s) => console.log(s),
  warnung: (s) => console.log(`::warning::${s.replace(/\n/g, ' ')}`),
};

function ausgabe(schluessel: string, wert: string): void {
  console.log(`${schluessel}=${wert}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${schluessel}=${wert}\n`);
}

try {
  const datum = arg('datum') ?? '';
  const filter = parseQuellenFilter(arg('quellen'));
  const ausloeser = process.env.AUSLOESER;
  if (ausloeser !== undefined) {
    const { OFFENE_KOEPFE: koepfe, ROT_ZETTEL: rot, NETZ_ZETTEL: zettel } = process.env;
    if (koepfe === undefined || rot === undefined || zettel === undefined) {
      throw new Werkzeugfehler('AUSLOESER gesetzt, aber OFFENE_KOEPFE, ROT_ZETTEL oder NETZ_ZETTEL fehlt — Vorprüfung nicht verdrahtet.');
    }
    const grund = vorpruefung(koepfe.split('\n'));
    if (grund !== null) {
      if (rot.trim() !== '') throw new Werkzeugfehler(`Rot-Zettel #${rot.trim()} offen und ${grund}`);
      console.log(`::notice::Materialien-Nachzug übersprungen — ${grund}`);
      ausgabe('status', 'keine');
      ausgabe('quellen', '');
      ausgabe('rot', '');
      ausgabe('zettel', '');
      ausgabe('ergebnis', '');
      process.exit(0);
    }
  }
  const rotZettel = (process.env.ROT_ZETTEL ?? '').trim();
  const e = nachzug(datum, filter, werkzeuge, ausloeser === 'schedule' && rotZettel !== '');
  const tmp = process.env.NACHZUG_TMP || join('.gate', 'materialien-nachzug');
  mkdirSync(tmp, { recursive: true });
  if (e.status !== 'keine') writeFileSync(join(tmp, 'pr-body.md'), prText(e, datum), 'utf8');
  ausgabe('status', e.status);
  ausgabe('quellen', e.quellen.join(','));
  ausgabe('rot', rotGrund(e));
  const zettelNr = (process.env.NETZ_ZETTEL ?? '').trim();
  ausgabe('zettel', netzZettelAktion(e, zettelNr !== ''));
  ausgabe('netzzettel', zettelNr);
  ausgabe('stoerung', stoerung(e) ?? '');
  ausgabe('ergebnis', echtesErgebnis(e) ? 'echt' : '');
  ausgabe('rotzettel', rotZettel);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `### Materialien-Nachzug ${datum}\n\nStatus **${e.status}** · Quellen: ${e.quellen.join(', ') || '—'} · ` +
        `Rot: ${rotGrund(e) || '—'} · Störung (nächster Lauf erneut): ${stoerung(e) ?? '—'}` +
        (e.offen.length ? ` · ESTV-MWST offen: ${e.offen.join(', ')}` : '') + '\n',
    );
  }
} catch (err) {
  const m = (err as Error).message;
  console.error(`::error::materialien:nachzug — ${err instanceof Werkzeugfehler ? 'Werkzeugfehler' : 'Absturz'}: ${m.replace(/\n/g, ' ')}`);
  process.exit(1);
}
