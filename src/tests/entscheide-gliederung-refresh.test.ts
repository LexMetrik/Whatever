import { describe, it, expect } from 'vitest';
import { brauchtRefresh, gliederungRefresh, oclId, type Frisch } from '../../scripts/normtext/entscheide-gliederung-refresh';
import { bereinigeBestandSnapshot } from '../../scripts/normtext/entscheide-bestandsbereinigung';
import { sha256EntscheidBloecke } from '../../scripts/normtext/sha-entscheide';
import type { EntscheidSnapshot } from '../lib/rechtsprechung/typen';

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
    const s = await mit({ quelleUrl: 'https://alt', datumPortal: '2026-01-20', abteilung: 'I.' }, { quelleUrl: 'https://neu', abteilung: 'II.' });
    expect([s.quelleUrl, s.datumPortal, s.abteilung]).toEqual(['https://neu', undefined, 'II.']);
    expect((await mit({ abteilung: null }, { abteilung: 'HOR' })).abteilung).toBeNull();
  });
  it('kein einzelnes Urteil ⇒ entfernt mit Grund; alles andere Ungelöste bricht ab', async () => {
    const grund = 'nur Zusammenfassung in der Quelle';
    const r = await gliederungRefresh([snap('kanton/SG/a', { nummer: 'B 2023/186' }), snap('kanton/ZH/b')], async (s): Promise<Frisch> => (s.id.includes('SG') ? { snap: null, grund } : { snap: neu(s.id) }));
    expect([r.entfernt, r.basis.map((s) => s.id)]).toEqual([[{ id: 'kanton/SG/a', nummer: 'B 2023/186', grund }], ['kanton/ZH/b']]);
    for (const f of [{ snap: null }, { snap: null, grund: 'kein Erwägungsteil erkannt' }, { snap: neu('kanton/ZH/fremd') }, { snap: neu('kanton/ZH/a', { gliederung: undefined }) }] as Frisch[]) {
      await expect(gliederungRefresh([snap('kanton/ZH/a')], async () => f)).rejects.toThrow('ABBRUCH, nichts geändert');
    }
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
