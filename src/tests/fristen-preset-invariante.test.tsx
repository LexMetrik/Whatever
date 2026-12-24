// @vitest-environment node
// ─── RECHTSLOGIK · FB RV-104, Nachzug zu #1465: Invariante des Tagerechners ─────────────────────────────
//
// Was das Allgemein-Formular unten rechnet (Regime, Datum, Länge, Einheit, Kanton, Verschiebung), stimmt mit dem
// einfachen Rechner oben überein, ODER unten steht sichtbar, was abweicht. Dazu, wer gewinnt:
//  - oben NACH einer Preset-Wahl geändert → kommt unten an, Länge immer mit ihrer Einheit;
//  - oben VOR der Preset-Wahl eingegeben → überschreibt Länge/Einheit des Presets nie, auch nicht bei der
//    ersten Ferien-Wahl (vorher meldet der einfache Rechner nichts, RL-24/UI-07).
// Die Folgen laufen auf der echten Seite (linkedom). Solange oben kein Regime gewählt ist, rechnet oben nichts:
// dann wird nur geprüft, dass unten Eingabefelder und Fristende zusammenpassen.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Router } from 'react-router-dom';
import { parseHTML } from 'linkedom';
import { RechnerTagerechner } from '../pages/RechnerTagerechner';
import { LocaleProvider } from '../components/locale';
import { berechneAllgemeineFrist, type Einheit } from '../lib/allgemeineFrist';
import type { Ferien } from '../components/forms/einfacheFristTexte';
import type { Kanton } from '../types/legal';

type Dom = Document & { defaultView: Window & typeof globalThis };
type Dauer = { laenge: number; einheit: Einheit };
let root: Root | null = null;
async function raeume() {
  if (root) { const r = root; root = null; await act(async () => r.unmount()); }
}
afterEach(async () => { await raeume(); vi.useRealTimers(); vi.unstubAllGlobals(); });

/** Router wie im Browser: `navigate` ändert window.location sofort (MemoryRouter tut das nicht). */
function Browser({ children }: { children: ReactNode }) {
  const [ort, setOrt] = useState({ pathname: '/rechner/tagerechner', search: '', hash: '' });
  const [navigator] = useState(() => {
    const gehe = (to: unknown) => {
      const neu = { ...(to as typeof ort) };
      Object.assign(window.location, { search: neu.search, hash: neu.hash });
      setOrt(neu);
    };
    return { createHref: () => '', go: () => {}, push: gehe, replace: gehe };
  });
  return <Router location={ort} navigator={navigator}>{children}</Router>;
}
const HEUTE = '2026-03-07';
async function seite(): Promise<Dom> {
  await raeume();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 2, 7, 10, 0, 0));
  const { document } = parseHTML('<!doctype html><html><body><div id="app"></div></body></html>');
  const ort = { search: '', hash: '', pathname: '/rechner/tagerechner', origin: 'https://lexmetrik.test' };
  vi.stubGlobal('window', { document, location: ort });
  vi.stubGlobal('document', document);
  vi.stubGlobal('location', ort);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.getElementById('app') as unknown as HTMLElement);
  await act(async () => { root!.render(<LocaleProvider><Browser><RechnerTagerechner /></Browser></LocaleProvider>); });
  return document as unknown as Dom;
}

type Props = { value?: unknown; checked?: boolean; type?: string; onChange?: (e: unknown) => void };
const props = (e: Element): Props => {
  const k = Object.keys(e).find((x) => x.startsWith('__reactProps'));
  return k ? (e as unknown as Record<string, Props>)[k] : {};
};
/** React erkennt «input»-Ereignisse nur, wenn beim Laden ein DOM da ist (hier: node). Darum die onChange-Handler
 *  selbst rufen, wie React sie ruft: am Feld und dann an jedem Vorfahren (Bubbling). */
const setze = (e: Element, value: string) => act(async () => {
  const target = { value, type: props(e).type ?? 'select-one' };
  for (let n: Element | null = e; n; n = n.parentElement) props(n).onChange?.({ target });
});
const klickEl = (d: Dom, e: Element) => act(async () => { e.dispatchEvent(new d.defaultView.Event('click', { bubbles: true })); });
const knopf = (d: Dom, t: string) => [...d.querySelectorAll('button')].find((x) => x.textContent?.trim() === t);
const klick = (d: Dom, t: string) => klickEl(d, knopf(d, t)!);
const mitOption = (d: Dom, wert: string) => [...d.querySelectorAll(`select option[value="${wert}"]`)].map((o) => o.parentElement!);
const oben = {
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
async function suche(d: Dom, label: string) {
  await setze(d.getElementById('preset-suche')!, label);
  await klickEl(d, [...d.querySelectorAll('li button')].find((b) => b.textContent!.startsWith(label))!);
}
const wege = [['Chip', klick], ['Suche', suche]] as const;
const unten = (d: Dom) => {
  const t = d.getElementById('app')!.textContent!.replace(/\s+/g, ' ');
  return t.slice(t.indexOf('Mit Vorauswahl'));
};
const ende = (d: Dom) => /Fristende \(dies ad quem\)\s*(\d\d\.\d\d\.\d{4}) · 24\.00 Uhr/.exec(unten(d))?.[1];
const hinweis = (d: Dom) => /Abweichend vom einfachen Rechner oben:.*?(?=Hier gilt die gewählte|Datum, Dauer und Kanton von oben)/.exec(unten(d))?.[0];
const KESB = 'KESB-Beschwerde – 30 Tage';
const VATER = 'Vaterschaftsklage der Mutter – 1 Jahr';
const MONAT = 'Monatsfrist (gesetzlich)';

// Soll-Daten von Hand: Ereignis Sa 7.3.2026 zählt nicht (Art. 77 Abs. 1 Ziff. 1 OR); im März bleiben 24 Tage.
describe('Benannte Folgen aus der Gegenprüfung #1465', () => {
  it('F1 · «Monatsfrist», danach oben Länge 3: 3 Tage bis 10.03.2026, nicht 3 Monate bis 08.06.2026', async () => {
    for (const [weg, waehle] of wege) {
      for (const einheitVorher of [true, false]) {
        const d = await seite();
        await oben.regime(d, 'keine');
        if (einheitVorher) { await oben.einheit(d, 'monate'); await oben.einheit(d, 'tage'); }
        await waehle(d, MONAT);
        await oben.laenge(d, 3);
        expect(ende(d), `${weg} ${einheitVorher}`).toBe('10.03.2026');
        expect(hinweis(d), weg).toBeUndefined();
      }
    }
  });
  it('F1 · «Vaterschaftsklage» (1 Jahr), danach oben Länge 20: 20 Tage bis 27.03.2026, nicht 20 Jahre', async () => {
    for (const [weg, waehle] of wege) {
      for (const einheitVorher of [true, false]) {
        const d = await seite();
        await oben.regime(d, 'keine');
        if (einheitVorher) { await oben.einheit(d, 'monate'); await oben.einheit(d, 'tage'); }
        await waehle(d, VATER);
        await oben.laenge(d, 20);
        expect(ende(d), `${weg} ${einheitVorher}`).toBe('27.03.2026');
      }
    }
  });
  it('F1 umgekehrt · nach KESB (30 Tage) oben nur die Einheit auf Monate: 10 Monate, nicht 30 Monate', async () => {
    for (const [weg, waehle] of wege) {
      const d = await seite();
      await oben.regime(d, 'keine');
      await waehle(d, KESB);
      await oben.einheit(d, 'monate');
      expect(ende(d), weg).toBe('07.01.2027'); // Do 7.1.2027
    }
  });
  it('A1 · oben 45, dann KESB, dann erste Ferien-Wahl: 30 Tage bis 07.04.2026 (6.4. = Ostermontag), Abweichung steht da', async () => {
    for (const [weg, waehle] of wege) {
      const d = await seite();
      await oben.laenge(d, 45);
      await waehle(d, KESB);
      await oben.regime(d, 'keine');
      expect(ende(d), weg).toBe('07.04.2026');
      expect(hinweis(d), weg).toContain('Dauer oben 45 Tage, hier 30 Tage');
    }
  });
  it('A1 Gegenprobe · KESB, DANACH oben 45, dann erste Ferien-Wahl: 45 Tage bis 21.04.2026, kein Hinweis', async () => {
    for (const [weg, waehle] of wege) {
      const d = await seite();
      await waehle(d, KESB);
      await oben.laenge(d, 45);
      await oben.regime(d, 'keine');
      expect(ende(d), weg).toBe('21.04.2026');
      expect(hinweis(d), weg).toBeUndefined();
    }
  });
  it('A1 Gegenprobe mit echtem change-Ereignis: KESB, danach oben Einheit Monate, dann Ferien-Wahl → 10 Monate', async () => {
    const d = await seite();
    await klick(d, KESB);
    const wahl = mitOption(d, 'monate')[0];
    await act(async () => {
      wahl.querySelectorAll('option').forEach((o) => o.removeAttribute('selected'));
      wahl.querySelector('option[value="monate"]')!.setAttribute('selected', '');
      wahl.dispatchEvent(new d.defaultView.Event('change', { bubbles: true }));
    });
    await oben.regime(d, 'keine');
    expect(ende(d)).toBe('07.01.2027');
  });
  it('H1 · oben StPO (NE, 30 Tage), Reiter ZPO und zurück: 06.04.2026 nach OR mit Hinweis; Fristart StPO → 07.04.2026', async () => {
    const d = await seite();
    await oben.kanton(d, 'NE');
    await oben.laenge(d, 30);
    await oben.regime(d, 'stpo');
    expect(ende(d)).toBe('07.04.2026');
    await klick(d, 'Zivilprozess (ZPO)');
    expect(hinweis(d)).toContain('oben gewählt «Strafverfahren (StPO)», hier gerechnet «Zivilprozess (ZPO)»');
    await klick(d, 'Allgemein (Vertrag/OR)');
    expect(ende(d)).toBe('06.04.2026');
    expect(hinweis(d)).toContain('oben «Strafverfahren (StPO)», hier Art. 77/78 OR');
    await oben.regime(d, 'stpo'); // schon gewählt: keine Wirkung, der Hinweis bleibt
    expect(hinweis(d)).toBeDefined();
    await setze(mitOption(d, 'vertraglich')[0], 'stpo');
    expect(ende(d)).toBe('07.04.2026');
    expect(hinweis(d)).toBeUndefined();
  });
  it('H1 · oben ZPO, Reiter «Allgemein»: Datum, Dauer und Kanton kommen an, das abweichende Regime steht da', async () => {
    const d = await seite();
    await oben.regime(d, 'zpo');
    await klick(d, 'Allgemein (Vertrag/OR)');
    await oben.laenge(d, 30);
    await oben.kanton(d, 'NE');
    expect(ende(d)).toBe('06.04.2026');
    expect(hinweis(d)).toContain('oben «Gerichtsferien (ZPO)», hier Art. 77/78 OR');
    expect(hinweis(d)).not.toMatch(/Datum oben|Dauer oben|Kanton oben/);
  });
  it('H2 · «Die gewählte Voreinstellung rechnet nicht nach der StPO» nur, solange das gewählte Preset es nicht tut', async () => {
    const NICHT = 'Die gewählte Voreinstellung rechnet nicht nach der StPO';
    for (const [weg, waehle] of wege) {
      const d = await seite();
      await oben.regime(d, 'stpo');
      await waehle(d, KESB);
      expect(unten(d), weg).toContain(NICHT);
      await waehle(d, 'Tagesfrist (Kalendertage)');
      expect(unten(d), weg).toContain('Umgestellt auf Art. 77/78 OR: Eine frühere Voreinstellung');
      expect(unten(d), weg).not.toContain(NICHT);
      expect(unten(d), weg).not.toContain('Art. 450b Abs. 1 ZGB: Start');
      await waehle(d, 'Kalendertage ohne Verschiebung');
      expect(unten(d), weg).toContain(NICHT);
      expect(hinweis(d), weg).toContain('hier ohne Verschiebung auf den nächsten Werktag');
      await waehle(d, KESB);
      expect(unten(d), weg).toContain(NICHT);
    }
  });
  it('H3 · Mechanik-Chip «Monatsfrist»: vorher oben eingegebene 45 Tage kommen bei der Kantonsänderung nicht zurück', async () => {
    const d = await seite();
    await oben.regime(d, 'keine');
    await oben.laenge(d, 45);
    await klick(d, MONAT);
    await oben.kanton(d, 'NE');
    expect(ende(d)).toBe('07.04.2026'); // 7.3. + 1 Monat = Di 7.4.2026
    // Unberührte Felder oben (nie geändert) füllen die vom Chip gesetzten ebenfalls nicht.
    const o = await seite();
    await klick(o, MONAT);
    await oben.regime(o, 'keine');
    expect(ende(o)).toBe('07.04.2026');
  });
  it('«Tagesfrist» (nur Einheit), oben 3 Monate: nie «3 Tage», die Dauer weicht als Ganzes ab', async () => {
    const d = await seite();
    await oben.laenge(d, 3);
    await oben.einheit(d, 'monate');
    await klick(d, 'Tagesfrist (Kalendertage)');
    await oben.regime(d, 'keine');
    expect(hinweis(d)).toContain('Dauer oben 3 Monate, hier 30 Tage');
    expect(ende(d)).toBe('07.04.2026');
  });
});

// ── Zufallsfolgen ───────────────────────────────────────────────────────────────────────────────────────
const SEED = 20261224;
const FOLGEN = 150;
const SCHRITTE = 10;
/** mulberry32 — fest gesetzt, damit jeder Lauf dieselben Folgen spielt. */
function zufall(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Reiter = 'allgemein' | 'zpo' | 'schkg';
const REITER: Record<Reiter, string> = { allgemein: 'Allgemein (Vertrag/OR)', zpo: 'Zivilprozess (ZPO)', schkg: 'Betreibung (SchKG)' };
/** `or`: setzt das Regime auf OR; `dauer: null`: setzt nur die Einheit. */
const PRESETS: { label: string; dauer: Dauer | null; or: boolean }[] = [
  { label: KESB, dauer: { laenge: 30, einheit: 'tage' }, or: true },
  { label: VATER, dauer: { laenge: 1, einheit: 'jahre' }, or: true },
  { label: 'Kündigung einfache Gesellschaft – 6 Monate', dauer: { laenge: 6, einheit: 'monate' }, or: true },
  { label: MONAT, dauer: { laenge: 1, einheit: 'monate' }, or: false },
  { label: 'Tagesfrist (Kalendertage)', dauer: null, or: false },
  { label: 'Kalendertage ohne Verschiebung', dauer: null, or: true },
];
/** Eigenes Soll-Modell der Bedienregeln (unabhängig von der Umsetzung geführt). `dauer`: 'oben' = wie oben,
 *  'offen' = Preset ohne eigene Länge, hier nur die Invariante prüfen. */
type Modell = {
  oben: Dauer & { start: string; kanton: Kanton }; ferien: Ferien | null; reiter: Reiter;
  stpo: boolean; dauer: 'oben' | 'offen' | Dauer;
};
const rechne = (w: Dauer & { start: string; kanton: Kanton }, stpo: boolean, wochenende = true, feiertage = true) =>
  berechneAllgemeineFrist({ ...w, wochenendeVerschieben: wochenende, feiertageVerschieben: feiertage, ...(stpo ? { kontext: 'stpo' as const } : {}) }).endDatum;

function pruefe(d: Dom, m: Modell, spur: string) {
  const h = hinweis(d);
  if (m.reiter !== 'allgemein') {
    expect(!!h, `${spur}: Hinweis im Reiter ${m.reiter}`).toBe(m.ferien !== null && m.ferien !== m.reiter);
    return;
  }
  // Was unten in den Feldern steht …
  const stpo = props(mitOption(d, 'vertraglich')[0]).value === 'stpo';
  const kasten = [...d.querySelectorAll('input[type="checkbox"]')].slice(-2).map((x) => !!props(x).checked);
  const kantonFelder = mitOption(d, 'NE');
  const feld = {
    start: /Ereignistag \(zählt nicht\)\s*(\d\d)\.(\d\d)\.(\d{4})/.exec(unten(d))!.slice(1, 4).reverse().join('-'),
    laenge: Number(props(d.querySelectorAll('input[type="number"]')[1]).value),
    einheit: props(mitOption(d, 'monate')[1]).value as Einheit,
    kanton: kantonFelder.length > 1 ? props(kantonFelder[1]).value as Kanton : m.oben.kanton,
  };
  // … ist auch das Gerechnete.
  expect(ende(d), `${spur}: Fristende zu den Feldern unten`).toBe(rechne(feld, stpo, kasten[0], kasten[1]));
  expect(stpo, `${spur}: Regime unten`).toBe(m.stpo);
  if (m.ferien === null) { expect(h, spur).toBeUndefined(); return; }
  // Oben Eingestelltes bzw. das Preset, je nachdem was zuletzt gewählt wurde.
  expect(feld.start, `${spur}: Datum`).toBe(m.oben.start);
  expect(feld.kanton, `${spur}: Kanton`).toBe(m.oben.kanton);
  if (m.dauer !== 'offen') {
    const soll = m.dauer === 'oben' ? m.oben : m.dauer;
    expect({ laenge: feld.laenge, einheit: feld.einheit }, `${spur}: Dauer`).toEqual({ laenge: soll.laenge, einheit: soll.einheit });
  }
  // Invariante: gleich gerechnet wie oben ODER Hinweis — und kein Hinweis ohne Abweichung.
  const gleich = m.ferien === (stpo ? 'stpo' : 'keine') && kasten[0] && kasten[1]
    && feld.laenge === m.oben.laenge && feld.einheit === m.oben.einheit;
  expect(!h, `${spur}: Hinweis ${h ?? 'fehlt'}`).toBe(gleich);
  if (gleich) expect(ende(d), `${spur}: Fristende wie oben`).toBe(rechne(m.oben, m.ferien === 'stpo'));
}

describe('Invariante über Zufallsfolgen', () => {
  it(`${FOLGEN} Folgen zu ${SCHRITTE} Schritten (Seed ${SEED}): unten wie oben, oder Hinweis`, async () => {
    const r = zufall(SEED);
    const aus = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
    const zaehler: Record<string, number> = {};
    for (let f = 0; f < FOLGEN; f++) {
      const d = await seite();
      const m: Modell = { oben: { start: HEUTE, laenge: 10, einheit: 'tage', kanton: 'ZH' }, ferien: null, reiter: 'allgemein', stpo: false, dauer: 'oben' };
      const spur: string[] = [];
      const neuMontiert = () => { m.stpo = false; m.dauer = 'oben'; };
      for (let s = 0; s < SCHRITTE; s++) {
        const art = aus(['regime', 'regime', 'chip', 'chip', 'suche', 'suche', 'laenge', 'einheit', 'kanton', 'start', 'reiter'] as const);
        zaehler[art] = (zaehler[art] ?? 0) + 1;
        if (art === 'regime') {
          const x = aus(['keine', 'stpo', 'keine', 'stpo', 'zpo', 'schkg', 'vwvg', 'bgg'] as const);
          spur.push(`oben ${x}`);
          await oben.regime(d, x);
          if (x !== m.ferien) {
            m.ferien = x;
            if (x === 'schkg' && m.oben.einheit === 'wochen') { m.oben.einheit = 'tage'; m.dauer = 'oben'; }
            const ziel: Reiter = x === 'zpo' || x === 'schkg' ? x : x === 'keine' || x === 'stpo' ? 'allgemein' : m.reiter;
            if (ziel !== m.reiter) { m.reiter = ziel; neuMontiert(); }
            if (x === 'keine' || x === 'stpo') m.stpo = x === 'stpo';
          }
        } else if (art === 'chip' || art === 'suche') {
          const p = aus(PRESETS);
          if (art === 'chip' && !knopf(d, p.label)) continue; // anderer Reiter bzw. im StPO-Modus nicht angeboten
          spur.push(`${art} ${p.label}`);
          await (art === 'chip' ? klick : suche)(d, p.label);
          if (m.reiter !== 'allgemein') { m.reiter = 'allgemein'; neuMontiert(); }
          if (p.or) m.stpo = false;
          m.dauer = p.dauer ?? 'offen';
        } else if (art === 'laenge') {
          m.oben.laenge = aus([3, 20, 30, 45].filter((n) => n !== m.oben.laenge));
          spur.push(`oben Länge ${m.oben.laenge}`);
          await oben.laenge(d, m.oben.laenge);
          m.dauer = 'oben';
        } else if (art === 'einheit') {
          m.oben.einheit = aus((['tage', 'wochen', 'monate'] as const).filter((e) => e !== m.oben.einheit && !(e === 'wochen' && m.ferien === 'schkg')));
          spur.push(`oben Einheit ${m.oben.einheit}`);
          await oben.einheit(d, m.oben.einheit);
          m.dauer = 'oben';
        } else if (art === 'kanton') {
          m.oben.kanton = aus((['ZH', 'NE', 'SO', 'GL'] as const).filter((k) => k !== m.oben.kanton));
          spur.push(`oben ${m.oben.kanton}`);
          await oben.kanton(d, m.oben.kanton);
        } else if (art === 'start') {
          m.oben.start = aus(['2026-03-07', '2026-04-21', '2025-12-23', '2026-05-25'].filter((x) => x !== m.oben.start));
          spur.push(`oben ${m.oben.start}`);
          await oben.start(d, m.oben.start);
        } else {
          const x = aus(['allgemein', 'zpo', 'schkg'] as const);
          spur.push(`Reiter ${x}`);
          await klick(d, REITER[x]);
          if (x !== m.reiter) { m.reiter = x; neuMontiert(); }
        }
        pruefe(d, m, `Folge ${f}: ${spur.join(' → ')}`);
      }
    }
    // Jede Bedienart kommt wirklich vor (ein leerer Lauf könnte nicht scheitern).
    for (const art of ['regime', 'chip', 'suche', 'laenge', 'einheit', 'kanton', 'start', 'reiter']) expect(zaehler[art], art).toBeGreaterThan(50);
  }, 60_000);
});
