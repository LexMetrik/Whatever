// Exit-Vorrang check:fedlex-versionen (Gegenprüfung Runde 2, 5.10.2026):
//  Befund 1 — ein überholter Pin (echte Drift) darf nicht hinter einem Netzfehler im
//    Kanonik-Textvergleich verschwinden: Drift (1) vor «keine Aussage» (2).
//    Rot-Beweis vor Fix: Stub-Lauf auf faa801732 (Pin ÜBERHOLT + Filestore tot) ⇒ Exit 2.
//  Befund 2 — Struktur-/Programmfehler (leere Pin-Liste, 4xx, HTML statt JSON) sind kein
//    Netzausfall ⇒ Exit 1; nur NetzFehler (fetch-Wurf, Timeout, 429/5xx) ⇒ 2.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fuehreAus, netzFetch, NetzFehler } from '../../scripts/fedlex-versionen-pruefen';

const HEUTE = '2026-10-14'; // bewusst kein Monatserster
const SH = [
  '  "or|cc/27/317_321_377|20261001|2|art_11|220"',
  '  "zgb|cc/24/233_245_233|20260701|2|art_19_c|210"',
].join('\n');

type Optionen = {
  /** Neueste geltende Konsolidierung je ELI (Default: das gepinnte Datum). */
  geltend?: Record<string, string>;
  /** ELIs, deren `geltend`-Fassung Fedlex (noch) nicht als HTML liefert (Default: HTML liegt vor). */
  ohneHtml?: string[];
  /** Nur die html-Abfrage (isExemplifiedBy) scheitert, die Konsolidierungen kommen an. */
  manifest?: 'wirft' | 503;
  /** Kanonisches html-N je ELI (Default: das gepinnte n). */
  kanonischN?: Record<string, number>;
  /** inForceStatus-Code je ELI, ohne Enddatum (Default: keiner). */
  status?: Record<string, string>;
  sparql?: 'ok' | 'wirft' | 503 | 400 | 'html';
  /** gemischt: or-Abruf wirft, zgb liefert pro Revision anderen Text (Text-Drift). */
  filestore?: 'wirft' | 404 | 'gleich' | 'gemischt';
};

const PINS: Record<string, { kons: string; n: number }> = {
  'cc/27/317_321_377': { kons: '20261001', n: 2 },
  'cc/24/233_245_233': { kons: '20260701', n: 2 },
};
const iso = (k: string): string => `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`;
const datei = (eli: string, kons: string, n: number): string =>
  `https://fedlex.data.admin.ch/filestore/fedlex.data.admin.ch/eli/${eli}/${kons}/de/html/fedlex-data-admin-ch-eli-${eli.replace(/\//g, '-')}-${kons}-de-html-${n}.html`;

function stub(o: Optionen): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (!url.includes('sparqlendpoint')) {
      if (o.filestore === 'wirft') throw new TypeError('fetch failed');
      if (o.filestore === 'gemischt') {
        if (url.includes('317_321_377')) throw new TypeError('fetch failed');
        return new Response(url.endsWith('-3.html') ? '<p>Frist 20 Tage</p>' : '<p>Frist 30 Tage</p>');
      }
      if (o.filestore === 404) return new Response('nicht gefunden', { status: 404 });
      return new Response('<p>Gleicher Text</p>', { headers: { 'content-type': 'text/html' } });
    }
    const s = o.sparql ?? 'ok';
    if (s === 'wirft') throw new TypeError('fetch failed');
    if (typeof s === 'number') return new Response('x', { status: s });
    if (s === 'html') return new Response('<html>Fehler</html>', { headers: { 'content-type': 'text/html' } });
    const q = decodeURIComponent(String(init?.body ?? '').replace(/^query=/, ''));
    if (o.manifest && q.includes('isExemplifiedBy')) {
      if (o.manifest === 'wirft') throw new TypeError('fetch failed');
      return new Response('x', { status: o.manifest });
    }
    const elis = [...q.matchAll(/<https:\/\/fedlex\.data\.admin\.ch\/eli\/([^>]+)>/g)].map((m) => m[1]);
    const bindings = elis.flatMap<object>((eli) => {
      const p = PINS[eli];
      const abstract = { value: `https://fedlex.data.admin.ch/eli/${eli}` };
      if (q.includes('isExemplifiedBy')) {
        if (!p) return [];
        const neu = o.geltend?.[eli];
        return [
          { abstract, date: { value: iso(p.kons) }, file: { value: datei(eli, p.kons, o.kanonischN?.[eli] ?? p.n) } },
          ...(neu && !o.ohneHtml?.includes(eli) ? [{ abstract, date: { value: neu }, file: { value: datei(eli, neu.replace(/-/g, ''), 1) } }] : []),
        ];
      }
      const code = o.status?.[eli];
      return {
        abstract,
        date: { value: o.geltend?.[eli] ?? (p ? iso(p.kons) : '2000-01-01') },
        ...(code ? { status: { value: `https://fedlex.data.admin.ch/vocabulary/enforcement-status/${code}` } } : {}),
      };
    });
    return new Response(JSON.stringify({ results: { bindings } }), {
      headers: { 'content-type': 'application/sparql-results+json' },
    });
  }) as typeof fetch;
}

const lauf = (o: Optionen, textvergleich = true, ohneHtmlMeldet = false): Promise<number> =>
  fuehreAus({ fetchImpl: stub(o), heute: HEUTE, shText: SH, textvergleich, ohneHtmlMeldet });

describe('check:fedlex-versionen — Exit-Vorrang Drift vor Netz (Befund 1)', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('überholt + Netzfehler im Kanonik-Textvergleich ⇒ Exit 1 (Drift hat Vorrang)', async () => {
    expect(await lauf({
      geltend: { 'cc/24/233_245_233': '2026-10-01' }, // zgb ÜBERHOLT
      kanonischN: { 'cc/27/317_321_377': 3 }, // or nicht-kanonisch ⇒ Textvergleich
      filestore: 'wirft',
    })).toBe(1);
  });

  it('nur Netzfehler im Textvergleich, keine Drift ⇒ Exit 2 (keine Aussage)', async () => {
    expect(await lauf({ kanonischN: { 'cc/27/317_321_377': 3 }, filestore: 'wirft' })).toBe(2);
  });

  it('Netzfehler bei einem Pin bricht die übrigen nicht ab: zweiter Pin mit Text-Drift ⇒ Exit 1', async () => {
    // or (zuerst geprüft) nicht erreichbar, zgb mit geändertem Wortlaut ⇒ TEXT-DRIFT zählt.
    expect(await lauf({ kanonischN: { 'cc/27/317_321_377': 3, 'cc/24/233_245_233': 3 }, filestore: 'gemischt' })).toBe(1);
  });

  it('Kanonik-Wechsel mit gleichem Text ⇒ nur HINWEIS, Exit 0', async () => {
    expect(await lauf({ kanonischN: { 'cc/27/317_321_377': 3, 'cc/24/233_245_233': 3 }, filestore: 'gleich' })).toBe(0);
  });

  it('SPARQL nicht erreichbar (Wurf oder 503) ⇒ Exit 2', async () => {
    expect(await lauf({ sparql: 'wirft' })).toBe(2);
    expect(await lauf({ sparql: 503 })).toBe(2);
  });

  it('alles aktuell ⇒ Exit 0', async () => {
    expect(await lauf({})).toBe(0);
  });

  // 26.12.2026: Fassung gilt, Fedlex liefert sie aber noch nicht als HTML ⇒ eigener Zustand.
  const ZGB = 'cc/24/233_245_233';
  it('überholt MIT HTML ⇒ ÜBERHOLT; dieselbe Lage OHNE HTML ⇒ eigene Zeile, Exit 1 — nur mit --ohne-html-meldet Exit 0', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    log.mockClear();
    expect(await lauf({ geltend: { [ZGB]: '2026-10-01' } })).toBe(1);
    expect(log.mock.calls.flat().join('\n')).toMatch(/^ÜBERHOLT +zgb: /m);
    log.mockClear();
    expect(await lauf({ geltend: { [ZGB]: '2026-10-01' }, ohneHtml: [ZGB] })).toBe(1);
    const text = log.mock.calls.flat().join('\n');
    expect(text).toMatch(/^OHNE HTML +zgb: gepinnt 2026-07-01, Fedlex führt 2026-10-01 als geltend/m);
    expect(text).toContain('1 Pin(s) OHNE HTML');
    expect(text).not.toMatch(/^ÜBERHOLT/m);
    log.mockClear();
    expect(await lauf({ geltend: { [ZGB]: '2026-10-01' }, ohneHtml: [ZGB] }, true, true)).toBe(0);
    const mitSchalter = log.mock.calls.flat().join('\n');
    expect(mitSchalter).toMatch(/^OHNE HTML +zgb: /m);
    expect(mitSchalter).not.toContain('Alle Pins aktuell');
  });

  it.each(['wirft', 503] as const)('html-Abfrage scheitert (%s) ⇒ überholter Pin bleibt ÜBERHOLT, Exit 1, nie OHNE HTML', async (manifest) => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    log.mockClear();
    expect(await lauf({ geltend: { [ZGB]: '2026-10-01' }, ohneHtml: [ZGB], manifest }, true, true)).toBe(1);
    const text = log.mock.calls.flat().join('\n');
    expect(text).toMatch(/^ÜBERHOLT +zgb: /m);
    expect(text).not.toContain('OHNE HTML');
  });

  it('Schalter verdeckt keinen anderen Befund: überholt mit HTML, PRÜFEN, nicht-kanonisch ⇒ Exit 1', async () => {
    expect(await lauf({ geltend: { [ZGB]: '2026-10-01', 'cc/27/317_321_377': '2026-10-10' }, ohneHtml: [ZGB] }, true, true)).toBe(1);
    const basis = { geltend: { [ZGB]: '2026-10-01' }, ohneHtml: [ZGB] };
    expect(await lauf({ ...basis, status: { 'cc/27/317_321_377': '3' } }, true, true)).toBe(1);
    expect(await lauf({ ...basis, kanonischN: { 'cc/27/317_321_377': 3 } }, false, true)).toBe(1);
  });

  it('Schalter macht aus «keine Aussage» kein Grün: Netzfehler ⇒ Exit 2', async () => {
    expect(await lauf({ sparql: 'wirft' }, true, true)).toBe(2);
    expect(await lauf({
      geltend: { [ZGB]: '2026-10-01' }, ohneHtml: [ZGB], kanonischN: { 'cc/27/317_321_377': 3 }, filestore: 'wirft',
    }, true, true)).toBe(2);
  });

  // Die Aufruf-Zeile am Dateiende: der Schalter kommt aus den Argumenten, sonst gilt streng.
  it.each([[[], false], [['--ohne-html-meldet'], true]] as const)('Skript-Aufruf mit %j ⇒ Schalter %s', async (args, gesetzt) => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    log.mockClear();
    const argv = process.argv;
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    vi.stubEnv('VITEST', '');
    vi.stubGlobal('fetch', stub({}));
    try {
      process.argv = ['node', 'fedlex-versionen-pruefen.ts', ...args];
      vi.resetModules();
      await import('../../scripts/fedlex-versionen-pruefen');
      await vi.waitFor(() => expect(exit).toHaveBeenCalled());
      const kopfzeile = log.mock.calls.flat().find((z) => String(z).startsWith('Fedlex-Versions-Monitoring'));
      expect(kopfzeile).toBeDefined();
      expect(String(kopfzeile).includes('; --ohne-html-meldet)')).toBe(gesetzt);
    } finally {
      process.argv = argv;
      exit.mockRestore();
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });

  it('den Schalter setzt nur der Wochen-Bot (jeder seiner Aufrufe), nie Monitor oder Netz-Kette', () => {
    const lies = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');
    const befehle = lies('.github/workflows/fedlex-frische.yml').split('\n')
      .filter((z) => /^\s*(if )?npm run check:fedlex-versionen\b/.test(z));
    expect(befehle).toHaveLength(2);
    for (const z of befehle) expect(z).toContain('check:fedlex-versionen -- --ohne-html-meldet');
    const uebrige = readdirSync(resolve(__dirname, '../../.github/workflows'))
      .filter((d) => d !== 'fedlex-frische.yml').map((d) => `.github/workflows/${d}`);
    for (const p of ['package.json', 'scripts/run-netz-alle.ts', ...uebrige]) expect(lies(p), p).not.toContain('--ohne-html-meldet');
  });

  // Alle Pins (auch pdf-embed) sind beliefert: PRÜFEN ist der EINZIGE Rot-Befund des Laufs.
  it.each([
    ['genau ein PRÜFEN, sonst nur OK ⇒ Exit 1', '3', 1, 1],
    ['Kontrolle: null PRÜFEN ⇒ Exit 0', '0', 0, 0],
  ])('%s', async (_name, code, anzahl, exit) => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    log.mockClear();
    const ergebnis = await lauf({ status: { 'cc/24/233_245_233': code } });
    const verdikte = log.mock.calls.map((c) => String(c[0]))
      .filter((z) => /^(OK|PRÜFEN|FEHLER|ÜBERHOLT|HINWEIS|AUFGEHOBEN|AUFHEBUNG|NICHT-KANONISCH|TEXT-DRIFT|KEINE AUSSAGE)\b/.test(z));
    expect(verdikte.length).toBeGreaterThan(2);
    expect(verdikte.filter((z) => !z.startsWith('OK '))).toEqual(
      Array.from({ length: anzahl }, () => expect.stringMatching(/^PRÜFEN +zgb: /)),
    );
    expect(ergebnis).toBe(exit);
  });
});

describe('check:fedlex-versionen — Struktur-/Programmfehler sind kein Netzausfall (Befund 2)', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('Formatfehler: keine EINTRAEGE in fedlex-cache.sh ⇒ Exit 1', async () => {
    expect(await fuehreAus({ fetchImpl: stub({}), heute: HEUTE, shText: '# leer\n', textvergleich: true })).toBe(1);
  });

  it('SPARQL 400 (Abfrage kaputt) ⇒ Exit 1', async () => {
    expect(await lauf({ sparql: 400 })).toBe(1);
  });

  it('SPARQL HTTP 200 mit HTML statt JSON ⇒ Exit 1', async () => {
    expect(await lauf({ sparql: 'html' })).toBe(1);
  });

  it('Filestore 404 im Textvergleich ⇒ Exit 1, nicht 2', async () => {
    expect(await lauf({ kanonischN: { 'cc/27/317_321_377': 3 }, filestore: 404 })).toBe(1);
  });

  it('Programmfehler (fetchImpl wirft im Code, nicht im Netz) wird nicht als Netz gewertet', async () => {
    const kaputt = (async () => new Response('{"results":', {
      headers: { 'content-type': 'application/sparql-results+json' },
    })) as unknown as typeof fetch; // abgeschnittenes JSON ⇒ Parse-Fehler
    expect(await fuehreAus({ fetchImpl: kaputt, heute: HEUTE, shText: SH })).toBe(1);
  });
});

describe('netzFetch — Netz-Klassifikation an einer Stelle', () => {
  it('fetch-Wurf, 429 und 5xx ⇒ NetzFehler; 404 ⇒ Response', async () => {
    const wurf = netzFetch((async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch);
    await expect(wurf('https://x.test/')).rejects.toBeInstanceOf(NetzFehler);
    for (const status of [429, 500, 503]) {
      const f = netzFetch((async () => new Response('x', { status })) as unknown as typeof fetch);
      await expect(f('https://x.test/')).rejects.toBeInstanceOf(NetzFehler);
    }
    const nf = netzFetch((async () => new Response('x', { status: 404 })) as unknown as typeof fetch);
    expect((await nf('https://x.test/')).status).toBe(404);
  });

  it('Abbruch beim Lesen des Body ⇒ NetzFehler', async () => {
    const body = new ReadableStream({ pull(c) { c.error(new TypeError('terminated')); } });
    const f = netzFetch((async () => new Response(body)) as unknown as typeof fetch);
    await expect(f('https://x.test/')).rejects.toBeInstanceOf(NetzFehler);
  });
});
