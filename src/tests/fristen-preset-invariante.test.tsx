// @vitest-environment node
// ─── RECHTSLOGIK · FB RV-104, Nachzug zu #1465: Invariante des Tagerechners ─────────────────────────────
//
// Was das Allgemein-Formular unten rechnet (Regime, Datum, Länge, Einheit, Kanton, Verschiebung), stimmt mit dem
// einfachen Rechner oben überein, ODER unten steht sichtbar, was abweicht. Dazu, wer gewinnt:
//  - oben NACH einer Preset-Wahl geändert → kommt unten an, Länge immer mit ihrer Einheit;
//  - oben VOR der Preset-Wahl eingegeben → überschreibt Länge/Einheit des Presets nie, auch nicht bei der
//    ersten Ferien-Wahl (vorher meldet der einfache Rechner nichts, RL-24/UI-07).
//  - ZPO-/SchKG-Reiter: dieselbe Invariante; oben Geändertes kommt an, sobald oben dasselbe Regime gewählt ist.
//    Ein Preset ohne eigene Länge («richterlich») setzt nur «Tage» und trennt die Dauer von oben nie von ihrer Einheit.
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
import { berechneFrist } from '../lib/zpoFristen';
import { berechneSchkgFrist } from '../lib/schkgFristen';
import { berechneBggVwvgFrist } from '../lib/bggVwvgFristen';
import { PRESETS as ZPO_PRESETS } from '../lib/zpoPresets';
import { PRESETS_SCHKG } from '../lib/schkgPresets';
import type { ZpoFristnatur, ZpoVerfahren } from '../types/zpo';
import type { SchkgEinheit, SchkgFristnatur, SchkgModus } from '../types/schkg';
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

// ── ZPO-/SchKG-Reiter ───────────────────────────────────────────────────────────────────────────────────
/** Fristende im ZPO-/SchKG-Reiter (bei Doppelfristen das erste); `bgg`: nach Art. 44–46 BGG gerechnet. */
const endeVoll = (d: Dom) => {
  const t = /Fristende (?:\(dies ad quem\)|nach (BGG) \(Art\. 44–46 BGG\))\D*?(\d\d\.\d\d\.\d{4}) · 24\.00 Uhr/.exec(unten(d));
  return { datum: t?.[2], bgg: t?.[1] === 'BGG' };
};
const vorlage = (d: Dom) => [...d.querySelectorAll('select')].find((s) => s.textContent!.startsWith('– Vorlage wählen'))!;
const BGER = 'Beschwerde ans Bundesgericht – 30 Tage';
const ANTWORT = 'Klageantwort (ordentlich) – richterlich';

describe('Zweite Gegenprüfung #1465: Reiter ZPO und SchKG', () => {
  it('Auflage 2 · oben 3 Monate / 4 Wochen (ZPO), Preset ohne eigene Länge, dann Kanton NE: 22.06.2026 bzw. 16.04.2026', async () => {
    // Wie main; vorher 3 bzw. 4 TAGE (10.03. / 09.03.2026).
    const ohneLaenge = ZPO_PRESETS.filter((p) => p.laenge === undefined);
    expect(ohneLaenge.map((p) => p.key)).toEqual(['klageantwort', 'stellungnahme_summar', 'prosekution']);
    for (const p of ohneLaenge) {
      for (const [start, laenge, einheit, soll] of [
        ['2026-03-07', 3, 'monate', '22.06.2026'], ['2026-03-04', 4, 'wochen', '16.04.2026'], ['2026-03-07', 1, 'jahre', null], ['2026-03-07', 5, 'tage', null],
      ] as const) {
        const d = await seite();
        if (start !== HEUTE) await oben.start(d, start);
        await oben.laenge(d, laenge);
        await oben.einheit(d, einheit === 'tage' ? 'monate' : einheit);
        if (einheit === 'tage') await oben.einheit(d, 'tage');
        await oben.regime(d, 'zpo');
        await suche(d, p.label);
        await oben.kanton(d, 'NE');
        const spur = `${p.key} ${laenge} ${einheit}`;
        const e = berechneFrist({ ereignis: start, laenge, einheit, kanton: 'NE', verfahren: p.verfahren, fristnatur: p.fristnatur });
        expect(endeVoll(d).datum, spur).toBe(e.diesAdQuemISO.split('-').reverse().join('.'));
        if (soll && p.verfahren === 'ordentlich') expect(endeVoll(d).datum, spur).toBe(soll);
        expect(hinweis(d) ?? '', spur).not.toContain('Dauer oben');
      }
    }
  });
  it('Auflage 2 · auch nach einem früheren Preset MIT Länge (KESB, Berufung) bleibt die Dauer oben ganz', async () => {
    for (const frueher of [KESB, 'Berufung (ordentlich) – 30 Tage']) {
      const d = await seite();
      await oben.laenge(d, 3);
      await oben.einheit(d, 'monate');
      await oben.regime(d, 'zpo');
      await suche(d, frueher);
      await suche(d, ANTWORT);
      await oben.kanton(d, 'NE');
      expect(endeVoll(d).datum, frueher).toBe('22.06.2026');
      expect(hinweis(d), frueher).toBeUndefined();
    }
  });
  it('Auflage 1 · Preset «Beschwerde ans Bundesgericht»: der Hinweis nennt das BGG, nicht die ZPO', async () => {
    for (const [ferien, label] of [['keine', 'Keine Ferien'], ['stpo', 'Strafverfahren (StPO)'], ['zpo', 'Gerichtsferien (ZPO)'],
      ['schkg', 'Betreibungsferien (SchKG)'], ['vwvg', 'Verwaltungs-Stillstand (VwVG)'], ['bgg', 'BGG-Stillstand (Bundesgericht)']] as const) {
      const d = await seite();
      await oben.regime(d, ferien);
      await suche(d, BGER);
      expect(endeVoll(d), ferien).toEqual({ datum: '14.02.2025', bgg: true });
      expect(hinweis(d), ferien).not.toContain('hier gerechnet «Zivilprozess');
      expect(hinweis(d), ferien).toContain('Datum oben 07.03.2026, hier 15.01.2025; Dauer oben 10 Tage, hier 30 Tage');
      if (ferien === 'bgg') expect(hinweis(d)).not.toContain('hier gerechnet');
      else expect(hinweis(d), ferien).toContain(`oben gewählt «${label}», hier gerechnet «Bundesgericht (BGG)»`);
    }
    // Vorlage unten abgewählt: jetzt rechnet die ZPO, und der Hinweis folgt.
    const d = await seite();
    await oben.regime(d, 'bgg');
    await suche(d, BGER);
    await setze(vorlage(d), '');
    expect(endeVoll(d).bgg).toBe(false);
    expect(hinweis(d)).toContain('oben gewählt «BGG-Stillstand (Bundesgericht)», hier gerechnet «Zivilprozess (ZPO)»');
  });
  it('SchKG-Reiter · der Hinweis nennt das Stillstand-Regime des Presets; Doppelfristen und Info-Presets ohne falsche Dauer', async () => {
    const mit = (f: (p: (typeof PRESETS_SCHKG)[number]) => boolean) => PRESETS_SCHKG.find(f)!;
    const d = await seite();
    await oben.regime(d, 'schkg');
    await suche(d, mit((p) => p.modus === 'zpo_stillstand' && !!p.laenge).label);
    expect(hinweis(d)).toContain('hier gerechnet «Betreibung (SchKG), ZPO-Stillstand');
    await suche(d, mit((p) => !!p.wartefrist).label);
    expect(hinweis(d)).toContain('Dauer oben 10 Tage, hier zwei Fristen der Vorlage');
    await suche(d, mit((p) => !!p.infoOnly).label);
    expect(endeVoll(d).datum).toBeUndefined();
    expect(hinweis(d)).toBeUndefined();
  });
  it('Berufung über die Suche schützt ihre 30 Tage, bis oben die Dauer geändert wird; die Abweichung steht da', async () => {
    const d = await seite();
    await oben.laenge(d, 3);
    await oben.einheit(d, 'monate');
    await oben.regime(d, 'zpo');
    await suche(d, 'Berufung (ordentlich) – 30 Tage');
    await oben.kanton(d, 'NE');
    // 7.3.2026 + 30 Tage: Stillstand 29.3.–12.4. (Art. 145 Abs. 1 lit. a ZPO) → 21 Tage bis 28.3., 9 Tage ab 13.4. = 21.4.2026
    expect(endeVoll(d).datum).toBe('21.04.2026');
    expect(hinweis(d)).toContain('Dauer oben 3 Monate, hier 30 Tage');
    await oben.laenge(d, 1);
    expect(hinweis(d)).toBeUndefined(); // jetzt 1 Monat, wie oben
  });
  it('Der Schutz der gesuchten Berufung endet mit ihrem Reiter: im SchKG-Reiter gilt wieder die oben geänderte Dauer', async () => {
    for (const weg of ['Reiter', 'Regime'] as const) {
      const d = await seite();
      await oben.laenge(d, 8);
      await oben.regime(d, weg === 'Regime' ? 'zpo' : 'schkg');
      await suche(d, 'Berufung (ordentlich) – 30 Tage');
      if (weg === 'Regime') await oben.regime(d, 'schkg'); else await klick(d, 'Betreibung (SchKG)');
      // RV-106 (offener Vorbestand, wie main): die Auswahl «Frist-Vorlage» schützt ihre Dauer nicht vor der oben geänderten.
      const einleitung = PRESETS_SCHKG.find((p) => p.phase === 'einleitung' && p.laenge === 5)!;
      await setze(vorlage(d), einleitung.key);
      await oben.kanton(d, 'NE');
      expect(props(d.querySelectorAll('input[type="number"]')[1]).value, weg).toBe(8);
      expect(hinweis(d) ?? '', weg).not.toContain('Dauer oben');
    }
  });
  it('Alte Eingaben oben überschreiben das gesuchte Preset nicht sofort (`alt`-Sperre), der Hinweis nennt alle Werte', async () => {
    const d = await seite();
    await oben.laenge(d, 8);
    await oben.kanton(d, 'NE');
    await oben.regime(d, 'zpo');
    await suche(d, ANTWORT);
    expect(endeVoll(d).datum).toBe('14.02.2025'); // Beispielwerte des Formulars: 15.1.2025 + 30 Tage (Fr)
    expect(hinweis(d)).toContain('Datum oben 07.03.2026, hier 15.01.2025; Dauer oben 8 Tage, hier 30 Tage; Kanton oben NE, hier ZH');
    expect(unten(d)).toContain('Vom Gericht angesetzt – Dauer eingeben'); // das Preset ist noch gewählt
  });
  it('gleiche Werte, weitere Angaben unten: nur das abweichende Fristende steht da (Zustellung in den Betreibungsferien)', async () => {
    const d = await seite();
    await oben.start(d, '2025-12-23');
    await oben.regime(d, 'schkg');
    const w = { ereignis: '2025-12-23', laenge: 10, einheit: 'tage', kanton: 'ZH', modus: 'schkg_betreibungsferien', fristnatur: 'frist' } as const;
    const [o, u] = [berechneSchkgFrist(w), berechneSchkgFrist({ ...w, ausloeser: 'Zustellung Zahlungsbefehl' })].map((x) => x.diesAdQuemISO.split('-').reverse().join('.'));
    expect(o).not.toBe(u);
    expect(endeVoll(d).datum).toBe(u);
    expect(hinweis(d)).toContain(`Fristende oben ${o}, hier ${u} wegen weiterer Angaben`);
  });
});

describe('Hinweiszeilen: Datum, Kanton, Vertragsfrist, Einzahl, leere Dauer oben', () => {
  it('unten von Hand geändert (Reiter «Allgemein»): jede Abweichung steht einzeln da', async () => {
    const d = await seite();
    await oben.regime(d, 'keine');
    expect(hinweis(d)).toBeUndefined();
    await setze(mitOption(d, 'NE')[1], 'GL');
    expect(hinweis(d)).toBe('Abweichend vom einfachen Rechner oben: Kanton oben ZH, hier GL. ');
    await setze(mitOption(d, 'NE')[1], 'ZH');
    await setze(mitOption(d, 'vertraglich')[0], 'vertraglich');
    expect(hinweis(d)).toBe('Abweichend vom einfachen Rechner oben: hier Vertragsfrist (Samstag verschiebt nicht). ');
    await setze(mitOption(d, 'vertraglich')[0], 'gesetzlich');
    const felder = [...d.querySelectorAll('input[placeholder="TT.MM.JJJJ"]')];
    await setze(felder[felder.length - 1], '09.03.2026');
    expect(hinweis(d)).toBe('Abweichend vom einfachen Rechner oben: Datum oben 07.03.2026, hier 09.03.2026. ');
  });
  it('Einzahl: «1 Monat», «1 Jahr», «1 Tag», «1 Woche»', async () => {
    const d = await seite();
    await oben.regime(d, 'keine');
    await klick(d, MONAT);
    expect(hinweis(d)).toContain('Dauer oben 10 Tage, hier 1 Monat. ');
    await klick(d, VATER);
    expect(hinweis(d)).toContain('hier 1 Jahr. ');
    await oben.laenge(d, 1);
    await klick(d, KESB);
    expect(hinweis(d)).toContain('Dauer oben 1 Tag, hier 30 Tage');
    await oben.einheit(d, 'wochen');
    await klick(d, KESB);
    expect(hinweis(d)).toContain('Dauer oben 1 Woche, hier 30 Tage');
  });
  it('leere Dauer oben: kein Vergleich mit der letzten gültigen Eingabe, sondern «dort wird nichts gerechnet»', async () => {
    const LEER = 'Im einfachen Rechner oben ist die Eingabe unvollständig oder ungültig; dort wird nichts gerechnet.';
    for (const [ferien, preset] of [['stpo', KESB], ['zpo', BGER], ['schkg', PRESETS_SCHKG[0].label]] as const) {
      const d = await seite();
      await oben.regime(d, ferien);
      await suche(d, preset);
      expect(hinweis(d), ferien).toBeDefined();
      await setze(d.querySelectorAll('input[type="number"]')[0], '');
      expect(unten(d), ferien).toContain(LEER);
      expect(hinweis(d), ferien).toBeUndefined();
      expect(unten(d), ferien).not.toContain('Der einfache Rechner oben rechnet weiter');
      await oben.laenge(d, 45);
      expect(unten(d), ferien).not.toContain(LEER);
    }
    // Ohne Ferien-Wahl oben gibt es nichts zu vergleichen.
    const d = await seite();
    await setze(d.querySelectorAll('input[type="number"]')[0], '');
    expect(unten(d)).not.toContain(LEER);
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
const AUSLOESER = 'Zustellung Zahlungsbefehl';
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
/** Alle berechenbaren Presets der Reiter ZPO/SchKG (nur Suche und Auswahl «Frist-Vorlage»). `dauer: null`: ohne eigene Länge;
 *  `doppel`: Warte- und Verwirkungsfrist. */
const VOLL_PRESETS = [
  ...ZPO_PRESETS.map((p) => ({ regime: 'zpo' as const, p })),
  ...PRESETS_SCHKG.filter((p) => !p.infoOnly).map((p) => ({ regime: 'schkg' as const, p })),
].map(({ regime, p }) => ({
  regime, key: p.key, label: p.label, dauer: p.laenge ? { laenge: p.laenge, einheit: p.einheit! } : null,
  doppel: 'wartefrist' in p && p.wartefrist ? p.wartefrist : null, ausloeser: 'ausloeser' in p ? p.ausloeser : AUSLOESER,
}));
/** Eigenes Soll-Modell der Bedienregeln (unabhängig von der Umsetzung geführt). `dauer`: 'oben' = wie oben,
 *  'offen' = Preset ohne eigene Länge, hier nur die Invariante prüfen. */
type Modell = {
  oben: Dauer & { start: string; kanton: Kanton }; ferien: Ferien | null; reiter: Reiter;
  stpo: boolean; dauer: 'oben' | 'offen' | Dauer;
  /** ZPO/SchKG: die letzte Meldung von oben kam im Formular an (gleiches Regime, seither keine Suche/kein Reiter). */
  frisch: boolean; doppel: Dauer | null; ausloeser: string;
};
const rechne = (w: Dauer & { start: string; kanton: Kanton }, stpo: boolean, wochenende = true, feiertage = true) =>
  berechneAllgemeineFrist({ ...w, wochenendeVerschieben: wochenende, feiertageVerschieben: feiertage, ...(stpo ? { kontext: 'stpo' as const } : {}) }).endDatum;

/** Dieselbe Invariante für ZPO/SchKG: Enddatum gegen die Engine, Werte gegen oben, Hinweis genau bei Abweichung. */
function pruefeVoll(d: Dom, m: Modell, reiter: 'zpo' | 'schkg', spur: string) {
  const h = hinweis(d);
  const wahl = (option: string) => props(mitOption(d, option)[0]).value;
  const start = String(props(d.querySelectorAll('input[placeholder="TT.MM.JJJJ"]')[1]).value).split('.').reverse().join('-');
  const kanton = props(mitOption(d, 'NE')[1]).value as Kanton;
  const dauer: Dauer = m.doppel ?? {
    laenge: Number(props(d.querySelectorAll('input[type="number"]')[1]).value), einheit: props(mitOption(d, 'monate')[1]).value as Einheit,
  };
  const w = { ereignis: start, ...dauer, kanton };
  const bgg = reiter === 'zpo' && props(vorlage(d)).value === 'schied_bger';
  const modus = reiter === 'schkg' ? wahl('zpo_stillstand') as SchkgModus : null;
  const verfahren = reiter === 'zpo' ? wahl('rechtsmittel_summarisch') as ZpoVerfahren : null;
  const iso = bgg ? berechneBggVwvgFrist({ regime: 'bgg', ...w }).diesAdQuemISO
    : verfahren ? berechneFrist({ ...w, verfahren, fristnatur: wahl('gerichtlich') as ZpoFristnatur }).diesAdQuemISO
      : berechneSchkgFrist({ ...w, einheit: w.einheit as SchkgEinheit, modus: modus!, ausloeser: m.ausloeser, fristnatur: m.doppel ? 'wartefrist' : wahl('ordnungsfrist') as SchkgFristnatur }).diesAdQuemISO;
  expect(endeVoll(d), `${spur}: Fristende zu den Feldern unten`).toEqual({ datum: iso.split('-').reverse().join('.'), bgg });
  if (m.ferien === null) { expect(h, spur).toBeUndefined(); return; }
  if (m.frisch) {
    expect({ start, kanton }, `${spur}: Datum und Kanton`).toEqual({ start: m.oben.start, kanton: m.oben.kanton });
    // 'offen': RV-106 — eine Auswahl «Frist-Vorlage» meldet sich oben nicht; wer dann gewinnt, ist offener Vorbestand.
    // Die Invariante unten (gleich oder Hinweis) gilt auch dort. RV-105 (BGG-Preset fällt auf ZPO) ebenso.
    if (m.dauer !== 'offen') {
      const { laenge, einheit } = m.dauer === 'oben' ? m.oben : m.dauer;
      expect(dauer, `${spur}: Dauer`).toEqual({ laenge, einheit });
    }
  }
  const regime = bgg ? 'bgg' : modus ? (modus === 'schkg_betreibungsferien' ? 'schkg' : null)
    : verfahren && ['summarisch', 'rechtsmittel_summarisch', 'schlichtung'].includes(verfahren) ? null : 'zpo';
  expect(!!h?.includes('hier gerechnet «'), `${spur}: Regime im Hinweis ${h}`).toBe(regime !== m.ferien);
  if (regime !== m.ferien) {
    expect(h, spur).toContain(`hier gerechnet «${bgg ? 'Bundesgericht (BGG)' : reiter === 'zpo' ? 'Zivilprozess (ZPO)' : 'Betreibung (SchKG)'}`);
  }
  const gleich = regime === m.ferien && !m.doppel && start === m.oben.start && kanton === m.oben.kanton
    && dauer.laenge === m.oben.laenge && dauer.einheit === m.oben.einheit;
  const o = { ereignis: m.oben.start, laenge: m.oben.laenge, einheit: m.oben.einheit, kanton: m.oben.kanton };
  const endeOben = !gleich ? null : regime === 'bgg' ? berechneBggVwvgFrist({ regime: 'bgg', ...o }).diesAdQuemISO
    : regime === 'zpo' ? berechneFrist({ ...o, verfahren: 'ordentlich', fristnatur: 'gesetzlich' }).diesAdQuemISO
      : berechneSchkgFrist({ ...o, einheit: o.einheit as SchkgEinheit, modus: 'schkg_betreibungsferien', fristnatur: 'frist' }).diesAdQuemISO;
  expect(!h, `${spur}: Hinweis ${h ?? 'fehlt'}`).toBe(endeOben === iso);
}

function pruefe(d: Dom, m: Modell, spur: string) {
  const h = hinweis(d);
  if (m.reiter !== 'allgemein') { pruefeVoll(d, m, m.reiter, spur); return; }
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
      const m: Modell = { oben: { start: HEUTE, laenge: 10, einheit: 'tage', kanton: 'ZH' }, ferien: null, reiter: 'allgemein', stpo: false, dauer: 'oben', frisch: false, doppel: null, ausloeser: AUSLOESER };
      const spur: string[] = [];
      const neuMontiert = () => { m.stpo = false; m.dauer = 'oben'; m.frisch = false; m.doppel = null; m.ausloeser = AUSLOESER; };
      /** Oben hat sich etwas geändert: kommt im ZPO-/SchKG-Formular nur bei gleichem Regime an (Doppelfrist fällt dann weg). */
      const meldet = () => { m.frisch = m.ferien === m.reiter; if (m.frisch) m.doppel = null; };
      for (let s = 0; s < SCHRITTE; s++) {
        const art = aus(['regime', 'regime', 'chip', 'chip', 'suche', 'suche', 'laenge', 'einheit', 'kanton', 'start', 'reiter', 'voll', 'voll', 'voll', 'vorlage', 'vorlage', 'vorlage'] as const);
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
            meldet();
          }
        } else if (art === 'voll') {
          const p = aus(VOLL_PRESETS);
          spur.push(`Suche ${p.label}`);
          await suche(d, p.label);
          m.reiter = p.regime; neuMontiert();
          m.dauer = p.dauer ?? 'oben'; m.doppel = p.doppel; m.ausloeser = p.ausloeser;
        } else if (art === 'vorlage') {
          // Alle berechenbaren Vorlagen der gerade offenen Phase.
          const wahl = vorlage(d);
          const angebot = VOLL_PRESETS.filter((x) => x.regime === m.reiter && wahl?.querySelector(`option[value="${x.key}"]`));
          if (angebot.length === 0) continue; // Reiter «Allgemein»
          const p = aus(angebot);
          spur.push(`Vorlage ${p.label}`);
          await setze(wahl, p.key);
          m.dauer = 'offen'; m.doppel = p.doppel; m.ausloeser = p.ausloeser;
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
          m.dauer = 'oben'; meldet();
        } else if (art === 'einheit') {
          m.oben.einheit = aus((['tage', 'wochen', 'monate'] as const).filter((e) => e !== m.oben.einheit && !(e === 'wochen' && m.ferien === 'schkg')));
          spur.push(`oben Einheit ${m.oben.einheit}`);
          await oben.einheit(d, m.oben.einheit);
          m.dauer = 'oben'; meldet();
        } else if (art === 'kanton') {
          m.oben.kanton = aus((['ZH', 'NE', 'SO', 'GL'] as const).filter((k) => k !== m.oben.kanton));
          spur.push(`oben ${m.oben.kanton}`);
          await oben.kanton(d, m.oben.kanton); meldet();
        } else if (art === 'start') {
          m.oben.start = aus(['2026-03-07', '2026-04-21', '2025-12-23', '2026-05-25'].filter((x) => x !== m.oben.start));
          spur.push(`oben ${m.oben.start}`);
          await oben.start(d, m.oben.start); meldet();
        } else {
          const x = aus(['allgemein', 'zpo', 'schkg'] as const);
          spur.push(`Reiter ${x}`);
          await klick(d, REITER[x]);
          if (x !== m.reiter) { m.reiter = x; neuMontiert(); }
        }
        zaehler[art] = (zaehler[art] ?? 0) + 1; // nur wirklich gespielte Schritte
        pruefe(d, m, `Folge ${f}: ${spur.join(' → ')}`);
      }
    }
    // Jede Bedienart kommt wirklich vor (ein leerer Lauf könnte nicht scheitern).
    for (const art of ['regime', 'chip', 'suche', 'laenge', 'einheit', 'kanton', 'start', 'reiter', 'voll', 'vorlage']) expect(zaehler[art], art).toBeGreaterThan(50);
  }, 60_000);
});
