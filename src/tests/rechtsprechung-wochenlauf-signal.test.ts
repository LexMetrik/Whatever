// Wochenlauf: kein stilles Aussetzen, kein stilles Verwerfen (QS-KORPUS, 26.12.2026).
// Fall A: Wochen-PR in Prüfung ⇒ grün, aber Bericht am PR. Fall B: Prüfung beginnt
// während des Laufs ⇒ rot, Ergebnis gesichert (Lauf 51699787905 endete grün).
// Fall C: Konflikt mit main ⇒ neuer PR statt Force-Push auf den alten (Lauf 40315376702).
// Die Shell-Schritte laufen echt (bash -e wie auf dem Runner), git/gh/npx sind Attrappen;
// die CLIs laufen echt gegen ein Wegwerf-Repo. Kein Netz.
import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { BOT } from '../../scripts/rechtsprechung/wochenlauf-kern';
import { baueBericht, type BerichtDaten } from '../../scripts/rechtsprechung/wochenlauf-bericht';
import { baueMeldung, MARKE } from '../../scripts/rechtsprechung/wochenlauf-meldung';

const yml = readFileSync('.github/workflows/rechtsprechung-wochenlauf.yml', 'utf8');
/** Text eines Schritts (von seinem `- name:` bis zum nächsten Schritt). */
const schritt = (name: string): string => {
  const i = yml.indexOf(`      - name: ${name}`);
  expect(i, `Schritt «${name}» fehlt`).toBeGreaterThan(-1);
  const rest = yml.slice(i + 1);
  const ende = rest.search(/\n {6}- /);
  return ende < 0 ? rest : rest.slice(0, ende);
};
const skript = (s: string): string => s.slice(s.indexOf('run: |\n') + 7).replace(/^ {10}/gm, '');
const lies = (f: string) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const attrappe = (bin: string, name: string, rumpf: string) => {
  writeFileSync(join(bin, name), `#!/bin/bash\n${rumpf}\n`);
  chmodSync(join(bin, name), 0o755);
};

function fahre(name: string, env: Record<string, string>, npxExit = 0) {
  const d = mkdtempSync(join(tmpdir(), 'wl-signal-'));
  const bin = join(d, 'bin');
  mkdirSync(bin);
  const log = join(d, 'log');
  // SCHEITERT: Befehlsanfang, der mit Exit 1 enden soll (z. B. «git push»).
  const ende = '[ -n "$SCHEITERT" ] && [[ "${0##*/} $*" == "$SCHEITERT"* ]] && exit 1';
  attrappe(bin, 'git', `echo "git $*" >> "${log}"; ${ende}; exit 0`);
  attrappe(bin, 'gh', `echo "gh $*" >> "${log}"; ${ende}; [ "$1 $2" = "pr list" ] && echo 77; exit 0`);
  attrappe(bin, 'npx', `echo "npx $*" >> "${log}"; exit ${npxExit}`);
  writeFileSync(join(d, 'schritt.sh'), skript(schritt(name)));
  const r = spawnSync('bash', ['-e', join(d, 'schritt.sh')], {
    encoding: 'utf8',
    env: { PATH: `${bin}:/usr/bin:/bin`, GITHUB_STEP_SUMMARY: join(d, 'summary'), AUS: d, ...env },
  });
  return { code: r.status, out: r.stdout, befehle: lies(log), summary: lies(join(d, 'summary')) };
}
const MELDEN = 'Bericht am blockierenden PR';

describe('A · Wochen-PR in Prüfung ⇒ Lauf grün, aber gemeldet', () => {
  it('Aussetzen: Exit 0, Warnung mit Anleitung, Summary', () => {
    const r = fahre('In Prüfung — Lauf ausgesetzt', { NR: '1315', GRUND: 'Label in-pruefung' });
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/^::warning::.*PR #1315 prüfen und landen oder schliessen/m);
    expect(r.summary).toContain('ausgesetzt — PR #1315 in Prüfung (Label in-pruefung)');
  });
  it('Bericht-Schritt hängt an Aussetzen ODER Verwerfen, läuft auch nach Rot, mit github.token', () => {
    const s = schritt(MELDEN);
    expect(s).toContain("if: ${{ !cancelled() && (steps.basis.outputs.aussetzen == 'true' || steps.pr.outputs.verworfen == 'true') }}");
    // Mutation: PAT einsetzen ⇒ der Kommentar zählte in inPruefung als Mensch und sperrte den PR dauerhaft.
    expect(s).toContain('GH_TOKEN: ${{ github.token }}');
    expect(s).not.toContain('AUTOMERGE_TOKEN');
    expect(schritt('PR eröffnen oder aktualisieren')).toContain('\n        id: pr\n');
  });
  it('Bericht-Schritt reicht --verworfen nur im Fall B durch', () => {
    const env = { NR: '1315', GRUND: 'Label in-pruefung', DATUM: '2026-12-28', RUN_URL: 'https://x/1', VERWORFEN: '' };
    expect(fahre(MELDEN, env).befehle).toContain('--nr=1315 --datum=2026-12-28 --grund=Label in-pruefung --lauf=https://x/1\n');
    expect(fahre(MELDEN, { ...env, VERWORFEN: 'true' }).befehle).toContain('--lauf=https://x/1 --verworfen\n');
  });
  it('scheitert das Schreiben, wird der Schritt rot; kein Schritt des Workflows schluckt Rot', () => {
    // Mutation: `|| true` am Bericht-Schritt oder `continue-on-error` an einem Schritt ⇒ rot.
    expect(fahre(MELDEN, { NR: '1315', GRUND: 'g', DATUM: '2026-12-28', RUN_URL: 'u', VERWORFEN: '' }, 1).code).toBe(1);
    expect(yml).not.toContain('continue-on-error');
  });
  it('Label-Datum nur, wenn das Label der Grund ist', () => {
    // Mutation: Grund-Vergleich streichen ⇒ «Kommentar/Review … (Label seit …)».
    const t = baueMeldung('', { nr: '1315', grund: 'Kommentar/Review von x', seit: '2026-12-25', verworfen: false, datum: '2026-12-28', lauf: 'u' });
    expect(t).toContain('Grund: Kommentar/Review von x. Betroffene');
    expect(t).not.toContain('Label');
  });
  it('Text: Grund, seit wann, Zahl der Läufe, was zu tun ist; Zeilen werden fortgeschrieben', () => {
    const m = { nr: '1315', grund: 'Label in-pruefung', seit: '2026-12-25', verworfen: false };
    const eins = baueMeldung('', { ...m, datum: '2026-12-28', lauf: 'https://x/1' });
    expect(eins.startsWith(MARKE)).toBe(true);
    expect(eins).toContain('Grund: Label in-pruefung (Label seit 2026-12-25). Betroffene Läufe bisher: 1.');
    expect(eins).toContain('PR #1315 prüfen und landen oder schliessen');
    // Mutation: alte Zeilen nicht übernehmen ⇒ Zähler bleibt 1.
    const zwei = baueMeldung(eins, { ...m, datum: '2027-01-03', lauf: 'https://x/2', verworfen: true });
    expect(zwei).toContain('Betroffene Läufe bisher: 2.');
    expect(zwei).toContain('- 2026-12-28: ausgesetzt, nichts gerechnet · https://x/1\n- 2027-01-03: gerechnet, aber **verworfen**');
  });
});

describe('B · Prüfung beginnt während des Laufs ⇒ rot, Ergebnis gesichert', () => {
  const PR = 'PR eröffnen oder aktualisieren (NIE Auto-Merge)';
  const env = { DATUM: '2026-12-28', ENTSCHEID: 'entwurf', BRANCH: 'auto/rechtsprechung-2026-12-21', NR: '1315', LEASE: 'abc' };
  it('Exit 3 = in Prüfung: rot, Commit steht, kein Push', () => {
    // Mutation: `exit 1` → `exit 0` (alter Stand) ⇒ grün.
    const r = fahre(PR, env, 3);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/^::error .*PR #1315 kam während des Laufs in Prüfung/m);
    expect(r.befehle).toContain('git commit');
    expect(r.befehle).not.toMatch(/git push|gh pr/);
  });
  it('jeder andere Exit ist ein eigener Fehler, nicht «in Prüfung»', () => {
    const r = fahre(PR, env, 1);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/^::error .*liess sich nicht feststellen \(Exit 1/m);
    expect(r.out).not.toContain('kam während des Laufs in Prüfung');
    expect(r.befehle).not.toMatch(/git push|gh pr/);
  });
  it('Exit 4 = nicht mehr offen: rot mit eigener Meldung, kein Push', () => {
    // Mutation: Zweig für Exit 4 auf `exit 0` ⇒ grün.
    const r = fahre(PR, env, 4);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/^::error .*PR #1315 wurde während des Laufs gelandet oder geschlossen/m);
    expect(r.befehle).toContain('git commit');
    expect(r.befehle).not.toMatch(/git push|gh pr/);
  });
  it.each(['git push', 'gh pr edit'])('scheitert «%s», wird der Schritt rot', (SCHEITERT) => {
    // Mutation: `|| true` hinter den Befehl ⇒ grün.
    expect(fahre(PR, { ...env, SCHEITERT }, 0).code).toBe(1);
  });
  it('unberührter PR: wie bisher Push mit Lease und PR-Update', () => {
    const r = fahre(PR, env, 0);
    expect(r.code).toBe(0);
    expect(r.befehle).toContain('git push -q --force-with-lease=auto/rechtsprechung-2026-12-21:abc origin');
    expect(r.befehle).toContain('gh pr edit 1315');
    expect(r.befehle).not.toContain('gh pr create');
  });
  it('ohne offenen PR (auch Fall C): einfacher Push, neuer Entwurfs-PR, keine Prüfung', () => {
    const r = fahre(PR, { ...env, NR: '', LEASE: '' }, 3);
    expect(r.code).toBe(0);
    expect(r.befehle).not.toMatch(/npx|force|gh pr edit/);
    expect(r.befehle).toMatch(/gh pr create .*--draft/);
  });
  it('scheitert der PR-Schritt, werden Bundle und Bericht als Artefakt abgelegt', () => {
    // Mutation: `failure() &&` streichen ⇒ der Schritt liefe nach Rot nie (implizites success()).
    const bed = "if: failure() && (steps.lauf.outputs.entscheid == 'pr' || steps.lauf.outputs.entscheid == 'entwurf')";
    const sichern = schritt('Ergebnis sichern');
    const ablegen = schritt('Ergebnis als Artefakt ablegen');
    expect(sichern).toContain(bed);
    expect(sichern).toContain('git bundle create "$AUS/ergebnis.bundle" "$BRANCH" --not origin/main');
    expect(ablegen).toContain(bed);
    expect(ablegen).toContain('actions/upload-artifact@');
    expect(ablegen).toContain('path: ${{ runner.temp }}/wochenlauf\n');
    expect(yml.indexOf(`name: ${PR}`)).toBeLessThan(yml.indexOf('name: Ergebnis sichern'));
  });
});

describe('CLIs gegen ein Wegwerf-Repo', () => {
  const ALT = 'auto/rechtsprechung-2026-12-21';
  let d: string;
  let kopfAlt: string;
  const g = (cwd: string, ...a: string[]) => execFileSync('git', a, {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    env: { ...process.env, GIT_AUTHOR_NAME: BOT, GIT_COMMITTER_NAME: BOT, GIT_AUTHOR_EMAIL: 'bot@example.invalid', GIT_COMMITTER_EMAIL: 'bot@example.invalid' },
  });
  beforeAll(() => {
    d = mkdtempSync(join(tmpdir(), 'wl-basis-'));
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', join(d, 'origin.git')]);
    const w = join(d, 'w');
    execFileSync('git', ['clone', '-q', join(d, 'origin.git'), w], { stdio: 'ignore' });
    const stand = (t: string) => { writeFileSync(join(w, 'register.json'), t); g(w, 'add', '-A'); g(w, 'commit', '-q', '-m', t); };
    g(w, 'checkout', '-q', '-b', 'main'); stand('a'); g(w, 'push', '-q', 'origin', 'main');
    g(w, 'checkout', '-q', '-b', ALT); stand('vorwoche'); g(w, 'push', '-q', 'origin', ALT);
    kopfAlt = g(w, 'rev-parse', 'HEAD').trim();
    g(w, 'checkout', '-q', 'main'); stand('main-neu'); g(w, 'push', '-q', 'origin', 'main'); // Konflikt mit ALT
  });
  // Antworten der GitHub-API in Kurzform; der echte --jq-Ausdruck läuft darüber.
  const EREIGNISSE = [
    { event: 'labeled', label: { name: 'in-pruefung' }, created_at: '2026-11-01T08:00:00Z' },
    { event: 'unlabeled', label: { name: 'in-pruefung' }, created_at: '2026-11-02T08:00:00Z' },
    { event: 'head_ref_force_pushed', created_at: '2026-11-03T08:00:00Z' },
    { event: 'labeled', label: { name: 'in-pruefung' }, created_at: '2026-12-25T01:23:43Z' },
    { event: 'labeled', label: { name: 'bug' }, created_at: '2026-12-26T08:00:00Z' },
    { event: 'unlabeled', label: { name: 'in-pruefung' }, created_at: '2026-12-27T08:00:00Z' },
  ];
  const kommentar = (id: number, type: 'User' | 'Bot', body: string) => ({ id, body, user: { login: type === 'Bot' ? 'github-actions[bot]' : 'mensch', type } });
  function cli(datei: string, args: string[], pr: { labels?: string[]; ghKaputt?: boolean; kommentare?: unknown[]; state?: string; weitere?: number[] } = {}) {
    const lauf = mkdtempSync(join(d, 'lauf-'));
    execFileSync('git', ['clone', '-q', join(d, 'origin.git'), lauf], { stdio: 'ignore' });
    const bin = mkdtempSync(join(d, 'bin-'));
    writeFileSync(join(bin, 'liste'), JSON.stringify([...(pr.weitere ?? []).map((number) => ({ number, headRefName: `auto/rechtsprechung-alt-${number}` })), { number: 1315, headRefName: ALT }]));
    writeFileSync(join(bin, 'pr'), JSON.stringify({ body: 'Gegenpruefung: ausstehend', isDraft: true, state: pr.state ?? 'OPEN', labels: (pr.labels ?? []).map((name) => ({ name })) }));
    writeFileSync(join(bin, 'kommentare'), JSON.stringify(pr.kommentare ?? []));
    writeFileSync(join(bin, 'ereignisse'), JSON.stringify(EREIGNISSE));
    attrappe(bin, 'gh', pr.ghKaputt ? 'exit 1' : `cd "${bin}"; echo "$*" >> gh.log
for ((i=1; i<=$#; i++)); do if [ "\${!i}" = --jq ]; then j=$((i+1)); f="\${!j}"; fi; done
case "$*" in
  "pr list"*) cat liste;;
  "pr view"*) cat pr;;
  *"-X "*) ;;
  *1315/events*) jq -r "$f" ereignisse;;
  *issues/1315/comments*) jq -r "$f" kommentare;;
esac`);
    const env: NodeJS.ProcessEnv = { ...process.env, PATH: `${bin}:${process.env.PATH}`, GITHUB_OUTPUT: join(bin, 'output'), GIT_COMMITTER_NAME: BOT, GIT_COMMITTER_EMAIL: 'bot@example.invalid' };
    delete env.VITEST; // sonst startet main() nicht (Import-Schutz der CLI)
    const r = spawnSync(resolve('node_modules/.bin/vite-node'), [resolve(`scripts/rechtsprechung/${datei}`), '--', ...args, `--aus=${bin}`], { cwd: lauf, encoding: 'utf8', env });
    return { code: r.status, out: r.stdout + r.stderr, output: lies(join(bin, 'output')), basis: lies(join(bin, 'basis.json')), gh: lies(join(bin, 'gh.log')), lauf };
  }
  const BASIS = 'wochenlauf-basis.ts';
  it('C: Konflikt ⇒ neuer Zweig ohne Nummer und Lease, alter PR im Grund genannt und unberührt', () => {
    // Mutation: branch/nr/lease des alten PR stehen lassen (alter Stand) ⇒ Force-Push auf #1315.
    const r = cli(BASIS, ['--datum=2026-12-28']);
    expect(r.code, r.out).toBe(0);
    expect(r.output).toBe('branch=auto/rechtsprechung-2026-12-28-nach-1315\nnr=\nlease=\naussetzen=\ngrund=\n');
    expect(JSON.parse(r.basis).vorwocheVerworfen).toBe('Merge-Konflikt mit main in register.json — PR #1315 bleibt unverändert offen');
    expect(readFileSync(join(r.lauf, 'register.json'), 'utf8')).toBe('main-neu');
    expect(g(join(d, 'origin.git'), 'rev-parse', ALT).trim()).toBe(kopfAlt);
  }, 30_000);
  it('A: Label ⇒ aussetzen mit Nummer und Grund', () => {
    const r = cli(BASIS, ['--datum=2026-12-28'], { labels: ['in-pruefung'] });
    expect(r.output).toContain('\nnr=1315\n');
    expect(r.output).toContain('\naussetzen=true\ngrund=Label in-pruefung\n');
  }, 30_000);
  it('B: --pruefe endet mit 3 nur bei «in Prüfung», mit 0 unberührt, mit 1 bei gh-Fehler', () => {
    const args = ['--pruefe=1315', `--branch=${ALT}`];
    const r = cli(BASIS, args, { labels: ['in-pruefung'] });
    expect(r.code).toBe(3);
    expect(r.output).toBe('verworfen=true\ngrund=Label in-pruefung\n');
    expect(cli(BASIS, args)).toMatchObject({ code: 0, output: '' });
    expect(cli(BASIS, args, { ghKaputt: true })).toMatchObject({ code: 1, output: '' });
  }, 60_000);
  it('B: --pruefe endet mit 4, wenn der PR gelandet oder geschlossen ist, auch mit Label', () => {
    // Mutation: Zustand nicht lesen (alter Stand) ⇒ Exit 0, der Lauf pushte auf den verwaisten Zweig.
    const args = ['--pruefe=1315', `--branch=${ALT}`];
    expect(cli(BASIS, args, { state: 'CLOSED' })).toMatchObject({ code: 4, output: '' });
    expect(cli(BASIS, args, { state: 'MERGED', labels: ['in-pruefung'] })).toMatchObject({ code: 4, output: '' });
  }, 60_000);
  it('C-Nachlauf: ältere offene Wochen-PRs bleiben im Bericht genannt, solange sie offen sind', () => {
    // Mutation: `aeltere` nicht füllen, nicht durchreichen oder nicht ausgeben ⇒ rot.
    expect(JSON.parse(cli(BASIS, ['--datum=2026-12-28'], { weitere: [1200, 1100] }).basis).aeltere).toEqual([1200, 1100]);
    expect(readFileSync('scripts/rechtsprechung/wochenlauf.ts', 'utf8')).toContain('aeltere: b.aeltere }');
    const bericht = (aeltere: number[]) => baueBericht({
      datum: '2026-12-28', modus: 'woche', baender: { vor: 151, lauf: 152 }, basis: { branch: 'b', nr: '1600', vorwocheVerworfen: null, aeltere },
      quellen: [], nachbau: [], vergleich: { neu: [], entfernt: [], jeGericht: [] }, dieseWoche: { neu: 0, entfernt: 0 },
      bs: { aktualisiert: [], takedown: [] }, bsVoll: null, guards: [], tore: [], stichprobe: [], budget: [], frische: [], unerwartet: [],
      entscheid: { entscheid: 'pr', gruende: [] }, mergeSchutzSperrt: true, laufUrl: null,
    } as unknown as BerichtDaten);
    expect(bericht([1315])).toContain('**Noch offen, nicht fortgeführt:** #1315.');
    expect(bericht([])).not.toContain('Noch offen');
  }, 30_000);
  it('Meldung: erster Lauf legt den Kommentar an, der nächste schreibt denselben fort, gh-Fehler ist rot', () => {
    const M = 'wochenlauf-meldung.ts';
    const args = ['--nr=1315', '--datum=2026-12-28', '--grund=Label in-pruefung', '--lauf=https://x/1'];
    const neu = cli(M, args);
    expect(neu.code, neu.out).toBe(0);
    expect(neu.gh).toContain(`api -X POST repos/{owner}/{repo}/issues/1315/comments -f body=${MARKE}`);
    expect(neu.gh).toContain('(Label seit 2026-12-25). Betroffene Läufe bisher: 1.');
    // Mutation: jq-Filter auf «User», ohne Marke oder auf «unlabeled» ⇒ falscher oder neuer Kommentar, falsches Datum.
    const alt = `${MARKE}\n- 2026-12-21: ausgesetzt, nichts gerechnet · https://x/0`;
    const fort = cli(M, args, { kommentare: [kommentar(7, 'User', alt), kommentar(8, 'Bot', 'anderer Bot-Text'), kommentar(9, 'Bot', alt)] });
    expect(fort.gh).toContain('api -X PATCH repos/{owner}/{repo}/issues/comments/9 -f body=');
    expect(fort.gh).toContain('Betroffene Läufe bisher: 2.');
    expect(fort.gh).not.toContain('POST');
    expect(cli(M, args, { ghKaputt: true }).code).toBe(1);
  }, 60_000);
});
