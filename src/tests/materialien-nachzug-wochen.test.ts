// Materialien-Nachzug über mehrere Montage (MONITOR 25.12.2026, Gegenprüfung #1486 F1/F2): echter
// ESTV-MWST-Abruf gegen den Ersatz-Server, echter nachzug(), echte Zettel-Regeln. Bewiesen wird:
//   E1 kein Vollabruf ohne NEUE Drift · E2 keine gestörte Publikation hält die übrigen auf ·
//   E3 Störung = grün mit EINEM Zettel, Defekt = rot, nie still pausiert ·
//   M2 Rückstellung nur nach verlorenem MWST-Abruf, ein kurzer Versuch je Woche, endet von selbst
//   (die Regel fährt der echte Bash-Rumpf `zettel-rot` gegen ein Ersatz-gh).
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { crawleEstvMwst, inventarEstvMwst } from '../../scripts/materialien/adapter-estv-mwst';
import { echtesErgebnis, nachzug, netzZettelAktion, RUECKSTELL_LABEL, rotGrund, vorpruefung, type Werkzeuge } from '../../scripts/materialien/nachzug';
import { offenerRest, serialisiereLauf } from '../../scripts/materialien/soft-law-zustand';
import { idVonPid, mwstAntwort, type MwstZustand } from './materialien-ersatzserver';

// netz-retry wartet zwischen den Versuchen echt (3,5 s je toter Seite) — hier ohne Wartezeit.
beforeAll(() => {
  const echt = globalThis.setTimeout;
  vi.stubGlobal('setTimeout', (f: () => void) => echt(f, 0));
});
afterAll(() => vi.unstubAllGlobals());

const X = 'ESTV-MWST-INFO-02';
const ALLE = [
  ...Array.from({ length: 22 }, (_, i) => `ESTV-MWST-INFO-${String(i + 1).padStart(2, '0')}`).filter((id) => id !== 'ESTV-MWST-INFO-09'),
  ...Array.from({ length: 27 }, (_, i) => `ESTV-MWST-BRANCHEN-INFO-${String(i + 1).padStart(2, '0')}`),
];

interface Woche extends Omit<MwstZustand, 'stand'> {
  /** Publikationen, die die ESTV in dieser Woche ändert. */
  neu?: string[];
  /** Zeitbudget: nach so vielen Abrufen ist Schluss. */
  budget?: number;
  /** Server fällt mitten im Nachladen nach so vielen Abrufen aus. */
  ausfallNach?: number;
  toreRot?: boolean;
  ausloeser?: 'schedule' | 'workflow_dispatch';
  /** Der Bot-PR dieser Woche wird nicht gelandet. */
  prBleibtOffen?: boolean;
  /** Der liegengebliebene Bot-PR landet vor diesem Lauf. */
  prLandet?: boolean;
  /** Lauf scheitert vor jedem Abruf (gh, npm ci). */
  ghFehler?: boolean;
  /** Das Anlegen des PR scheitert: der Abruf geht verloren. */
  prFehler?: boolean;
  /** Programmfehler an diesen Publikationen. */
  defekt?: ReadonlySet<string>;
  /** Snapshot bricht nach dem Abruf ab (Werkzeugdefekt), alles Geladene geht verloren. */
  absturz?: boolean;
}

/** Rumpf `zettel-rot` gegen Ersatz-gh: was tut er mit dem Rückstell-Label? */
function rueckstellungNach(zettelOffen: boolean, gestellt: boolean, env: Record<string, string>): boolean {
  const dir = mkdtempSync(join(tmpdir(), 'mat-wo-'));
  writeFileSync(join(dir, 'gh'), `#!/usr/bin/env bash\necho "$*" >> "${dir}/log"\nif [ "$1" = api ]; then echo "${zettelOffen ? 7 : ''}"; fi\nif [ "$1 $2" = "issue create" ]; then echo 7; fi\n`);
  chmodSync(join(dir, 'gh'), 0o755);
  const r = spawnSync('bash', [resolve(__dirname, '../../scripts/materialien/nachzug-stufen.sh'), 'zettel-rot'], {
    encoding: 'utf8', env: { PATH: `${dir}:${process.env.PATH}`, GITHUB_REPOSITORY: 'o/r', RUN_URL: 'x', LAUF: 'success', ROT: '', TORE: '', PR: '', MWST: '', RUECKSTELLUNG: gestellt ? '7' : '', ...env },
  });
  expect(r.status, r.stdout + r.stderr).toBe(0);
  const log = readFileSync(join(dir, 'log'), 'utf8');
  if (log.includes(`issue edit 7 --add-label ${RUECKSTELL_LABEL}`)) return true;
  return log.includes(`issue edit 7 --remove-label ${RUECKSTELL_LABEL}`) ? false : gestellt;
}
interface Bericht {
  /** Versuchte Publikationen und Abrufe beim Nachladen (ohne Netz-Prüfung). */
  versucht: number; abrufe: number;
  geladen: number; offen: number;
  pr: boolean; rot: boolean; zettel: string;
  /** ESTV-MWST nach dem Lauf zurückgestellt. */
  rueck: boolean;
}
class Brauche extends Error {
  readonly args: string[];
  constructor(args: string[]) { super('Snapshot'); this.args = args; }
}

async function fahre(wochen: Woche[]): Promise<Bericht[]> {
  let head = '';
  let prOffen = '', netzZettel = false, rotZettel = false, rueck = false;
  const live = new Map<string, string>();
  const committet = new Map<string, string>(); // Stand je Dokument laut Manifest
  const out: Bericht[] = [];
  for (const [i, wo] of wochen.entries()) {
    for (const id of wo.neu ?? []) live.set(id, `${String(i + 1).padStart(2, '0')}.03.2026`);
    const ausloeser = wo.ausloeser ?? 'schedule';
    const datum = new Date(Date.UTC(2027, 0, 4 + 7 * i)).toISOString().slice(0, 10);
    const leer = { versucht: 0, abrufe: 0, geladen: 0, offen: 0, pr: false };
    if (wo.prLandet) prOffen = '';
    if (wo.ghFehler) {
      rueck = rueckstellungNach(rotZettel, rueck, { LAUF: 'failure' });
      rotZettel = true;
      out.push({ ...leer, rot: true, zettel: '', rueck });
      continue;
    }
    const ruht = vorpruefung([prOffen], datum);
    if (ruht !== null) {
      if (!rotZettel) netzZettel = true; // nachzug-run.ts: anlegen oder kommentieren
      out.push({ ...leer, rot: rotZettel, zettel: rotZettel ? '' : ruht, rueck });
      continue;
    }
    // Netz-Prüfung in den Formen von check-materialien-netz.ts.
    const befunde: string[] = [];
    const kaputt = (id: string): boolean => [wo.tot, wo.umgebaut].some((s) => s?.has(id));
    try {
      const inv = await inventarEstvMwst({
        abgerufen: '2026-12-25', delayMs: 0, warte: async () => {}, fetchImpl: (async (u: unknown) => mwstAntwort(String(u), wo)) as typeof fetch,
      }, (id, g) => befunde.push(`ESTV-MWST: Publikation '${id}' nicht lesbar — ${g}`));
      for (const id of inv.keys()) {
        if (kaputt(id)) befunde.push(`ESTV-MWST: Stand-Probe ${id} tot (HTTP 503) — Snapshot neu ziehen.`);
        // Drift über das Inhaltsverzeichnis: sichtbar, auch wenn die Ziffern tot sind.
        if (live.get(id) !== committet.get(id)) befunde.push(`ESTV-MWST: drift_token '${id}' abweichend (Manifest a ≠ live b) — Snapshot neu ziehen.`);
      }
    } catch (e) {
      befunde.splice(0, befunde.length, `ESTV-MWST: Live-Inventar ROT — ${(e as Error).message}`);
    }
    const netz = befunde.length
      ? { status: 1, ausgabe: [...befunde.map((b) => `ROT   materialien-netz: ${b}`), `check:materialien-netz — ${befunde.length} Drift-Befund(e).`].join('\n') }
      : { status: 0, ausgabe: '' };

    let abrufe = 0;
    const versucht = new Set<string>();
    let geladen: string[] = [];
    let snapshot: { stderr: string; zeilen: string } | null = null;
    const snapshotFahren = async (args: string[]): Promise<{ stderr: string; zeilen: string }> => {
      const stderr: string[] = [];
      // Zeitbudget der CLI: hier 2 Abrufe je Minute (Vollabruf 194 Abrufe, echt rund 180 min).
      const minuten = Number(args.find((a) => a.startsWith('--budget-minuten='))!.split('=')[1]);
      const e = await crawleEstvMwst({
        abgerufen: datum, delayMs: 0, warte: async () => {},
        fetchImpl: (async (u: unknown) => {
          abrufe++;
          const k = /public\/(MI|MBI)\/\d+$/.exec(String(u));
          if (k) versucht.add(k[0]);
          const pid = /publicationId=(\d+)&componentId/.exec(String(u))?.[1];
          if (pid && wo.defekt?.has(idVonPid(pid))) return { ok: true, headers: null };
          return mwstAntwort(String(u), { ...wo, stand: live, weg: wo.weg || abrufe > (wo.ausfallNach ?? Infinity) });
        }) as typeof fetch,
      }, {
        zuerst: args.find((a) => a.startsWith('--zuerst='))?.slice(9).split(','),
        rest: offenerRest(head.split('\n').filter(Boolean).map((z) => JSON.parse(z) as { quelle?: string; offen?: string[] }), 'estv-mwst'),
        zeitUm: () => abrufe >= (wo.budget ?? minuten * 2),
        gestoert: (id, g) => stderr.push(`soft-law-snapshot NETZ: ${id}: ${g}`),
        defekt: (id, g) => stderr.push(`soft-law-snapshot DEFEKT: ${id}: ${g}`),
      });
      geladen = e.dokumente.map((d) => d.id);
      if (geladen.length === 0) stderr.push('soft-law-snapshot LEER: keine Publikation geladen');
      const doks = geladen.filter((id) => live.get(id) !== committet.get(id)).map((id) => JSON.stringify({ typ: 'dok', id, status: 'gelistet' }));
      const lauf = serialisiereLauf({ typ: 'lauf', quelle: 'estv-mwst', abgerufen: '2026-12-25', indexSha: e.indexSha, offen: e.offen });
      return { stderr: stderr.join('\n') + '\n', zeilen: [lauf, ...doks].join('\n') + '\n' };
    };
    const werkzeuge = (): Werkzeuge => {
      let schmutzig = false;
      return {
        npm(skript, args) {
          if (skript === 'check:materialien-netz') return netz;
          if (skript === 'materialien:snapshot' && snapshot === null) throw new Brauche(args);
          schmutzig = true;
          if (skript !== 'materialien:snapshot') return { status: 0, ausgabe: '' };
          return wo.absturz ? { status: 1, ausgabe: 'soft-law-snapshot ROT: UNIQUE constraint failed\n' } : { status: 0, ausgabe: snapshot!.stderr };
        },
        gitStatus: () => (schmutzig ? ' M bibliothek/register/soft-law-zustand.jsonl\n' : ''),
        zustandHead: () => head, zustandArbeitsbaum: () => head + (snapshot?.zeilen ?? ''),
        minutenSeitStart: () => 12, verwerfe: () => { schmutzig = false; }, log() {}, warnung() {},
      };
    };
    // nachzug() ist synchron, der Abruf nicht: beim ersten Snapshot-Aufruf abrufen, dann neu fahren.
    const lauf = () => nachzug('2026-12-25', null, werkzeuge(), ausloeser === 'schedule' && rueck);
    let e;
    try { e = lauf(); } catch (x) {
      if (!(x instanceof Brauche)) throw x;
      snapshot = await snapshotFahren(x.args);
      if (wo.absturz) {
        expect(lauf).toThrow(/snapshot --quelle=estv-mwst rot/);
        rueck = rueckstellungNach(rotZettel, rueck, { LAUF: 'failure', MWST: 'begonnen' });
        rotZettel = true;
        out.push({ ...leer, versucht: versucht.size, abrufe, rot: true, zettel: '', rueck });
        continue;
      }
      e = lauf();
    }
    const zettel = netzZettelAktion(e, netzZettel);
    if (zettel === 'anlegen') netzZettel = true;
    if (zettel === 'schliessen') netzZettel = false;
    const toreRot = e.status !== 'keine' && !!wo.toreRot;
    const rot = rotGrund(e) !== '' || toreRot || !!wo.prFehler;
    const pr = e.status !== 'keine' && !toreRot && !wo.prFehler;
    if (rot) {
      rueck = rueckstellungNach(rotZettel, rueck, {
        ROT: rotGrund(e), TORE: e.status === 'keine' ? '' : toreRot ? '1' : '0', PR: e.status === 'keine' ? 'skipped' : pr ? 'success' : 'failure',
        MWST: e.widerspruch.includes('estv-mwst') ? 'widerspruch' : e.quellen.includes('estv-mwst') && !(rueck && e.mwstLeer) ? 'geladen' : '',
      });
      rotZettel = true;
    } else if (echtesErgebnis(e, rueck)) rotZettel = rueck = false;
    if (pr) {
      if (wo.prBleibtOffen) prOffen = `chore/materialien-nachzug-${datum} ${datum}`;
      head += snapshot!.zeilen;
      for (const id of geladen) if (live.has(id)) committet.set(id, live.get(id)!);
    }
    out.push({ versucht: versucht.size, abrufe, geladen: geladen.length, offen: e.offen.length, pr, rot, zettel, rueck });
  }
  return out;
}
const spalte = <K extends keyof Bericht>(b: Bericht[], k: K): Bericht[K][] => b.map((x) => x[k]);
const wochen = (n: number, w: Woche, erste: Woche = {}): Woche[] => Array.from({ length: n }, (_, i) => (i === 0 ? { ...w, ...erste } : w));

describe('Nachzug über sechs und mehr Wochen', () => {
  it('gesund: ein Vollabruf bei Drift, ein PR, danach Ruhe', async () => {
    const b = await fahre(wochen(6, {}, { neu: [X] }));
    expect(spalte(b, 'geladen')).toEqual([48, 0, 0, 0, 0, 0]);
    expect(spalte(b, 'abrufe')).toEqual([194, 0, 0, 0, 0, 0]);
    expect(spalte(b, 'pr')).toEqual([true, false, false, false, false, false]);
    expect(b.some((x) => x.rot || x.zettel)).toBe(false);
  });

  it('F1: die driftende Publikation bleibt gestört ⇒ nur sie wird je Woche einmal versucht, nie wieder ein Vollabruf', async () => {
    for (const art of ['tot', 'tocTot', 'umgebaut'] as const) {
      // Ein unlesbares Inhaltsverzeichnis verdeckt die eigene Drift, darum dort eine andere als Auslöser.
      const b = await fahre([...wochen(6, { [art]: new Set([X]) }, { neu: [art === 'tocTot' ? 'ESTV-MWST-INFO-20' : X] }), {}, {}]);
      expect(spalte(b, 'versucht'), art).toEqual([48, 1, 1, 1, 1, 1, 1, 0]);
      expect(spalte(b, 'offen'), art).toEqual([1, 1, 1, 1, 1, 1, 0, 0]);
      expect(spalte(b, 'pr'), art).toEqual([true, false, false, false, false, false, true, false]);
      expect(spalte(b, 'zettel'), art).toEqual(['anlegen', ...Array<string>(5).fill('kommentieren'), 'schliessen', '']);
      expect(b.some((x) => x.rot), art).toBe(false);
      expect(Math.max(...spalte(b, 'abrufe').slice(1)), art).toBeLessThanOrEqual(12);
    }
  });

  it('F2: drei gestörte früh im Menü ⇒ die übrigen 45 werden im selben Lauf fertig', async () => {
    const b = await fahre(wochen(6, { tot: new Set(ALLE.slice(1, 4)) }, { neu: ['ESTV-MWST-INFO-20'] }));
    expect(spalte(b, 'geladen')).toEqual([45, 0, 0, 0, 0, 0]);
    expect(spalte(b, 'versucht')).toEqual([48, 3, 3, 3, 3, 3]);
    expect(spalte(b, 'pr').filter(Boolean)).toHaveLength(1);
    expect(b.some((x) => x.rot)).toBe(false);
  });

  it('sechs verstreut gestörte ⇒ kein Abbruch, die übrigen 42 im selben Lauf', async () => {
    const b = await fahre(wochen(6, { tot: new Set([1, 3, 5, 7, 9, 11].map((i) => ALLE[i])) }, { neu: ['ESTV-MWST-INFO-20'] }));
    expect(spalte(b, 'geladen')).toEqual([42, 0, 0, 0, 0, 0]);
    expect(spalte(b, 'versucht')).toEqual([48, 6, 6, 6, 6, 6]);
    expect(spalte(b, 'pr')).toEqual([true, false, false, false, false, false]);
  });

  it('alle Seiten umgebaut ⇒ je Woche ein Versuch je Publikation (4 Abrufe), kein PR je Woche; nach der Anpassung ein Vollabruf', async () => {
    const b = await fahre([...wochen(6, { umgebaut: new Set(ALLE) }, { neu: [X] }), {}, {}]);
    expect(spalte(b, 'versucht')).toEqual([48, 48, 48, 48, 48, 48, 48, 0]);
    expect(spalte(b, 'pr')).toEqual([true, false, false, false, false, false, true, false]);
    expect(b.some((x) => x.rot)).toBe(false);
  });

  it('M1: fünf, zwölf oder ein ganzer Bereich hintereinander gestört ⇒ alle gesunden im selben Lauf, danach nur die gestörten', async () => {
    for (const [n, abrufeDanach] of [[5, 52], [12, 82], [21, 120]]) {
      const b = await fahre(wochen(6, { tot: new Set(ALLE.slice(0, n)) }, { neu: ['ESTV-MWST-BRANCHEN-INFO-05'] }));
      expect(spalte(b, 'geladen'), `${n}`).toEqual([48 - n, 0, 0, 0, 0, 0]);
      expect(spalte(b, 'versucht'), `${n}`).toEqual([48, n, n, n, n, n]);
      expect(spalte(b, 'abrufe').slice(1), `${n}`).toEqual(Array<number>(5).fill(abrufeDanach));
      expect(b.at(-1)).toMatchObject({ offen: n, pr: false, rot: false, zettel: 'kommentieren' });
    }
  });

  it('M1: neue Änderung, während ein Bereich gestört ist ⇒ sofort geladen, auch wenn sie schon im Rest stand', async () => {
    const tot = new Set(ALLE.slice(0, 21)), neu = ['ESTV-MWST-BRANCHEN-INFO-20'];
    const b = await fahre([{ tot, neu: ['ESTV-MWST-BRANCHEN-INFO-05'], budget: 2 + 10 * 4 }, { tot }, { tot, neu }, { tot }]);
    expect(spalte(b, 'offen')).toEqual([47, 21, 21, 21]);
    expect(spalte(b, 'geladen')).toEqual([1, 26, 27, 0]);
  });

  it('ganze Quelle zwei Wochen weg, dann wieder da ⇒ kein Abruf, ein Zettel, dann ein Vollabruf', async () => {
    const b = await fahre([{ weg: true, neu: [X] }, { weg: true }, {}, {}, {}, {}]);
    expect(spalte(b, 'versucht')).toEqual([0, 0, 48, 0, 0, 0]);
    expect(spalte(b, 'zettel')).toEqual(['anlegen', 'kommentieren', 'schliessen', '', '', '']);
    expect(b.some((x) => x.rot)).toBe(false);
  });

  it('Quelle fällt mitten im Abruf aus und bleibt eine Woche weg ⇒ Geladenes landet, danach nur der Rest', async () => {
    const b = await fahre([{ neu: [X], ausfallNach: 2 + 4 * 10 }, { weg: true }, {}, {}, {}, {}]);
    expect(spalte(b, 'geladen')).toEqual([10, 0, 38, 0, 0, 0]);
    expect(spalte(b, 'versucht')).toEqual([15, 0, 38, 0, 0, 0]);
    expect(spalte(b, 'offen')).toEqual([38, 38, 0, 0, 0, 0]);
    expect(spalte(b, 'zettel')).toEqual(['anlegen', 'kommentieren', 'schliessen', '', '', '']);
  });

  it('neue Drift mitten im Rest ⇒ sie zuerst, dann der Rest, dann ein neuer Vollabruf; danach Ruhe', async () => {
    const b = await fahre([{ neu: [X], budget: 2 + 4 * 20 }, { neu: ['ESTV-MWST-INFO-01'], budget: 2 + 4 * 30 }, {}, {}, {}, {}]);
    expect(spalte(b, 'geladen')).toEqual([20, 30, 18, 0, 0, 0]);
    expect(spalte(b, 'offen')).toEqual([28, 18, 0, 0, 0, 0]);
    expect(b.some((x) => x.rot || x.zettel)).toBe(false);
  });

  it('eine Publikation passt nicht ins Zeitbudget ⇒ die übrigen kommen dran, der Stillstand wird gemeldet', async () => {
    const b = await fahre([{ neu: [X], budget: 4 }, {  budget: 2 + 4 * 47 }, ...wochen(4, { budget: 4 })]);
    expect(spalte(b, 'geladen')).toEqual([0, 47, 0, 0, 0, 0]);
    expect(spalte(b, 'zettel')).toEqual(['', '', 'anlegen', 'kommentieren', 'kommentieren', 'kommentieren']);
    expect(spalte(b, 'pr')).toEqual([true, true, false, false, false, false]);
  });

  // Ein kurzer Versuch: 30 min ⇒ hier 60 von 194 Abrufen (zwei Menüs, 14 ganze Publikationen, die 15. angefangen).
  const KURZ = 60;

  it('M2: einmaliger Fehler ausserhalb des MWST-Abrufs stellt nichts zurück ⇒ nächste Woche der volle Abruf', async () => {
    const gh = await fahre([{ neu: [X], ghFehler: true }, {}, {}, {}]);
    expect(spalte(gh, 'geladen')).toEqual([0, 48, 0, 0]);
    expect(spalte(gh, 'rot')).toEqual([true, false, false, false]);
    const pr = await fahre([{ neu: [X], prFehler: true }, {}, {}, {}]);
    expect(spalte(pr, 'rueck')).toEqual([false, false, false, false]);
    expect(spalte(pr, 'abrufe')).toEqual([194, 194, 0, 0]);
    expect(spalte(pr, 'rot')).toEqual([true, false, false, false]);
  });

  it('M2: Defekt im Abruf zwei Wochen, dann behoben ⇒ ein kurzer Versuch je Woche, Ende ohne Handlauf', async () => {
    for (const art of ['absturz', 'toreRot'] as const) {
      const b = await fahre([{ neu: [X], [art]: true }, { [art]: true }, {}, {}, {}, {}]);
      expect(spalte(b, 'rot'), art).toEqual([true, true, false, false, false, false]);
      expect(spalte(b, 'rueck'), art).toEqual([true, true, false, false, false, false]);
      expect(spalte(b, 'abrufe').slice(0, 3), art).toEqual([194, KURZ, KURZ]);
      expect(spalte(b, 'offen').slice(2), art).toEqual([34, 0, 0, 0]); // Rest in der Woche darauf, dann Ruhe
      expect(b[2].geladen + b[3].geladen, art).toBe(48);
      expect(spalte(b, 'abrufe').slice(4), art).toEqual([0, 0]);
    }
  });

  it('M2: Dauerdefekt acht Wochen ⇒ jede Woche rot, genau ein kurzer Versuch', async () => {
    const b = await fahre(wochen(8, { absturz: true }, { neu: [X] }));
    expect(spalte(b, 'abrufe')).toEqual([194, ...Array<number>(7).fill(KURZ)]);
    expect(b.every((x) => x.rot)).toBe(true);
  });

  it('M2: PR-Schritt dauerhaft kaputt ⇒ ab dem zweiten Mal nur kurze Versuche, kein wöchentlicher Vollabruf', async () => {
    const b = await fahre([...wochen(5, { prFehler: true }, { neu: [X] }), {}, {}, {}]);
    expect(spalte(b, 'abrufe')).toEqual([194, 194, KURZ, KURZ, KURZ, KURZ, expect.any(Number), 0]);
    expect(spalte(b, 'rot')).toEqual([true, true, true, true, true, false, false, false]);
    expect(b[6].offen).toBe(0);
  });

  it('Programmfehler an einer Publikation ⇒ die übrigen 47 landen, je Woche ein Versuch an ihr, rot bis zur Reparatur', async () => {
    const b = await fahre([...wochen(6, { defekt: new Set([X]) }, { neu: ['ESTV-MWST-INFO-20'] }), {}, {}]);
    expect(spalte(b, 'versucht')).toEqual([48, 1, 1, 1, 1, 1, 1, 0]);
    expect(spalte(b, 'geladen')).toEqual([47, 0, 0, 0, 0, 0, 1, 0]);
    expect(spalte(b, 'rot')).toEqual([true, true, true, true, true, true, false, false]);
    expect(spalte(b, 'pr')).toEqual([true, false, false, false, false, false, true, false]);
    expect(b.some((x) => x.rueck || x.zettel)).toBe(false);
  });

  it('A1: Programmfehler in den ersten fünf eines Rests ⇒ die gesunden dahinter landen im selben Lauf, danach nur die fünf', async () => {
    const defekt = new Set(ALLE.slice(0, 5));
    // W1: jede Ziffern-Seite gestört ⇒ Rest 48 in Menü-Reihenfolge; ab W2 der Defekt an seinem Anfang.
    const b = await fahre([{ neu: [X], tot: new Set(ALLE) }, ...wochen(5, { defekt })]);
    expect(spalte(b, 'offen')).toEqual([48, 5, 5, 5, 5, 5]);
    expect(spalte(b, 'geladen')).toEqual([0, 43, 0, 0, 0, 0]);
    expect(spalte(b, 'versucht').slice(2)).toEqual([5, 5, 5, 5]);
    expect(spalte(b, 'rot')).toEqual([false, true, true, true, true, true]);
  });

  it('A1: ein ganzer Bereich defekt ⇒ die Einstiegsstelle rückt je Woche vor, bis alle gesunden da sind; je Lauf höchstens zehn Fehlversuche in Folge', async () => {
    for (const [n, abWoche] of [[12, 3], [21, 5]] as const) {
      const b = await fahre([{ neu: [X], tot: new Set(ALLE) }, ...wochen(11, { defekt: new Set(ALLE.slice(0, n)) })]);
      expect(spalte(b, 'geladen').reduce((s, x) => s + x, 0), `${n}`).toBe(48 - n);
      expect(b[abWoche].offen, `${n}`).toBeLessThan(48);
      expect(b.at(-1), `${n}`).toMatchObject({ offen: n, versucht: 10, pr: false, rot: true });
    }
  });

  it('A1: Programmfehler an jeder Publikation ⇒ je Woche zehn Versuche, nie ein Vollabruf', async () => {
    const b = await fahre(wochen(6, { defekt: new Set(ALLE) }, { neu: [X] }));
    expect(spalte(b, 'versucht')).toEqual([10, 10, 10, 10, 10, 10]);
    expect(b.every((x) => x.rot && x.geladen === 0)).toBe(true);
  });

  it('A2: kurzer Versuch lädt wegen einer Störung nichts ⇒ grün, aber Rückstellung und Rot-Zettel bleiben; danach wieder nur ein kurzer Versuch', async () => {
    const b = await fahre([{ neu: [X], absturz: true }, { tot: new Set(ALLE) }, { absturz: true }, {}, {}]);
    expect(spalte(b, 'rot')).toEqual([true, false, true, false, false]);
    expect(spalte(b, 'rueck')).toEqual([true, true, true, false, false]);
    expect(b[1]).toMatchObject({ geladen: 0, zettel: 'anlegen' });
    expect(spalte(b, 'abrufe')[2]).toBeLessThanOrEqual(KURZ); // vorher 194: ungeprüfter Vollabruf
    expect(b[3].geladen + b[4].geladen).toBe(48);
  });

  it('Bot-PR vier Wochen offen ⇒ kein Abruf, kein zweiter PR, aber jede Woche sein Alter im Störungs-Zettel; nach der Landung geht es weiter', async () => {
    const b = await fahre([{ neu: [X], prBleibtOffen: true }, ...wochen(4, { neu: ['ESTV-MWST-INFO-05'] }), { prLandet: true }, {}]);
    expect(spalte(b, 'abrufe')).toEqual([194, 0, 0, 0, 0, 194, 0]);
    expect(b.slice(1, 5).map((x) => /seit (\d+) Tagen/.exec(x.zettel)?.[1])).toEqual(['7', '14', '21', '28']);
    expect(spalte(b, 'zettel').slice(5)).toEqual(['schliessen', '']);
    expect(b.some((x) => x.rot)).toBe(false);
  });
});
