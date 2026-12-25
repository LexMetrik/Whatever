// Materialien-Nachzug auf dem ECHTEN Bestand mit einem anderen Datum als dem committeten Stempel
// (Gegenprüfung #1486, F1): der Churn-Reset nahm eine der drei Register-Projektionen einzeln zurück,
// check:materialien war nach jedem echten Nachzug rot. Hier laufen die echten npm-Skripte in einer Kopie
// (materialien:snapshot --aus-ergebnis, materialien, materialien:kaskade, check:materialien), ohne Netz.
// Die Fälle KS 6a/5a (F2) fahren zusätzlich das echte nachzug-run.ts und die echte Stufe `tore`.
// Ersetzt sind nur datenhaltung:manifest und check:datenhaltung (rund 30 s je Lauf über alle Korpora, die
// Kopie trägt sie nicht) sowie in den F2-Fällen die Antwort der Netz-Prüfung und der Abruf (--aus-ergebnis).
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NormRefKante, SoftLawDok } from '../../scripts/materialien/adapter-typen';
import { baueDokUndKanten, bekannteDateinamen, ESTV_KS_SEITEN, vergibIds } from '../../scripts/materialien/adapter-estv-ks';
import { ladeZustand, type DokZeile } from '../../scripts/materialien/soft-law-zustand';

const ROOT = resolve(__dirname, '../..');
const DATUM = '2031-03-03'; // liegt nie auf dem Stempel des Bestands
const REGISTER = ['register-i18n.json', 'register-provenienz.json', 'register.json'].map((n) => `public/materialien/${n}`);
const ZUSTAND = 'bibliothek/register/soft-law-zustand.jsonl';
let dir = '';

function lauf(cmd: string, args: string[], env: Record<string, string> = {}): string {
  const r = spawnSync(cmd, args, { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, NODE_NO_WARNINGS: '1', ...env } });
  expect(r.status, `${cmd} ${args.join(' ')}\n${r.stdout}\n${r.stderr}`).toBe(0);
  return r.stdout + r.stderr;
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

/** Legt ab, was der Abruf geliefert hätte; ein Dokument, das in `bestand` fehlt, gilt als entfallen. */
function abrufErgebnis(quelle: string, bestand: DokZeile[], dok: SoftLawDok[], kanten: NormRefKante[]): void {
  const geladen = new Set(dok.map((d) => d.id));
  const ergebnis = { dokumente: dok, kanten, indexSha: 'x'.repeat(16), abgerufen: DATUM, nichtGeladen: bestand.map((z) => z.id).filter((id) => !geladen.has(id)) };
  mkdirSync(join(dir, 'daten'), { recursive: true });
  writeFileSync(join(dir, `daten/soft-law-ergebnis-${quelle}.json`), JSON.stringify({ ergebnis, substrate: [] }));
}
/** Ein Nachzug wie im Bot; `dok`/`kanten` = was der Abruf geliefert hätte. */
function nachzug(quelle: string, bestand: DokZeile[], dok: SoftLawDok[], kanten: NormRefKante[]): void {
  abrufErgebnis(quelle, bestand, dok, kanten);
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
  symlinkSync(join(ROOT, '.github'), join(dir, '.github'));
  writeFileSync(join(dir, 'netz.txt'), '');
  const paket = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
  paket.scripts['datenhaltung:manifest'] = paket.scripts['check:datenhaltung'] = 'true';
  paket.scripts['check:materialien-netz'] = 'cat netz.txt >&2; exit 1';
  writeFileSync(join(dir, 'package.json'), JSON.stringify(paket));
  lauf('git', ['init', '-q']);
  lauf('git', ['add', '-A']);
  lauf('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'bestand', '--no-verify']);
  lauf('git', ['update-ref', 'refs/remotes/origin/main', 'HEAD']); // Vorstand für check:entstehung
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
    const vorlage = mwst[0];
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

  // F2 (Gegenprüfung #1486): Neuauflage oder Entfallen einer Fassung eines von Hand gepflegten KS färbte
  // materialien-register.test.ts rot, damit den Bot-Lauf (alle Quellen verworfen) und die CI des Bot-PR.
  // Jahr 2031 statt des nächsten: eine echte Neuauflage soll diese Fälle nicht treffen.
  const botLauf = (befund: string): { status: string; tore: string; prText: string } => {
    writeFileSync(join(dir, 'netz.txt'), `ROT   materialien-netz: ${befund}\ncheck:materialien-netz — 1 Drift-Befund(e). Snapshot neu ziehen (nie Auto-Fix).\n`);
    const paket = readFileSync(join(dir, 'package.json'), 'utf8');
    writeFileSync(join(dir, 'package.json'), paket.replace('soft-law-snapshot.ts --"', 'soft-law-snapshot.ts -- --aus-ergebnis"'));
    lauf('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', 'commit', '-qam', 'netz', '--no-verify']);
    const tmp = mkdtempSync(join(tmpdir(), 'mat-bot-')), out = join(tmp, 'out');
    writeFileSync(out, '');
    const env = { GITHUB_OUTPUT: out, NACHZUG_TMP: tmp, GITHUB_REPOSITORY: 'o/r', GITHUB_STEP_SUMMARY: '' };
    lauf('npm', ['run', 'materialien:nachzug', '--', `--datum=${DATUM}`], env);
    const tore = lauf('bash', ['scripts/materialien/nachzug-stufen.sh', 'tore'], env);
    const ausgaben = readFileSync(out, 'utf8');
    const wert = (k: string): string => [...ausgaben.matchAll(new RegExp(`^${k}=(.*)$`, 'gm'))].at(-1)![1];
    expect(wert('rc'), tore).toBe('0');
    expect(wert('rot')).toBe('');
    const prText = readFileSync(join(tmp, 'pr-body.md'), 'utf8');
    rmSync(tmp, { recursive: true, force: true });
    return { status: wert('status'), tore, prText };
  };

  it('F2: neue Fassung des von Hand gepflegten KS 6a: alle Tore grün, der fehlende Verweis steht im PR-Text', () => {
    const datei = '1-006A-D-2031-de.pdf';
    const roh = { href: `https://www.estv.admin.ch/dam/de/sd-web/TEST/${datei}`, titel: 'Kreisschreiben Nr. 6a: Testfall', beschreibung: '', datumLabel: '1. März 2031', dateiname: datei };
    const seiten = [ESTV_KS_SEITEN.find((s) => s.tag === 'dbst')!];
    const vergabe = vergibIds([{ roh, seiten }], bekannteDateinamen(new Map(ks.map((z) => [z.id, z])))).get(roh.href)!;
    expect(vergabe.id).toBe('ESTV-KS-DBG-6A-V2031');
    const { dok, kanten } = baueDokUndKanten(roh, seiten, DATUM, vergabe);
    abrufErgebnis('estv-ks', ks, [dok], kanten);
    const b = botLauf(`ESTV-KS: neues Dokument '${dok.id}' live, fehlt im Manifest — Snapshot neu ziehen.`);
    expect(b.status).toBe('anfuegung');
    const hinweis = `jüngere Fassung ${dok.id} (Stand 2031-03-01, ${roh.href}) im Bestand`;
    expect(b.prText).toContain('- ESTV-KS-DBG-6A (Stand ');
    expect(b.prText).toContain(hinweis);
    expect(b.tore).toContain('WARN  materialien: ESTV-KS-DBG-6A (Stand ');
    // Der von Hand gepflegte Eintrag bleibt neben der neuen Fassung stehen.
    const keys = (JSON.parse(readFileSync(join(dir, 'public/materialien/register.json'), 'utf8')) as { materialien: { key: string }[] }).materialien.map((m) => m.key);
    expect(keys).toEqual(expect.arrayContaining(['ESTV-KS-DBG-6A', dok.id]));
    zurueck();
  }, 300_000);

  // Alle Fassungen, nicht nur V2026: der Fall muss auch auf einem Bot-PR mit weiterer Neuauflage grün sein.
  // Hat ein Bot-PR sie selbst schon entlistet, gibt es nichts mehr zu entlisten.
  const fassungen5a = ks.filter((z) => z.id.startsWith('ESTV-KS-DBG-5A-V'));
  it.runIf(fassungen5a.length > 0)('F2: die jüngere Fassung von KS 5a entfällt: Tore grün, der überholte Verweis steht im PR-Text', () => {
    abrufErgebnis('estv-ks', ks.filter((z) => !fassungen5a.includes(z)), [], []);
    const b = botLauf(`ESTV-KS: Dokument '${fassungen5a[0].id}' im Manifest, aber live nicht mehr gelistet — Snapshot neu ziehen.`);
    expect(b.status).toBe('pruefen');
    expect(b.prText).toMatch(/^- ESTV-KS-DBG-5A \(Stand 2022-02-01\): .*nicht mehr gelistet/m);
    zurueck();
  }, 300_000);
});
