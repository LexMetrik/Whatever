// Verdrahtung der beiden Netz-Skripte als echte Prozesse gegen einen Ersatz-Server im Prozess
// (Gegenprüfung #1486 F3): der Snapshot lässt Ungeladenes stehen, schreibt und liest `offen`, hält das
// Zeitbudget ein; die ESTV-KS-Schlüssel folgen dem Manifest; tote Stand-Proben brechen ab.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { rotGrund, werteNetzAus } from '../../scripts/materialien/nachzug';
import { ladeZustand, serialisiereDok, serialisiereLauf, type DokZeile } from '../../scripts/materialien/soft-law-zustand';

const ROOT = resolve(__dirname, '../..');
const ZUSTAND = 'bibliothek/register/soft-law-zustand.jsonl';
const A = 'ESTV-MWST-INFO-02', B = 'ESTV-MWST-INFO-05', WEG = 'ESTV-MWST-INFO-77';

const dok = (id: string, p: Partial<DokZeile> = {}): DokZeile => ({
  typ: 'dok', id, status: 'gelistet', entlistet_am: null, drift_token: 'alt', quell_ids: null, sha: 'alt', stand: '2020-01-01',
  stand_quelle: 'ziffer-datum', quelle_url: `https://x/${id}`, abgerufen: '2026-01-01', titel: id, behoerde: 'ESTV', doktyp: 'mwst-info',
  nummer: null, rechtsgebiet: 'steuern', sprache: 'de', rang: 1, normKeys: ['MWSTG'], hinweis: null, ...p,
});

/** Skript in einem frischen Ordner mit eigenem Manifest; `fetch` antwortet der Ersatz-Server. */
function fahre(skript: string, args: string[], o: { doks: DokZeile[]; offen?: string[]; tot?: string[]; tocTot?: string[]; ks?: string[]; kanten?: object; wegAbZiffer?: boolean; defekt?: string }) {
  const dir = mkdtempSync(join(tmpdir(), 'mat-sn-'));
  mkdirSync(join(dir, 'bibliothek/register'), { recursive: true });
  mkdirSync(join(dir, 'public/materialien/kanten'), { recursive: true });
  const lauf = serialisiereLauf({ typ: 'lauf', quelle: 'estv-mwst', abgerufen: '2026-01-01', indexSha: 'x', offen: o.offen });
  writeFileSync(join(dir, ZUSTAND), [lauf, ...o.doks.map(serialisiereDok)].join('\n') + '\n');
  if (o.kanten) writeFileSync(join(dir, 'public/materialien/kanten/MWSTG.json'), JSON.stringify(o.kanten));
  writeFileSync(join(dir, 'start.ts'), `
    import { appendFileSync } from 'node:fs';
    import { FUELL, mwstAntwort } from ${JSON.stringify(join(ROOT, 'src/tests/materialien-ersatzserver.ts'))};
    const echt = globalThis.setTimeout;
    globalThis.setTimeout = ((f: () => void, ms?: number) => { appendFileSync('ablauf.log', 'pause ' + ms + '\\n'); return echt(f, 0); }) as typeof setTimeout;
    const z = { tot: new Set(${JSON.stringify(o.tot ?? [])}), tocTot: new Set(${JSON.stringify(o.tocTot ?? [])}) };
    let weg = false;
    globalThis.fetch = (async (u: unknown) => {
      const url = String(u);
      appendFileSync('abrufe.log', url + '\\n');
      appendFileSync('ablauf.log', url + '\\n');
      if (${!!o.wegAbZiffer}) weg ||= url.includes('componentId=');
      if (${JSON.stringify(o.defekt ?? '-')} !== '-' && url.includes(${JSON.stringify(`${o.defekt}&componentId`)})) return { ok: true, headers: null } as unknown as Response;
      if (url.includes('gate.estv.admin.ch')) return mwstAntwort(url, { ...z, weg });
      if (url.includes('www.estv.admin.ch')) return new Response(${JSON.stringify((o.ks ?? []).join(''))} + FUELL, { headers: { 'content-type': 'text/html' } });
      throw new Error('kein Netz');
    }) as typeof fetch;
    process.argv.push(...${JSON.stringify(args)});
    await import(${JSON.stringify(join(ROOT, skript))});
  `);
  const r = spawnSync(join(ROOT, 'node_modules/.bin/vite-node'), [join(dir, 'start.ts')], { cwd: dir, encoding: 'utf8', env: { ...process.env, NODE_NO_WARNINGS: '1' } });
  const abrufe = readFileSync(join(dir, 'abrufe.log'), 'utf8').trim().split('\n');
  const ablauf = readFileSync(join(dir, 'ablauf.log'), 'utf8').trim().split('\n');
  return { ...r, dir, abrufe, ablauf, zustand: ladeZustand(join(dir, ZUSTAND)) };
}
/** Rot-Grund des Nachzugs, wenn das Netz-Tor genau diesen Befund meldet. */
const netzRotGrund = (befund: string): string => rotGrund({
  status: 'keine', quellen: [], hinweise: werteNetzAus(`ROT   materialien-netz: ${befund}\ncheck:materialien-netz — 1 Drift-Befund(e)`).hinweise,
  ausgelassen: [], widerspruch: [], befunde: new Map(), klassifikation: null, defekte: [], gestoert: null, offen: [], mwstLeer: false,
});
const snapshot = (args: string[], o: Parameters<typeof fahre>[2]) =>
  fahre('scripts/materialien/soft-law-snapshot.ts', ['--datum=2026-12-25', ...args], o);

describe('materialien:snapshot --quelle=estv-mwst als Prozess', () => {
  const kanten = { erzeugt: '2026-01-01', erlass: 'MWSTG', dokumente: {}, kanten: [A, B].map((id) => ({ dok: id, artikel: '10', quelle: 'amtlich', konfidenz: 'regex-hoch', stand: '2020-01-01', fundstellen: [] })) };
  const inDb = (dir: string, tabelle: string, spalte: string, id: string): number => {
    const db = new DatabaseSync(join(dir, 'daten/soft-law.db'));
    try { return (db.prepare(`SELECT count(*) AS n FROM ${tabelle} WHERE ${spalte} = ?`).get(id) as { n: number }).n; } finally { db.close(); }
  };

  it('Rest aus dem Manifest: nur er wird geladen; Ungeladenes wird weder entlistet noch aus der DB gelöscht; Verschwundenes schon', () => {
    const r = snapshot(['--quelle=estv-mwst'], { doks: [dok(A), dok(B), dok(WEG)], offen: [A], kanten });
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(r.abrufe.filter((u) => /public\/M/.test(u)).map((u) => u.slice(-5))).toEqual(['MI/02']);
    expect(r.zustand.letzterZustand.get(A)?.stand).toBe('2026-02-01');
    expect(r.zustand.letzterZustand.get(B)).toEqual(dok(B));
    expect(r.zustand.letzterZustand.get(WEG)?.status).toBe('entlistet');
    expect(r.zustand.zeilen).toHaveLength(4 + 1 + 2);
    expect(inDb(r.dir, 'soft_law', 'id', B)).toBe(1);
    expect(inDb(r.dir, 'norm_referenzen', 'quelldok_id', B)).toBe(1);
    expect(r.zustand.laeufe.at(-1)).not.toHaveProperty('offen');
  }, 60_000);

  it('gestörte Publikation: steht als `offen` im Manifest, ihr Stand bleibt', () => {
    const r = snapshot(['--quelle=estv-mwst', `--zuerst=${A}`], { doks: [dok(A)], offen: [A, B], tot: [A] });
    expect(r.status).toBe(0);
    expect(r.stderr).toMatch(/^soft-law-snapshot NETZ: ESTV-MWST-INFO-02: .*HTTP 503/m);
    expect(r.zustand.laeufe.at(-1)?.offen).toEqual([A]);
    expect(r.zustand.letzterZustand.get(A)).toEqual(dok(A));
    expect(r.zustand.letzterZustand.get(B)?.status).toBe('gelistet');
  }, 60_000);

  it('M4: --zuerst kommt an — neue Drift neben einem Rest wird zuerst geladen und löst den Vollabruf aus', () => {
    const r = snapshot(['--quelle=estv-mwst', `--zuerst=${B}`], { doks: [dok(A), dok(B)], offen: [A] });
    expect(r.status).toBe(0);
    const versucht = r.abrufe.filter((u) => /public\/M/.test(u)).map((u) => u.slice(-5));
    expect(versucht.slice(0, 2)).toEqual(['MI/05', 'MI/02']);
    expect(versucht).toHaveLength(48);
    expect(r.zustand.letzterZustand.get(B)?.stand).toBe('2026-02-01');
  }, 60_000);

  it('Programmfehler an einer Publikation: Exit 0 mit DEFEKT-Zeile, sie bleibt offen, die andere landet', () => {
    const r = snapshot(['--quelle=estv-mwst'], { doks: [dok(A), dok(B)], offen: [A, B], defekt: 'publicationId=1002' });
    expect(r.status).toBe(0);
    expect(r.stderr).toMatch(/^soft-law-snapshot DEFEKT: ESTV-MWST-INFO-02: .+$/m);
    expect(r.zustand.laeufe.at(-1)?.offen).toEqual([A]);
    expect(r.zustand.letzterZustand.get(A)).toEqual(dok(A));
    expect(r.zustand.letzterZustand.get(B)?.stand).toBe('2026-02-01');
  }, 60_000);

  it('--budget-minuten greift: nur die zwei Menüs, alles bleibt offen, nichts entlistet', () => {
    const r = snapshot(['--quelle=estv-mwst', '--budget-minuten=0.0000001'], { doks: [dok(A)] });
    expect(r.status).toBe(0);
    expect(r.abrufe).toHaveLength(2);
    expect(r.zustand.laeufe.at(-1)?.offen).toHaveLength(48);
    expect(r.stderr).toBe('soft-law-snapshot LEER: keine Publikation geladen\n'); // Vertrag mit nachzug.ts (A2)
    expect(r.zustand.letzterZustand.get(A)).toEqual(dok(A));
  }, 60_000);
});

describe('ESTV-KS-Schlüssel folgen dem Manifest', () => {
  // Nur noch die Fassung 2026 ist gelistet: ihr Schlüssel steht im Manifest und bleibt.
  const SD = 'https://www.estv.admin.ch/dam/de/sd-web/';
  const anker = (datei: string, titel: string): string =>
    `<a class="download-item" href="${SD}T/${datei}"><h4 class="download-item__title">${titel}</h4><span class="meta-info__item">6. November 2026</span></a>`;
  const ks = [...Array.from({ length: 70 }, (_, i) => anker(`dbst-ks-2020-1-${100 + i}-d-de.pdf`, `Kreisschreiben Nr. ${100 + i}`)), anker('1-037A-D-2026-de.pdf', 'Kreisschreiben Nr. 37A: neu')];
  const doks = [dok('ESTV-KS-DBG-37A-V2026', { quelle_url: `${SD}T/1-037A-D-2026-de.pdf`, doktyp: 'kreisschreiben', stand_quelle: 'hub-label' })];

  it('Snapshot: kein zweiter Schlüssel für dasselbe Dokument', () => {
    const r = snapshot(['--quelle=estv-ks'], { doks, ks });
    expect(r.stderr).toBe('');
    expect([...r.zustand.letzterZustand.values()].filter((z) => z.id.includes('37A')).map((z) => [z.id, z.status])).toEqual([['ESTV-KS-DBG-37A-V2026', 'gelistet']]);
  }, 60_000);

  it('Netz-Tor: meldet weder «neu» noch «entlistet»', () => {
    const r = fahre('scripts/materialien/check-materialien-netz.ts', [], { doks, ks });
    expect(r.stderr).toContain("neues Dokument 'ESTV-KS-DBG-100' live");
    expect(r.stderr).not.toMatch(/ESTV-KS-DBG-37A' live, fehlt|37A-V2026' im Manifest, aber/);
  }, 60_000);
});

describe('Netz-Tor: Schlüssel-Kollision ist ein Werkzeugdefekt, keine Störung', () => {
  it('erscheint als Arbiter-Fehler', () => {
    const anker = (pfad: string): string => `<a class="download-item" href="https://www.estv.admin.ch/dam/de/sd-web/${pfad}"><h4 class="download-item__title">Kreisschreiben Nr. 37A</h4><span class="meta-info__item">6. November 2026</span></a>`;
    const ks = [...Array.from({ length: 70 }, (_, i) => anker(`F${i}/dbst-ks-2020-1-${100 + i}-d-de.pdf`)), anker('A/dbst-ks-2018-1-037a-d-de.pdf'), anker('B/dbst-ks-2018-1-037a-d-de.pdf')];
    const r = fahre('scripts/materialien/check-materialien-netz.ts', [], { doks: [], ks });
    expect(r.stderr).toMatch(/^ROT {3}materialien-netz: estv-ks: Arbiter-Fehler — adapter-estv-ks: Key-Kollision 'ESTV-KS-DBG-37A'/m);
    expect(r.stderr).toMatch(/^ROT {3}materialien-netz: SECO: Live-Crawl ROT — fetchMitWiederholung/m);
  }, 60_000);
});

describe('check:materialien-netz — gestörte ESTV-MWST-Publikationen', () => {
  const ids = Array.from({ length: 8 }, (_, i) => `ESTV-MWST-INFO-0${i + 1}`);
  const kanten = {
    erzeugt: '2026-01-01', erlass: 'MWSTG',
    dokumente: Object.fromEntries(ids.map((id) => [id, { urlBasis: `https://www.gate.estv.admin.ch/mwst-webpublikationen/public/pages/taxInfos/cipherDisplay.xhtml?publicationId=10${id.slice(-2)}`, stand: '2026-02-01' }])),
    kanten: ids.map((id) => ({ dok: id, quelle: 'amtlich', konfidenz: 'regex-hoch', stand: '2026-02-01', fundstellen: [{ z: 'Ziff. 1', url: '&componentId=1' }] })),
  };
  const netz = (tot: string[], tocTot: string[] = []) => fahre('scripts/materialien/check-materialien-netz.ts', [], { doks: ids.map((id) => dok(id)), kanten, tot, tocTot });

  it('unlesbares Inhaltsverzeichnis: gemeldet, aber nicht als entlistet', () => {
    const r = netz([], [ids[1]]);
    expect(r.stderr).toContain("ESTV-MWST: Publikation 'ESTV-MWST-INFO-02' nicht lesbar — ");
    expect(r.stderr).not.toContain("Dokument 'ESTV-MWST-INFO-02' im Manifest, aber live nicht mehr");
    expect(r.stderr).toContain("drift_token 'ESTV-MWST-INFO-03' abweichend");
  }, 60_000);

  it('drei tote Stand-Proben halten die übrigen nicht auf und gelten nicht als blinde Quelle', () => {
    const r = netz(ids.slice(0, 3));
    expect(r.stderr.match(/Stand-Probe \S+ tot/g)).toHaveLength(3);
    expect(r.stdout).toContain('8 Stand-Proben (je Dokument eine Ziffer) gefahren');
    expect(r.stderr).not.toMatch(/ESTV-MWST: Live-Inventar ROT|Arbiter-Fehler/);
  }, 60_000);
  it('M1: acht tote hintereinander, Server antwortet ⇒ alle Proben laufen, ab der sechsten mit einem Versuch', () => {
    const r = netz(ids);
    expect(r.stderr.match(/Stand-Probe \S+ tot/g)).toHaveLength(8);
    expect(r.stdout).toContain('8 Stand-Proben (je Dokument eine Ziffer) gefahren');
    expect(r.abrufe.filter((u) => u.includes('componentId='))).toHaveLength(5 * 4 + 3);
    // A5: nach dem ersten Menü geht jedem Menü- und Kurz-URL-Abruf die Pause von 300 ms voraus.
    const mwst = r.ablauf.slice(r.ablauf.findIndex((x) => x.includes('gate.estv.admin.ch')));
    const davor = mwst.flatMap((x, i) => (/label=true$|public\/(MI|MBI)\/\d+$/.test(x) ? [mwst[i - 1]] : []));
    expect(davor).toEqual([undefined, 'pause 300', 'pause 300', 'pause 300', 'pause 300']); // 2 Menüs · 2 Kurz-URL · 1 Probe
  }, 60_000);
  it('Programmfehler an einer Stand-Probe: als Werkzeugdefekt gemeldet, die übrigen sieben laufen, die Quelle gilt nicht als blind', () => {
    const r = fahre('scripts/materialien/check-materialien-netz.ts', [], { doks: ids.map((id) => dok(id)), kanten, defekt: 'publicationId=1002' });
    expect(r.stderr).toMatch(/^ROT {3}materialien-netz: ESTV-MWST: Stand-Probe ESTV-MWST-INFO-02: Arbiter-Fehler — .+$/m);
    expect(r.stderr).not.toMatch(/materialien-netz: estv-mwst: Arbiter-Fehler/i);
    expect(r.stdout).toContain('8 Stand-Proben');
    const befund = r.stderr.split('\n').find((z) => z.includes('INFO-02: Arbiter-Fehler'))!.replace('ROT   materialien-netz: ', '');
    expect(netzRotGrund(befund)).toBe(befund.replace(/\s+/g, ' '));
  }, 60_000);
  it('fällt der Server aus, hört die Probe nach fünf Störungen auf und sagt es', () => {
    const r = fahre('scripts/materialien/check-materialien-netz.ts', [], { doks: ids.map((id) => dok(id)), kanten, wegAbZiffer: true });
    expect(r.stderr.match(/Stand-Probe \S+ tot/g)).toHaveLength(5);
    expect(r.stderr).toContain('ESTV-MWST: Stand-Proben nach 5 Störungen hintereinander abgebrochen, Server antwortet nicht.');
    expect(r.stdout).not.toContain('Stand-Proben (je Dokument');
  }, 60_000);
});
