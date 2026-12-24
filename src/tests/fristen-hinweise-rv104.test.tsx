// @vitest-environment node
// ─── RECHTSLOGIK · FB RV-104: vier Hinweistexte des Fristenrechners (reine Texte, keine Rechenänderung) ──
//
// Amtlich geöffnet am 24.12.2026:
//  - EG StPO SO § 10bis (https://bgs.so.ch/app/de/texts_of_law/321.3; Fassung ab 1.1.2024 und Fassung ab
//    1.1.2027 wortgleich) und VRG SO § 9 Abs. 1 (https://bgs.so.ch/app/de/texts_of_law/124.11; Fassung ab
//    1.8.2025): beide Feiertagskataloge nennen «der 1. Mai».
//  - Art. 56 Abs. 1 Ziff. 2 SchKG (https://www.fedlex.admin.ch/eli/cc/11/529_488_529/de#art_56; Fassung
//    1.1.2026): «in der Wechselbetreibung gibt es keine Betreibungsferien».
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { parseHTML } from 'linkedom';
import { AllgemeineFristForm } from '../components/forms/AllgemeineFristForm';
import { FERIEN_OPTIONEN, type EinfacheFristMeldung, type Ferien } from '../components/forms/einfacheFristTexte';
import { LocaleProvider } from '../components/locale';
import { berechneAllgemeineFrist } from '../lib/allgemeineFrist';
import { berechneSchkgFrist } from '../lib/schkgFristen';

describe('RV-104 · SO 1. Mai: der Hinweis nennt alle drei Verfahrenserlasse', () => {
  it('SO 21.4.2026 + 10 Tage (Standard-Kontext): Ende bleibt 01.05.2026, Hinweis mit ZPO, StPO und VRG', () => {
    const r = berechneAllgemeineFrist({
      start: '2026-04-21', laenge: 10, einheit: 'tage', wochenendeVerschieben: true, feiertageVerschieben: true, kanton: 'SO',
    });
    expect(r.endDatum).toBe('01.05.2026');
    const h = r.hinweise.find((x) => x.includes('der 1. Mai im Kanton SO'))!;
    expect(h).toContain('nur für Fristen nach der ZPO (EG ZPO SO § 22 Abs. 2, BGS 221.2), der StPO (EG StPO SO § 10bis, BGS 321.3) '
      + 'und im kantonalen Verwaltungsverfahren (VRG SO § 9 Abs. 1, BGS 124.11)');
    expect(h).toContain('allgemein ist er erst ab 12.00 Uhr Ruhetag');
  });
});

describe('RV-104 · SchKG-Ferienhinweis nimmt die Wechselbetreibung aus', () => {
  it('derselbe Wortlaut wie im SchKG-Rechner (Regime schkg_wechsel)', () => {
    const satz = 'Wechselbetreibung (keine Betreibungsferien, Art. 56 Abs. 1 Ziff. 2 SchKG';
    expect(FERIEN_OPTIONEN.find((o) => o.code === 'schkg')!.sub).toContain(`gilt nicht in der ${satz})`);
    const r = berechneSchkgFrist({ ereignis: '2026-03-02', einheit: 'tage', laenge: 5, modus: 'schkg_wechsel', fristnatur: 'frist', kanton: 'ZH' });
    expect(JSON.stringify(r)).toContain(satz);
  });
});

type Dom = Document & { defaultView: Window & typeof globalThis };
let root: Root | null = null;
async function raeume() {
  if (root) { const r = root; root = null; await act(async () => r.unmount()); }
}
afterEach(async () => { await raeume(); vi.unstubAllGlobals(); });
const meldung = (ferien: Ferien): EinfacheFristMeldung => ({
  ferien, werte: { start: '2026-03-27', laenge: 10, einheit: 'tage', kanton: 'NE' }, beruehrt: [],
});
const el = (live?: EinfacheFristMeldung) =>
  <LocaleProvider><MemoryRouter><AllgemeineFristForm live={live} /></MemoryRouter></LocaleProvider>;
async function zeige(search: string, live?: EinfacheFristMeldung): Promise<Dom> {
  await raeume();
  const { document } = parseHTML('<!doctype html><html><body><div id="app"></div></body></html>');
  const ort = { search, hash: '', pathname: '/rechner/tagerechner', origin: 'https://lexmetrik.test' };
  vi.stubGlobal('window', { document, location: ort });
  vi.stubGlobal('document', document);
  vi.stubGlobal('location', ort);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.getElementById('app') as unknown as HTMLElement);
  await act(async () => { root!.render(el(live)); });
  return document as unknown as Dom;
}
async function klick(d: Dom, beschriftung: string) {
  const b = [...d.querySelectorAll('button')].find((x) => x.textContent?.trim() === beschriftung)!;
  await act(async () => { b.dispatchEvent(new d.defaultView.Event('click', { bubbles: true })); });
}
const text = (d: Dom) => d.getElementById('app')!.textContent!.replace(/\s+/g, ' ');
const NE_Q = '?s=2026-03-27&l=10&e=tage&w=1&f=1&k=NE';
const RUECK = 'Rückwärts wird nach Art. 77 OR gezählt, nicht nach Art. 90 StPO';
const WECHSEL = 'Umgestellt auf Art. 77/78 OR';
const KESB = 'KESB-Beschwerde – 30 Tage';

describe('RV-104 · Rückwärts-Tab im StPO-Modus', () => {
  it('nennt die Zählung nach OR; Ergebnis gleich wie im Standard-Modus (30.6.2026 − 20 Tage → 09.06.2026)', async () => {
    for (const [q, sichtbar] of [[NE_Q + '&r=s', true], [NE_Q, false]] as const) {
      const d = await zeige(q);
      await klick(d, 'Rückwärts (spätester Tag)');
      expect(text(d), q).toContain('Dienstag, 09.06.2026');
      expect(text(d).includes(RUECK), q).toBe(sichtbar);
    }
  });
});

describe('RV-104 · Familienrecht-Preset im StPO-Modus kündigt den Regime-Wechsel an', () => {
  it('Hinweis erst nach dem Klick; im Standard-Modus nie', async () => {
    const d = await zeige(NE_Q + '&r=s');
    expect(text(d)).not.toContain(WECHSEL);
    await klick(d, KESB);
    expect(text(d)).toContain(WECHSEL);
    expect(text(d)).toContain('Allgemeine Frist (Art. 77/78 OR)');
    expect(text(d)).not.toContain('Der einfache Rechner oben');
    const o = await zeige(NE_Q);
    await klick(o, KESB);
    expect(text(o)).not.toContain(WECHSEL);
  });
  it('mit «Strafverfahren (StPO)» oben: nennt die Abweichung; ein Regime-Wechsel oben räumt den Hinweis weg', async () => {
    const d = await zeige('', meldung('stpo'));
    await klick(d, KESB);
    expect(text(d)).toContain('Der einfache Rechner oben rechnet weiter nach der StPO.');
    await act(async () => { root!.render(el(meldung('keine'))); });
    expect(text(d)).not.toContain(WECHSEL);
  });
});
