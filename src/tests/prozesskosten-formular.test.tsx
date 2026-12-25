// ─── Formular ZPO-Kosten und GebV SchKG: Vorgabe, Hand-Wahl, Bundesgericht (RV-28, RV-149) ──
// Echtes React in linkedom (Stil entscheid-erw-entprellung.test.tsx): die Hand-Wahl ist
// Zustand über mehrere Eingaben, ein statisches Rendern sähe sie nicht. Soll: Art. 243 ZPO
// (1.7.2026), Art. 62 Abs. 2 BGG (1.4.2026), Art. 48 GebV SchKG (1.1.2026).
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { parseHTML } from 'linkedom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '../components/locale';
import { ProzesskostenForm } from '../components/forms/ProzesskostenForm';
import { GebvKostenForm } from '../components/forms/GebvKostenForm';

// PDF-Konfiguration abgreifen: der Export muss dieselben Texte tragen wie die Karte (§5).
let pdf = '';
vi.mock('../components/ErgebnisExport', () => ({ ErgebnisExport: (p: { pdf: unknown }) => { pdf = JSON.stringify(p.pdf); return null; } }));

let root: Root | null = null;
let doc: Document;

async function oeffnen(form: ReactElement, search: string) {
  const { window: w, document } = parseHTML('<!doctype html><html><body><div id="app"></div></body></html>');
  doc = document as unknown as Document;
  vi.stubGlobal('window', Object.assign(w, { location: { search, pathname: '/', href: `http://localhost/${search}` } }));
  vi.stubGlobal('document', document);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(doc.getElementById('app')!);
  await act(async () => root!.render(<LocaleProvider><MemoryRouter>{form}</MemoryRouter></LocaleProvider>));
}
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.unstubAllGlobals();
});

const feld = (name: string) => doc.querySelector<HTMLSelectElement>(`select[aria-label="${name}"]`);
/** Gewählte Option, wie React sie gesetzt hat. */
const wert = (name: string) => [...feld(name)!.querySelectorAll('option')].find((o) => o.selected)?.value;
/** Ruft den Handler des Elements direkt: linkedom kennt für `select` kein natives `change` mit Wert. */
const props = (el: Element) => (el as unknown as Record<string, { onChange?: (e: unknown) => void; onClick?: () => void }>)[Object.keys(el).find((k) => k.startsWith('__reactProps$'))!];
const waehle = (name: string, value: string) => act(async () => props(feld(name)!).onChange!({ target: { value } }));
const klick = (text: string) => act(async () => props([...doc.querySelectorAll('button')].find((b) => b.textContent!.startsWith(text))!).onClick!());
const haken = (text: string) => act(async () => props([...doc.querySelectorAll('label')].find((l) => l.textContent!.includes(text))!.querySelector('input')!).onChange!({ target: { checked: true } }));
const text = () => doc.body.textContent!.replace(/\s+/g, ' ');

describe('Prozesskosten: Verfahrensart', () => {
  it('Vorgabe folgt Streitwert und Materie, solange nichts gewählt ist', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=50000');
    expect(wert('Verfahrensart')).toBe('ordentlich');
    await waehle('Materie', 'gleichstellung');
    expect(wert('Verfahrensart')).toBe('vereinfacht');
    expect(text()).toContain('Art. 243 Abs. 2 lit. a ZPO');
    await waehle('Materie', 'miete_pacht');
    expect(wert('Verfahrensart')).toBe('ordentlich');
    expect(text()).toContain('Kündigungsschutz');
    expect(text()).not.toContain('Gewählt ist «');
  });
  it('Hand-Wahl bleibt bei späteren Eingaben, mit Hinweis; «Vorgabe übernehmen» löst sie', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=20000');
    expect(wert('Verfahrensart')).toBe('vereinfacht');
    await waehle('Verfahrensart', 'ordentlich');
    expect(text()).toContain('Gewählt ist «Ordentliches Verfahren», die Vorgabe wäre «Vereinfachtes Verfahren');
    expect(pdf).toContain('Gewählt ist «Ordentliches Verfahren»');
    await waehle('Materie', 'gleichstellung');
    expect(wert('Verfahrensart')).toBe('ordentlich');
    await klick('Vorgabe übernehmen');
    expect(wert('Verfahrensart')).toBe('vereinfacht');
    expect(text()).not.toContain('Gewählt ist «');
  });
  it('geteilter Link mit vf gilt als Hand-Wahl', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=20000&vf=ordentlich');
    expect(wert('Verfahrensart')).toBe('ordentlich');
    expect(text()).toContain('Gewählt ist «Ordentliches Verfahren»');
  });
});

describe('Prozesskosten: Sicherheit und Bundesgericht', () => {
  it('Schlichtung gewählt, dann Bundesgericht: Entscheid, Art. 62 BGG statt Art. 99 ZPO', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=50000&ph=schlichtung&ma=datenschutz');
    expect(text()).toContain('Schlichtungstarif');
    await waehle('Instanz', 'bundesgericht');
    await klick('Sicherheit für die Parteientschädigung (Art. 62 BGG)');
    expect(text()).toContain('keinen festen Wohnsitz hat oder nachweislich zahlungsunfähig ist');
    for (const t of [text(), pdf]) expect(t).not.toMatch(/Schlichtungstarif|Schlichtungsverfahren|Art\. 99/);
    expect(pdf).toContain('Gründe nach Art. 62 Abs. 2 BGG');
  });
  it('Ausschlusstext steht einmal', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=50000&ma=mitwirkung');
    await klick('Sicherheit für die Parteientschädigung');
    expect(text().split('Keine Sicherheit für die Parteientschädigung').length - 1).toBe(1);
  });
});

describe('Betreibungskosten: Art. 48 Abs. 2 und 3 GebV SchKG', () => {
  it('beide Angaben wirken; Abs. 3 geht vor', async () => {
    await oeffnen(<GebvKostenForm />, '?f=50000&sw=50000');
    expect(text()).toContain('Art. 48 GebV SchKG');
    await haken('Vollstreckbarkeit eines ausländischen Entscheids');
    expect(text()).toContain('(Art. 48 Abs. 2 GebV SchKG)');
    await haken('Sicherung oder Vollstreckung eines Anspruchs');
    expect(text()).toContain('keine Gebühr erhoben (Art. 48 Abs. 3 GebV SchKG)');
  });
  it('aus dem geteilten Link', async () => {
    await oeffnen(<GebvKostenForm />, '?f=50000&sw=50000&a114=1');
    expect(text()).toContain('keine Gebühr erhoben (Art. 48 Abs. 3 GebV SchKG)');
  });
});
