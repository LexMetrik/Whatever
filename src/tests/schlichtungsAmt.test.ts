import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { gemeindeAusPlz, loeseSchlichtungsAmt, type SchlichtungsAmtEingabe } from '../lib/zustaendigkeit/schlichtungsAmt';
import { plzAufloesen } from '../data/plz/plzAufloesung';
import { schlichtungAufloesung } from '../data/schlichtungsstellen';
import aemter from '../data/schlichtung/aemterKantone.json';
import { KANTONE } from '../lib/kantone';
import { SG_DEFAULTS, sgBehoerdenBezug, sgMaengel, sgZusammenstellen, type SgAnswers } from '../lib/vorlagen/schlichtungsgesuchBs';

// RV-33: eine Kaskade für Zuständigkeitsrechner und Vorlage Schlichtungsgesuch.
const loese = (extra: Partial<SchlichtungsAmtEingabe>) => loeseSchlichtungsAmt({
  kanton: 'ZH', typ: 'ordentlich', plz: '', gemeinde: '', zhStrasse: '', zhNummer: '',
  streitwertCHF: 20_000, arbeitsrechtlich: false, erbrechtlich: false, soGleicheGemeinde: undefined, ...extra,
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
    expect((await loese({ kanton: 'TI', gemeinde: 'Lugano', streitwertCHF: 5000 })).kandidaten).toHaveLength(3);
    expect((await loese({ kanton: 'TI', gemeinde: 'Lugano', typ: 'paritaetisch_miete' })).kandidaten).toHaveLength(2);
  });
  it('kein Register für Kanton und Typ: nichts statt einer falschen Behörde', async () => {
    expect((await loese({ kanton: 'ZH', typ: 'paritaetisch_glg', gemeinde: 'Winterthur' })).amt).toBeNull();
    expect((await loese({ kanton: 'BS', gemeinde: 'Basel' })).amt).toBeNull();
  });
});

// Soll je Kanton am konsolidierten Erlass gelesen (Abruf 25.12.2026); Fundstellen in schlichtungsstellen.ts.
describe('Besondere Schlichtungsbehörden: Arbeit, Erbrecht, FR, TI', () => {
  const stelle = (kanton: SchlichtungsAmtEingabe['kanton'], sw: number | null, arbeitsrechtlich: boolean, erb: boolean | 'offen' = false) => {
    const erbrechtlich = erb === 'offen' ? undefined : erb;
    const a = schlichtungAufloesung(kanton, 'ordentlich', { vermoegensrechtlich: sw !== null, streitwertCHF: sw, arbeitsrechtlich, erbrechtlich })!.aufloesung;
    return a.modus === 'zentral' ? a.stelle.name : a.modus === 'liste' ? a.stellen.map((s) => s.name).join(' | ') : a.beschreibung;
  };
  it('Arbeitssachen: eigene Stelle in genau zehn Kantonen (AG BL FR GE JU LU SG VD VS ZG)', () => {
    // TI wechselt nach Streitwert, nicht nach Materie.
    const eigen = KANTONE.filter((k) => stelle(k, 20_000, true) !== stelle(k, 20_000, false));
    expect([...eigen].sort()).toEqual(['AG', 'BL', 'FR', 'GE', 'JU', 'LU', 'SG', 'VD', 'VS', 'ZG']);
    expect(stelle('LU', 20_000, true)).toBe('Schlichtungsbehörde Arbeit');
    expect(stelle('ZG', null, true)).toContain('Arbeitsrecht');
  });
  it('LU, ZG: in Arbeitssachen nie ein Friedensrichteramt aus dem Register', async () => {
    expect((await loese({ kanton: 'LU', plz: '6003', arbeitsrechtlich: true })).amt).toBeNull();
    expect((await loese({ kanton: 'ZG', plz: '6300', arbeitsrechtlich: true })).amt).toBeNull();
    expect((await loese({ kanton: 'LU', plz: '6003' })).amt!.name).toContain('Friedensrichteramt');
  });
  it('VS: bis CHF 30 000 die kantonale Stelle in Sitten, darüber der Gemeinderichter (Art. 34, 40 Arbeitsgesetz VS)', async () => {
    expect(stelle('VS', 30_000, true)).toContain('Arbeitsstreitigkeiten');
    expect(stelle('VS', 30_001, true)).toBe(stelle('VS', 30_001, false));
    expect((await loese({ kanton: 'VS', gemeinde: 'Sion', streitwertCHF: 30_000, arbeitsrechtlich: true })).amt).toBeNull();
    expect((await loese({ kanton: 'VS', gemeinde: 'Sion', streitwertCHF: 30_001, arbeitsrechtlich: true })).amt).not.toBeNull();
  });
  it('FR: nie das Friedensgericht, sondern Bezirks- bzw. Arbeitsgericht (Art. 60 LJ); jede Gemeinde aufgelöst', async () => {
    for (const g of Object.keys(aemter.FR.gemeinden)) {
      const n = (await loese({ kanton: 'FR', gemeinde: g })).amt?.name;
      const a = (await loese({ kanton: 'FR', gemeinde: g, arbeitsrechtlich: true })).amt?.name;
      expect(n, g).toMatch(/^(Bezirksgericht|Tribunal)/);
      expect(a, g).toBe(`Arbeitsgericht / Tribunal des prud’hommes (${n})`);
    }
    expect((await loese({ kanton: 'FR', gemeinde: 'Murten' })).amt!.plzOrt).toBe('3280 Murten');
  });
  it('AG und SG: Arbeitssachen je Bezirk bzw. Gerichtskreis, jede Gemeinde aufgelöst', async () => {
    for (const k of ['AG', 'SG'] as const) {
      for (const g of Object.keys(aemter[`${k}_MIETE`].gemeinden)) {
        expect((await loese({ kanton: k, gemeinde: g, arbeitsrechtlich: true })).amt?.name, `${k} ${g}`).toMatch(/Arbeitsgericht|Arbeitsverhältnisse/);
      }
    }
    expect((await loese({ kanton: 'AG', gemeinde: 'Wettingen', arbeitsrechtlich: true })).amt!.name).toContain('Baden');
    expect((await loese({ kanton: 'SG', gemeinde: 'Flawil', arbeitsrechtlich: true })).amt!.name).toContain('Wil');
  });
  it('BL: Arbeit und Erbrecht vor dem Zivilkreisgericht; ohne Kenntnis der Materie keine Zuordnung (§ 2 Abs. 1 lit. e EG ZPO)', async () => {
    expect(stelle('BL', 20_000, false, true)).toContain('Zivilkreisgericht');
    expect(stelle('BL', 20_000, false, 'offen')).toContain('erbrechtliche Streitigkeit');
    expect((await loese({ kanton: 'BL', gemeinde: 'Sissach', erbrechtlich: undefined })).amt).toBeNull();
    expect((await loese({ kanton: 'BL', gemeinde: 'Sissach' })).amt!.name).toContain('Friedensrichterkreis');
  });
  it('TI: Giudice di pace nur bis CHF 5000, darüber Pretura (Art. 31 LOG, Art. 3 LACPC)', async () => {
    expect((await loese({ kanton: 'TI', gemeinde: 'Airolo', streitwertCHF: 5000 })).amt).not.toBeNull();
    for (const sw of [5001, null]) expect((await loese({ kanton: 'TI', gemeinde: 'Airolo', streitwertCHF: sw })).amt).toBeNull();
    expect(stelle('TI', 5001, false)).toContain('Pretura, nicht der Giudice di pace');
  });
});

describe('Vorlage Schlichtungsgesuch: veralteter Adressat nach geändertem Betrag', () => {
  const fall = (gerichtsKanton: SgAnswers['gerichtsKanton'], streitgegenstandTyp: SgAnswers['streitgegenstandTyp'], betrag: string): SgAnswers =>
    ({ ...SG_DEFAULTS, gerichtsKanton, streitgegenstandTyp, geld: { betrag } });
  const mitStelle = (a: SgAnswers): SgAnswers =>
    ({ ...a, behoerdeAufgeloest: { zeilen: ['Alte Stelle', '6500 Ort'], fuer: sgBehoerdenBezug(a) } });
  const neuBestimmen = (a: SgAnswers) => sgMaengel(a).some((m) => m.schritt === 0 && m.text.includes('neu bestimmen'));

  it.each([
    ['VS', 'arbeitsrecht', '20000', '45000'],
    ['TI', 'geldforderung', '4000', '80000'],
    ['VD', 'geldforderung', '5000', '50000'],
  ] as const)('%s %s: %s → %s hält den Export an und druckt die alte Stelle nicht', (k, typ, vorher, nachher) => {
    const a = mitStelle(fall(k, typ, vorher));
    expect(neuBestimmen(a)).toBe(false);
    expect(JSON.stringify(sgZusammenstellen(a))).toContain('Alte Stelle');
    const b = { ...a, geld: { betrag: nachher } };
    expect(neuBestimmen(b)).toBe(true);
    expect(JSON.stringify(sgZusammenstellen(b))).not.toContain('Alte Stelle');
  });
  it('gleiche Stufe: die Wahl bleibt gültig', () => {
    expect(neuBestimmen({ ...mitStelle(fall('TI', 'geldforderung', '4000')), geld: { betrag: '4500' } })).toBe(false);
  });
  it('VS über CHF 30 000: Ausnahme für Feststellungsklagen bleibt sichtbar', () => {
    const v = (sw: number, arbeitsrechtlich: boolean) => schlichtungAufloesung('VS', 'ordentlich', { vermoegensrechtlich: true, streitwertCHF: sw, arbeitsrechtlich, erbrechtlich: false })!.vorbehalt;
    expect(v(30_001, true)).toContain('Feststellungsklagen');
    expect([v(30_000, true), v(30_001, false)]).toEqual([undefined, undefined]);
  });
});
