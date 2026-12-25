// Materialien-Nachzug-Bot (scripts/materialien/nachzug.ts, MONITOR 6.10.2026).
// Bewiesen wird: Drift-Auswertung nur per Positiv-Liste (Netzfehler/Count-Gate = Hinweis, kein
// Vollcrawl), Rauschschutz über angehängte dok-Zeilen, Reihenfolge snapshot → materialien je Quelle
// vor EINER Kaskade ohne Revisionen, Werkzeugfehler ⇒ Exit ≠ 0, und die Workflow-Struktur
// (kein Auto-Merge, Entwurf bei «pruefen», Staging = ERLAUBTE_PFADE). Vorprüfung vor jedem
// Netz-Abruf (B1), rote Stufe festgenagelt (S1). Seit 25.12.2026 (#1486): eine Störung der Quelle
// färbt nie rot und pausiert nichts, nur ein Defekt; der Verlauf über Wochen steht in
// materialien-nachzug-wochen.test.ts.
import { describe, expect, it, beforeAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import {
  ERLAUBTE_PFADE, MWST_LADEN_BIS_MINUTE, MWST_PROBE_MINUTEN, NACHZUG_ZWEIG_PRAEFIX, NETZ_ZETTEL_LABEL, ROT_ZETTEL_LABEL, RUECKSTELL_LABEL, Werkzeugfehler, echtesErgebnis, netzZettelAktion, rotGrund, stoerung,
  fremdePfade, klassifiziereZustand, nachzug, stoerungAus,
  parseQuellenFilter, prText, vorpruefung, werteNetzAus, type Lauf, type Werkzeuge,
} from '../../scripts/materialien/nachzug';
import { istRisikoPfad, behalten } from '../../scripts/gegenpruefung/kern';

const ROOT = resolve(__dirname, '../..');
const rot = (t: string) => `ROT   materialien-netz: ${t}`;
const zus = (n: number) => `\ncheck:materialien-netz — ${n} Drift-Befund(e). Snapshot neu ziehen (nie Auto-Fix).`;
const netz = (...zeilen: string[]) => zeilen.map(rot).join('\n') + zus(zeilen.length);

describe('werteNetzAus — Drift nur per Positiv-Liste', () => {
  it('zwei driftende Quellen ⇒ [seco, estv-mwst] in fester Reihenfolge', () => {
    const a = werteNetzAus(netz(
      "ESTV-MWST: drift_token 'ESTV-MWST-INFO-04' abweichend (Manifest a ≠ live b: ToC/Ziffern-Baum geändert) — Snapshot neu ziehen.",
      "SECO: neues Dokument 'SECO-WL-ARG-ART-9' live, fehlt im Manifest — Snapshot neu ziehen.",
    ));
    expect(a.drift).toEqual(['seco', 'estv-mwst']);
    expect(a.hinweise).toEqual([]);
  });

  it('entlistet und Stand-Probe «Publiziert-am ≠ Stand» sind Drift', () => {
    const a = werteNetzAus(netz(
      "EDÖB: Dokument 'EDOEB-LF-1' im Manifest, aber live nicht mehr auffindbar (entlistet/umbenannt?) — Snapshot neu ziehen.",
      'ESTV-MWST: Stand-Probe ESTV-MWST-BRANCHEN-INFO-26 Publiziert-am 2026-09-03 ≠ committeter Stand 2025-03-31 — Snapshot neu ziehen.',
    ));
    expect(a.drift).toEqual(['edoeb', 'estv-mwst']);
  });

  it('Live-Crawl ROT / Live-Inventar ROT / Arbiter-Fehler / Kurz-URL / tote Stand-Probe ⇒ Hinweis, KEINE Drift', () => {
    const a = werteNetzAus(netz(
      'SECO: Live-Crawl ROT — fetch failed',
      'ESTV-MWST: Live-Inventar ROT — Count-Gate 12 < 20',
      'estv-ks: Arbiter-Fehler — ECONNRESET',
      "ESTV-MWST: Kurz-URL-Stichprobe 'ESTV-MWST-INFO-01' — 302-Ziel weicht ab",
      'ESTV-MWST: Stand-Probe ESTV-MWST-INFO-02 tot (HTTP 503) — Snapshot neu ziehen.',
      'ESTV-MWST: Stand-Probe ESTV-MWST-INFO-03 (https://x) ohne «Publiziert am» — Struktur-Drift.',
    ));
    expect(a.drift).toEqual([]);
    expect(a.hinweise.map((h) => h.quelle)).toEqual(['seco', 'estv-mwst', 'estv-ks', 'estv-mwst', 'estv-mwst', 'estv-mwst']);
  });

  it('EDÖB in zerlegter Unicode-Form (NFD) wird erkannt', () => {
    const a = werteNetzAus(netz("EDÖB: neues Dokument 'EDOEB-X' live, fehlt im Manifest — Snapshot neu ziehen.".normalize('NFD')));
    expect(a.drift).toEqual(['edoeb']);
  });

  it('unbekannte Form ⇒ Hinweis ohne Quelle', () => {
    expect(werteNetzAus(netz('irgendwas Neues')).hinweise).toEqual([{ quelle: null, text: 'irgendwas Neues' }]);
  });

  it('rot ohne Befundzeile oder Zahl ≠ Zusammenfassung ⇒ Werkzeugfehler', () => {
    expect(() => werteNetzAus('check:materialien-netz ROT: soft-law-zustand Z.3: kein gültiges JSON.')).toThrow(Werkzeugfehler);
    expect(() => werteNetzAus(rot("SECO: neues Dokument 'A' live, fehlt im Manifest") + zus(2))).toThrow(/Ausgabeformat/);
  });

  it('Vertrag mit check-materialien-netz.ts / estv-mwst-stand-probe.ts: die erkannten Formen stehen dort wörtlich', () => {
    const netzSrc = readFileSync(join(ROOT, 'scripts/materialien/check-materialien-netz.ts'), 'utf8');
    const probeSrc = readFileSync(join(ROOT, 'scripts/materialien/estv-mwst-stand-probe.ts'), 'utf8');
    expect(netzSrc).toContain('console.error(`ROT   materialien-netz: ${f}`)');
    expect(netzSrc).toContain('check:materialien-netz — ${fehler.length} Drift-Befund(e)');
    expect(netzSrc).toContain("neues Dokument '${id}' live, fehlt im Manifest");
    expect(netzSrc).toContain("Dokument '${id}' im Manifest, aber live nicht mehr");
    expect(netzSrc).toContain("drift_token '${id}' abweichend");
    expect(netzSrc).toContain('`${a.quelle}: Arbiter-Fehler —');
    // jede Quelle trennt Störung von Werkzeugdefekt, bevor sie «Live-… ROT» meldet
    expect(netzSrc.match(/if \(!istStoerung\(e\)\) throw e;.*\n\s+return \[`[^`]+ ROT — /g)).toHaveLength(4);
    for (const p of ['SECO', 'EDÖB', 'ESTV-KS']) expect(netzSrc).toContain(`\`${p}: Live-Crawl ROT — `);
    expect(netzSrc).toContain('`ESTV-MWST: Live-Inventar ROT — ');
    for (const p of ['SECO', 'EDÖB', 'ESTV-KS', 'ESTV-MWST']) expect(netzSrc).toContain(`\`${p}: `);
    expect(probeSrc).toMatch(/Stand-Probe \$\{probe\.dok\} Publiziert-am \$\{live\} ≠ committeter Stand/);
  });
});

// ── Rauschschutz ─────────────────────────────────────────────────────────────────────────────
const lauf = (q: string, offen?: string[]) => JSON.stringify({ typ: 'lauf', quelle: q, abgerufen: '2026-10-12', indexSha: 'x', offen });
const dok = (id: string, status = 'gelistet') => JSON.stringify({ typ: 'dok', id, status });
const ALT = [lauf('seco'), dok('SECO-A'), dok('SECO-B'), dok('SECO-C'), dok('SECO-C', 'entlistet')].join('\n') + '\n';

describe('klassifiziereZustand — Rauschschutz über angehängte dok-Zeilen', () => {
  it('nur lauf-Kopfzeile ⇒ keine (kein PR)', () => {
    const k = klassifiziereZustand(ALT, ALT + lauf('seco') + '\n');
    expect(k.status).toBe('keine');
    expect(k.dokZeilen).toBe(0);
    expect(k.jeQuelle.has('seco')).toBe(true);
  });
  it('eine neue dok-Zeile ⇒ anfuegung', () => {
    const k = klassifiziereZustand(ALT, ALT + [lauf('seco'), dok('SECO-NEU')].join('\n') + '\n');
    expect(k.status).toBe('anfuegung');
    expect(k.jeQuelle.get('seco')?.neu).toEqual(['SECO-NEU']);
  });
  it('geänderte, entlistete oder wieder gelistete dok ⇒ pruefen', () => {
    expect(klassifiziereZustand(ALT, ALT + [lauf('seco'), dok('SECO-NEU'), dok('SECO-A')].join('\n') + '\n').status).toBe('pruefen');
    expect(klassifiziereZustand(ALT, ALT + [lauf('seco'), dok('SECO-B', 'entlistet')].join('\n') + '\n').jeQuelle.get('seco')?.entlistet).toEqual(['SECO-B']);
    const w = klassifiziereZustand(ALT, ALT + [lauf('seco'), dok('SECO-C')].join('\n') + '\n');
    expect(w.status).toBe('pruefen');
    expect(w.jeQuelle.get('seco')?.wiedergelistet).toEqual(['SECO-C']);
  });
  it('dok-Zeilen werden der vorangehenden lauf-Zeile (Quelle) zugeordnet', () => {
    const k = klassifiziereZustand(ALT, ALT + [lauf('seco'), lauf('estv-mwst'), dok('ESTV-MWST-INFO-99')].join('\n') + '\n');
    expect(k.jeQuelle.get('seco')?.neu).toEqual([]);
    expect(k.jeQuelle.get('estv-mwst')?.neu).toEqual(['ESTV-MWST-INFO-99']);
  });
  it('nicht append-only, dok vor lauf, kaputtes JSON ⇒ Werkzeugfehler', () => {
    expect(() => klassifiziereZustand(ALT, ALT.slice(5))).toThrow(Werkzeugfehler);
    expect(() => klassifiziereZustand(ALT, ALT + dok('SECO-X') + '\n')).toThrow(/vor jeder lauf/);
    expect(() => klassifiziereZustand(ALT, ALT + '{kaputt\n')).toThrow(/kein gültiges JSON/);
  });
  it('echtes committetes Manifest: unverändert + Kopfzeile ⇒ keine', () => {
    const echt = readFileSync(join(ROOT, 'bibliothek/register/soft-law-zustand.jsonl'), 'utf8');
    expect(klassifiziereZustand(echt, echt).status).toBe('keine');
    expect(klassifiziereZustand(echt, echt + lauf('estv-mwst') + '\n').status).toBe('keine');
  });
});

describe('Pfad-Wache', () => {
  it('erlaubte Pfade gehen durch, Revisions-Sidecars und Fremdes nicht', () => {
    const s = [
      ' M bibliothek/register/soft-law-zustand.jsonl',
      ' M public/materialien/register.json',
      '?? public/materialien/kanten/OR.json',
      ' D public/materialien/kanten/ALT.json',
      ' M src/data/startseiteZaehler.generated.ts',
      ' M daten-manifest.json',
      ' M public/normtext/revisionen/DSG.json',
      'R  public/materialien/a.json -> src/x.ts',
    ].join('\n');
    expect(fremdePfade(s)).toEqual(['public/normtext/revisionen/DSG.json', 'src/x.ts']);
  });
});

describe('stoerungAus — Störung der Quelle oder Werkzeugfehler (K1)', () => {
  const ROT = 'soft-law-snapshot ROT: ';
  it('erschöpfter Abruf, HTTP-Status, Count-Gate ⇒ Grund', () => {
    for (const g of ['fetchMitWiederholung: 4 Versuche erschöpft für https://a/b — fetch failed', 'adapter-seco: https://a HTTP 503.', 'adapter-estv-mwst: taxInfos nur 3 nummerierte Publikationen (< 20) — Snapshot NICHT schreiben.']) {
      expect(stoerungAus(`x\n${ROT}${g}\n`)).toBe(g);
    }
  });
  it('Schlüssel-Kollision, Programmfehler, kein/zwei ROT-Zeilen, Marker nicht am Zeilenanfang ⇒ null', () => {
    expect(stoerungAus(`${ROT}adapter-estv-ks: Key-Kollision 'X' — a und b`)).toBeNull();
    expect(stoerungAus(`${ROT}Cannot read properties of undefined`)).toBeNull();
    expect(stoerungAus('')).toBeNull();
    const e = `${ROT}fetchMitWiederholung: 4 Versuche erschöpft für https://a — x`;
    expect(stoerungAus(`${e}\n${e}`)).toBeNull();
    expect(stoerungAus(`  ${e}`)).toBeNull();
    expect(stoerungAus(`${ROT}Fehler: fetchMitWiederholung: 4 Versuche erschöpft für https://a — x`)).toBeNull();
  });
  it('Vertrag: soft-law-snapshot.ts und netz-retry.ts schreiben diese Formen wörtlich', () => {
    expect(readFileSync(join(ROOT, 'scripts/materialien/soft-law-snapshot.ts'), 'utf8'))
      .toContain('console.error(`soft-law-snapshot ROT: ${(e as Error).message}`)');
    expect(readFileSync(join(ROOT, 'scripts/materialien/soft-law-snapshot.ts'), 'utf8'))
      .toContain('console.error(`soft-law-snapshot NETZ: ${id}: ${grund}`)');
    expect(readFileSync(join(ROOT, 'scripts/normtext/netz-retry.ts'), 'utf8'))
      .toContain('throw new Error(`fetchMitWiederholung: ${versuche} Versuche erschöpft für ${url} — ${grund}`)');
  });
});

describe('vorpruefung — kein Wiederholungs-Vollcrawl (B1)', () => {
  it('offener Nachzug-PR ⇒ Abbruch, gleich welches Datum', () => {
    expect(vorpruefung(['feat/x 2026-01-01', 'chore/materialien-nachzug-2026-09-28 2026-09-28'], '2026-10-26')).toMatch(/Nachzug-PR noch offen \(chore\/materialien-nachzug-2026-09-28, seit 28 Tagen\)/);
  });
  it('fremde Köpfe (auch ähnlich benannt) ⇒ kein Abbruch', () => {
    expect(vorpruefung(['chore/materialien-nachzugX', 'feat/chore/materialien-nachzug-1', ''], '2026-10-26')).toBeNull();
  });
});

// ── Ablauf mit Attrappen ─────────────────────────────────────────────────────────────────────
interface Attrappe extends Werkzeuge {
  aufrufe: string[];
  warnungen: string[];
  verworfen: number;
}
function attrappe(o: {
  netz?: Lauf;
  exit?: Record<string, number>;
  /** stderr je «skript --quelle=…»-Aufruf (Schlüssel: Aufruf ohne --datum) bzw. je Skript. */
  stderr?: Record<string, string>;
  statusNach?: string;
  angehaengt?: string;
  sauberVorher?: boolean;
  /** Zustands-Manifest in HEAD (Default ALT). */
  head?: string;
  minuten?: number;
}): Attrappe {
  let gefahren = false;
  const a: Attrappe = {
    aufrufe: [],
    warnungen: [],
    verworfen: 0,
    npm(skript, args) {
      a.aufrufe.push([skript, ...args].join(' '));
      if (skript === 'check:materialien-netz') return o.netz ?? { status: 0, ausgabe: '' };
      gefahren = true;
      const quelle = args.find((x) => x.startsWith('--quelle='));
      const exit = o.exit?.[quelle ? `${skript} ${quelle}` : skript] ?? o.exit?.[skript] ?? 0;
      return { status: exit, ausgabe: (quelle && o.stderr?.[`${skript} ${quelle}`]) ?? o.stderr?.[skript] ?? '' };
    },
    gitStatus() {
      if (!gefahren) return o.sauberVorher === false ? ' M src/x.ts\n' : '';
      return a.verworfen ? '' : (o.statusNach ?? ' M bibliothek/register/soft-law-zustand.jsonl\n');
    },
    zustandHead: () => o.head ?? ALT,
    zustandArbeitsbaum: () => (o.head ?? ALT) + (o.angehaengt ?? ''),
    minutenSeitStart: () => o.minuten ?? 12,
    verwerfe() { a.verworfen++; },
    log() {},
    warnung(s) { a.warnungen.push(s); },
  };
  return a;
}
const DRIFT2 = {
  status: 1,
  ausgabe: netz(
    "ESTV-MWST: drift_token 'ESTV-MWST-INFO-04' abweichend (Manifest a ≠ live b) — Snapshot neu ziehen.",
    "SECO: neues Dokument 'SECO-NEU' live, fehlt im Manifest — Snapshot neu ziehen.",
    'EDÖB: Live-Crawl ROT — fetch failed',
  ),
};
const NUR_MWST = { status: 1, ausgabe: netz("ESTV-MWST: drift_token 'ESTV-MWST-INFO-04' abweichend (Manifest a ≠ live b) — Snapshot neu ziehen.") };
const DRIFT_OHNE_STOERUNG = { status: 1, ausgabe: netz(...DRIFT2.ausgabe.split('\n').filter((z) => /^ROT/.test(z) && !/EDÖB/.test(z)).map((z) => z.slice(rot('').length))) };
const ANGEHAENGT2 = [lauf('seco'), dok('SECO-NEU'), lauf('estv-mwst'), dok('ESTV-MWST-INFO-04')].join('\n') + '\n';

describe('nachzug — Reihenfolge und Fehlerpfade', () => {
  it('keine Drift (Exit 0) ⇒ status keine, nur das Netz-Tor gefahren', () => {
    const w = attrappe({});
    expect(nachzug('2026-10-12', null, w).status).toBe('keine');
    expect(w.aufrufe).toEqual(['check:materialien-netz']);
  });

  it('Drift seco + estv-mwst: je Quelle snapshot → materialien, dann EINE Kaskade ohne Revisionen; EDÖB-Netzfehler nur Hinweis', () => {
    const w = attrappe({ netz: DRIFT2, angehaengt: ANGEHAENGT2 });
    const e = nachzug('2026-10-12', null, w);
    expect(w.aufrufe).toEqual([
      'check:materialien-netz',
      'materialien:snapshot --datum=2026-10-12 --quelle=seco',
      'materialien --datum=2026-10-12',
      'materialien:snapshot --datum=2026-10-12 --quelle=estv-mwst --budget-minuten=228 --zuerst=ESTV-MWST-INFO-04',
      'materialien --datum=2026-10-12',
      'materialien:kaskade --datum=2026-10-12 --ohne-revisionen',
    ]);
    expect(e.quellen).toEqual(['seco', 'estv-mwst']);
    expect(e.status).toBe('anfuegung'); // beide ids in ALT unbekannt ⇒ neu
    expect(e.widerspruch).toEqual([]);
  });

  it('nur Hinweise (Netzfehler) ⇒ kein Snapshot, kein PR, kein Rot', () => {
    const w = attrappe({ netz: { status: 1, ausgabe: netz('ESTV-MWST: Live-Inventar ROT — Timeout') } });
    const e = nachzug('2026-10-12', null, w);
    expect(e.status).toBe('keine');
    expect(w.aufrufe).toEqual(['check:materialien-netz']);
    expect(w.warnungen).toHaveLength(1);
  });

  it('Filter «quellen» lässt eine driftende Quelle aus (Warnung)', () => {
    const w = attrappe({ netz: DRIFT2, angehaengt: [lauf('seco'), dok('SECO-NEU')].join('\n') + '\n' });
    const e = nachzug('2026-10-12', parseQuellenFilter('seco'), w);
    expect(e.quellen).toEqual(['seco']);
    expect(e.ausgelassen).toEqual(['estv-mwst']);
    expect(e.status).toBe('anfuegung');
    expect(w.aufrufe.filter((x) => x.startsWith('materialien:snapshot'))).toEqual(['materialien:snapshot --datum=2026-10-12 --quelle=seco']);
    expect(() => parseQuellenFilter('seco,bger')).toThrow(Werkzeugfehler);
  });

  it('nur Lauf-Kopfzeilen nach dem Snapshot ⇒ verworfen, status keine, aber Widerspruch (Lauf rot)', () => {
    const w = attrappe({ netz: DRIFT2, angehaengt: [lauf('seco'), lauf('estv-mwst')].join('\n') + '\n' });
    const e = nachzug('2026-10-12', null, w);
    expect(e.status).toBe('keine');
    expect(w.verworfen).toBe(1);
    expect(e.widerspruch).toEqual(['seco', 'estv-mwst']);
  });

  it('Werkzeugfehler: Netz-Tor Exit 2, Snapshot rot, Kaskade rot, fremder Pfad, schmutziger Baum', () => {
    expect(() => nachzug('2026-10-12', null, attrappe({ netz: { status: 2, ausgabe: '' } }))).toThrow(/Exit 2/);
    const s = attrappe({ netz: DRIFT2, exit: { 'materialien:snapshot': 1 } });
    expect(() => nachzug('2026-10-12', null, s)).toThrow(/snapshot --quelle=seco/);
    expect(s.aufrufe).toHaveLength(2); // nach dem roten Snapshot läuft nichts mehr
    expect(() => nachzug('2026-10-12', null, attrappe({ netz: DRIFT2, exit: { 'materialien:kaskade': 1 } }))).toThrow(/kaskade/);
    expect(() => nachzug('2026-10-12', null, attrappe({ netz: DRIFT2, angehaengt: ANGEHAENGT2, statusNach: ' M public/normtext/revisionen/OR.json\n' })))
      .toThrow(/ausserhalb der erlaubten Pfade/);
    expect(() => nachzug('2026-10-12', null, attrappe({ sauberVorher: false }))).toThrow(/nicht sauber/);
    expect(() => nachzug('heute', null, attrappe({}))).toThrow(/--datum/);
  });

  const NETZ_ROT = 'soft-law-snapshot ROT: fetchMitWiederholung: 4 Versuche erschöpft für https://www.gate.estv.admin.ch/x — The operation was aborted due to timeout\n';
  it('K1: Netzfehler im Snapshot ⇒ Warnung und gestoert, die übrigen Quellen werden trotzdem nachgezogen', () => {
    const w = attrappe({
      netz: DRIFT2,
      exit: { 'materialien:snapshot --quelle=seco': 1 },
      stderr: { 'materialien:snapshot --quelle=seco': `Warnung irgendwas\n${NETZ_ROT}` },
      angehaengt: [lauf('estv-mwst'), dok('ESTV-MWST-INFO-04')].join('\n') + '\n',
    });
    const e = nachzug('2026-10-12', null, w);
    expect(e.status).toBe('anfuegung');
    expect(e.quellen).toEqual(['estv-mwst']);
    expect(e.gestoert).toMatch(/^seco: fetchMitWiederholung: 4 Versuche erschöpft/);
    expect(w.verworfen).toBe(0);
    expect(e.widerspruch).toEqual([]); // seco wurde nicht geladen — kein Widerspruch
    expect(w.aufrufe.at(-1)).toBe('materialien:kaskade --datum=2026-10-12 --ohne-revisionen');
    expect(w.warnungen.join()).toContain('Störung beim Nachladen (seco) — nächster Lauf versucht erneut');
    expect(prText(e, '2026-10-12')).toContain('**Nicht nachgeladen (Störung, nächster Lauf erneut):** seco: ');
  });
  it('K1: scheitern alle Quellen am Netz ⇒ verworfen, status keine, keine Kaskade', () => {
    const w = attrappe({ netz: DRIFT2, exit: { 'materialien:snapshot': 1 }, stderr: { 'materialien:snapshot': NETZ_ROT } });
    const e = nachzug('2026-10-12', null, w);
    expect(e).toMatchObject({ status: 'keine', quellen: [], widerspruch: [] });
    expect(w.verworfen).toBe(1);
    expect(w.aufrufe.some((x) => x.startsWith('materialien:kaskade'))).toBe(false);
  });

  describe('ESTV-MWST in Portionen (Lauf 43880908675)', () => {
    const MWST = { status: 1, ausgabe: netz("ESTV-MWST: drift_token 'ESTV-MWST-BRANCHEN-INFO-24' abweichend (Manifest a ≠ live b) — Snapshot neu ziehen.") };
    const HEAD_OFFEN = ALT + lauf('estv-mwst', ['ESTV-MWST-INFO-07', 'ESTV-MWST-INFO-08']) + '\n';
    it('Rest bleibt offen: Warnung und PR-Text nennen ihn, kein Widerspruch', () => {
      const w = attrappe({ netz: MWST, angehaengt: [lauf('estv-mwst', ['ESTV-MWST-INFO-07']), dok('ESTV-MWST-BRANCHEN-INFO-24')].join('\n') + '\n' });
      const e = nachzug('2026-10-12', null, w);
      expect(w.aufrufe).toContain('materialien:snapshot --datum=2026-10-12 --quelle=estv-mwst --budget-minuten=228 --zuerst=ESTV-MWST-BRANCHEN-INFO-24');
      expect(e).toMatchObject({ status: 'anfuegung', offen: ['ESTV-MWST-INFO-07'], widerspruch: [], gestoert: null });
      expect(w.warnungen.at(-1)).toContain('1 Publikation(en) noch nicht nachgeladen');
      expect(prText(e, '2026-10-12')).toMatch(/ESTV-MWST noch offen.*ESTV-MWST-INFO-07/);
    });
    it('begonnener Vollabruf wird ohne neue Drift fortgesetzt; der kürzere Rest landet auch ohne Dokument-Änderung', () => {
      const w = attrappe({ head: HEAD_OFFEN, angehaengt: lauf('estv-mwst', ['ESTV-MWST-INFO-08']) + '\n' });
      const e = nachzug('2026-10-12', null, w);
      expect(w.aufrufe[1]).toBe('materialien:snapshot --datum=2026-10-12 --quelle=estv-mwst --budget-minuten=228');
      expect(e).toMatchObject({ status: 'anfuegung', offen: ['ESTV-MWST-INFO-08'], widerspruch: [] });
    });
    it('gleich langer, aber anderer Rest landet (sonst lüde der nächste Lauf das Geladene erneut)', () => {
      const e = nachzug('2026-10-12', null, attrappe({ head: HEAD_OFFEN, angehaengt: lauf('estv-mwst', ['ESTV-MWST-INFO-08', 'ESTV-MWST-INFO-11']) + '\n' }));
      expect(e).toMatchObject({ status: 'anfuegung', offen: ['ESTV-MWST-INFO-08', 'ESTV-MWST-INFO-11'] });
    });
    it('Fortsetzung ohne Fortschritt ⇒ verworfen; Quelle blind ⇒ kein Abruf', () => {
      const w = attrappe({ head: HEAD_OFFEN, angehaengt: lauf('estv-mwst', ['ESTV-MWST-INFO-07', 'ESTV-MWST-INFO-08']) + '\n' });
      const e = nachzug('2026-10-12', null, w);
      expect(e.status).toBe('keine');
      expect(e.gestoert).toContain('Zeitbudget reichte für keine offene Publikation'); // nie still
      expect(w.verworfen).toBe(1);
      const blind = attrappe({ head: HEAD_OFFEN, netz: { status: 1, ausgabe: netz('ESTV-MWST: Live-Inventar ROT — Timeout') } });
      expect(nachzug('2026-10-12', null, blind).offen).toHaveLength(2);
      expect(blind.aufrufe).toEqual(['check:materialien-netz']);
    });
    it('einzelne Publikation am Netz gescheitert (Snapshot Exit 0) ⇒ gestoert, driftende bleibt offen statt Widerspruch', () => {
      const w = attrappe({
        netz: MWST, angehaengt: [lauf('estv-mwst', ['ESTV-MWST-BRANCHEN-INFO-24']), dok('ESTV-MWST-INFO-02')].join('\n') + '\n',
        stderr: { 'materialien:snapshot --quelle=estv-mwst': 'soft-law-snapshot NETZ: ESTV-MWST-BRANCHEN-INFO-24: adapter-estv-mwst: https://a HTTP 503.\n' },
      });
      const e = nachzug('2026-10-12', null, w);
      expect(e.gestoert).toBe('estv-mwst: ESTV-MWST-BRANCHEN-INFO-24: adapter-estv-mwst: https://a HTTP 503.');
      expect(e.widerspruch).toEqual([]);
      expect(e.status).toBe('anfuegung');
    });
  });

  it('driftende Publikation offen, aber eine andere driftende ohne dok-Zeile geladen ⇒ Widerspruch', () => {
    const ids = ['ESTV-MWST-INFO-02', 'ESTV-MWST-INFO-03'];
    const e = nachzug('2026-10-12', null, attrappe({
      netz: { status: 1, ausgabe: netz(...ids.map((id) => `ESTV-MWST: drift_token '${id}' abweichend (Manifest a ≠ live b)`)) },
      angehaengt: lauf('estv-mwst', [ids[0]]) + '\n',
    }));
    expect(e.widerspruch).toEqual(['estv-mwst']);
    expect(rotGrund(e)).toMatch(/^Widerspruch estv-mwst: /);
  });

  it('M2: ESTV-MWST zurückgestellt ⇒ ein kurzer Versuch, Drift zuerst; gelingt er, ist der Lauf grün und der Zettel schliesst', () => {
    const w = attrappe({ netz: DRIFT_OHNE_STOERUNG, angehaengt: ANGEHAENGT2 });
    const e = nachzug('2026-10-12', null, w, true);
    expect(w.aufrufe).toContain(`materialien:snapshot --datum=2026-10-12 --quelle=estv-mwst --budget-minuten=${MWST_PROBE_MINUTEN} --zuerst=ESTV-MWST-INFO-04`);
    expect(MWST_PROBE_MINUTEN).toBeLessThanOrEqual(30);
    expect([rotGrund(e), echtesErgebnis(e)]).toEqual(['', true]);
    // nichts fällig ⇒ gar kein Abruf, Lauf grün, Zettel schliesst
    const leer = attrappe({});
    const ruhig = nachzug('2026-10-12', null, leer, true);
    expect(leer.aufrufe).toEqual(['check:materialien-netz']);
    expect([rotGrund(ruhig), echtesErgebnis(ruhig)]).toEqual(['', true]);
  });

  it('Programmfehler an einer Publikation (Snapshot Exit 0) ⇒ rot mit Grund, die übrigen landen, keine Störung', () => {
    const e = nachzug('2026-10-12', null, attrappe({
      netz: NUR_MWST, angehaengt: [lauf('estv-mwst', ['ESTV-MWST-INFO-07']), dok('ESTV-MWST-INFO-04')].join('\n') + '\n',
      stderr: { 'materialien:snapshot --quelle=estv-mwst': 'soft-law-snapshot DEFEKT: ESTV-MWST-INFO-07: x is not a function\n' },
    }));
    expect(e).toMatchObject({ status: 'anfuegung', widerspruch: [], gestoert: null });
    expect(rotGrund(e)).toBe('Programmfehler estv-mwst: ESTV-MWST-INFO-07: x is not a function');
    expect(stoerung(e)).toBeNull();
    expect(prText(e, '2026-10-12')).toContain('**Programmfehler (Lauf rot, Publikation bleibt offen):** estv-mwst: ESTV-MWST-INFO-07');
  });

  it('K1: Count-Gate im Snapshot ist eine Störung der Quelle, Schlüssel-Kollision ein Werkzeugfehler', () => {
    const mit = (grund: string) => attrappe({ netz: DRIFT2, exit: { 'materialien:snapshot': 1 }, stderr: { 'materialien:snapshot': `soft-law-snapshot ROT: ${grund}\n` } });
    const e = nachzug('2026-10-12', null, mit('adapter-seco: ARG nur 3 Artikel-PDFs (< 60) — Quell-Bruch? Snapshot NICHT schreiben.'));
    expect([e.status, rotGrund(e)]).toEqual(['keine', '']);
    expect(e.gestoert).toContain('ARG nur 3 Artikel-PDFs');
    expect(() => nachzug('2026-10-12', null, mit("adapter-seco: Key-Kollision 'X'"))).toThrow(/snapshot --quelle=seco rot/);
  });
  describe('Störungs-Zettel und Rot-Gründe', () => {
    const NF = { 'materialien:snapshot --quelle=estv-mwst': 1 };
    const NF_ERR = { 'materialien:snapshot --quelle=estv-mwst': 'soft-law-snapshot ROT: fetchMitWiederholung: 4 Versuche erschöpft für https://a — fetch failed\n' };
    const netzfehler = () => nachzug('2026-10-12', null, attrappe({ netz: NUR_MWST, exit: NF, stderr: NF_ERR }));
    const mitHinweis = (t: string) => nachzug('2026-10-12', null, attrappe({ netz: { status: 1, ausgabe: netz(t) } }));
    it('Störung: erster Lauf ⇒ anlegen, Zettel schon offen ⇒ kommentieren; nie rot', () => {
      expect(netzZettelAktion(netzfehler(), false)).toBe('anlegen');
      expect(netzZettelAktion(netzfehler(), true)).toBe('kommentieren');
      expect(rotGrund(netzfehler())).toBe('');
    });
    it('erfolgreicher Nachzug oder keine Drift schliesst einen offenen Zettel; ohne Zettel nichts', () => {
      const erfolg = nachzug('2026-10-12', null, attrappe({ netz: DRIFT_OHNE_STOERUNG, angehaengt: ANGEHAENGT2 }));
      const keineDrift = nachzug('2026-10-12', null, attrappe({}));
      expect(netzZettelAktion(erfolg, true)).toBe('schliessen');
      expect(netzZettelAktion(keineDrift, true)).toBe('schliessen');
      expect(netzZettelAktion(erfolg, false)).toBe('');
      expect(netzZettelAktion(keineDrift, false)).toBe('');
      // Eingabe «quellen» lässt etwas aus ⇒ keine Aussage darüber, Zettel bleibt
      expect(netzZettelAktion(nachzug('2026-10-12', ['seco'], attrappe({ netz: DRIFT_OHNE_STOERUNG, angehaengt: ANGEHAENGT2 })), true)).toBe('');
    });
    it('echtesErgebnis: nachgeladen oder keine Drift ja; alles gestört, ESTV-MWST blind, Filter-Auslassung nein', () => {
      expect(echtesErgebnis(nachzug('2026-10-12', null, attrappe({ netz: DRIFT2, angehaengt: ANGEHAENGT2 })))).toBe(true);
      expect(echtesErgebnis(nachzug('2026-10-12', null, attrappe({})))).toBe(true);
      expect(echtesErgebnis(netzfehler())).toBe(false);
      expect(echtesErgebnis(mitHinweis('ESTV-MWST: Live-Inventar ROT — Timeout'))).toBe(false);
      expect(echtesErgebnis(nachzug('2026-10-12', ['edoeb'], attrappe({ netz: DRIFT2 })))).toBe(false);
    });
    it('A2: bei Rückstellung zählt ein Versuch ohne geladene Publikation nicht als Ergebnis, auch neben einer anderen Quelle', () => {
      const leer = { 'materialien:snapshot --quelle=estv-mwst': 'soft-law-snapshot NETZ: ESTV-MWST-INFO-04: x\nsoft-law-snapshot LEER: keine Publikation geladen\n' };
      const o = { netz: DRIFT_OHNE_STOERUNG, angehaengt: [lauf('seco'), dok('SECO-NEU'), lauf('estv-mwst', ['ESTV-MWST-INFO-04'])].join('\n') + '\n' };
      for (const w of [attrappe({ ...o, stderr: leer }), attrappe({ ...o, exit: NF, stderr: NF_ERR })]) {
        const e = nachzug('2026-10-12', null, w);
        expect(e.mwstLeer).toBe(true);
        expect([echtesErgebnis(e, true), echtesErgebnis(e, false)]).toEqual([false, true]);
      }
      const geladen = nachzug('2026-10-12', null, attrappe({ netz: DRIFT_OHNE_STOERUNG, angehaengt: ANGEHAENGT2 }));
      expect(echtesErgebnis(geladen, true)).toBe(true);
    });
    it('jeder Hinweis des Netz-Tors ist eine Störung — auch neben erfolgreich nachgezogenen Quellen', () => {
      for (const t of ['ESTV-MWST: Live-Inventar ROT — Timeout', 'SECO: Live-Crawl ROT — x', "ESTV-MWST: Publikation 'ESTV-MWST-INFO-02' nicht lesbar — x", 'ESTV-MWST: Stand-Probe ESTV-MWST-INFO-04 tot (HTTP 500) — Snapshot neu ziehen.']) {
        expect(stoerung(mitHinweis(t))).toBe(t);
        expect(netzZettelAktion(mitHinweis(t), false)).toBe('anlegen');
        expect(rotGrund(mitHinweis(t))).toBe('');
      }
      expect(netzZettelAktion(nachzug('2026-10-12', null, attrappe({ netz: DRIFT2, angehaengt: ANGEHAENGT2 })), false)).toBe('anlegen');
    });
    it('Werkzeugdefekt im Netz-Tor (Schlüssel-Kollision, 9.11.2026 noch grün) ⇒ rot, kein Störungs-Zettel, übrige Quellen laufen', () => {
      const t = "estv-ks: Arbiter-Fehler — adapter-estv-ks: Key-Kollision 'ESTV-KS-DBG-37A'";
      const e = nachzug('2026-10-12', null, attrappe({
        netz: { status: 1, ausgabe: netz(t, "SECO: neues Dokument 'SECO-NEU' live, fehlt im Manifest") }, angehaengt: [lauf('seco'), dok('SECO-NEU')].join('\n') + '\n',
      }));
      expect(e).toMatchObject({ status: 'anfuegung', quellen: ['seco'] });
      expect(rotGrund(e)).toBe(t);
      expect(stoerung(e)).toBeNull();
    });
  });

  it('PR-Text nennt Status, Quellen-Tabelle und Hinweise', () => {
    const e = nachzug('2026-10-12', null, attrappe({ netz: DRIFT2, angehaengt: ANGEHAENGT2 }));
    const t = prText(e, '2026-10-12');
    expect(t).toContain('| seco | SECO-NEU |');
    expect(t).toContain('Live-Crawl ROT');
  });
});

describe('CLI nachzug-run.ts — Werkzeugfehler ⇒ Exit ≠ 0', () => {
  it('ohne --datum endet der Runner mit Exit 1 (vor jedem Netz-Zugriff)', () => {
    const r = spawnSync('npx', ['vite-node', 'scripts/materialien/nachzug-run.ts', '--', '--quellen=bger'], { cwd: ROOT, encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('Werkzeugfehler');
  }, 60_000);

  /**
   * Runner mit Ersatz-npm (nie Netz; Exit `npmExit`): Protokoll der npm-Aufrufe + Prozess-Ergebnis.
   * cwd = frisches, sauberes git-Repo — unabhängig vom Arbeitsbaum (die Tor-Stufe des Bots fährt
   * diese Datei auf einem nachgeführten, also schmutzigen Stand).
   */
  function runner(env: Record<string, string>, npmExit: number | string = 2, zustand = '') {
    const dir = mkdtempSync(join(tmpdir(), 'mat-nr-'));
    const log = join(dir, 'log');
    writeFileSync(join(dir, 'npm'), `#!/usr/bin/env bash\necho "$*" >> "${log}"\nexit ${npmExit}\n`);
    chmodSync(join(dir, 'npm'), 0o755);
    const repo = join(dir, 'repo');
    mkdirSync(repo);
    for (const p of ERLAUBTE_PFADE) {
      const datei = join(repo, p.endsWith('/') ? `${p}x.json` : p);
      mkdirSync(dirname(datei), { recursive: true });
      writeFileSync(datei, '');
    }
    writeFileSync(join(repo, 'bibliothek/register/soft-law-zustand.jsonl'), zustand);
    for (const a of [['init', '-q'], ['add', '-A'], ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-qm', 't']]) spawnSync('git', a, { cwd: repo });
    const r = spawnSync(join(ROOT, 'node_modules/.bin/vite-node'), [join(ROOT, 'scripts/materialien/nachzug-run.ts'), '--', '--datum=2026-10-12'], {
      cwd: repo, encoding: 'utf8',
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, GITHUB_OUTPUT: join(dir, 'out'), GITHUB_STEP_SUMMARY: '', ...env },
    });
    return { r, npm: existsSync(log) ? readFileSync(log, 'utf8') : '', out: existsSync(join(dir, 'out')) ? readFileSync(join(dir, 'out'), 'utf8') : '' };
  }
  it('B1: offener Bot-PR ⇒ Abbruch VOR jedem npm-/Netz-Aufruf, Exit 0, aber sichtbar: Alter des PR in Zettel und Zusammenfassung', () => {
    for (const [zettel, env] of [
      ['kommentieren\nnetzzettel=7', { AUSLOESER: 'schedule', OFFENE_PRS: 'chore/materialien-nachzug-2026-10-05 2026-10-05', NETZ_ZETTEL: '7' }],
      ['anlegen\nnetzzettel=', { AUSLOESER: 'workflow_dispatch', OFFENE_PRS: 'feat/x 2026-01-01\nchore/materialien-nachzug-2026-10-05 2026-10-05', NETZ_ZETTEL: '' }],
    ] as const) {
      const summe = join(mkdtempSync(join(tmpdir(), 'mat-su-')), 's.md');
      const { r, npm, out } = runner({ ROT_ZETTEL: '', RUECKSTELLUNG: '', GITHUB_STEP_SUMMARY: summe, ...env });
      expect(r.status).toBe(0);
      const grund = 'Nachzug-PR noch offen (chore/materialien-nachzug-2026-10-05, seit 7 Tagen) — erst prüfen und landen oder schliessen; bis dahin ruht der Nachzug aller Quellen.';
      expect(r.stdout).toContain(`::warning::Materialien-Nachzug übersprungen — ${grund}`);
      expect(npm).toBe('');
      expect(out).toBe(`status=keine\nquellen=\nrot=\nzettel=${zettel}\nstoerung=${grund}\nergebnis=\n`);
      expect(readFileSync(summe, 'utf8')).toContain(grund);
    }
  }, 60_000);
  it('Zettel: Runner gibt Nummern und Aktion aus — keine Drift ⇒ zettel=schliessen, ergebnis=echt', () => {
    const { r, npm, out } = runner({ AUSLOESER: 'schedule', OFFENE_PRS: '', ROT_ZETTEL: '23', RUECKSTELLUNG: '23', NETZ_ZETTEL: '17' }, 0);
    expect(r.status).toBe(0);
    expect(npm.trim()).toBe('run check:materialien-netz');
    expect(out).toContain('status=keine\n');
    expect(out).toContain('rot=\nzettel=schliessen\nnetzzettel=17\nstoerung=\nergebnis=echt\nrotzettel=23\nrueckstellung=23\nmwst=\n');
  }, 60_000);
  it('offener Bot-PR UND offener Rot-Zettel ⇒ übersprungen, aber ROT (nie grün stillgelegt), kein npm', () => {
    const { r, npm } = runner({ AUSLOESER: 'schedule', OFFENE_PRS: 'chore/materialien-nachzug-2026-10-05 2026-10-05', ROT_ZETTEL: '23', RUECKSTELLUNG: '', NETZ_ZETTEL: '' });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('Rot-Zettel #23 offen und Nachzug-PR noch offen');
    expect(npm).toBe('');
  }, 60_000);
  it('Rückstellung verkürzt ESTV-MWST nur bei schedule; ein Rot-Zettel ohne sie verkürzt nichts; begonnener Abruf steht als Ausgabe', () => {
    const rest = JSON.stringify({ typ: 'lauf', quelle: 'estv-mwst', abgerufen: '2026-10-05', indexSha: 'x', offen: ['ESTV-MWST-INFO-07'] }) + '\n';
    const env = { OFFENE_PRS: '', ROT_ZETTEL: '23', NETZ_ZETTEL: '' };
    const minuten = (e: Record<string, string>) => {
      const { npm, out } = runner({ ...env, ...e }, 0, rest);
      expect(out).toMatch(/^mwst=begonnen$/m);
      expect(out.trim().split('\n').at(-1)).toBe('mwst=geladen'); // GitHub nimmt die letzte Angabe
      return Number(/--quelle=estv-mwst --budget-minuten=(\d+)/.exec(npm)![1]);
    };
    expect(minuten({ AUSLOESER: 'schedule', RUECKSTELLUNG: '23' })).toBe(MWST_PROBE_MINUTEN);
    expect(minuten({ AUSLOESER: 'schedule', RUECKSTELLUNG: '' })).toBeGreaterThan(200);
    expect(minuten({ AUSLOESER: 'workflow_dispatch', RUECKSTELLUNG: '23' })).toBeGreaterThan(200);
  }, 60_000);
  it('A2: leerer kurzer Versuch ⇒ ergebnis leer (kein zettel-gruen) und mwst leer (zettel-rot lässt die Rückstellung stehen)', () => {
    const rest = JSON.stringify({ typ: 'lauf', quelle: 'estv-mwst', abgerufen: '2026-10-05', indexSha: 'x', offen: ['ESTV-MWST-INFO-07'] }) + '\n';
    const leer = '$([ "$2" = materialien:snapshot ] && echo "soft-law-snapshot LEER: keine Publikation geladen" >&2; echo 0)';
    for (const [rueck, ergebnis, mwst] of [['23', '', ''], ['', 'echt', 'geladen']]) {
      const { r, out } = runner({ AUSLOESER: 'schedule', OFFENE_PRS: '', ROT_ZETTEL: '23', RUECKSTELLUNG: rueck, NETZ_ZETTEL: '' }, leer, rest);
      expect(r.status).toBe(0);
      expect(out).toContain(`\nergebnis=${ergebnis}\n`);
      expect(out.trimEnd().split('\n').at(-1)).toBe(`mwst=${mwst}`);
    }
  }, 60_000);
  it('stürzt der MWST-Snapshot ab, steht mwst=begonnen als letzte Angabe (Grundlage der Rückstellung)', () => {
    const rest = JSON.stringify({ typ: 'lauf', quelle: 'estv-mwst', abgerufen: '2026-10-05', indexSha: 'x', offen: ['ESTV-MWST-INFO-07'] }) + '\n';
    const { r, out } = runner({ AUSLOESER: 'schedule', OFFENE_PRS: '', ROT_ZETTEL: '', RUECKSTELLUNG: '', NETZ_ZETTEL: '' }, '$([ "$2" = materialien:snapshot ] && echo 1 || echo 0)', rest);
    expect(r.status).toBe(1);
    expect(out).toBe('mwst=begonnen\n');
  }, 60_000);
  it('B1: AUSLOESER ohne OFFENE_PRS/ROT_ZETTEL/RUECKSTELLUNG/NETZ_ZETTEL ⇒ Werkzeugfehler (Verdrahtung kaputt), kein npm', () => {
    const faelle: Record<string, string>[] = [
      { AUSLOESER: 'schedule' },
      { AUSLOESER: 'schedule', OFFENE_PRS: '', ROT_ZETTEL: '', RUECKSTELLUNG: '' },
      { AUSLOESER: 'schedule', OFFENE_PRS: '', RUECKSTELLUNG: '', NETZ_ZETTEL: '' },
      { AUSLOESER: 'schedule', OFFENE_PRS: '', ROT_ZETTEL: '', NETZ_ZETTEL: '' },
    ];
    for (const env of faelle) {
      const { r, npm } = runner(env);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain('nicht verdrahtet');
      expect(npm).toBe('');
    }
  }, 60_000);
});

describe('kaskade-run.ts --ohne-revisionen (gegen Ersatz-npm)', () => {
  function glieder(...extra: string[]): string[] {
    const dir = mkdtempSync(join(tmpdir(), 'mat-ks-'));
    const log = join(dir, 'log');
    writeFileSync(join(dir, 'npm'), `#!/usr/bin/env bash\necho "$*" >> "${log}"\nexit 0\n`);
    chmodSync(join(dir, 'npm'), 0o755);
    const r = spawnSync(join(ROOT, 'node_modules/.bin/vite-node'), ['scripts/materialien/kaskade-run.ts', '--', '--datum=2026-10-12', ...extra], {
      cwd: ROOT, encoding: 'utf8', env: { ...process.env, PATH: `${dir}:${process.env.PATH}` },
    });
    expect(r.status).toBe(0);
    return readFileSync(log, 'utf8').trim().split('\n').map((z) => z.split(' ')[1]);
  }
  it('ohne Schalter alle vier Glieder, mit Schalter genau normtext:revisionen weg — Reihenfolge sonst gleich', () => {
    expect(glieder()).toEqual(['materialien', 'normtext:revisionen', 'normtext:churn-reset', 'entstehung:projektion-kaskade']);
    expect(glieder('--ohne-revisionen')).toEqual(['materialien', 'normtext:churn-reset', 'entstehung:projektion-kaskade']);
  }, 60_000);
});

describe('Risikopfad', () => {
  it('Bot-Dateien sind gegenprüfungspflichtig (istRisikoPfad ∧ behalten)', () => {
    for (const p of ['scripts/materialien/nachzug.ts', 'scripts/materialien/nachzug-run.ts', 'scripts/materialien/kaskade-run.ts']) {
      expect(istRisikoPfad(p)).toBe(true);
      expect(behalten(p)).toBe(true);
    }
  });
});

// ── Workflow-Struktur ────────────────────────────────────────────────────────────────────────
const WORKFLOW = join(ROOT, '.github/workflows/materialien-nachzug.yml');
// Die Bash-Rümpfe der Stufen liegen seit 6.10.2026 im Skript (Steuerflächen-Deckel); die Tests
// fahren sie über die run-Zeile des Workflows, die if:-Ausdrücke weiter direkt aus dem Workflow.
const STUFEN = join(ROOT, 'scripts/materialien/nachzug-stufen.sh');
const SKRIPT = readFileSync(STUFEN, 'utf8');

/** Zeilen des Schritts mit dem gegebenen Namens-Anfang bis zum nächsten Schritt. */
function schritt(yml: string, schrittName: string): string {
  const zeilen = yml.split('\n');
  const i = zeilen.findIndex((z) => z.includes(`- name: ${schrittName}`));
  if (i < 0) throw new Error(`Schritt «${schrittName}» fehlt`);
  const ende = zeilen.findIndex((z, k) => k > i && /^\s+- (name|uses|run): /.test(z));
  return zeilen.slice(i, ende < 0 ? undefined : ende).join('\n');
}
/** Stufe im Skript, die der Schritt aufruft — genau `run: bash scripts/materialien/nachzug-stufen.sh <stufe>`. */
function stufe(yml: string, schrittName: string): string {
  const m = /^\s+run: bash scripts\/materialien\/nachzug-stufen\.sh ([\w-]+)$/m.exec(schritt(yml, schrittName));
  if (!m) throw new Error(`Schritt «${schrittName}» ruft nachzug-stufen.sh nicht auf`);
  return m[1];
}
/** case-Zweig der Stufe im Skript, entrückt (für Text-Assertions). */
function zweig(name: string): string {
  const m = new RegExp(`^  ${name}\\)\\n([\\s\\S]*?)^    ;;$`, 'm').exec(SKRIPT);
  if (!m) throw new Error(`Stufe «${name}» fehlt im Skript`);
  return m[1].split('\n').map((z) => z.slice(4)).join('\n');
}
/** Rumpf des Schritts im Skript ausführen (bash, nur die übergebene Umgebung). */
function fahreSchritt(yml: string, schrittName: string, env: Record<string, string>) {
  return spawnSync('bash', [STUFEN, stufe(yml, schrittName)], { encoding: 'utf8', env });
}

describe('Workflow materialien-nachzug.yml', () => {
  const yml = readFileSync(WORKFLOW, 'utf8');

  it('Takt, Eingaben, Concurrency, minimale Rechte, Timeout', () => {
    expect(yml).toContain("- cron: '43 2 * * 1'");
    expect(yml).toMatch(/workflow_dispatch:\n\s+inputs:\n\s+quellen:/);
    expect(yml).toMatch(/trockenlauf:[\s\S]*?type: boolean/);
    expect(yml).toMatch(/concurrency:\n\s+group: materialien-nachzug\n\s+cancel-in-progress: false/);
    expect(yml).toMatch(/^permissions: \{\}$/m);
    expect(yml).toMatch(/permissions:\n\s+contents: write\n\s+pull-requests: write\n[\s\S]*?actions: write\n[\s\S]*?issues: write\n/);
    expect(yml).toContain('timeout-minutes: 300');
    expect(yml).toMatch(/name: Nachzug \+ Rauschschutz\n\s+id: lauf\n(?:\s+#.*\n)*\s+timeout-minutes: 270\n/);
    expect(MWST_LADEN_BIS_MINUTE).toBeLessThan(270);
    expect(MWST_LADEN_BIS_MINUTE).toBeGreaterThanOrEqual(190 + 30); // Bedarf eines Vollabrufs samt Reserve
    expect(300).toBeLessThan(360); // GitHub-Grenze je Job
    expect(zweig(stufe(yml, 'Nachzug + Rauschschutz'))).toContain('npm run materialien:nachzug -- --datum=');
  });

  it('jede Stufe ruft genau ihren Rumpf im Skript; RUN_URL und DATUM kommen aus dem Workflow', () => {
    const soll: Record<string, string> = {
      'Nachzug + Rauschschutz': 'lauf', 'Störungs-Zettel pflegen': 'netz-zettel', 'Tore auf dem nachgeführten Stand': 'tore',
      'Trockenlauf': 'trocken', 'PR eröffnen': 'pr', 'Lauf rot färben': 'rot',
      'Bei Rot — Rot-Zettel': 'zettel-rot', 'Grün mit echtem Ergebnis': 'zettel-gruen',
    };
    for (const [name, sub] of Object.entries(soll)) expect(stufe(yml, name)).toBe(sub);
    expect(yml.match(/run: bash scripts\/materialien\/nachzug-stufen\.sh /g)).toHaveLength(Object.keys(soll).length);
    expect(yml).toMatch(/^ {6}RUN_URL: \$\{\{ github\.server_url \}\}\/\$\{\{ github\.repository \}\}\/actions\/runs\/\$\{\{ github\.run_id \}\}$/m);
    for (const name of ['Nachzug + Rauschschutz', 'PR eröffnen']) expect(schritt(yml, name)).toContain('DATUM: ${{ steps.datum.outputs.iso }}');
  });

  it('nie Auto-Merge; Token-Fallback; CI per workflow_dispatch angestossen', () => {
    expect(yml + SKRIPT).not.toMatch(/gh pr merge|--auto\b/);
    expect(schritt(yml, 'PR eröffnen')).toContain('GH_TOKEN: ${{ secrets.AUTOMERGE_TOKEN || github.token }}');
    expect(zweig(stufe(yml, 'PR eröffnen'))).toContain('gh workflow run ci.yml --ref "$branch"');
  });

  it('S1: rote Stufe — Rot-Grund ODER (Nachzug ∧ Tore rot); Werkzeugfehler färbt über die Stufe selbst', () => {
    const zeilen = yml.split('\n');
    const i = zeilen.findIndex((z) => z.includes('- name: Lauf rot färben'));
    expect(i).toBeGreaterThan(0);
    const ausdruck = /^\s+if: (.+)$/.exec(zeilen[i + 1])![1];
    // Mini-Auswerter für genau diese GitHub-Ausdrucksform (Ausgaben sind Strings, '' = nicht gesetzt).
    const wahr = (ctx: Record<string, Record<string, string>>): boolean => {
      const js = ausdruck
        .replace(/steps\.(\w+)\.outputs\.(\w+)/g, (_, st: string, k: string) => JSON.stringify(ctx[st]?.[k] ?? ''))
        .replace(/([!=])=/g, '$1==');
      expect(js).toMatch(/^[\s"'\w,()|&!=-]*$/);
      return new Function(`return (${js});`)() as boolean;
    };
    const lauf = (status: string, rot = '') => ({ status, rot });
    expect(wahr({ lauf: lauf('keine', 'seco') })).toBe(true); // Widerspruch, Tore übersprungen
    expect(wahr({ lauf: lauf('anfuegung', 'estv-mwst'), tore: { rc: '0' } })).toBe(true);
    expect(wahr({ lauf: lauf('anfuegung'), tore: { rc: '1' } })).toBe(true);
    expect(wahr({ lauf: lauf('pruefen'), tore: { rc: '1' } })).toBe(true);
    expect(wahr({ lauf: lauf('pruefen'), tore: { rc: '0' } })).toBe(false);
    expect(wahr({ lauf: lauf('keine') })).toBe(false); // nichts zu tun / Netzfehler / Vorprüfung
    // Eine Störung färbt nie rot, auch nicht beim zweiten Mal.
    for (const zettel of ['anlegen', 'kommentieren', 'schliessen']) expect(wahr({ lauf: { status: 'keine', rot: '', zettel } })).toBe(false);
    // Werkzeugfehler: Exit 1 der Stufe «Nachzug» färbt den Lauf selbst — nichts darf das schlucken.
    expect(yml + SKRIPT).not.toMatch(/continue-on-error/);
    expect(zeilen[zeilen.findIndex((z) => z.includes('- name: Nachzug + Rauschschutz')) + 1]).toMatch(/^\s+id: lauf$/);
    expect(zweig(stufe(yml, 'Nachzug + Rauschschutz'))).toMatch(/^set -euo pipefail$/m);
  });

  it('B1/B2: Stufe «Nachzug» holt offene PR-Köpfe, Rot- und Störungs-Zettel VOR dem Bot-Aufruf und reicht sie durch', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mat-vp-'));
    const log = join(dir, 'log');
    writeFileSync(join(dir, 'gh'), `#!/usr/bin/env bash
echo "gh $*" >> "${log}"
if [ "$1 $2" = "pr list" ]; then printf 'feat/x 2026-10-01\\nchore/materialien-nachzug-2026-10-05 2026-10-05\\n'; fi
case "$*" in *'labels=alarm:materialien-nachzug-netz&'*) echo 17 ;; *'labels=alarm:materialien-nachzug&'*) echo 23 ;; *'labels=alarm:materialien-nachzug,${RUECKSTELL_LABEL}&'*) echo 24 ;; esac
`);
    writeFileSync(join(dir, 'npm'), `#!/usr/bin/env bash\necho "npm $* | $AUSLOESER | $ROT_ZETTEL | $RUECKSTELLUNG | $NETZ_ZETTEL | $OFFENE_PRS" >> "${log}"\n`);
    for (const n of ['gh', 'npm']) chmodSync(join(dir, n), 0o755);
    const r = fahreSchritt(yml, 'Nachzug + Rauschschutz', { PATH: `${dir}:${process.env.PATH}`, QUELLEN: '', AUSLOESER: 'schedule', DATUM: '2026-10-12', GITHUB_REPOSITORY: 'o/r' });
    expect(r.status).toBe(0);
    const z = readFileSync(log, 'utf8').trim().split('\n');
    expect(z[0]).toMatch(/^gh pr list --state open --limit \d+ --json headRefName,createdAt --jq \.\[\]\|\.headRefName\+" "\+\.createdAt\[0:10\]$/);
    expect(z[1]).toBe(`gh api repos/o/r/issues?labels=${ROT_ZETTEL_LABEL}&state=open&creator=github-actions%5Bbot%5D -q [.[]|select(.pull_request|not)][0].number // empty`);
    expect(z[2]).toContain(`labels=${ROT_ZETTEL_LABEL},${RUECKSTELL_LABEL}&state=open&creator=github-actions%5Bbot%5D `);
    expect(z[3]).toBe(`gh api repos/o/r/issues?labels=${NETZ_ZETTEL_LABEL}&state=open&creator=github-actions%5Bbot%5D -q [.[]|select(.pull_request|not)][0].number // empty`);
    expect(z[4]).toBe('npm run materialien:nachzug -- --datum=2026-10-12 --quellen= | schedule | 23 | 24 | 17 | feat/x 2026-10-01');
    expect(z[5]).toBe('chore/materialien-nachzug-2026-10-05 2026-10-05');
    expect(yml).toMatch(/AUSLOESER: \$\{\{ github\.event_name \}\}/);
    expect(zweig(stufe(yml, 'PR eröffnen'))).toContain(`branch="${NACHZUG_ZWEIG_PRAEFIX}\${DATUM}"`);
  });

  describe('Störungs-Zettel-Stufe gegen Ersatz-gh', () => {
    function zettel(aktion: string, ghExit = 0) {
      const dir = mkdtempSync(join(tmpdir(), 'mat-zt-'));
      const log = join(dir, 'log');
      writeFileSync(join(dir, 'gh'), `#!/usr/bin/env bash\necho "gh $1 $2 $3 $4 $5" >> "${log}"\nexit ${ghExit}\n`);
      chmodSync(join(dir, 'gh'), 0o755);
      const r = fahreSchritt(yml, 'Störungs-Zettel pflegen', { PATH: `${dir}:${process.env.PATH}`, AKTION: aktion, NR: '17', STOERUNG: 'estv-mwst: x', RUN_URL: 'https://x/1' });
      return { status: r.status, out: r.stdout, aufrufe: existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : [] };
    }
    it('M3: Stufe läuft nach dem PR und auch, wenn er scheitert; scheitert sie selbst, ist der Abruf schon gelandet und der Lauf rot', () => {
      const namen = [...yml.matchAll(/- name: (.+)$/gm)].map((m) => m[1].split(' ')[0]);
      expect(namen.indexOf('Störungs-Zettel')).toBeGreaterThan(namen.indexOf('PR'));
      expect(namen.indexOf('Bei')).toBeGreaterThan(namen.indexOf('Störungs-Zettel'));
      const s = schritt(yml, 'Störungs-Zettel pflegen');
      expect(s).toContain("        if: ${{ !cancelled() && steps.lauf.outputs.zettel != '' && !inputs.trockenlauf }}\n");
      expect(s).toContain('GH_TOKEN: ${{ github.token }}');
    });
    it('anlegen ⇒ Label + Zettel mit Label; kommentieren ⇒ Kommentar auf #NR; schliessen ⇒ close #NR', () => {
      const a = zettel('anlegen');
      expect(a.status).toBe(0);
      expect(a.aufrufe[0]).toBe(`gh label create ${NETZ_ZETTEL_LABEL} --color FBCA04`);
      expect(a.aufrufe[1]).toBe(`gh issue create --label ${NETZ_ZETTEL_LABEL} --title`);
      const k = zettel('kommentieren').aufrufe;
      expect(k).toHaveLength(1);
      expect(k[0]).toMatch(/^gh issue comment 17 --body Weiterhin nicht nachgeführt am \d{4}-\d{2}-\d{2}: estv-mwst: x\. Lauf: https:\/\/x\/1$/);
      expect(zettel('schliessen').aufrufe[0]).toBe('gh issue close 17 --reason completed');
    });
    it('FAIL-SAFE: Anlegen/Kommentieren scheitert ⇒ rot; Schliessen scheitert ⇒ Warnung; unbekannte Aktion ⇒ rot', () => {
      expect(zettel('anlegen', 1).status).toBe(1);
      expect(zettel('kommentieren', 1).status).toBe(1);
      const s = zettel('schliessen', 1);
      expect(s.status).toBe(0);
      expect(s.out).toContain('::warning::Störungs-Zettel-Schliessen gescheitert');
      expect(zettel('loeschen').status).toBe(1);
    });
  });

  describe('Zettel-Schritte: wann sie laufen; trockenlauf fasst keine an', () => {
    interface Kontext { out?: Record<string, string>; job?: 'success' | 'failure'; trockenlauf?: boolean }
    /** `if:` des Schritts auswerten; ohne Status-Funktion gilt implizit success() (Actions-Semantik). */
    const laeuft = (name: string, k: Kontext): boolean => {
      const ausdruck = /^\s+if: (.+)$/m.exec(schritt(yml, name))![1];
      const job = k.job ?? 'success';
      const js = ausdruck
        .replace(/steps\.lauf\.outputs\.(\w+)/g, (_, x: string) => JSON.stringify(k.out?.[x] ?? ''))
        .replace(/inputs\.trockenlauf/g, String(!!k.trockenlauf))
        .replace(/success\(\)/g, String(job === 'success'))
        .replace(/failure\(\)/g, String(job === 'failure'))
        .replace(/cancelled\(\)/g, 'false')
        .replace(/([!=])=/g, '$1==');
      expect(js).toMatch(/^[\s"'\w,()|&!=-]*$/);
      const wert = new Function(`return (${js});`)() as boolean;
      return /\b(success|failure|cancelled)\(\)/.test(ausdruck) ? wert : job === 'success' && wert;
    };
    const ROT = 'Bei Rot — Rot-Zettel', GRUEN = 'Grün mit echtem Ergebnis';
    it('Rot-Zettel entsteht bei jedem roten oder abgebrochenen Lauf', () => {
      expect(schritt(yml, ROT)).toContain('if: (failure() || cancelled()) && !inputs.trockenlauf\n');
      expect(laeuft(ROT, { job: 'failure' })).toBe(true);
      expect(laeuft(ROT, { job: 'success' })).toBe(false);
      expect(laeuft(ROT, { job: 'failure', trockenlauf: true })).toBe(false);
    });
    it('er schliesst nur bei grünem Lauf mit echtem Ergebnis', () => {
      const out = { ergebnis: 'echt', rotzettel: '23' };
      expect(laeuft(GRUEN, { out })).toBe(true);
      expect(laeuft(GRUEN, { out, job: 'failure' })).toBe(false);
      expect(laeuft(GRUEN, { out, trockenlauf: true })).toBe(false);
      expect(laeuft(GRUEN, { out: { ...out, ergebnis: '' } })).toBe(false);
      expect(laeuft(GRUEN, { out: { ...out, rotzettel: '' } })).toBe(false);
    });
  });

  it('Stufe «Lauf rot färben» endet für jeden Grund mit Exit 1 und ::error:: (GP Delta 3, T1)', () => {
    const faelle: Array<[Record<string, string>, RegExp]> = [
      [{ ROT: 'Widerspruch seco: x', TORE: '0' }, /::error::Widerspruch seco/],
      [{ ROT: '', TORE: '1' }, /::error::Tore auf dem nachgeführten Materialien-Stand rot/],
    ];
    for (const [env, meldung] of faelle) {
      const r = fahreSchritt(yml, 'Lauf rot färben', { PATH: process.env.PATH ?? '', ...env });
      expect(r.status).toBe(1);
      expect(r.stdout).toMatch(meldung);
    }
  });

  describe('Rot-Zettel-Stufen gegen Ersatz-gh', () => {
    function fahre(name: string, env: Record<string, string>, ghExit = 0, offen = '') {
      const dir = mkdtempSync(join(tmpdir(), 'mat-pz-'));
      const log = join(dir, 'log');
      writeFileSync(join(dir, 'gh'), `#!/usr/bin/env bash\necho "gh $1 $2 $3 $4 $5" >> "${log}"\nif [ "$1" = api ]; then echo "${offen}"; fi\nexit ${ghExit}\n`);
      chmodSync(join(dir, 'gh'), 0o755);
      const r = fahreSchritt(yml, name, { PATH: `${dir}:${process.env.PATH}`, RUN_URL: 'https://x/1', GITHUB_REPOSITORY: 'o/r', LAUF: 'success', ROT: '', TORE: '', NR: '23', ...env });
      return { status: r.status, out: r.stdout, aufrufe: existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : [] };
    }
    const ROT = 'Bei Rot — Rot-Zettel';
    it('kein offener Zettel ⇒ Label + Zettel mit Grund und Quittungs-Hinweis; offener ⇒ Kommentar', () => {
      const a = fahre(ROT, { LAUF: 'failure' });
      expect(a.status).toBe(0);
      expect(a.aufrufe[1]).toBe(`gh label create ${ROT_ZETTEL_LABEL} --color D93F0B`);
      expect(a.aufrufe[2]).toBe(`gh issue create --label ${ROT_ZETTEL_LABEL} --title`);
      const k = fahre(ROT, { ROT: 'Widerspruch seco' }, 0, '41');
      expect(k.aufrufe[1]).toMatch(/^gh issue comment 41 --body Lauf ROT am \d{4}-\d{2}-\d{2}: Widerspruch seco; Der nächste geplante Lauf versucht es wieder/);
    });
    it('M2: Rückstell-Label nur, wenn ein begonnener MWST-Abruf am Defekt verloren ging; sonst weg oder unverändert', () => {
      const label = (env: Record<string, string>, offen = '41') =>
        fahre(ROT, env, 0, offen).aufrufe.filter((a) => a.startsWith('gh issue edit')).map((a) => a.replace(`-label ${RUECKSTELL_LABEL}`, ''));
      const setzt = ['gh issue edit 41 --add'], entfernt = ['gh issue edit 41 --remove'];
      expect(label({ LAUF: 'failure', MWST: 'begonnen' })).toEqual(setzt);
      expect(label({ LAUF: 'cancelled', MWST: 'begonnen' })).toEqual(setzt);
      expect(label({ MWST: 'widerspruch', PR: 'success' })).toEqual(setzt);
      expect(label({ MWST: 'geladen', TORE: '1', PR: 'failure' })).toEqual(setzt);
      // gh, npm ci, andere Quelle: MWST nie begonnen ⇒ Label unverändert
      expect(label({ LAUF: 'failure', MWST: '', RUECKSTELLUNG: '41' })).toEqual([]);
      expect(label({ LAUF: 'skipped' })).toEqual([]);
      // PR-Schritt: erst beim zweiten roten Lauf in Folge
      expect(label({ MWST: 'geladen', TORE: '0', PR: 'failure' }, '')).toEqual([]);
      expect(label({ MWST: 'geladen', TORE: '0', PR: 'failure' })).toEqual(setzt);
      // geladen und gelandet, rot aus anderem Grund (Entwurf mit roten Toren, Zettel-Stufe): Rückstellung endet
      expect(label({ MWST: 'geladen', TORE: '1', PR: 'success', RUECKSTELLUNG: '41' })).toEqual(entfernt);
      expect(label({ MWST: 'geladen', TORE: '0', PR: 'success' })).toEqual([]);
      for (const k of ['PR: ${{ steps.pr.outcome }}', 'MWST: ${{ steps.lauf.outputs.mwst }}', 'RUECKSTELLUNG: ${{ steps.lauf.outputs.rueckstellung }}']) expect(schritt(yml, ROT)).toContain(k);
      expect(schritt(yml, 'PR eröffnen')).toMatch(/^\s+id: pr$/m);
    });
    it('FAIL-SAFE: Pflege scheitert ⇒ rot; Schliessen scheitert ⇒ Warnung', () => {
      expect(fahre(ROT, { LAUF: 'failure' }, 1).status).toBe(1);
      const s = fahre('Grün mit echtem Ergebnis', {}, 1);
      expect(s.status).toBe(0);
      expect(s.out).toContain('::warning::Rot-Zettel-Schliessen gescheitert');
      expect(fahre('Grün mit echtem Ergebnis', {}).aufrufe[0]).toBe('gh issue close 23 --reason completed');
    });
  });

  it('Staging = genau ERLAUBTE_PFADE (eine Liste, zwei Leser)', () => {
    const m = /git add -A -- (.+)$/m.exec(zweig(stufe(yml, 'PR eröffnen')));
    expect(m).not.toBeNull();
    expect(m![1].trim().split(/\s+/)).toEqual([...ERLAUBTE_PFADE]);
  });

  describe('PR-Stufe gegen Ersatz-git/gh', () => {
    let dir: string;
    beforeAll(() => {
      dir = mkdtempSync(join(tmpdir(), 'mat-nz-'));
      mkdirSync(join(dir, 'bin'));
      for (const name of ['gh', 'git']) {
        writeFileSync(
          join(dir, 'bin', name),
          `#!/usr/bin/env bash\necho "${name} $*" >> "$LOG"\n` +
            'exit 0\n',
        );
        chmodSync(join(dir, 'bin', name), 0o755);
      }
    });
    function fahre(env: Record<string, string>) {
      const log = join(dir, `log-${Math.random().toString(36).slice(2)}`);
      const tmp = mkdtempSync(join(dir, 't-'));
      writeFileSync(join(tmp, 'pr-body.md'), 'Text\n');
      const r = fahreSchritt(yml, 'PR eröffnen', {
        PATH: `${join(dir, 'bin')}:${process.env.PATH}`, LOG: log, NACHZUG_TMP: tmp,
        DATUM: '2026-10-12', QUELLEN_LAUF: 'seco', TORE: '0', GITHUB_SERVER_URL: 'https://x', GITHUB_REPOSITORY: 'o/r', GITHUB_RUN_ID: '1',
        ...env,
      });
      return { status: r.status, aufrufe: existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : [] };
    }
    it('anfuegung ⇒ normaler PR, dann CI-Dispatch; kein --draft', () => {
      const r = fahre({ STATUS: 'anfuegung' });
      expect(r.status).toBe(0);
      const create = r.aufrufe.find((a) => a.startsWith('gh pr create'))!;
      expect(create).not.toContain('--draft');
      expect(r.aufrufe.at(-1)).toBe('gh workflow run ci.yml --ref chore/materialien-nachzug-2026-10-12');
      expect(r.aufrufe).toContain('git push --force -u origin chore/materialien-nachzug-2026-10-12');
    });
    it('pruefen ⇒ PR als Entwurf', () => {
      expect(fahre({ STATUS: 'pruefen' }).aufrufe.find((a) => a.startsWith('gh pr create'))).toContain('--draft');
    });
    it('kein Zweitcheck auf offene PRs mehr (die Vorprüfung trägt die Sorge, B1)', () => {
      expect(fahre({ STATUS: 'anfuegung' }).aufrufe.some((a) => a.startsWith('gh pr list'))).toBe(false);
    });
    it('anfuegung mit roten Toren ⇒ Exit 1, kein git/gh', () => {
      const r = fahre({ STATUS: 'anfuegung', TORE: '1' });
      expect(r.status).toBe(1);
      expect(r.aufrufe).toEqual([]);
    });
  });
});
