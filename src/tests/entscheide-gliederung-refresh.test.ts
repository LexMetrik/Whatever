import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brauchtRefresh, gliederungRefresh, gliederungRefreshLauf, oclId, SACHGEBIET_BELEGT, type Frisch } from '../../scripts/normtext/entscheide-gliederung-refresh';
import { bereinigeBestandSnapshot } from '../../scripts/normtext/entscheide-bestandsbereinigung';
import { zeigtAufEntscheid } from '../../scripts/normtext/quelltreue';
import { sha256EntscheidBloecke } from '../../scripts/normtext/sha-entscheide';
import type { EntscheidSnapshot } from '../lib/rechtsprechung/typen';

const netz = vi.hoisted(() => ({ hole: vi.fn(), schreibe: vi.fn(() => ({ anzahl: 0, normBuckets: 0 })), bestand: [] as unknown[] }));
vi.mock('../../scripts/normtext/adapter-entscheide', async (o) => ({ ...await o<object>(), holeEntscheidOCL: netz.hole }));
vi.mock('../../scripts/normtext/entscheide-schreiben', async (o) => ({ ...await o<object>(), schreibeKorpus: netz.schreibe, ladeBestandSnapshots: () => netz.bestand }));

const snap = (id: string, x: Partial<EntscheidSnapshot> = {}): EntscheidSnapshot => ({
  id, gericht: 'zh_obergericht', gerichtName: 'Obergericht des Kantons Zürich', kanton: 'ZH', nummer: 'LF260001', datum: '2026-01-10',
  zitierung: 'alt', quelle: 'opencaselaw', sprache: 'de', zitierteNormen: [], zitierteEntscheide: [], normKeys: [], dispositivOrders: [], abgerufen: '2026-06-01', fassungsToken: 't1', sha: 's1',
  abschnitte: [{ typ: 'erwaegung', bloecke: [{ marke: 'E. 5', text: 'erfunden' }] }], ...x,
} as EntscheidSnapshot);
const neu = (id: string, x: Partial<EntscheidSnapshot> = {}) => snap(id, {
  gliederung: 'am-volltext-geprueft', abgerufen: '2026-12-26', fassungsToken: 't2', sha: 's2', dispositivOrders: ['Abgewiesen.'],
  abschnitte: [{ typ: 'erwaegung', bloecke: [{ marke: 'E. 1', text: 'Nach Art. 41 OR haftet, wer Schaden zufügt.' }] }], ...x,
});

describe('--gliederung-refresh', () => {
  it('ersetzt Text und Kennzeichen, behält Identität und Metadaten, meldet jede Abweichung der Quelle', async () => {
    const bge = snap('bund/bge/1', { gericht: 'bge' });
    const bs = snap('kanton/BS/x', { quelle: 'gerichte-bs' });
    const fertig = neu('kanton/ZH/b');
    const geholt: string[] = [];
    const r = await gliederungRefresh([bge, snap('kanton/ZH/a'), bs, fertig], async (s) => { geholt.push(s.id); return { snap: neu(s.id, { datum: '2026-01-11' }) }; });
    expect(geholt).toEqual(['kanton/ZH/a']); // BGE, BS und Abgeglichenes werden nicht geholt
    expect([r.basis[0], r.basis[2], r.basis[3]]).toEqual([bge, bs, fertig]);
    expect(r.basis[1]).toMatchObject({ id: 'kanton/ZH/a', datum: '2026-01-10', zitierung: 'alt', gliederung: 'am-volltext-geprueft', abgerufen: '2026-12-26', fassungsToken: 't2', sha: 's2', dispositivOrders: ['Abgewiesen.'], normKeys: ['OR'] });
    expect(r.basis[1].abschnitte[0].bloecke[0].marke).toBe('E. 1');
    expect(r.abweichungen).toEqual([{ id: 'kanton/ZH/a', feld: 'datum', bestand: '2026-01-10', quelle: '2026-01-11', uebernommen: false }]);
    expect(r.basis.some(brauchtRefresh)).toBe(false);
  });
  it('übernimmt nur belegt überholte Metadaten: Quellen-Link, Datums-Hinweis, widersprochene Abteilung', async () => {
    const mit = async (alt: Partial<EntscheidSnapshot>, q: Partial<EntscheidSnapshot>) => (await gliederungRefresh([snap('a', alt)], async () => ({ snap: neu('a', q) }))).basis[0];
    const s = await mit({ quelleUrl: 'https://alt.ch/1', datumPortal: '2026-01-20', abteilung: 'I.' }, { quelleUrl: 'https://neu.ch/1', abteilung: 'II.' });
    expect([s.quelleUrl, s.datumPortal, s.abteilung]).toEqual(['https://neu.ch/1', undefined, 'II.']);
    // GR SR2 26 44: Die Quelle nennt nur die Startseite, oder gar keinen Link. Der Bestands-Link bleibt.
    for (const quelleUrl of ['https://entscheidsuche.gr.ch/', undefined]) expect((await mit({ quelleUrl: 'https://alt.ch/1' }, { quelleUrl })).quelleUrl).toBe('https://alt.ch/1');
    expect((await mit({ abteilung: null }, { abteilung: 'HOR' })).abteilung).toBeNull();
  });
  it('Quellen-Link zeigt auf den Entscheid, nicht auf die Startseite des Portals', () => {
    expect(['https://entscheidsuche.gr.ch/?dec=6100e327&index=OG&locale=de', 'https://decwork.ag.ch/api/main/v1/de/decrees_pdf/12143'].map(zeigtAufEntscheid)).toEqual([true, true]);
    expect(['https://entscheidsuche.gr.ch/', 'https://entscheidsuche.gr.ch/?locale=de', 'https://www.bger.ch', '', null].map(zeigtAufEntscheid)).toEqual([false, false, false, false, false]);
  });
  it('Sachgebiet: am Urteil belegter Wert gilt, sonst der Bestand', async () => {
    const id = 'kanton/GR/gr_gerichte/ZR12026112';
    const r = await gliederungRefresh([snap(id, { sachgebiet: 'oeffentlich' }), snap('kanton/ZH/a', { sachgebiet: 'privat' })], async (s) => ({ snap: neu(s.id, { sachgebiet: 'oeffentlich' }) }));
    expect(r.basis.map((s) => s.sachgebiet)).toEqual([SACHGEBIET_BELEGT[id], 'privat']);
  });
  it('kein einzelnes Urteil ⇒ entfernt mit Grund; alles andere Ungelöste bricht ab', async () => {
    const grund = 'nur Zusammenfassung in der Quelle';
    const r = await gliederungRefresh([snap('kanton/SG/a', { nummer: 'B 2023/186' }), snap('kanton/ZH/b')], async (s): Promise<Frisch> => (s.id.includes('SG') ? { snap: null, grund } : { snap: neu(s.id) }));
    expect([r.entfernt, r.basis.map((s) => s.id)]).toEqual([[{ id: 'kanton/SG/a', nummer: 'B 2023/186', grund }], ['kanton/ZH/b']]);
    for (const f of [{ snap: null }, { snap: null, grund: 'kein Erwägungsteil erkannt' }, { snap: neu('kanton/ZH/fremd') }, { snap: neu('kanton/ZH/a', { gliederung: undefined }) }] as Frisch[]) {
      await expect(gliederungRefresh([snap('kanton/ZH/a')], async () => f)).rejects.toThrow('ABBRUCH, nichts geändert');
    }
  });
  it('ohne Link bei der Quelle: entfernt nur, wenn auch der Bestands-Link nicht auf den Entscheid zeigt; sonst Abbruch', async () => {
    const f = async (): Promise<Frisch> => ({ snap: null, grund: 'kein Link auf den Entscheid bei der Amtsquelle' });
    expect((await gliederungRefresh([snap('a', { quelleUrl: 'https://entscheidsuche.gr.ch/tribunavtplus/ServletDownload/SR2_2026_44' })], f)).entfernt).toHaveLength(1);
    await expect(gliederungRefresh([snap('a', { quelleUrl: 'https://entscheidsuche.gr.ch/?dec=6100e327' })], f)).rejects.toThrow('ABBRUCH, nichts geändert');
  });
  it('OCL-id der Bundesgerichte aus Gericht und Aktenzeichen', async () => {
    const id = (gericht: string, nummer: string) => oclId(snap('x', { gericht, nummer, kanton: 'CH' }));
    expect(await Promise.all([id('bger', '1B 278/2022'), id('bvger', 'E-530/2024'), id('bstger', 'RR.2025.198-199'), id('bpatger', 'O2023_002, O2023_008')]))
      .toEqual(['bger_1B_278_2022', 'bvger_E-530_2024', 'bstger_RR.2025.198', 'bpatger_O2023_002, O2023_008']);
  });
  it('die Bestandsreparatur U-13 fasst abgeglichenen Text nicht an', () => {
    const abschnitte = [{ typ: 'erwaegung' as const, bloecke: [{ marke: 'E. 1', tiefe: 1, text: 'Kommentar, n o' }, { marke: 'E. 5', tiefe: 1, text: 'ad art. 19 CO.' }, { marke: 'E. 2', tiefe: 1, text: 'Weiter.' }] }];
    const mit = (x: Partial<EntscheidSnapshot>) => { const s = snap('kanton/ZH/a', { abschnitte: structuredClone(abschnitte), sha: sha256EntscheidBloecke(abschnitte), ...x }); bereinigeBestandSnapshot(s); return s.abschnitte; };
    expect(mit({})).not.toEqual(abschnitte);
    expect(mit({ gliederung: 'ungegliedert' })).toEqual(abschnitte);
  });
});

describe('gliederungRefreshLauf mit --dazu', () => {
  const datei = (t: string) => { const f = join(mkdtempSync(join(tmpdir(), 'dazu-')), 'ids.txt'); writeFileSync(f, t); return f; };
  beforeEach(() => { netz.hole.mockReset(); netz.schreibe.mockClear(); netz.bestand = [neu('bund/bvger/a')]; });

  it('nimmt genannte Urteile auf und überspringt schon Vorhandenes', async () => {
    netz.hole.mockImplementation(async (id: string) => neu(id === 'bvger_a' ? 'bund/bvger/a' : 'kanton/ZH/b'));
    await gliederungRefreshLauf('2026-12-26', datei('bvger_a\nzh_obergericht_b\n'), {});
    expect((netz.schreibe.mock.calls as unknown as [EntscheidSnapshot[]][])[0][0].map((s) => s.id)).toEqual(['bund/bvger/a', 'kanton/ZH/b']);
    expect(netz.hole.mock.calls.map((c) => c[2].nurMitAmtlichemKopf)).toEqual([false, true]);
  });
  it('kein Link auf den Entscheid ⇒ gemeldet, kein Abbruch', async () => {
    netz.hole.mockImplementation(async (_id: string, _d: string, o: { nichtQuelltreu: (z: object) => void }) => { o.nichtQuelltreu({ grund: 'kein Link auf den Entscheid bei der Amtsquelle' }); return null; });
    await gliederungRefreshLauf('2026-12-26', datei('gr_gerichte_SR2 2026 44'), {});
    expect((netz.schreibe.mock.calls as unknown as [EntscheidSnapshot[]][])[0][0].map((s) => s.id)).toEqual(['bund/bvger/a']);
  });
  it('leere Datei oder Ausfall ⇒ Abbruch vor dem Schreiben', async () => {
    await expect(gliederungRefreshLauf('2026-12-26', datei('\n'), {})).rejects.toThrow('keine ids');
    netz.hole.mockResolvedValue(null);
    await expect(gliederungRefreshLauf('2026-12-26', datei('zh_obergericht_b'), {})).rejects.toThrow('ABBRUCH, nichts geändert');
    expect(netz.schreibe).not.toHaveBeenCalled();
  });
});
