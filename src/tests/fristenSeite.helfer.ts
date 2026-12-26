// ─── Fristenrechner im Test bedienen: echte Seite in linkedom, gelesen wird nur die Anzeige ─────────────
// Genutzt von fristen-preset-invariante (oben/unten entkoppelt) und fristen-link-rundreise (Link = Sichtbares).
import { afterEach, expect, vi } from 'vitest';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { Router } from 'react-router-dom';
import { parseHTML } from 'linkedom';
import { RechnerTagerechner } from '../pages/RechnerTagerechner';
import { LocaleProvider } from '../components/locale';
import { MECHANIK_PRESETS, type Einheit } from '../lib/allgemeineFrist';
import { FAM_STATUS_PRESETS } from '../lib/famStatusPresets';
import type { Ferien } from '../components/forms/einfacheFristTexte';
import type { Kanton } from '../types/legal';

export type Dom = Document & { defaultView: Window & typeof globalThis };
let root: Root | null = null;
export async function raeume() {
  if (root) { const r = root; root = null; await act(async () => r.unmount()); }
}
afterEach(async () => { await raeume(); vi.useRealTimers(); vi.unstubAllGlobals(); });

/** Router wie im Browser: `navigate` ändert window.location sofort (MemoryRouter tut das nicht). */
function Browser({ children }: { children: ReactNode }) {
  const [ort, setOrt] = useState(() => ({ pathname: '/rechner/tagerechner', search: window.location.search, hash: window.location.hash }));
  const [navigator] = useState(() => {
    const gehe = (to: unknown) => {
      const neu = { ...(to as typeof ort) };
      Object.assign(window.location, { search: neu.search, hash: neu.hash });
      setOrt(neu);
    };
    return { createHref: () => '', go: () => {}, push: gehe, replace: gehe };
  });
  return h(Router, { location: ort, navigator, children });
}
export const HEUTE = '2026-03-07';
export const deutsch = (iso: string) => iso.split('-').reverse().join('.');
const zeichne = async (search: string, hash: string, tag: Date, inhalt: ReactNode) => {
  vi.setSystemTime(tag);
  const { document } = parseHTML('<!doctype html><html><body><div id="app"></div></body></html>');
  const ort = { search, hash, pathname: '/rechner/tagerechner', origin: 'https://lexmetrik.test' };
  vi.stubGlobal('window', { document, location: ort });
  vi.stubGlobal('document', document);
  vi.stubGlobal('location', ort);
  const r = createRoot(document.getElementById('app') as unknown as HTMLElement);
  await act(async () => { r.render(h(LocaleProvider, null, h(Browser, null, inhalt))); });
  return { d: document as unknown as Dom, r };
};
/** `uhr`: auch die Wartezeit der Adresse läuft auf der Testuhr (fristen-zwei-werkzeuge). */
export async function seite(search = '', hash = '', inhalt: ReactNode = h(RechnerTagerechner), uhr = false): Promise<Dom> {
  await raeume();
  vi.useFakeTimers({ toFake: uhr ? ['Date', 'setTimeout', 'clearTimeout'] : ['Date'] });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const { d, r } = await zeichne(search, hash, new Date(2026, 2, 7, 10, 0, 0), inhalt);
  root = r;
  return d;
}
/** Öffnet eine zweite Seite neben der laufenden, an einem anderen Tag: Was im Link fehlt, fällt so auf. */
export async function daneben<T>(search: string, hash: string, inhalt: ReactNode, lies: (d: Dom) => Promise<T>): Promise<T> {
  const vorher = { window, document, location, tag: new Date() };
  const { d, r } = await zeichne(search, hash, new Date(2027, 0, 20, 10, 0, 0), inhalt);
  try { return await lies(d); } finally {
    await act(async () => r.unmount());
    vi.stubGlobal('window', vorher.window); vi.stubGlobal('document', vorher.document); vi.stubGlobal('location', vorher.location);
    vi.setSystemTime(vorher.tag);
  }
}

export type Props = { value?: unknown; checked?: boolean; type?: string; onChange?: (e: unknown) => void; onBlur?: () => void; onInput?: () => void };
export const props = (e: Element): Props => {
  const k = Object.keys(e).find((x) => x.startsWith('__reactProps'));
  return k ? (e as unknown as Record<string, Props>)[k] : {};
};
/** React erkennt «input»-Ereignisse nur, wenn beim Laden ein DOM da ist (hier: node). Darum der onChange-Handler direkt,
 *  mit `flushSync`: Im Browser läuft eine Eingabe mit derselben Dringlichkeit wie ein Klick, sonst holte React sie danach nach. */
export const setze = (e: Element, value: string) => act(async () => { flushSync(() => props(e).onChange!({ target: { value } })); });
/** Im Browser meldet jede Eingabe das Formular als berührt (`BeruehrtRahmen`); erst dann steht eine Fehlermeldung da. */
export const beruehre = (e: Element | undefined) => act(async () => { const r = e?.closest('.contents'); if (r) props(r).onInput?.(); });
export const klickEl = (d: Dom, e: Element) => act(async () => { e.dispatchEvent(new d.defaultView.Event('click', { bubbles: true })); });
export const knopf = (d: Dom, t: string) => [...d.querySelectorAll('button')].find((x) => x.textContent?.trim() === t);
export const klick = (d: Dom, t: string) => klickEl(d, knopf(d, t)!);
const AUSGABE = '[data-ergebnisplatz], [data-fehlerbox], pre, code';
const texte = (e: Element, ohne: (x: Element) => boolean): string[] => (ohne(e) ? [] : [...e.childNodes].flatMap((n) => (n.nodeType === 3 ? [n.textContent!] : texte(n as Element, ohne))));
/** Was als Eingabe dasteht (Felder, gewählte Knöpfe, Text samt Kopf zugeklappter Blöcke) und was daraus folgt. */
export const eingabeUndAusgabe = (wurzel: Element, felder: Element[], ohne: (x: Element) => boolean = () => false) => ({
  eingabe: JSON.stringify([
    felder.map((e) => props(e).checked ?? wert(e)),
    [...wurzel.querySelectorAll('button')].filter((b) => !ohne(b) && !b.closest(AUSGABE) && [b.getAttribute('aria-pressed'), b.getAttribute('aria-selected')].includes('true')).map((b) => b.textContent),
    texte(wurzel, (x) => ohne(x) || x.matches(AUSGABE)),
  ]),
  ausgabe: [...wurzel.querySelectorAll(AUSGABE)].filter((e) => !ohne(e) && !e.closest('[aria-label="Ereignis-Fristen"]')).map((e) => e.textContent),
});
export const mitOption = (d: Dom, wert: string) => [...d.querySelectorAll(`select option[value="${wert}"]`)].map((o) => o.parentElement!);
export const oben = {
  regime: async (d: Dom, code: Ferien) => {
    const radio = d.querySelector(`input[name="einfache-frist-ferien"][value="${code}"]`) as HTMLInputElement;
    radio.checked = true;
    await klickEl(d, radio);
  },
  start: (d: Dom, iso: string) => setze(d.querySelector('input[placeholder="TT.MM.JJJJ"]')!, iso.split('-').reverse().join('.')),
  laenge: (d: Dom, n: number) => setze(d.querySelectorAll('input[type="number"]')[0], String(n)),
  einheit: (d: Dom, e: Einheit) => setze(mitOption(d, 'monate')[0], e),
  kanton: (d: Dom, k: Kanton) => setze(mitOption(d, 'NE')[0], k),
};
export async function suche(d: Dom, label: string) {
  await setze(d.getElementById('preset-suche')!, label);
  await klickEl(d, [...d.querySelectorAll('li button')].find((b) => b.textContent!.startsWith(label))!);
}
export const wege = [['Chip', klick], ['Suche', suche]] as const;
export const wert = (e: Element) => props(e).value;
export const UEBERNEHMEN = 'Werte von oben übernehmen';
export const uebernimm = (d: Dom) => klick(d, UEBERNEHMEN);
/** Alle Bedienelemente der unteren Karte (nach dem Suchfeld). */
export const elementeUnten = (d: Dom) => {
  const alle = [...d.querySelectorAll('input, select, button')];
  return alle.slice(alle.indexOf(d.getElementById('preset-suche')!) + 1);
};
export const unten = (d: Dom) => {
  const t = d.getElementById('app')!.textContent!.replace(/\s+/g, ' ');
  return t.slice(t.indexOf('Mit Vorauswahl'));
};
/** Alles, was unten zu sehen ist: Text, Feldwerte, gedrückte Knöpfe, offener Reiter. */
export const bild = (d: Dom) => JSON.stringify([unten(d), elementeUnten(d).map((e) => [
  wert(e) ?? null, props(e).checked ?? null, e.getAttribute('aria-pressed'), e.getAttribute('aria-selected')])]);
/** Alle Fristenden unten («frühestens/spätestens» sind zwei). */
export const enden = (d: Dom) => [...unten(d).matchAll(/Fristende (?:\(dies ad quem\)|nach BGG \(Art\. 44–46 BGG\))\D*?(\d\d\.\d\d\.\d{4}) · 24\.00 Uhr/g)].map((m) => m[1]);
export const ende = (d: Dom) => enden(d)[0];
export const daten = (d: Dom) => elementeUnten(d).filter((e) => e.getAttribute('placeholder') === 'TT.MM.JJJJ');
export const wahlMit = (d: Dom, option: string) => elementeUnten(d).filter((e) => e.querySelector(`option[value="${option}"]`));
export const haken = (d: Dom, text: string) => elementeUnten(d).find((e) => e.getAttribute('type') === 'checkbox' && e.closest('label')!.textContent!.includes(text)) ?? null;
export const hake = (e: Element, checked: boolean) => act(async () => { props(e).onChange!({ target: { checked } } as never); });
export const feld = {
  // «Allgemein»: vor dem Startdatum steht noch das Datum des Zustell-Helfers.
  start: (d: Dom) => daten(d)[reiter(d) === 'allgemein' ? 1 : 0],
  laenge: (d: Dom) => elementeUnten(d).find((e) => e.getAttribute('type') === 'number')!,
  einheit: (d: Dom) => wahlMit(d, 'monate')[0],
  kanton: (d: Dom) => wahlMit(d, 'NE')[0],
  fristart: (d: Dom) => wahlMit(d, 'vertraglich')[0],
  verfahren: (d: Dom) => wahlMit(d, 'rechtsmittel_summarisch')[0],
  natur: (d: Dom) => wahlMit(d, reiter(d) === 'zpo' ? 'gerichtlich' : 'ordnungsfrist')[0],
  modus: (d: Dom) => wahlMit(d, 'zpo_stillstand')[0],
  override: (d: Dom) => wahlMit(d, 'zpo_stillstand')[1],
  vorlage: (d: Dom) => elementeUnten(d).find((e) => e.tagName === 'SELECT' && e.textContent!.startsWith('– Vorlage wählen'))!,
};
export type Reiter = 'allgemein' | 'zpo' | 'schkg';
export const REITER: Record<Reiter, string> = { allgemein: 'Allgemein (Vertrag/OR)', zpo: 'Zivilprozess (ZPO)', schkg: 'Betreibung (SchKG)' };
export const reiter = (d: Dom) => (Object.keys(REITER) as Reiter[]).find((r) => knopf(d, REITER[r])!.getAttribute('aria-selected') === 'true')!;
export const gedrueckt = (d: Dom, label: string) => knopf(d, label)!.getAttribute('aria-pressed') === 'true';
export const dauer = (d: Dom) => [Number(wert(feld.laenge(d))), wert(feld.einheit(d))];
export const ohneAenderung = async (d: Dom, tun: () => Promise<void>, spur?: string) => {
  const vorher = bild(d);
  await tun();
  expect(bild(d), spur).toBe(vorher);
};

export const iso = (e: Element | undefined) => String(e ? wert(e) : '').split('.').reverse().join('-');
export function dauerOderNichts(d: Dom): [number | undefined, unknown] {
  const l = feld.laenge(d);
  return l ? [Number(wert(l)), wert(feld.einheit(d))] : [undefined, undefined];
}
export const HEMMUNG_LABEL = ['Hemmung der Verwirkungsfrist', 'Stillstand während des gerichtlichen', 'Stillstand im Rechtsvorschlags-'] as const;
export const hemmungsFeld = (d: Dom) => HEMMUNG_LABEL.map((l) => haken(d, l)).find(Boolean) ?? null;
export const hemmungAn = (d: Dom) => { const h = hemmungsFeld(d); return !!h && !!props(h).checked; };
/** Zuletzt gewählte Vorlage laut Anzeige. */
export function gezeigt(d: Dom): string {
  if (reiter(d) !== 'allgemein') return String(wert(feld.vorlage(d)));
  const chips = [...MECHANIK_PRESETS, ...FAM_STATUS_PRESETS].filter((p) => knopf(d, p.label) && gedrueckt(d, p.label));
  expect(chips.length).toBeLessThanOrEqual(1);
  return chips[0]?.key ?? '';
}
