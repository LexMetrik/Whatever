import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { gemeindeAusPlz, loeseSchlichtungsAmt, type SchlichtungsAmtEingabe } from '../lib/zustaendigkeit/schlichtungsAmt';
import { plzAufloesen } from '../data/plz/plzAufloesung';

// RV-33: eine Kaskade für Zuständigkeitsrechner und Vorlage Schlichtungsgesuch.
const loese = (extra: Partial<SchlichtungsAmtEingabe>) => loeseSchlichtungsAmt({
  kanton: 'ZH', typ: 'ordentlich', plz: '', gemeinde: '', zhStrasse: '', zhNummer: '',
  streitwertCHF: 20_000, arbeitsrechtlich: false, soGleicheGemeinde: undefined, ...extra,
});

describe('Schlichtungsamt — eine Kaskade (RV-33)', () => {
  it('beide Oberflächen rufen die Kaskade auf und führen keine eigene', () => {
    for (const p of ['src/components/forms/useZustaendigkeitForm.ts', 'src/components/vorlagen/SgBehoerdenWahl.tsx']) {
      const q = readFileSync(p, 'utf8');
      expect(q, p).toContain('loeseSchlichtungsAmt(');
      expect(q, p).not.toMatch(/\b(amtFuer|mieteAmtFuer|vdAmtFuer|tiKandidaten|tiMieteKandidaten|zuerichAemterFuerPlz)\(/);
    }
  });
  it('PLZ über der Kantonsgrenze: Gemeinde INNERHALB des gewählten Kantons (4052 BL → Münchenstein)', async () => {
    const t = await plzAufloesen('4052');
    expect([gemeindeAusPlz(t, 'BS'), gemeindeAusPlz(t, 'BL'), gemeindeAusPlz(t, 'ZH')]).toEqual(['Basel', 'Münchenstein', null]);
    expect((await loese({ kanton: 'BL', plz: '4052' })).amt).not.toBeNull();
  });
  it('VD Miete: Commission préfectorale, nicht die ordentliche Instanz', async () => {
    const miete = await loese({ kanton: 'VD', typ: 'paritaetisch_miete', gemeinde: 'Lausanne', streitwertCHF: 5000 });
    expect(miete.amt!.name).toMatch(/pr[ée]fectorale/i);
    expect((await loese({ kanton: 'VD', gemeinde: 'Lausanne', streitwertCHF: 5000 })).amt!.name).toMatch(/Justice de paix/i);
  });
  it('VD: Stufe nach Streitwert; ohne Streitwert keine Zuordnung; Arbeit und GlG vor die prud’hommes', async () => {
    const vd = async (extra: Partial<SchlichtungsAmtEingabe>) => (await loese({ kanton: 'VD', gemeinde: 'Lausanne', ...extra })).amt?.name ?? null;
    expect(await vd({ streitwertCHF: null })).toBeNull();
    expect(await vd({ streitwertCHF: 100_001 })).toMatch(/Chambre patrimoniale/);
    expect(await vd({ streitwertCHF: 30_000, arbeitsrechtlich: true })).toMatch(/prud/i);
    expect(await vd({ streitwertCHF: null, typ: 'paritaetisch_glg' })).toMatch(/prud/i);
    expect(await vd({ streitwertCHF: 50_000, typ: 'paritaetisch_glg' })).not.toMatch(/prud/i);
  });
  it('SO: Amt nur bei ausdrücklich verschiedenen Gemeinden', async () => {
    const so = async (g: boolean | undefined) => (await loese({ kanton: 'SO', gemeinde: 'Olten', soGleicheGemeinde: g })).amt;
    expect([await so(undefined), await so(true)]).toEqual([null, null]);
    expect(await so(false)).not.toBeNull();
  });
  it('Stadt Zürich: Strasse vor PLZ, sonst Kandidaten; TI: Ortsteile', async () => {
    expect((await loese({ gemeinde: 'Zürich' })).kandidaten).toHaveLength(6);
    const s = await loese({ gemeinde: 'Zürich', zhStrasse: 'Weinbergstrasse', zhNummer: '1' });
    expect([s.zhInfo, s.amt !== null]).toEqual(['strasse', true]);
    expect((await loese({ gemeinde: 'Zürich', zhStrasse: 'Gibtsnichtgasse' })).zhInfo).toBe('unbekannt');
    expect((await loese({ kanton: 'TI', gemeinde: 'Lugano' })).kandidaten).toHaveLength(3);
    expect((await loese({ kanton: 'TI', gemeinde: 'Lugano', typ: 'paritaetisch_miete' })).kandidaten).toHaveLength(2);
  });
  it('kein Register für Kanton und Typ: nichts statt einer falschen Behörde', async () => {
    expect((await loese({ kanton: 'ZH', typ: 'paritaetisch_glg', gemeinde: 'Winterthur' })).amt).toBeNull();
    expect((await loese({ kanton: 'BS', gemeinde: 'Basel' })).amt).toBeNull();
  });
});
