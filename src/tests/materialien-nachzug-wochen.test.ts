// Materialien-Nachzug über mehrere Montage (MONITOR 25.12.2026, Gegenprüfung #1486 F1/F2): echter
// ESTV-MWST-Abruf gegen den Ersatz-Server, echter nachzug(), echte Zettel-Regeln. Bewiesen wird:
//   E1 kein Vollabruf ohne NEUE Drift · E2 keine gestörte Publikation hält die übrigen auf ·
//   E3 Störung = grün mit EINEM Zettel, Defekt = rot, nie still pausiert.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { crawleEstvMwst, inventarEstvMwst } from '../../scripts/materialien/adapter-estv-mwst';
import { echtesErgebnis, nachzug, netzZettelAktion, rotGrund, vorpruefung, type Werkzeuge } from '../../scripts/materialien/nachzug';
import { offenerRest, serialisiereLauf } from '../../scripts/materialien/soft-law-zustand';
import { mwstAntwort, type MwstZustand } from './materialien-ersatzserver';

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
}
interface Bericht {
  /** Versuchte Publikationen und Abrufe beim Nachladen (ohne Netz-Prüfung). */
  versucht: number; abrufe: number;
  geladen: number; offen: number;
  pr: boolean; rot: boolean; zettel: string;
}
class Brauche extends Error {
  readonly args: string[];
  constructor(args: string[]) { super('Snapshot'); this.args = args; }
}

async function fahre(wochen: Woche[]): Promise<Bericht[]> {
  let head = '';
  let prOffen = false, netzZettel = false, rotZettel = false;
  const live = new Map<string, string>();
  const committet = new Map<string, string>(); // Stand je Dokument laut Manifest
  const out: Bericht[] = [];
  for (const [i, wo] of wochen.entries()) {
    for (const id of wo.neu ?? []) live.set(id, `${String(i + 1).padStart(2, '0')}.03.2026`);
    const ausloeser = wo.ausloeser ?? 'schedule';
    if (vorpruefung(prOffen ? ['chore/materialien-nachzug-x'] : []) !== null) {
      out.push({ versucht: 0, abrufe: 0, geladen: 0, offen: 0, pr: false, rot: rotZettel, zettel: '' });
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
      const e = await crawleEstvMwst({
        abgerufen: '2026-12-25', delayMs: 0, warte: async () => {},
        fetchImpl: (async (u: unknown) => {
          abrufe++;
          const k = /public\/(MI|MBI)\/\d+$/.exec(String(u));
          if (k) versucht.add(k[0]);
          return mwstAntwort(String(u), { ...wo, stand: live, weg: wo.weg || abrufe > (wo.ausfallNach ?? Infinity) });
        }) as typeof fetch,
      }, {
        zuerst: args.find((a) => a.startsWith('--zuerst='))?.slice(9).split(','),
        rest: offenerRest(head.split('\n').filter(Boolean).map((z) => JSON.parse(z) as { quelle?: string; offen?: string[] }), 'estv-mwst'),
        zeitUm: () => abrufe >= (wo.budget ?? Infinity),
        gestoert: (id, g) => stderr.push(`soft-law-snapshot NETZ: ${id}: ${g}`),
      });
      geladen = e.dokumente.map((d) => d.id);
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
          return { status: 0, ausgabe: skript === 'materialien:snapshot' ? snapshot!.stderr : '' };
        },
        gitStatus: () => (schmutzig ? ' M bibliothek/register/soft-law-zustand.jsonl\n' : ''),
        zustandHead: () => head, zustandArbeitsbaum: () => head + (snapshot?.zeilen ?? ''),
        minutenSeitStart: () => 12, verwerfe: () => { schmutzig = false; }, log() {}, warnung() {},
      };
    };
    // nachzug() ist synchron, der Abruf nicht: beim ersten Snapshot-Aufruf abrufen, dann neu fahren.
    const lauf = () => nachzug('2026-12-25', null, werkzeuge(), ausloeser === 'schedule' && rotZettel);
    let e;
    try { e = lauf(); } catch (x) {
      if (!(x instanceof Brauche)) throw x;
      snapshot = await snapshotFahren(x.args);
      e = lauf();
    }
    const zettel = netzZettelAktion(e, netzZettel);
    if (zettel === 'anlegen') netzZettel = true;
    if (zettel === 'schliessen') netzZettel = false;
    const toreRot = e.status !== 'keine' && !!wo.toreRot;
    const rot = rotGrund(e) !== '' || toreRot;
    const pr = e.status !== 'keine' && !toreRot;
    if (rot) rotZettel = true;
    else if (echtesErgebnis(e)) rotZettel = false;
    if (pr) {
      if (wo.prBleibtOffen) prOffen = true;
      head += snapshot!.zeilen;
      for (const id of geladen) if (live.has(id)) committet.set(id, live.get(id)!);
    }
    out.push({ versucht: versucht.size, abrufe, geladen: geladen.length, offen: e.offen.length, pr, rot, zettel });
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

  it('alle Seiten umgebaut ⇒ fünf Versuche je Woche, kein PR je Woche; nach der Anpassung ein Vollabruf', async () => {
    const b = await fahre([...wochen(6, { umgebaut: new Set(ALLE) }, { neu: [X] }), {}, {}]);
    expect(spalte(b, 'versucht')).toEqual([5, 5, 5, 5, 5, 5, 48, 0]);
    expect(spalte(b, 'pr')).toEqual([true, false, false, false, false, false, true, false]);
    expect(b.some((x) => x.rot)).toBe(false);
  });

  it('fünf gestörte hintereinander: Abbruch, aber hinten angestellt ⇒ der Rest wird im nächsten Lauf fertig', async () => {
    const b = await fahre(wochen(6, { tot: new Set(ALLE.slice(0, 5)) }, { neu: ['ESTV-MWST-INFO-20'] }));
    // Woche 1 beginnt mit der Drift, dann folgen fünf tote ⇒ Schluss.
    expect(spalte(b, 'geladen')).toEqual([1, 42, 0, 0, 0, 0]);
    expect(spalte(b, 'versucht')).toEqual([6, 47, 5, 5, 5, 5]);
    expect(b.at(-1)).toMatchObject({ offen: 5, pr: false, rot: false, zettel: 'kommentieren' });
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

  it('Werkzeugdefekt (Tore rot): kein Vollabruf je Woche, aber jeder Lauf rot, bis der dispatch nach der Reparatur grün ist', async () => {
    const b = await fahre([{ neu: [X], toreRot: true }, {}, {}, {}, { ausloeser: 'workflow_dispatch' }, {}, {}]);
    expect(spalte(b, 'versucht')).toEqual([48, 0, 0, 0, 48, 0, 0]);
    expect(spalte(b, 'rot')).toEqual([true, true, true, true, false, false, false]);
  });

  it('offener Bot-PR ⇒ kein Abruf und kein zweiter PR', async () => {
    const b = await fahre([{ neu: [X], prBleibtOffen: true }, ...wochen(5, { neu: ['ESTV-MWST-INFO-05'] })]);
    expect(spalte(b, 'abrufe')).toEqual([194, 0, 0, 0, 0, 0]);
    expect(spalte(b, 'pr').filter(Boolean)).toHaveLength(1);
  });
});
