// src/tests/gegenpruefung-ok-trailer.test.ts — `gegenpruefung:ok` baut die Trailer-Zeile
// und schreibt nichts, wenn das Tor sie nicht annähme (Anlass: #1459, 24.12.2026).
// Das Werkzeug läuft in einem Wegwerf-Repo (ROOT = Ordner über scripts/), nie gegen
// das echte Register.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { baueVerdiktZeile, leseGegenpruefungAusSquash, TRAILER_MAX } from '../../scripts/gegenpruefung/squash-trailer';

const WURZEL = process.cwd();
const REGISTER = 'bibliothek/register/gegenpruefung-register.md';
const PENDING = 'bibliothek/.gegenpruefung-pending';
let repo: string;

function ok(...args: string[]) {
  const env = { ...process.env };
  for (const k of ['CI', 'GITHUB_ACTIONS', 'VITEST']) delete env[k];
  const r = spawnSync(join(WURZEL, 'node_modules/.bin/vite-node'), ['scripts/gegenpruefung-ok.ts', '--', ...args],
    { cwd: repo, env, encoding: 'utf8', timeout: 60_000 });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}
const register = () => readFileSync(join(repo, REGISTER), 'utf8');

beforeAll(() => {
  repo = mkdtempSync(join(tmpdir(), 'gp-ok-'));
  cpSync(join(WURZEL, 'scripts/gegenpruefung'), join(repo, 'scripts/gegenpruefung'), { recursive: true });
  cpSync(join(WURZEL, 'scripts/gegenpruefung-ok.ts'), join(repo, 'scripts/gegenpruefung-ok.ts'));
  mkdirSync(join(repo, 'bibliothek/register'), { recursive: true });
  mkdirSync(join(repo, 'src/lib/tarif'), { recursive: true });
  writeFileSync(join(repo, 'package.json'), '{"type":"module"}\n');
  writeFileSync(join(repo, REGISTER), '| Datum |\n');
  writeFileSync(join(repo, 'src/lib/tarif/x.ts'), 'export const x = 1;\n');
  const git = (...a: string[]) => execFileSync('git', ['-C', repo, '-c', 'core.hooksPath=/dev/null',
    '-c', 'user.email=t@t.ch', '-c', 'user.name=T', '-c', 'commit.gpgsign=false', ...a], { stdio: 'ignore' });
  git('init', '-q');
  git('add', '-A');
  git('commit', '-q', '-m', 'init');
  writeFileSync(join(repo, 'src/lib/tarif/x.ts'), 'export const x = 2;\n');
});
afterAll(() => rmSync(repo, { recursive: true, force: true }));

describe('gegenpruefung:ok — Trailer-Zeile aus dem Werkzeug', () => {
  it.each([
    ['Befund mit 14 Zeichen (#1459)', ['--modell=Sonnet', '--linsen=Blindwerte/Sweep', '--befunde=A1, A2 behoben']],
    ['eine Angabe fehlt', ['--modell=Sonnet', '--linsen=Sweep']],
    ['Zeile zu lang', ['--modell=Sonnet', '--linsen=Sweep', `--befunde=${'x'.repeat(40)}`]],
  ])('%s ⇒ Exit 1, weder Pending noch Register geschrieben', (_n, args) => {
    const r = ok(...args);
    expect(r.out).toContain('Trailer untauglich, nichts geschrieben');
    expect(r.status).toBe(1);
    expect(existsSync(join(repo, PENDING))).toBe(false);
    expect(register()).toBe('| Datum |\n');
  });

  it('taugliche Angaben (auch mit Leerzeichen-Form) ⇒ Zeile ausgegeben, Register gewachsen', () => {
    const r = ok('--modell', 'Sonnet', '--linsen=Sweep', '--befunde=A1 und A2 behoben');
    expect(r.status, r.out).toBe(0);
    expect(r.out.split('\n')).toContain('Gegenpruefung: bestanden (Sonnet, Sweep) — A1 und A2 behoben');
    expect(register().split('\n')).toHaveLength(3);
  });

  it('Aufruf ohne die neuen Angaben bleibt gültig und nennt keine Zeile', () => {
    const r = ok('--verdikt=bestanden', '--notiz=alt');
    expect(r.status, r.out).toBe(0);
    expect(r.out).not.toContain('Gegenpruefung: ');
  });
});

describe('baueVerdiktZeile — Länge', () => {
  it(`${TRAILER_MAX} Zeichen gehen, ${TRAILER_MAX + 1} nicht`, () => {
    const kopf = 'Gegenpruefung: bestanden (Sonnet, Sweep) — '.length;
    const zeile = baueVerdiktZeile('bestanden', 'Sonnet', 'Sweep', 'x'.repeat(TRAILER_MAX - kopf));
    expect(zeile).toHaveLength(TRAILER_MAX);
    expect(() => baueVerdiktZeile('bestanden', 'Sonnet', 'Sweep', 'x'.repeat(TRAILER_MAX - kopf + 1))).toThrow('höchstens');
  });

  // Warum die Länge geprüft wird: ein Umbruch vor einem Wort mit Doppelpunkt ist nicht heilbar.
  it('umgebrochener Trailer «— / keine: …» verliert den Befund', () => {
    const squash = 'fix: x\n\nRoadmap: X\nGegenpruefung: bestanden (Sonnet, Blindwerte/Neutralitaet) —\nkeine: 13 Stichproben\n';
    expect(leseGegenpruefungAusSquash(squash)).toEqual(['bestanden (Sonnet, Blindwerte/Neutralitaet) —']);
  });
});
