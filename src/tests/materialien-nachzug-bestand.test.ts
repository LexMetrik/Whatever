// Materialien-Nachzug auf dem ECHTEN Bestand mit einem anderen Datum als dem committeten Stempel
// (Gegenprüfung #1486, F1): der Churn-Reset nahm eine der drei Register-Projektionen einzeln zurück,
// check:materialien war nach jedem echten Nachzug rot. Hier laufen die echten npm-Skripte in einer Kopie
// (materialien:snapshot --aus-ergebnis, materialien, materialien:kaskade, check:materialien), ohne Netz.
// Ersetzt ist nur datenhaltung:manifest: es rechnet rund 30 s über alle Korpora, die Kopie trägt sie nicht.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NormRefKante, SoftLawDok } from '../../scripts/materialien/adapter-typen';
import { ladeZustand, type DokZeile } from '../../scripts/materialien/soft-law-zustand';

const ROOT = resolve(__dirname, '../..');
const DATUM = '2031-03-03'; // liegt nie auf dem Stempel des Bestands
const REGISTER = ['register-i18n.json', 'register-provenienz.json', 'register.json'].map((n) => `public/materialien/${n}`);
const ZUSTAND = 'bibliothek/register/soft-law-zustand.jsonl';
let dir = '';

function lauf(cmd: string, args: string[]): string {
  const r = spawnSync(cmd, args, { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, NODE_NO_WARNINGS: '1' } });
  expect(r.status, `${cmd} ${args.join(' ')}\n${r.stdout}\n${r.stderr}`).toBe(0);
  return r.stdout;
}
const npm = (skript: string, ...args: string[]): string => lauf('npm', ['run', skript, '--', ...args]);
const geaendert = (): string[] => lauf('git', ['status', '--porcelain=v1', '-uall']).split('\n').filter(Boolean).map((z) => z.slice(3)).sort();
const stempel = (): string[] => REGISTER.map((p) => (JSON.parse(readFileSync(join(dir, p), 'utf8')) as { erzeugt: string }).erzeugt);

/** Verzeichnis nachbilden: `kopie` echt (wird beschrieben), der Rest als Verweis (wird nur gelesen). */
function nachbilden(ordner: string, kopie: string): void {
  mkdirSync(join(dir, ordner));
  for (const n of readdirSync(join(ROOT, ordner))) {
    if (n === kopie) cpSync(join(ROOT, ordner, n), join(dir, ordner, n), { recursive: true });
    else symlinkSync(join(ROOT, ordner, n), join(dir, ordner, n));
  }
}

/** Ein Nachzug wie im Bot; `dok`/`kanten` = was der Abruf geliefert hätte. */
function nachzug(quelle: string, bestand: DokZeile[], dok: SoftLawDok[], kanten: NormRefKante[]): void {
  const geladen = new Set(dok.map((d) => d.id));
  const ergebnis = { dokumente: dok, kanten, indexSha: 'x'.repeat(16), abgerufen: DATUM, nichtGeladen: bestand.map((z) => z.id).filter((id) => !geladen.has(id)) };
  mkdirSync(join(dir, 'daten'), { recursive: true });
  writeFileSync(join(dir, `daten/soft-law-ergebnis-${quelle}.json`), JSON.stringify({ ergebnis, substrate: [] }));
  npm('materialien:snapshot', `--datum=${DATUM}`, `--quelle=${quelle}`, '--aus-ergebnis');
  npm('materialien', `--datum=${DATUM}`);
  npm('materialien:kaskade', `--datum=${DATUM}`, '--ohne-revisionen');
}
const alsDok = (z: DokZeile, p: Partial<SoftLawDok>): SoftLawDok => ({ ...(z as unknown as SoftLawDok), abgerufen: DATUM, ...p });

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'mat-bestand-'));
  const wurzel = readdirSync(ROOT).filter((n) => /^tsconfig.*\.json$/.test(n));
  for (const n of ['src', 'scripts', 'vite.config.ts', '.gitignore', ...wurzel]) cpSync(join(ROOT, n), join(dir, n), { recursive: true });
  symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
  nachbilden('public', 'materialien');
  nachbilden('bibliothek', 'register');
  const paket = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
  paket.scripts['datenhaltung:manifest'] = 'true';
  writeFileSync(join(dir, 'package.json'), JSON.stringify(paket));
  lauf('git', ['init', '-q']);
  lauf('git', ['add', '-A']);
  lauf('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'bestand', '--no-verify']);
}, 120_000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('Nachzug-Kaskade auf dem echten Bestand, Abrufdatum ≠ Stempel', () => {
  const gelistet = (praefix: RegExp): DokZeile[] =>
    [...ladeZustand(join(ROOT, ZUSTAND)).letzterZustand.values()].filter((z) => z.status === 'gelistet' && praefix.test(z.id));
  const mwst = gelistet(/^ESTV-MWST-/), ks = gelistet(/^ESTV-(KS|MITTEILUNG|MB)-/);
  const zurueck = (): void => { lauf('git', ['checkout', '-q', '--', '.']); expect(geaendert()).toEqual([]); };

  it('Nullprobe: der Bestand ist grün und trägt nicht das Testdatum', () => {
    npm('check:materialien');
    expect(new Set(stempel()).size).toBe(1);
    expect(stempel()).not.toContain(DATUM);
  }, 60_000);

  it('(c) nichts geändert: ausser der lauf-Zeile bleibt alles byte-gleich', () => {
    nachzug('estv-mwst', mwst, [], []);
    npm('check:materialien');
    expect(geaendert()).toEqual([ZUSTAND]);
    zurueck();
  }, 180_000);

  it('(a) neues Dokument: alle drei Register-Projektionen tragen das neue Datum, das Tor ist grün', () => {
    const vorlage = mwst.find((z) => z.id === 'ESTV-MWST-INFO-04')!;
    const neu = alsDok(vorlage, { id: 'ESTV-MWST-INFO-98', nummer: 'Nr. 98', titel: 'MWST-Info 98 Testfall', sha: 'a'.repeat(64) });
    nachzug('estv-mwst', mwst, [neu], [{
      quelldok_id: neu.id, erlass_key: 'MWSTG', artikel: '10', zitat_key: 'mwstg art. 10', roh_zitat: 'x', konfidenz: 'regex-hoch',
      quelle: 'amtlich', fundstelle: 'Ziff. 1', fundstelle_url: '&componentId=1', stand: neu.stand, abgerufen: DATUM,
    }]);
    npm('check:materialien');
    expect(stempel()).toEqual([DATUM, DATUM, DATUM]);
    const g = geaendert();
    expect(g).toEqual(expect.arrayContaining([ZUSTAND, ...REGISTER, 'src/data/startseiteZaehler.generated.ts']));
    // Übrige Kanten-Shards mit reinem Datums-Churn gehen weiterhin zurück.
    expect(g.filter((p) => p.includes('/kanten/') && !/\/MWSTG[./]/.test(p))).toEqual([]);
    zurueck();
  }, 180_000);

  it('(b) nur neue sha: dieselben drei Dateien gemeinsam, kein Kanten-Shard, das Tor ist grün', () => {
    const ziel = ks.at(-1)!;
    // Leerer Lauf füllt die DB aus dem Bestand; daraus die unveränderten Kanten des Dokuments.
    nachzug('estv-ks', ks, [], []);
    const db = new DatabaseSync(join(dir, 'daten/soft-law.db'));
    const kanten = db.prepare('SELECT quelldok_id, erlass_key, artikel, zitat_key, roh_zitat, konfidenz, quelle, fundstelle, fundstelle_url, stand, abgerufen FROM norm_referenzen WHERE quelldok_id = ?').all(ziel.id) as unknown as NormRefKante[];
    db.close();
    zurueck();
    nachzug('estv-ks', ks, [alsDok(ziel, { sha: 'c'.repeat(64) })], kanten);
    npm('check:materialien');
    expect(stempel()).toEqual([DATUM, DATUM, DATUM]);
    const g = geaendert();
    expect(g).toEqual(expect.arrayContaining([ZUSTAND, ...REGISTER]));
    expect(g.filter((p) => p.includes('/kanten/'))).toEqual([]);
    zurueck();
  }, 180_000);
});
