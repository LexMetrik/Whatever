import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { erhebeRepin, reSchreibeCacheZeile, type RepinZiel } from '../../scripts/fedlex-repin-batch';
import { lesePinsVoll } from '../../scripts/fedlex-pins';
import type { ErlassBasis } from '../../scripts/fedlex-wiedervorlage-generieren';
import { istRisikoPfad } from '../../scripts/gegenpruefung/kern';

// O-2.1 Batch-Re-Pin: die sicherheitskritische reine Funktion ist die byte-präzise
// Zeilen-Ersetzung in cache.sh — nur Feld 3 (kons) + Feld 4 (html-N), alles andere
// (name/eli/anker/sr) unangetastet. Dazu erhebeRepin mit Stub (kein Netz): Fassungen
// ohne HTML blockieren die übrigen nicht und werden benannt.

const ziel = (p: Partial<RepinZiel>): RepinZiel => ({
  name: 'asylv2', eli: 'cc/1999/360', altKons: '2026-06-12', neuKons: '2026-07-14',
  altN: 0, neuN: 1, ...p,
});

describe('reSchreibeCacheZeile — byte-präzise Feld-3/4-Ersetzung', () => {
  it('ersetzt kons + html-N, lässt Anker/SR/eli unangetastet', () => {
    const sh = '  "asylv2|cc/1999/360|20260612|0|art_1|142.312"\n';
    const out = reSchreibeCacheZeile(sh, ziel({}));
    expect(out).toBe('  "asylv2|cc/1999/360|20260714|1|art_1|142.312"\n');
  });

  it('trifft nur die eine Zeile (andere Pins unberührt)', () => {
    const sh =
      '  "asylv1|cc/1999/358|20260612|0|art_1|142.311"\n' +
      '  "asylv2|cc/1999/360|20260612|0|art_1|142.312"\n' +
      '  "asylv3|cc/1999/361|20260612|0|art_1|142.314"\n';
    const out = reSchreibeCacheZeile(sh, ziel({}));
    expect(out).toContain('"asylv1|cc/1999/358|20260612|0|art_1|142.311"');
    expect(out).toContain('"asylv2|cc/1999/360|20260714|1|art_1|142.312"');
    expect(out).toContain('"asylv3|cc/1999/361|20260612|0|art_1|142.314"');
  });

  it('bewahrt Anker mit Kommas (mehrere Pflicht-Anker)', () => {
    const sh = '  "chemrrv|cc/2005/478|20260101|26|art_1,art_3,anh_1|814.81"\n';
    const out = reSchreibeCacheZeile(sh, ziel({
      name: 'chemrrv', eli: 'cc/2005/478', altKons: '2026-01-01', neuKons: '2026-07-16', altN: 26, neuN: 27,
    }));
    expect(out).toBe('  "chemrrv|cc/2005/478|20260716|27|art_1,art_3,anh_1|814.81"\n');
  });

  it('wirft, wenn die Zeile nicht existiert (kein stiller No-op)', () => {
    const sh = '  "andere|cc/9/9|20200101|0|art_1|1.1"\n';
    expect(() => reSchreibeCacheZeile(sh, ziel({}))).toThrow(/Re-Pin FEHLGESCHLAGEN/);
  });
});

describe('erhebeRepin — geltende Fassung ohne HTML (Fall 15.1.2027)', () => {
  const erlass = (key: string, eli: string, token: string): ErlassBasis => ({
    key, sr: '1', kuerzel: key, ebene: 'bund', status: 'snapshot',
    quelleUrl: `https://www.fedlex.admin.ch/eli/${eli}/de`, fassungsToken: token,
  });
  // [eli, Konsolidierung, html-Dateiendung | null = Fedlex liefert kein HTML]
  const GRAPH: [string, string, string | null][] = [
    ['cc/2020/552', '2026-07-01', '-2'], ['cc/2020/552', '2026-12-01', '-4'], ['cc/2020/552', '2027-01-15', '-3'],
    ['cc/2018/493', '2026-10-01', '-1'], ['cc/2018/493', '2027-01-15', null],
    ['cc/2007/759', '2026-10-01', '-1'], ['cc/2007/759', '2027-01-01', ''], ['cc/2007/759', '2027-01-15', null],
  ];
  const stub = (aufhebung?: { eli: string; ab: string }) => (async (_u: unknown, init?: RequestInit) => {
    const html = decodeURIComponent(String(init?.body)).includes('isExemplifiedBy');
    const bindings = GRAPH.filter(([, , n]) => !html || n !== null).map(([eli, d, n]) => ({
      abstract: { value: `https://fedlex.data.admin.ch/eli/${eli}` }, date: { value: d },
      ...(!html && eli === aufhebung?.eli ? { noLonger: { value: aufhebung.ab } } : {}),
      ...(html ? { file: { value: `https://x.test/${eli}/${d}-de-html${n}.html` } } : {}),
    }));
    return new Response(JSON.stringify({ results: { bindings } }), { headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  const pins = lesePinsVoll([
    '  "mepv|cc/2020/552|20260701|2|art_1|812.213"',
    '  "vev|cc/2018/493|20261001|1|art_1|142.204"',
    '  "vzae|cc/2007/759|20261001|1|art_1|142.201"',
  ].join('\n'));
  const erlasse = [erlass('MEPV', 'cc/2020/552', '20260701'), erlass('VEV', 'cc/2018/493', '20261001'), erlass('VZAE', 'cc/2007/759', '20261001')];

  it('hebt die auflösbaren (auch auf eine Zwischenfassung) und meldet die übrigen', async () => {
    const r = await erhebeRepin(erlasse, pins, '2027-01-18', stub());
    expect(r.ziele.map((z) => [z.name, z.neuKons, z.neuN])).toEqual([['mepv', '2027-01-15', 3], ['vzae', '2027-01-01', 0]]);
    expect(r.ungeloest.map((z) => [z.name, z.altKons, z.neuKons, z.ohneHtml])).toEqual([
      ['vev', '2026-10-01', '2027-01-15', true], ['vzae', '2027-01-01', '2027-01-15', true],
    ]);
  });
  it('angekündigte Aufhebung nimmt den Erlass nicht aus der Meldung; eine wirksame schon', async () => {
    const namen = async (ab: string) =>
      (await erhebeRepin(erlasse, pins, '2027-01-18', stub({ eli: 'cc/2018/493', ab }))).ungeloest.map((z) => z.name);
    expect(await namen('2028-01-01')).toContain('vev');
    expect(await namen('2027-01-01')).not.toContain('vev');
  });
});

describe('fedlex-frische.yml — Handschritt-Zettel', () => {
  const yml = readFileSync(resolve(__dirname, '../../.github/workflows/fedlex-frische.yml'), 'utf8');
  const schritt = yml.slice(yml.indexOf('- name: Handschritt-Zettel'));
  const block = schritt.slice(schritt.indexOf('run: |\n') + 7).replace(/^ {10}/gm, '');

  /** Fährt den run-Block gegen ein Ersatz-`gh`; `nr` = offener Zettel (leer = keiner). */
  function zettel(log: string | null, nr = ''): { status: number | null; gh: string; aus: string } {
    const dir = mkdtempSync(join(tmpdir(), 'ff-zettel-'));
    if (log !== null) writeFileSync(join(dir, 'repin.log'), log);
    writeFileSync(join(dir, 'gh'), '#!/usr/bin/env bash\necho "gh $*" >> gh.log\n[ "$1" = api ] && printf %s "$NR"\nexit 0\n');
    chmodSync(join(dir, 'gh'), 0o755);
    writeFileSync(join(dir, 'gh.log'), '');
    const r = spawnSync('bash', ['-e', '-c', block], {
      cwd: dir, encoding: 'utf8', env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, NR: nr, RUN_URL: 'https://x.test', GITHUB_REPOSITORY: 'o/r' },
    });
    return { status: r.status, aus: r.stdout, gh: readFileSync(join(dir, 'gh.log'), 'utf8') };
  }
  const LOG = 'fedlex-repin-batch (Laufdatum 2027-01-18):\n  ✎ mepv: a → b\n  ⚠ vev: Fedlex führt …\n  ⚠ asylv3: Fedlex führt …\n';

  it('läuft auch nach einem gescheiterten Schritt', () => {
    expect(schritt).toMatch(/if: \$\{\{ !cancelled\(\) \}\}/);
  });
  it('nennt die Erlasse beim Namen; offener Zettel wird aktualisiert; ohne Fall kein Zettel', () => {
    const neu = zettel(LOG);
    expect(neu.status).toBe(0);
    expect(neu.gh).toMatch(/gh issue create .*[\s\S]*- vev: [\s\S]*- asylv3: /);
    expect(neu.gh).not.toContain('mepv');
    expect(zettel(LOG, '77').gh).toMatch(/gh issue edit 77 --body [\s\S]*- vev: /);
    const ohneFall = LOG.replace(/^.*⚠.*\n/gm, '');
    const leer = zettel(ohneFall);
    expect(leer.status).toBe(0);
    expect(leer.gh).not.toMatch(/gh issue/);
    expect(zettel(ohneFall, '77').gh).toMatch(/gh issue edit 77 --body .*kein Handschritt-Fall mehr/);
  });
  it('Protokoll fehlt oder bricht vor der Erhebung ab ⇒ rot mit Meldung, keine Entwarnung', () => {
    for (const log of [null, 'FEHLER: Fedlex-SPARQL nicht erreichbar\n']) {
      const r = zettel(log);
      expect(r.status).toBe(1);
      expect(r.aus).toContain('Protokoll des Batch-Re-Pins fehlt');
      expect(r.aus).not.toContain('Kein Handschritt-Fall');
    }
  });
});

describe('Gegenprüfungs-Klassifikation', () => {
  it('das Batch-Re-Pin-Skript ist Fedlex-/Currency-Risikopfad', () => {
    expect(istRisikoPfad('scripts/fedlex-repin-batch.ts')).toBe(true);
  });
});
