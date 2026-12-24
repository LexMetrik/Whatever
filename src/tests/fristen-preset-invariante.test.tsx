// @vitest-environment node
// ─── RECHTSLOGIK · FB RV-104, Umbau zu #1465: Zustand abgeleitet statt gemerkt ──────────────────────────
//
// Harte Regel: Eine Frist-Vorlage ist genau dann als gewählt sichtbar, wenn unten genau mit ihrer Dauer und ihrem Regime
// gerechnet wird (soweit sie sie festlegt). Von oben ändert sie nichts; wer unten etwas ändert, das sie festlegt, löst sie,
// die Werte bleiben als eigene Eingaben stehen. Eine eigene Eingabe unten gilt, bis DASSELBE Feld oben geändert wird.
// Ausnahme «Beschwerde ans Bundesgericht»: bleibt auch bei anderer Länge gewählt (sonst fiele sie still auf die ZPO).
// Dazu: unten gleich wie oben ODER sichtbarer Hinweis, der genau die Abweichungen nennt.
// Die Folgen laufen auf der echten Seite (linkedom). Solange oben nichts gemeldet ist (keine Ferien-Wahl), gelten unten
// die Beispielwerte des Formulars.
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
import { PHASEN, PRESETS as ZPO_PRESETS } from '../lib/zpoPresets';
import { PHASEN_SCHKG, PRESETS_SCHKG } from '../lib/schkgPresets';
import { PRESET_INDEX } from '../lib/presetIndex';
import type { ZpoFristnatur, ZpoVerfahren } from '../types/zpo';
import type { SchkgEinheit, SchkgFristnatur, SchkgModus } from '../types/schkg';
import { FERIEN_OPTIONEN, type Ferien } from '../components/forms/einfacheFristTexte';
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
  const [ort, setOrt] = useState(() => ({ pathname: '/rechner/tagerechner', search: window.location.search, hash: window.location.hash }));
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
const deutsch = (iso: string) => iso.split('-').reverse().join('.');
async function seite(search = '', hash = ''): Promise<Dom> {
  await raeume();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 2, 7, 10, 0, 0));
  const { document } = parseHTML('<!doctype html><html><body><div id="app"></div></body></html>');
  const ort = { search, hash, pathname: '/rechner/tagerechner', origin: 'https://lexmetrik.test' };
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
/** React erkennt «input»-Ereignisse nur, wenn beim Laden ein DOM da ist (hier: node). Darum der onChange-Handler direkt. */
const setze = (e: Element, value: string) => act(async () => { props(e).onChange!({ target: { value } }); });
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
const hinweis = (d: Dom) => /Abweichend vom einfachen Rechner oben:.*?(?=Hier gilt, was in diesem Formular steht\.)/.exec(unten(d))?.[0];
const LEER = 'Im einfachen Rechner oben ist die Eingabe unvollständig oder ungültig; dort wird nichts gerechnet.';
/** Felder unten: Datum ist in allen Reitern das letzte, Zahl/Einheit/Kanton das zweite der Seite. */
const feldUnten = {
  start: (d: Dom) => [...d.querySelectorAll('input[placeholder="TT.MM.JJJJ"]')].at(-1)!,
  laenge: (d: Dom) => d.querySelectorAll('input[type="number"]')[1],
  einheit: (d: Dom) => mitOption(d, 'monate')[1],
  kanton: (d: Dom) => mitOption(d, 'NE')[1],
};
const vorlage = (d: Dom) => [...d.querySelectorAll('select')].find((s) => s.textContent!.startsWith('– Vorlage wählen'))!;
/** Fristende im ZPO-/SchKG-Reiter (bei Doppelfristen das erste); `bgg`: nach Art. 44–46 BGG gerechnet. */
const endeVoll = (d: Dom) => {
  const t = /Fristende (?:\(dies ad quem\)|nach (BGG) \(Art\. 44–46 BGG\))\D*?(\d\d\.\d\d\.\d{4}) · 24\.00 Uhr/.exec(unten(d));
  return { datum: t?.[2], bgg: t?.[1] === 'BGG' };
};
const KESB = 'KESB-Beschwerde – 30 Tage';
const VATER = 'Vaterschaftsklage der Mutter – 1 Jahr';
const MONAT = 'Monatsfrist (gesetzlich)';

const BGER = 'Beschwerde ans Bundesgericht – 30 Tage';
const BERUFUNG = 'Berufung (ordentlich) – 30 Tage';
const WECHSEL = 'Umgestellt auf Art. 77/78 OR';

// Soll-Daten von Hand: Ereignis Sa 7.3.2026 zählt nicht (Art. 77 Abs. 1 Ziff. 1 OR); im März bleiben 24 Tage.
describe('Benannte Folgen, Reiter «Allgemein»', () => {
  it('F1 · «Monatsfrist» / «Vaterschaftsklage», danach oben Länge 3 bzw. 20: die Vorlage behält ihre Dauer, der Hinweis nennt beide', async () => {
    for (const [weg, waehle] of wege) {
      for (const einheitVorher of [true, false]) {
        for (const [preset, n, soll, hier] of [[MONAT, 3, '07.04.2026', '1 Monat'], [VATER, 20, '08.03.2027', '1 Jahr']] as const) {
          const d = await seite();
          await oben.regime(d, 'keine');
          if (einheitVorher) { await oben.einheit(d, 'monate'); await oben.einheit(d, 'tage'); }
          await waehle(d, preset);
          await oben.laenge(d, n);
          expect(ende(d), `${weg} ${preset}`).toBe(soll); // 7.3.2027 ist ein Sonntag
          expect(hinweis(d), weg).toBe(`Abweichend vom einfachen Rechner oben: Dauer oben ${n} Tage, hier ${hier}. `);
        }
      }
    }
  });
  it('A1/B3 · KESB behält 30 Tage (07.04.2026; 6.4. = Ostermontag), wann immer oben die Dauer geändert wird, mit Hinweis', async () => {
    for (const [weg, waehle] of wege) {
      const folgen: [string, string, (d: Dom) => Promise<void>][] = [
        ['oben 45 vor der ersten Ferien-Wahl', '45 Tage', async (d) => { await oben.laenge(d, 45); await waehle(d, KESB); await oben.regime(d, 'keine'); }],
        ['oben 45 nach dem Preset, dann Ferien-Wahl', '45 Tage', async (d) => { await waehle(d, KESB); await oben.laenge(d, 45); await oben.regime(d, 'keine'); }],
        ['oben 45 nach Ferien-Wahl und Preset', '45 Tage', async (d) => { await oben.regime(d, 'keine'); await waehle(d, KESB); await oben.laenge(d, 45); }],
        ['oben nur die Einheit', '10 Monate', async (d) => { await oben.regime(d, 'keine'); await waehle(d, KESB); await oben.einheit(d, 'monate'); }],
        ['B3: Einheit bei ungültigem Datum, Preset, Datum korrigiert', '10 Monate', async (d) => {
          await oben.regime(d, 'keine');
          await oben.start(d, '2026-02-31');
          await oben.einheit(d, 'monate');
          await waehle(d, KESB);
          expect(unten(d)).toContain(LEER);
          await oben.start(d, HEUTE);
        }],
      ];
      for (const [name, dauerOben, folge] of folgen) {
        const d = await seite();
        await folge(d);
        expect(ende(d), `${weg} ${name}`).toBe('07.04.2026');
        expect(hinweis(d), `${weg} ${name}`).toBe(`Abweichend vom einfachen Rechner oben: Dauer oben ${dauerOben}, hier 30 Tage. `);
      }
    }
  });
  it('Zweiter Klick auf die gewählte Vorlage wählt sie ab: Dauer und Regime wie oben, kein Hinweis', async () => {
    const d = await seite();
    await oben.kanton(d, 'NE');
    await oben.laenge(d, 30);
    await oben.regime(d, 'stpo');
    await klick(d, KESB);
    expect(knopf(d, KESB)!.getAttribute('aria-pressed')).toBe('true');
    expect(ende(d)).toBe('06.04.2026');
    expect(unten(d)).toContain(WECHSEL);
    await klick(d, KESB);
    expect(knopf(d, KESB)!.getAttribute('aria-pressed')).toBe('false');
    expect(ende(d)).toBe('07.04.2026');
    expect(hinweis(d)).toBeUndefined();
    expect(unten(d)).not.toContain(WECHSEL);
    // Länge unten von Hand geändert: der Klick setzt die Vorlage wieder ein, statt sie abzuwählen.
    await klick(d, KESB);
    await setze(feldUnten.laenge(d), '25');
    expect(hinweis(d)).toContain('Dauer oben 30 Tage, hier 25 Tage');
    await klick(d, KESB);
    expect(ende(d)).toBe('06.04.2026');
  });
  it('H1 · oben StPO (NE, 30 Tage), Reiter ZPO und zurück: wieder StPO wie oben, 07.04.2026, kein Hinweis', async () => {
    const d = await seite();
    await oben.kanton(d, 'NE');
    await oben.laenge(d, 30);
    await oben.regime(d, 'stpo');
    expect(ende(d)).toBe('07.04.2026');
    await klick(d, 'Zivilprozess (ZPO)');
    expect(hinweis(d)).toBe('Abweichend vom einfachen Rechner oben: oben gewählt «Strafverfahren (StPO)», hier gerechnet «Zivilprozess (ZPO)». ');
    await klick(d, 'Allgemein (Vertrag/OR)');
    expect(ende(d)).toBe('07.04.2026');
    expect(hinweis(d)).toBeUndefined();
  });
  it('unten von Hand «StPO», Vorlage aus der Suche: bleibt StPO; nach einem Reiterwechsel gilt wieder die Wahl oben', async () => {
    for (const weg of ['Reiter', 'oben'] as const) {
      const d = await seite();
      const fristart = () => props(mitOption(d, 'vertraglich')[0]).value;
      await oben.regime(d, 'keine');
      await setze(mitOption(d, 'vertraglich')[0], 'stpo');
      await suche(d, 'Tagesfrist (Kalendertage)');
      expect(fristart(), weg).toBe('stpo');
      expect(hinweis(d), weg).toBe('Abweichend vom einfachen Rechner oben: oben «Keine Ferien», hier Art. 90 StPO. ');
      if (weg === 'Reiter') { await klick(d, 'Zivilprozess (ZPO)'); await klick(d, 'Allgemein (Vertrag/OR)'); }
      else { await oben.regime(d, 'zpo'); await oben.regime(d, 'keine'); }
      expect(fristart(), weg).toBe('gesetzlich');
      expect(hinweis(d), weg).toBeUndefined();
    }
  });
  it('H1 · oben ZPO, Reiter «Allgemein»: Datum, Dauer und Kanton kommen an, das abweichende Regime steht da', async () => {
    const d = await seite();
    await oben.regime(d, 'zpo');
    await klick(d, 'Allgemein (Vertrag/OR)');
    await oben.laenge(d, 30);
    await oben.kanton(d, 'NE');
    expect(ende(d)).toBe('06.04.2026');
    expect(hinweis(d)).toBe('Abweichend vom einfachen Rechner oben: oben «Gerichtsferien (ZPO)», hier Art. 77/78 OR. ');
  });
  it('H2 · «Umgestellt auf Art. 77/78 OR» genau, solange die gewählte Vorlage nicht nach der StPO rechnet', async () => {
    const NICHT = `${WECHSEL}: Die gewählte Frist-Vorlage rechnet nicht nach der StPO.`;
    for (const [weg, waehle] of wege) {
      const d = await seite();
      await oben.regime(d, 'stpo');
      await waehle(d, KESB);
      expect(unten(d), weg).toContain(NICHT);
      await waehle(d, 'Tagesfrist (Kalendertage)');
      expect(unten(d), weg).not.toContain(WECHSEL);
      expect(hinweis(d), weg).toBeUndefined(); // wieder StPO, wie oben
      expect(unten(d), weg).not.toContain('Art. 450b Abs. 1 ZGB: Start');
      await waehle(d, VATER);
      expect(unten(d), weg).toContain(NICHT);
      await suche(d, 'Kalendertage ohne Verschiebung'); // als Chip im StPO-Modus nicht angeboten
      expect(unten(d), weg).toContain(NICHT);
      expect(hinweis(d), weg).toContain('hier ohne Verschiebung auf den nächsten Werktag');
    }
  });
  it('H3 · «Monatsfrist» behält ihren Monat, ob oben etwas eingegeben war oder nicht', async () => {
    const d = await seite();
    await oben.regime(d, 'keine');
    await oben.laenge(d, 45);
    await klick(d, MONAT);
    await oben.kanton(d, 'NE');
    expect(ende(d)).toBe('07.04.2026'); // 7.3. + 1 Monat = Di 7.4.2026
    const o = await seite();
    await klick(o, MONAT);
    await oben.regime(o, 'keine');
    expect(ende(o)).toBe('07.04.2026');
  });
  it('«Tagesfrist» legt keine Länge fest: oben 3 Monate gelten als Ganzes (nie «3 Tage»)', async () => {
    const d = await seite();
    await oben.laenge(d, 3);
    await oben.einheit(d, 'monate');
    await klick(d, 'Tagesfrist (Kalendertage)');
    await oben.regime(d, 'keine');
    expect(ende(d)).toBe('08.06.2026'); // 7.6.2026 ist ein Sonntag
    expect(hinweis(d)).toBeUndefined();
  });
  it('unten von Hand geändert: jede Abweichung steht einzeln da; oben dasselbe Feld geändert gewinnt', async () => {
    const d = await seite();
    await oben.regime(d, 'keine');
    expect(hinweis(d)).toBeUndefined();
    await setze(feldUnten.kanton(d), 'GL');
    expect(hinweis(d)).toBe('Abweichend vom einfachen Rechner oben: Kanton oben ZH, hier GL. ');
    await oben.laenge(d, 12); // ein ANDERES Feld oben lässt GL stehen
    expect(hinweis(d)).toBe('Abweichend vom einfachen Rechner oben: Kanton oben ZH, hier GL. ');
    await oben.kanton(d, 'NE');
    expect(hinweis(d)).toBeUndefined();
    await setze(mitOption(d, 'vertraglich')[0], 'vertraglich');
    expect(hinweis(d)).toBe('Abweichend vom einfachen Rechner oben: hier Vertragsfrist (Samstag verschiebt nicht). ');
    await setze(mitOption(d, 'vertraglich')[0], 'gesetzlich');
    await setze(feldUnten.start(d), '09.03.2026');
    expect(hinweis(d)).toBe('Abweichend vom einfachen Rechner oben: Datum oben 07.03.2026, hier 09.03.2026. ');
    await setze(feldUnten.start(d), '07.03.2026');
    await setze(feldUnten.laenge(d), '');
    expect(hinweis(d)).toBe('Abweichend vom einfachen Rechner oben: Dauer oben 12 Tage, hier keine gültige Dauer. ');
    expect(ende(d)).toBeUndefined();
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
    expect(hinweis(d)).toContain('Dauer oben 1 Woche, hier 30 Tage');
  });
});

describe('Benannte Folgen, Reiter ZPO und SchKG', () => {
  // Art. 20, 179 Abs. 1, 239 Abs. 1 SchKG: fünf Tage → Do 12.3.2026. Art. 110 Abs. 1: 30 Tage → 6.4. in den
  // Betreibungsferien (29.3.–12.4., Art. 56 Abs. 1 Ziff. 2) → dritter Tag danach 15.4. (Art. 63). Art. 138 Abs. 2 Ziff. 3:
  // 20 Tage → Fr 27.3. Art. 166 Abs. 2: 15 Monate → Mo 7.6.2027.
  const B1 = [
    ['Rechtsvorschlag Wechselbetreibung – 5 Tage', '12.03.2026', '5 Tage'], ['Beschwerde Wechselbetreibung – 5 Tage', '12.03.2026', '5 Tage'],
    ['Anfechtung erste Gläubigerversammlung – 5 Tage', '12.03.2026', '5 Tage'], ['Teilnahme an Pfändung (Anschluss) – 30 Tage', '15.04.2026', '30 Tage'],
    ['Lastenverzeichnis – Eingabe Ansprüche – 20 Tage', '27.03.2026', '20 Tage'], ['Konkursbegehren – Verwirkung – 15 Monate', '07.06.2027', '15 Monate'],
  ] as const;
  it('B1 · automatische Umstellung Wochen → Tage überschreibt keine Vorlage (Suche und Auswahl «Frist-Vorlage»)', async () => {
    for (const [label, soll, hier] of B1) {
      const p = PRESETS_SCHKG.find((x) => x.label === label)!;
      for (const weg of ['Suche', 'Vorlage'] as const) {
        const d = await seite();
        await oben.regime(d, 'keine');
        await oben.einheit(d, 'wochen');
        if (weg === 'Suche') await suche(d, label);
        else {
          await klick(d, 'Betreibung (SchKG)');
          const phase = PHASEN_SCHKG.find((x) => x.code === p.phase)!.label;
          if (p.phase !== 'einleitung') await klick(d, phase);
          await setze(vorlage(d), p.key);
        }
        await oben.regime(d, 'schkg');
        expect(endeVoll(d).datum, `${weg} ${label}`).toBe(soll);
        expect(props(vorlage(d)).value, `${weg} ${label}`).toBe(p.key);
        expect(hinweis(d), `${weg} ${label}`).toContain(`Dauer oben 10 Tage, hier ${hier}`);
      }
    }
  });
  it('B2 · Vorlage ersetzt, abgewählt oder Phase gewechselt: wieder die Dauer von oben (5 Tage, 12.03.2026)', async () => {
    for (const erst of [BERUFUNG, 'Revision – 90 Tage (relativ)', 'Gültigkeit Klagebewilligung – 3 Monate']) {
      for (const danach of ['Ersatz', 'leer', 'Phase'] as const) {
        const d = await seite();
        await oben.laenge(d, 5);
        await oben.regime(d, 'zpo');
        await suche(d, erst);
        expect(hinweis(d), erst).toContain('Dauer oben 5 Tage, hier ');
        if (danach === 'leer') await setze(vorlage(d), '');
        else await klick(d, 'Erstinstanz');
        if (danach === 'Ersatz') await setze(vorlage(d), 'klageantwort');
        await oben.kanton(d, 'NE');
        expect(endeVoll(d).datum, `${erst} ${danach}`).toBe('12.03.2026');
        expect(hinweis(d), `${erst} ${danach}`).toBeUndefined();
      }
    }
  });
  it('B2 · SchKG: Doppelaufruf (10 Tage) ersetzt durch Faustpfand (zwei Fristen): beide Fristen der Vorlage bleiben', async () => {
    const d = await seite();
    await oben.laenge(d, 5);
    await oben.regime(d, 'schkg');
    await suche(d, 'Doppelaufruf-Begehren – 10 Tage');
    await setze(vorlage(d), 'pfandverwertung_faust');
    await oben.kanton(d, 'NE');
    // Art. 154 Abs. 1 SchKG: frühestens ein Monat; Soll aus der Engine zur Wartefrist der Vorlage.
    const e = berechneSchkgFrist({ ereignis: HEUTE, laenge: 1, einheit: 'monate', modus: 'schkg_betreibungsferien', fristnatur: 'wartefrist', kanton: 'NE', ausloeser: 'Zustellung Zahlungsbefehl (Bedenkfrist Art. 152 SchKG)' });
    expect(endeVoll(d).datum).toBe(deutsch(e.diesAdQuemISO));
    expect(hinweis(d)).toBe('Abweichend vom einfachen Rechner oben: Dauer oben 5 Tage, hier zwei Fristen der Vorlage (frühestens/spätestens). ');
  });
  it('RV-105 · «Beschwerde ans Bundesgericht» bleibt eine BGG-Frist: SO, 17.3.2026 → 01.05.2026 (ZPO wäre 04.05.)', async () => {
    const d = await seite();
    await oben.start(d, '2026-03-17');
    await oben.laenge(d, 30);
    await oben.regime(d, 'zpo');
    await suche(d, BGER);
    await oben.kanton(d, 'SO');
    expect(endeVoll(d)).toEqual({ datum: '01.05.2026', bgg: true });
    expect(hinweis(d)).toBe('Abweichend vom einfachen Rechner oben: oben gewählt «Gerichtsferien (ZPO)», hier gerechnet «Bundesgericht (BGG)». ');
  });
  it('RV-106 · Auswahl «Frist-Vorlage» behält ihre Dauer: Berufung 30 Tage → 21.04.2026, mit und ohne Länge oben', async () => {
    for (const laenge of [8, null]) {
      const d = await seite();
      if (laenge) await oben.laenge(d, laenge);
      await oben.regime(d, 'zpo');
      await setze(vorlage(d), 'berufung');
      await oben.kanton(d, 'NE');
      // Stillstand 29.3.–12.4. (Art. 145 Abs. 1 lit. a ZPO): 21 Tage bis 28.3., 9 Tage ab 13.4. = 21.4.2026
      expect(endeVoll(d).datum).toBe('21.04.2026');
      expect(hinweis(d)).toContain(`Dauer oben ${laenge ?? 10} Tage, hier 30 Tage`);
    }
  });
  it('Auflage 2 · Vorlage ohne eigene Länge: die Dauer von oben gilt als Ganzes (3 Monate → 22.06.2026, 4 Wochen → 16.04.2026)', async () => {
    const ohneLaenge = ZPO_PRESETS.filter((p) => p.laenge === undefined);
    expect(ohneLaenge.map((p) => p.key)).toEqual(['klageantwort', 'stellungnahme_summar', 'prosekution']);
    for (const p of ohneLaenge) {
      for (const [start, laenge, einheit, soll] of [
        ['2026-03-07', 3, 'monate', '22.06.2026'], ['2026-03-04', 4, 'wochen', '16.04.2026'], ['2026-03-07', 1, 'jahre', null], ['2026-03-07', 5, 'tage', null],
      ] as const) {
        const d = await seite();
        if (start !== HEUTE) await oben.start(d, start);
        await oben.laenge(d, laenge);
        if (einheit !== 'tage') await oben.einheit(d, einheit);
        await oben.regime(d, 'zpo');
        await suche(d, KESB); // eine frühere Vorlage MIT Länge ändert daran nichts
        await suche(d, p.label);
        const spur = `${p.key} ${laenge} ${einheit}`;
        const e = berechneFrist({ ereignis: start, laenge, einheit, kanton: 'ZH', verfahren: p.verfahren, fristnatur: p.fristnatur });
        expect(endeVoll(d).datum, spur).toBe(deutsch(e.diesAdQuemISO));
        if (soll && p.verfahren === 'ordentlich') expect(endeVoll(d).datum, spur).toBe(soll);
        expect(hinweis(d) ?? '', spur).not.toContain('Dauer oben');
      }
    }
  });
  it('Auflage 1 · der Hinweis nennt das Regime, das unten rechnet (BGG-Vorlage, Verfahren ohne Stillstand)', async () => {
    for (const { code, label } of FERIEN_OPTIONEN) {
      const d = await seite();
      await oben.regime(d, code);
      await suche(d, BGER);
      expect(endeVoll(d), code).toEqual({ datum: '21.04.2026', bgg: true });
      expect(hinweis(d), code).toBe(`Abweichend vom einfachen Rechner oben: ${code === 'bgg' ? '' : `oben gewählt «${label}», hier gerechnet «Bundesgericht (BGG)»; `}Dauer oben 10 Tage, hier 30 Tage. `);
    }
    const d = await seite();
    await oben.regime(d, 'bgg');
    await suche(d, BGER);
    await setze(vorlage(d), '');
    expect(endeVoll(d).bgg).toBe(false);
    expect(hinweis(d)).toContain('oben gewählt «BGG-Stillstand (Bundesgericht)», hier gerechnet «Zivilprozess (ZPO)»');
    await setze(vorlage(d), 'berufung_summar');
    expect(hinweis(d)).toContain('hier gerechnet «Zivilprozess (ZPO), Rechtsmittel gegen summarischen Entscheid»');
  });
  it('SchKG · der Hinweis nennt das Stillstand-Regime, auch ein von Hand oder als «Override» gewähltes; Info-Vorlage ohne Frist', async () => {
    const d = await seite();
    await oben.regime(d, 'schkg');
    await suche(d, 'Aberkennungsklage – 20 Tage');
    expect(hinweis(d)).toContain('hier gerechnet «Betreibung (SchKG), ZPO-Stillstand');
    await suche(d, 'Nachträglicher Rechtsvorschlag – 10 Tage');
    expect(hinweis(d)).toBe('Abweichend vom einfachen Rechner oben: oben gewählt «Betreibungsferien (SchKG)», hier gerechnet «Betreibung (SchKG), Kein Stillstand». ');
    const override = mitOption(d, 'zpo_stillstand')[1];
    await setze(override, 'zpo_stillstand');
    expect(hinweis(d)).toContain('hier gerechnet «Betreibung (SchKG), ZPO-Stillstand');
    await suche(d, PRESETS_SCHKG.find((p) => p.infoOnly)!.label);
    expect(endeVoll(d).datum).toBeUndefined();
    expect(hinweis(d)).toBeUndefined();
  });
  it('ZPO/SchKG · eigene Eingaben unten (Datum, Kanton, Dauer) stehen im Hinweis; oben dasselbe Feld geändert gewinnt', async () => {
    for (const ferien of ['zpo', 'schkg'] as const) {
      const d = await seite();
      await oben.regime(d, ferien);
      expect(hinweis(d), ferien).toBeUndefined();
      await setze(feldUnten.start(d), '09.03.2026');
      expect(hinweis(d), ferien).toBe('Abweichend vom einfachen Rechner oben: Datum oben 07.03.2026, hier 09.03.2026. ');
      await oben.start(d, '2026-03-10');
      expect(hinweis(d), ferien).toBeUndefined();
      await setze(feldUnten.kanton(d), 'GL');
      expect(hinweis(d), ferien).toBe('Abweichend vom einfachen Rechner oben: Kanton oben ZH, hier GL. ');
      await oben.kanton(d, 'NE');
      expect(hinweis(d), ferien).toBeUndefined();
      await oben.laenge(d, 5);
      await setze(feldUnten.einheit(d), 'monate');
      expect(hinweis(d), ferien).toBe('Abweichend vom einfachen Rechner oben: Dauer oben 5 Tage, hier 5 Monate. ');
      await oben.laenge(d, 6);
      expect(hinweis(d), ferien).toBeUndefined();
    }
  });
  it('eigene Dauer unten und Vorlage: die Vorlage ersetzt sie; danach von Hand geändert ist die Vorlage gelöst, oben geändert gilt oben', async () => {
    for (const [ferien, label] of [['zpo', BERUFUNG], ['schkg', 'Rechtsvorschlag – 10 Tage']] as const) {
      const p = [...ZPO_PRESETS, ...PRESETS_SCHKG].find((x) => x.label === label)!;
      const laenge = (d: Dom) => Number(props(feldUnten.laenge(d)).value);
      const d = await seite();
      await oben.laenge(d, 8);
      await oben.regime(d, ferien);
      await setze(feldUnten.laenge(d), '7');
      await setze(vorlage(d), p.key);
      expect(laenge(d), ferien).toBe(p.laenge);
      await setze(vorlage(d), '');
      expect(laenge(d), ferien).toBe(8);
      expect(hinweis(d), ferien).toBeUndefined();
      await setze(vorlage(d), p.key);
      await setze(feldUnten.laenge(d), '25');
      expect(props(vorlage(d)).value, ferien).toBe('');
      expect(unten(d), ferien).not.toContain(p.hinweis);
      expect(hinweis(d), ferien).toContain('Dauer oben 8 Tage, hier 25 Tage');
      await oben.laenge(d, 45);
      expect(laenge(d), ferien).toBe(45);
      expect(hinweis(d), ferien).toBeUndefined();
    }
  });
  it('gleiche Werte, weitere Angaben unten: nur das abweichende Fristende steht da (SchKG Ferienzustellung, ZPO ohne Gerichtshinweis)', async () => {
    const d = await seite();
    await oben.start(d, '2025-12-23');
    await oben.regime(d, 'schkg');
    const w = { ereignis: '2025-12-23', laenge: 10, einheit: 'tage', kanton: 'ZH', modus: 'schkg_betreibungsferien', fristnatur: 'frist' } as const;
    const [o, u] = [berechneSchkgFrist(w), berechneSchkgFrist({ ...w, ausloeser: 'Zustellung Zahlungsbefehl' })].map((x) => deutsch(x.diesAdQuemISO));
    expect(o).not.toBe(u);
    expect(endeVoll(d).datum).toBe(u);
    expect(hinweis(d)).toContain(`Fristende oben ${o}, hier ${u} (hier zusätzlich berücksichtigt: Auslöser «Zustellung Zahlungsbefehl»). `);
    // ZPO: Mindermeinung (Beginn am Folgetag) bei 1 Monat: 7.3. → 8.4. statt 7.4., je plus 15 Tage Stillstand.
    const z = await seite();
    await oben.laenge(z, 1);
    await oben.einheit(z, 'monate');
    await oben.regime(z, 'zpo');
    expect(hinweis(z)).toBeUndefined();
    await klickEl(z, [...z.querySelectorAll('button')].find((b) => b.textContent!.startsWith('Optionale Funktionen'))!);
    await setze(mitOption(z, 'mindermeinung')[0], 'mindermeinung');
    const e = { ereignis: HEUTE, laenge: 1, einheit: 'monate', kanton: 'ZH', verfahren: 'ordentlich', fristnatur: 'gesetzlich' } as const;
    const [bg, mm] = (['bundesgericht', 'mindermeinung'] as const).map((modus) => deutsch(berechneFrist({ ...e, modus }).diesAdQuemISO));
    expect(bg).not.toBe(mm);
    expect(hinweis(z)).toContain(`Fristende oben ${bg}, hier ${mm} (hier zusätzlich berücksichtigt: Berechnungsmodus «Mindermeinung»). `);
  });
  it('oben Wochen, Reiter SchKG (kennt keine Wochen): dieselbe Dauer in Tagen, der Hinweis nennt beides', async () => {
    const d = await seite();
    await oben.laenge(d, 2);
    await oben.einheit(d, 'wochen');
    await oben.regime(d, 'zpo');
    await klick(d, 'Betreibung (SchKG)');
    expect(endeVoll(d).datum).toBe('23.03.2026'); // 21.3.2026 ist ein Samstag
    expect(hinweis(d)).toContain('Dauer oben 2 Wochen, hier 14 Tage');
  });
  it('ungültige Eingabe oben: kein Vergleich mit der letzten gültigen, sondern «dort wird nichts gerechnet»', async () => {
    for (const [ferien, preset] of [['stpo', KESB], ['zpo', BGER], ['schkg', PRESETS_SCHKG[0].label]] as const) {
      const d = await seite();
      await oben.laenge(d, 12);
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
    const d = await seite(); // ohne Ferien-Wahl oben gibt es nichts zu vergleichen
    await setze(d.querySelectorAll('input[type="number"]')[0], '');
    expect(unten(d)).not.toContain(LEER);
  });
});

// Soll-Daten von Hand, nicht aus dem Code: Ereignistag zählt nicht (Art. 77 Abs. 1 Ziff. 1 OR, Art. 90 Abs. 1 StPO,
// Art. 142 Abs. 1 ZPO). Ostern 2026: 5.4.; Ostermontag 6.4. (NE: Feiertag nur nach Art. 90 Abs. 2 StPO i.V.m. LI-CPP Art. 9a).
describe('Vierte Gegenprüfung · Vorlage gewählt ⇔ genau sie wird gerechnet', () => {
  const EG = 'Kündigung einfache Gesellschaft – 6 Monate';
  const VORSORGLICH = 'KESB-Beschwerde gegen vorsorgliche Massnahmen – 10 Tage';
  const gedrueckt = (d: Dom, label: string) => knopf(d, label)!.getAttribute('aria-pressed') === 'true';
  const fristart = (d: Dom) => mitOption(d, 'vertraglich')[0];
  const haken = (d: Dom, i: 0 | 1) => {
    const e = [...d.querySelectorAll('input[type="checkbox"]')].at(i - 2)!;
    return act(async () => { props(e).onChange!({ target: { checked: !props(e).checked } } as never); });
  };
  it('F1 · einfache Gesellschaft, Zugang 1.2.2026: 1.8. mit Chip; nach Handänderung ist der Chip weg und oben StPO gilt (3.8.)', async () => {
    // Art. 546 Abs. 1 OR: 6 Monate → Sa 1.8.2026, Wirkungstermin ohne Verschiebung. Nach Art. 90 Abs. 2 StPO: Sa → Mo 3.8.2026.
    const start = async () => {
      const d = await seite();
      await oben.start(d, '2026-02-01');
      await oben.regime(d, 'keine');
      await klick(d, EG);
      expect(ende(d)).toBe('01.08.2026');
      return d;
    };
    const ohne = await start();
    await oben.regime(ohne, 'stpo');
    expect([gedrueckt(ohne, EG), ende(ohne)]).toEqual([true, '01.08.2026']);
    for (const [name, hand] of [
      ['Vertragsfrist', (d: Dom) => setze(fristart(d), 'vertraglich')],
      ['Haken ein und aus', async (d: Dom) => { await haken(d, 0); await haken(d, 0); }],
    ] as const) {
      const d = await start();
      await hand(d);
      expect(gedrueckt(d, EG), name).toBe(false);
      expect(ende(d), name).toBe('01.08.2026');
      expect(hinweis(d), name).toContain('hier ohne Verschiebung auf den nächsten Werktag');
      await oben.regime(d, 'stpo');
      expect([gedrueckt(d, EG), ende(d)], name).toEqual([false, '03.08.2026']);
      expect(hinweis(d), name).toBe('Abweichend vom einfachen Rechner oben: Dauer oben 10 Tage, hier 6 Monate. ');
      await klick(d, EG); // ein Klick stellt die Vorlage ganz wieder her
      expect([gedrueckt(d, EG), ende(d)], name).toEqual([true, '01.08.2026']);
    }
  });
  it('F1 · oben StPO, Chip, Fristart StPO (so rät die Notiz), oben Keine Ferien: Chip weg, 6 Monate nach Art. 78 OR (3.8.2026)', async () => {
    const d = await seite();
    await oben.start(d, '2026-02-01');
    await oben.regime(d, 'stpo');
    await klick(d, EG);
    await setze(fristart(d), 'stpo');
    expect([gedrueckt(d, EG), ende(d)]).toEqual([false, '03.08.2026']);
    expect(unten(d)).not.toContain(WECHSEL);
    await oben.regime(d, 'keine');
    expect([gedrueckt(d, EG), ende(d)]).toEqual([false, '03.08.2026']);
    expect(hinweis(d)).toBe('Abweichend vom einfachen Rechner oben: Dauer oben 10 Tage, hier 6 Monate. ');
  });
  it('F1 · KESB vorsorglich, NE, 27.3.2026: 6.4. (OR) mit Chip, auch wenn oben StPO; Fristart hin und zurück löst ihn, dann wie oben 7.4.', async () => {
    // 27.3. + 10 Tage = Mo 6.4.2026 (Ostermontag): Art. 78 OR in NE kein Feiertag → 6.4.; Art. 90 Abs. 2 StPO → Di 7.4.
    for (const hand of [false, true]) {
      const d = await seite();
      await oben.start(d, '2026-03-27');
      await oben.kanton(d, 'NE');
      await oben.regime(d, 'keine');
      await klick(d, VORSORGLICH);
      if (hand) { await setze(fristart(d), 'vertraglich'); await setze(fristart(d), 'gesetzlich'); }
      expect(ende(d)).toBe('06.04.2026');
      await oben.regime(d, 'stpo');
      expect([gedrueckt(d, VORSORGLICH), ende(d)]).toEqual(hand ? [false, '07.04.2026'] : [true, '06.04.2026']);
      expect(hinweis(d)).toBe(hand ? undefined : 'Abweichend vom einfachen Rechner oben: oben «Strafverfahren (StPO)», hier Art. 77/78 OR. ');
    }
  });
  it('F2 · KESB, NE, Länge 29 und zurück auf 30, oben StPO: kein Chip, StPO wie oben (7.4.2026), keine Vorlagen-Notiz', async () => {
    // 7.3. + 30 Tage = Mo 6.4.2026 (Ostermontag) → Art. 90 Abs. 2 StPO, NE: Di 7.4.
    const d = await seite();
    await oben.kanton(d, 'NE');
    await oben.regime(d, 'keine');
    await klick(d, KESB);
    await setze(feldUnten.laenge(d), '29');
    expect(gedrueckt(d, KESB)).toBe(false);
    expect(unten(d)).not.toContain('Art. 450b Abs. 1 ZGB: Start');
    await setze(feldUnten.laenge(d), '30');
    expect([gedrueckt(d, KESB), ende(d)]).toEqual([false, '06.04.2026']);
    await oben.regime(d, 'stpo');
    expect([gedrueckt(d, KESB), ende(d)]).toEqual([false, '07.04.2026']);
    expect(unten(d)).not.toContain(WECHSEL);
    expect(hinweis(d)).toBe('Abweichend vom einfachen Rechner oben: Dauer oben 10 Tage, hier 30 Tage. ');
  });
  it('F2 · KESB, Länge 45, oben Länge 20: unten 20 Tage wie oben (27.3.2026), kein Hinweis', async () => {
    const d = await seite();
    await oben.regime(d, 'keine');
    await klick(d, KESB);
    await setze(feldUnten.laenge(d), '45');
    expect(ende(d)).toBe('21.04.2026'); // 24 Tage im März, 21 im April
    await oben.laenge(d, 20);
    expect(ende(d)).toBe('27.03.2026');
    expect(hinweis(d)).toBeUndefined();
  });
  it('F2 · oben StPO, KESB, Länge 29: das Regime der Vorlage bleibt als eigene Fristart stehen, bis oben neu gewählt wird', async () => {
    // 7.3. + 29 Tage = So 5.4.; Mo 6.4. ist in NE nur nach StPO Feiertag → OR: 6.4., StPO: 7.4.
    const d = await seite();
    await oben.kanton(d, 'NE');
    await oben.regime(d, 'stpo');
    await klick(d, KESB);
    await setze(feldUnten.laenge(d), '29');
    expect([gedrueckt(d, KESB), ende(d)]).toEqual([false, '06.04.2026']);
    expect(unten(d)).not.toContain(WECHSEL);
    expect(hinweis(d)).toBe('Abweichend vom einfachen Rechner oben: oben «Strafverfahren (StPO)», hier Art. 77/78 OR; Dauer oben 10 Tage, hier 29 Tage. ');
    await oben.regime(d, 'keine');
    await oben.regime(d, 'stpo');
    expect(ende(d)).toBe('07.04.2026');
  });
  it('F2 · oben StPO, «Monatsfrist» (legt StPO/OR nicht fest) von Hand geändert: das Regime folgt weiter der Wahl oben', async () => {
    const d = await seite();
    await oben.regime(d, 'stpo');
    await klick(d, MONAT);
    await setze(feldUnten.laenge(d), '2');
    expect(props(fristart(d)).value).toBe('stpo');
    await oben.regime(d, 'vwvg');
    expect(props(fristart(d)).value).toBe('gesetzlich');
  });
  it('F3 · unten vor der Ferien-Wahl nur die Einheit «Monate»: die Länge kommt von oben (10 Monate), nie der Beispielwert 30', async () => {
    // 7.3.2026 + 10 Monate = Do 7.1.2027. ZPO: Stillstand 29.3.–12.4. (15), 15.7.–15.8. (32), 18.12.–2.1. (16) = 63 Tage
    // (Art. 145 Abs. 1 ZPO; BGer 5A_691/2023) → Do 11.3.2027. SchKG: 7.1.2027 liegt nach den Betreibungsferien (Art. 56 Abs. 1 Ziff. 2).
    for (const [ferien, reiter, soll] of [['keine', null, '07.01.2027'], ['zpo', 'Zivilprozess (ZPO)', '11.03.2027'], ['schkg', 'Betreibung (SchKG)', '07.01.2027']] as const) {
      const d = await seite();
      if (reiter) await klick(d, reiter);
      await setze(feldUnten.einheit(d), 'monate');
      await oben.regime(d, ferien);
      expect(endeVoll(d).datum, ferien).toBe(soll);
      expect(hinweis(d), ferien).toBe('Abweichend vom einfachen Rechner oben: Dauer oben 10 Tage, hier 10 Monate. ');
    }
    // Eine selbst eingegebene Länge bleibt; ebenso die Länge einer gelösten Vorlage (30 Monate ab 7.3.2026 = Do 7.9.2028).
    for (const [reiter, vorbereiten] of [
      ['allgemein', (d) => klick(d, KESB)], ['allgemein', async (d) => { await setze(feldUnten.laenge(d), '7'); await setze(feldUnten.laenge(d), '30'); }],
      ['zpo', (d) => setze(vorlage(d), 'berufung')], ['schkg', (d) => setze(feldUnten.laenge(d), '30')],
    ] as [Reiter, (d: Dom) => Promise<void>][]) {
      const d = await seite();
      if (reiter !== 'allgemein') await klick(d, REITER[reiter]);
      await vorbereiten(d);
      await setze(feldUnten.einheit(d), 'monate');
      await oben.regime(d, reiter === 'allgemein' ? 'keine' : reiter);
      expect(hinweis(d), reiter).toContain('Dauer oben 10 Tage, hier 30 Monate');
      if (reiter === 'allgemein') expect(ende(d)).toBe('07.09.2028');
    }
  });
  it('F3 · KESB, Haken Feiertage weg, Chip nochmals: ganz wiederhergestellt; Datum 23.12.2025 → Mo 5.1.2026', async () => {
    // KESB vorsorglich 10 Tage ab 23.12.2025 = Fr 2.1.2026: Berchtoldstag (ZH, Art. 78 OR) → Sa, So → Mo 5.1.2026.
    const d = await seite();
    await oben.regime(d, 'keine');
    await klick(d, VORSORGLICH);
    await haken(d, 1);
    expect(gedrueckt(d, VORSORGLICH)).toBe(false);
    await klick(d, VORSORGLICH);
    expect(gedrueckt(d, VORSORGLICH)).toBe(true);
    await oben.start(d, '2025-12-23');
    expect(ende(d)).toBe('05.01.2026');
  });
  it('Familienrecht-Vorlage nach «Vertragsfrist»: gesetzliche Frist, Samstag verschiebt (Art. 445 Abs. 3 ZGB, SR 173.110.3)', async () => {
    // 11.3.2026 + 10 Tage = Sa 21.3. → Mo 23.3.2026.
    const d = await seite();
    await oben.start(d, '2026-03-11');
    await oben.regime(d, 'keine');
    await setze(fristart(d), 'vertraglich');
    expect(ende(d)).toBe('21.03.2026');
    await klick(d, VORSORGLICH);
    expect(ende(d)).toBe('23.03.2026');
    expect(props(fristart(d)).value).toBe('gesetzlich');
    expect(hinweis(d)).toBeUndefined();
  });
  it('ZPO/SchKG · jede Handänderung an einem Feld der Vorlage löst sie; ihre übrigen Werte bleiben als eigene stehen', async () => {
    const felder: [Reiter, string, (d: Dom) => Element, string][] = [
      ['zpo', BERUFUNG, feldUnten.laenge, '25'], ['zpo', BERUFUNG, feldUnten.einheit, 'monate'],
      ['zpo', BERUFUNG, (d) => mitOption(d, 'rechtsmittel_summarisch')[0], 'vereinfacht'], ['zpo', BERUFUNG, (d) => mitOption(d, 'gerichtlich')[0], 'gerichtlich'],
      ['schkg', 'Rechtsvorschlag – 10 Tage', feldUnten.laenge, '25'], ['schkg', 'Rechtsvorschlag – 10 Tage', feldUnten.einheit, 'monate'],
      ['schkg', 'Rechtsvorschlag – 10 Tage', (d) => mitOption(d, 'zpo_stillstand')[0], 'kein'], ['schkg', 'Rechtsvorschlag – 10 Tage', (d) => mitOption(d, 'ordnungsfrist')[0], 'wartefrist'],
    ];
    for (const [reiter, label, feld, x] of felder) {
      const d = await seite();
      await oben.laenge(d, 8);
      await oben.regime(d, reiter as Ferien);
      await suche(d, label);
      const dauer = () => [Number(props(feldUnten.laenge(d)).value), props(feldUnten.einheit(d)).value];
      const soll = dauer();
      await setze(feld(d), x);
      expect(props(vorlage(d)).value, `${label} ${x}`).toBe('');
      if (x === '25') soll[0] = 25;
      if (x === 'monate') soll[1] = 'monate';
      expect(dauer(), `${label} ${x}`).toEqual(soll);
      expect(props(feld(d)).value === x || Number(props(feld(d)).value) === Number(x), `${label} ${x}`).toBe(true);
    }
  });
  it('ZPO · Vorlage ohne eigene Länge («Klageantwort»): Dauer eingeben löst sie nicht, die Verfahrensart schon', async () => {
    const d = await seite();
    await oben.regime(d, 'zpo');
    await suche(d, 'Klageantwort (ordentlich) – richterlich');
    await setze(feldUnten.laenge(d), '20');
    await setze(feldUnten.einheit(d), 'wochen');
    expect(props(vorlage(d)).value).toBe('klageantwort');
    await setze(mitOption(d, 'rechtsmittel_summarisch')[0], 'summarisch');
    expect(props(vorlage(d)).value).toBe('');
    expect(hinweis(d)).toContain('Dauer oben 10 Tage, hier 20 Wochen');
  });
  it('ZPO · BGG-Vorlage bleibt bei anderer Länge gewählt und nach BGG gerechnet; oben Dauer geändert gelten wieder ihre 30 Tage', async () => {
    // SO, 17.3.2026, 31 Tage: 11 bis 28.3., Stillstand 29.3.–12.4. (Art. 46 BGG), 20 ab 13.4. → Sa 2.5. → Mo 4.5.; 30 Tage → Fr 1.5.
    // (der 1. Mai ist in SO nur für die ZPO, StPO und das VRG ganztägig Feiertag).
    const d = await seite();
    await oben.start(d, '2026-03-17');
    await oben.kanton(d, 'SO');
    await oben.regime(d, 'zpo');
    await suche(d, BGER);
    await setze(feldUnten.laenge(d), '31');
    expect([props(vorlage(d)).value, endeVoll(d)]).toEqual(['schied_bger', { datum: '04.05.2026', bgg: true }]);
    await setze(mitOption(d, 'rechtsmittel_summarisch')[0], 'vereinfacht');
    expect(endeVoll(d).bgg).toBe(true);
    await oben.laenge(d, 12);
    expect(endeVoll(d)).toEqual({ datum: '01.05.2026', bgg: true });
  });
  it('SchKG · Doppelfrist-Vorlage, Stillstand von Hand: Vorlage gelöst, ihre Verwirkungsfrist (1 Jahr) bleibt als eigene Dauer', async () => {
    const d = await seite();
    await oben.regime(d, 'schkg');
    await suche(d, 'Pfandverwertung Faustpfand – frühestens 1 Monat / spätestens 1 Jahr');
    await setze(mitOption(d, 'zpo_stillstand')[0], 'kein');
    expect(props(vorlage(d)).value).toBe('');
    expect(endeVoll(d).datum).toBe('08.03.2027'); // 7.3.2027 ist ein Sonntag
    expect(props(mitOption(d, 'ordnungsfrist')[0]).value).toBe('verwirkung');
    expect(hinweis(d)).toContain('Dauer oben 10 Tage, hier 1 Jahr. ');
  });
  it('SchKG · eigene Schalter der Vorlage (Betreibungshandlung, Override) lösen sie nicht; ein gelöster Override bleibt im Regime-Feld', async () => {
    const d = await seite();
    await oben.regime(d, 'schkg');
    const bh = PRESETS_SCHKG.find((p) => p.modusBeiBetreibungshandlung === 'schkg_betreibungsferien')!;
    await suche(d, bh.label);
    const schalter = [...d.querySelectorAll('label')].find((l) => l.textContent!.includes('Angefochten ist eine Betreibungshandlung'))!.querySelector('input')!;
    await act(async () => { props(schalter).onChange!({ target: { checked: true } } as never); });
    expect([props(vorlage(d)).value, props(mitOption(d, 'zpo_stillstand')[0]).value]).toEqual([bh.key, 'schkg_betreibungsferien']);
    await suche(d, 'Nachträglicher Rechtsvorschlag – 10 Tage');
    await setze(mitOption(d, 'zpo_stillstand')[1], 'zpo_stillstand');
    expect(props(vorlage(d)).value).not.toBe('');
    await setze(feldUnten.laenge(d), '9');
    expect([props(vorlage(d)).value, props(mitOption(d, 'zpo_stillstand')[0]).value]).toEqual(['', 'zpo_stillstand']);
  });
  it('SchKG · Info-Vorlage (keine Frist): das Regime-Feld löst sie nicht, es wird weiter nichts gerechnet', async () => {
    const d = await seite();
    await oben.regime(d, 'schkg');
    await suche(d, PRESETS_SCHKG.find((p) => p.infoOnly)!.label);
    await setze(mitOption(d, 'zpo_stillstand')[0], 'kein');
    expect(props(vorlage(d)).value).not.toBe('');
    expect(endeVoll(d).datum).toBeUndefined();
  });
  it('Werte aus einem Link gelten als eigene: die Ferien-Wahl oben überschreibt sie nicht, dasselbe Feld oben schon', async () => {
    for (const [reiter, search, ferien] of [
      ['allgemein', '?s=2026-02-02&l=25&e=tage&w=1&f=1&k=GL', 'keine'],
      ['zpo', '?e=2026-02-02&l=25&u=tage&k=GL', 'zpo'], ['schkg', '?e=2026-02-02&l=25&u=tage&k=GL', 'schkg'],
    ] as const) {
      const d = await seite(search, reiter === 'allgemein' ? '' : `#${reiter}`);
      const felder = () => [wert(feldUnten.start(d)), Number(wert(feldUnten.laenge(d))), wert(feldUnten.kanton(d))];
      expect(felder(), reiter).toEqual(['02.02.2026', 25, 'GL']);
      await oben.regime(d, ferien);
      expect(felder(), reiter).toEqual(['02.02.2026', 25, 'GL']);
      expect(hinweis(d), reiter).toBe('Abweichend vom einfachen Rechner oben: Datum oben 07.03.2026, hier 02.02.2026; Dauer oben 10 Tage, hier 25 Tage; Kanton oben ZH, hier GL. ');
      await oben.start(d, '2026-03-10');
      await oben.laenge(d, 12);
      await oben.kanton(d, 'NE');
      expect(felder(), reiter).toEqual(['10.03.2026', 12, 'NE']);
    }
  });
  it('Link «2 Monate»: Länge UND Einheit bleiben, auch wenn oben nur die Ferien-Wahl dazukommt', async () => {
    for (const [reiter, search, ferien] of [['allgemein', '?s=2026-02-02&l=2&e=monate&w=1&f=1&k=ZH', 'keine'], ['zpo', '?l=2&u=monate', 'zpo'], ['schkg', '?l=2&u=monate', 'schkg']] as const) {
      const d = await seite(search, reiter === 'allgemein' ? '' : `#${reiter}`);
      await oben.regime(d, ferien);
      expect(hinweis(d), reiter).toContain('Dauer oben 10 Tage, hier 2 Monate');
    }
  });
  it('eigene Dauer, dann Vorlage und Abwahl: wieder die Dauer von oben', async () => {
    const d = await seite();
    await oben.regime(d, 'keine');
    await setze(feldUnten.laenge(d), '7');
    await klick(d, KESB);
    await klick(d, KESB);
    expect(ende(d)).toBe('17.03.2026');
    expect(hinweis(d)).toBeUndefined();
  });
  it('unten «StPO», oben neu «Keine Ferien»: die Wahl ist weg, eine Vorlage aus der Suche kündigt keine Umstellung an', async () => {
    const d = await seite();
    await oben.regime(d, 'keine');
    await setze(fristart(d), 'stpo');
    await oben.regime(d, 'vwvg');
    await oben.regime(d, 'keine');
    await suche(d, KESB);
    expect(unten(d)).not.toContain(WECHSEL);
  });
  it('gleiche Werte, anderes Ende: der Hinweis nennt, was hier zusätzlich berücksichtigt ist (Zustellart, Rechtsstillstand, Hemmung)', async () => {
    // Art. 142 Abs. 1bis ZPO: Zustellung mit gewöhnlicher Post am Sa 7.3. gilt am Mo 9.3. → 10 Tage: 19.3. statt 17.3.
    const z = await seite();
    await oben.regime(z, 'zpo');
    await klickEl(z, [...z.querySelectorAll('button')].find((b) => b.textContent!.startsWith('Optionale Funktionen'))!);
    await setze(mitOption(z, 'mindermeinung')[0], 'mindermeinung'); // wirkt bei Tagen nicht und wird nicht genannt
    await setze(mitOption(z, 'gewoehnliche_post')[0], 'gewoehnliche_post');
    expect(hinweis(z)).toBe('Abweichend vom einfachen Rechner oben: Fristende oben 17.03.2026, hier 19.03.2026 (hier zusätzlich berücksichtigt: Zustellart «Gewöhnliche Post»). ');
    for (const [schalter, grund] of [['Schuldnerbezogener Rechtsstillstand', 'Rechtsstillstand (Art. 57–62 SchKG)'], ['Hemmung der Verwirkungsfrist', 'Hemmung']] as const) {
      const d = await seite();
      await oben.regime(d, 'schkg');
      const e = [...d.querySelectorAll('label')].find((l) => l.textContent!.startsWith(schalter))!.querySelector('input')!;
      await act(async () => { props(e).onChange!({ target: { checked: true } } as never); });
      const [von, bis] = [...d.querySelectorAll('input[placeholder="TT.MM.JJJJ"]')].slice(-2);
      await setze(von, '10.03.2026');
      await setze(bis, '20.03.2026');
      expect(hinweis(d), grund).toMatch(/Fristende oben 17\.03\.2026, hier /);
      expect(hinweis(d), grund).toContain(`(hier zusätzlich berücksichtigt: ${grund})`);
    }
  });
  it('Link mit abweichender Dauer oder Einheit zu einer SchKG-Vorlage: die Vorlage gilt nicht als gewählt', async () => {
    const e = PRESET_INDEX.find((x) => x.key === 'schkg:rechtsvorschlag')!;
    const treu = await seite(e.query, '#schkg');
    expect(wert(vorlage(treu))).toBe('rechtsvorschlag');
    expect(wert(vorlage(await seite(e.query.replace('u=tage', 'u=monate'), '#schkg')))).toBe('');
    const bh = PRESET_INDEX.find((x) => x.key === `schkg:${PRESETS_SCHKG.find((p) => p.modusBeiBetreibungshandlung === 'schkg_betreibungsferien')!.key}`)!;
    expect(wert(vorlage(await seite(bh.query.replace('m=kein', 'm=schkg_betreibungsferien'), '#schkg')))).toBe(bh.key.slice(6)); // Schalter «ja»
    const d = await seite(e.query.replace('l=10', 'l=25'), '#schkg');
    expect(wert(vorlage(d))).toBe('');
    await oben.regime(d, 'schkg');
    expect(hinweis(d)).toContain('Dauer oben 10 Tage, hier 25 Tage');
  });
  it('RV-115 · unten 31.02. getippt, oben Datum geändert: das Feld zeigt das neue Datum, ohne Fehlertext', async () => {
    for (const ferien of ['keine', 'zpo', 'schkg'] as const) {
      const d = await seite();
      await oben.regime(d, ferien);
      await setze(feldUnten.start(d), '31.02.2026');
      expect(unten(d), ferien).toContain('Dieses Datum gibt es nicht');
      expect(endeVoll(d).datum, ferien).toBeUndefined();
      expect(hinweis(d), ferien).toBe('Abweichend vom einfachen Rechner oben: Datum oben 07.03.2026, hier kein gültiges Datum. ');
      await oben.kanton(d, 'NE'); // ein anderes Feld oben lässt die Eingabe stehen
      expect(wert(feldUnten.start(d)), ferien).toBe('31.02.2026');
      await oben.start(d, '2026-03-10');
      expect(wert(feldUnten.start(d)), ferien).toBe('10.03.2026');
      expect(unten(d), ferien).not.toContain('Dieses Datum gibt es nicht');
      expect(hinweis(d), ferien).toBeUndefined();
    }
  });
});

// ── Zufallsfolgen ───────────────────────────────────────────────────────────────────────────────────────
//
// Geprüft wird, was die Seite ZEIGT (Felder, gewählte Vorlage, Fristende, Hinweis), gegen die Vorlagen-Tabelle, die Engines
// und die Eingaben oben. Der Test führt keinen eigenen Zustand «hier selbst gesetzt» und keine Vorlage mit; er vergleicht
// nur die Anzeige vor und nach einem Schritt.
const SEED = 20261224;
const FOLGEN = 170;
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
type AllgRegime = { stpo: boolean; vertraglich: boolean; wochenende: boolean; feiertage: boolean };
type Vorlage = {
  reiter: Reiter; key: string; label: string; phase?: string;
  dauer?: Dauer; doppel?: { frueh: Dauer; spaet: Dauer }; info?: boolean; bgg?: boolean;
  /** Was die Vorlage am Regime festlegt; `modi`: SchKG samt Schalter «Betreibungshandlung». */
  allg?: Partial<AllgRegime>; verfahren?: ZpoVerfahren; modi?: SchkgModus[]; fristnatur?: string;
};
const OR = { stpo: false, vertraglich: false };
const MIT = { wochenende: true, feiertage: true };
const OHNE = { wochenende: false, feiertage: false };
const VORLAGEN: Vorlage[] = [
  { reiter: 'allgemein', key: KESB, label: KESB, dauer: { laenge: 30, einheit: 'tage' }, allg: { ...OR, ...MIT } },
  { reiter: 'allgemein', key: VATER, label: VATER, dauer: { laenge: 1, einheit: 'jahre' }, allg: { ...OR, ...MIT } },
  { reiter: 'allgemein', key: 'eg', label: 'Kündigung einfache Gesellschaft – 6 Monate', dauer: { laenge: 6, einheit: 'monate' }, allg: { ...OR, ...OHNE } },
  { reiter: 'allgemein', key: 'mf', label: MONAT, dauer: { laenge: 1, einheit: 'monate' }, allg: { vertraglich: false, ...MIT } },
  { reiter: 'allgemein', key: 'tf', label: 'Tagesfrist (Kalendertage)', allg: MIT },
  { reiter: 'allgemein', key: 'kt', label: 'Kalendertage ohne Verschiebung', allg: { stpo: false, ...OHNE } },
  ...ZPO_PRESETS.map((p): Vorlage => ({
    reiter: 'zpo', key: p.key, label: p.label, phase: p.phase, ...(p.laenge ? { dauer: { laenge: p.laenge, einheit: p.einheit } } : {}),
    verfahren: p.verfahren, fristnatur: p.fristnatur, bgg: p.engine === 'bgg',
  })),
  ...PRESETS_SCHKG.map((p): Vorlage => ({
    reiter: 'schkg', key: p.key, label: p.label, phase: p.phase, ...(p.laenge ? { dauer: { laenge: p.laenge, einheit: p.einheit! } } : {}),
    ...(p.wartefrist ? { doppel: { frueh: p.wartefrist, spaet: p.verwirkung! } } : {}), info: !!p.infoOnly,
    modi: [p.modus, ...(p.modusBeiBetreibungshandlung ? [p.modusBeiBetreibungshandlung] : [])], fristnatur: p.fristnatur,
  })),
];
type Werte = Dauer & { start: string; kanton: Kanton };
type Oben = Werte & { ferien: Ferien };
const iso = (t: unknown) => String(t).split('.').reverse().join('-');
const wert = (e: Element) => props(e).value;
const EINZAHL: Record<Einheit, string> = { tage: 'Tag', wochen: 'Woche', monate: 'Monat', jahre: 'Jahr' };
const MEHRZAHL: Record<Einheit, string> = { tage: 'Tage', wochen: 'Wochen', monate: 'Monate', jahre: 'Jahre' };
const text = (d: Dauer) => `${d.laenge} ${(d.laenge === 1 ? EINZAHL : MEHRZAHL)[d.einheit]}`;
const verschiebeHaken = (d: Dom) => [...d.querySelectorAll('input[type="checkbox"]')].slice(-2);

/** Was unten auf dem Schirm steht. */
type Bild = {
  reiter: Reiter; vorlage: Vorlage | null; formular: boolean; start?: string; dauer?: Dauer; kanton?: Kanton;
  allg?: AllgRegime; verfahren?: ZpoVerfahren; modus?: SchkgModus; override?: string; fristnatur?: string; ausloeser?: string;
};
function lies(d: Dom): Bild {
  const reiter = (Object.keys(REITER) as Reiter[]).find((r) => knopf(d, REITER[r])!.getAttribute('aria-selected') === 'true')!;
  const eigene = VORLAGEN.filter((v) => v.reiter === reiter);
  if (reiter === 'allgemein') {
    const gewaehlt = [...d.querySelectorAll('button.lc-chip[aria-pressed="true"]')].map((b) => b.textContent);
    expect(gewaehlt.length, 'höchstens eine Vorlage').toBeLessThan(2);
    const [w, f] = verschiebeHaken(d).map((e) => !!props(e).checked);
    const art = wert(mitOption(d, 'vertraglich')[0]);
    const vorlageHier = eigene.find((v) => v.label === gewaehlt[0]) ?? null;
    if (gewaehlt.length) expect(vorlageHier, gewaehlt[0]!).not.toBeNull();
    return {
      reiter, formular: true, vorlage: vorlageHier, start: startUnten(d), dauer: dauerUnten(d),
      kanton: feldUnten.kanton(d) && (wert(feldUnten.kanton(d)) as Kanton),
      allg: { stpo: art === 'stpo', vertraglich: art === 'vertraglich', wochenende: w, feiertage: f },
    };
  }
  if (!vorlage(d)) return { reiter, formular: false, vorlage: null }; // Phase «Materielle Frist»
  const v = eigene.find((x) => x.key === wert(vorlage(d))) ?? null;
  const basis = { reiter, formular: true, vorlage: v, start: startUnten(d), kanton: wert(feldUnten.kanton(d)) as Kanton };
  if (reiter === 'zpo') {
    return { ...basis, dauer: dauerUnten(d), verfahren: wert(mitOption(d, 'rechtsmittel_summarisch')[0]) as ZpoVerfahren, fristnatur: String(wert(mitOption(d, 'gerichtlich')[0])) };
  }
  const [modus, override] = mitOption(d, 'zpo_stillstand');
  const natur = mitOption(d, 'ordnungsfrist')[0];
  return {
    ...basis, ...(v?.doppel || v?.info ? {} : { dauer: dauerUnten(d), fristnatur: String(wert(natur)) }),
    modus: wert(modus) as SchkgModus, override: override ? String(wert(override)) : '', ausloeser: ausloeserUnten(d),
  };
}
const startUnten = (d: Dom) => { const e = feldUnten.start(d); return e.getAttribute('aria-invalid') === 'true' ? '' : iso(wert(e)); };
const dauerUnten = (d: Dom): Dauer => ({ laenge: Number(wert(feldUnten.laenge(d))), einheit: wert(feldUnten.einheit(d)) as Einheit });
/** Der Auslöser steht als Hinweis unter dem Datumsfeld. */
const ausloeserUnten = (d: Dom) => {
  const feld = [...d.querySelectorAll('label, span, p, div')].filter((e) => e.textContent!.startsWith('Auslösendes Ereignis (Datum)') && e.querySelector('input'));
  return feld.at(-1)!.textContent!.replace('Auslösendes Ereignis (Datum)', '').replace('Dieses Datum gibt es nicht – bitte prüfen.', '').trim();
};

/** Was der einfache Rechner oben rechnet. */
function endeOben(g: Oben): string {
  const w = { ereignis: g.start, laenge: g.laenge, einheit: g.einheit, kanton: g.kanton };
  if (g.ferien === 'zpo') return berechneFrist({ ...w, verfahren: 'ordentlich', fristnatur: 'gesetzlich' }).diesAdQuemISO;
  if (g.ferien === 'schkg') return berechneSchkgFrist({ ...w, einheit: w.einheit as SchkgEinheit, modus: 'schkg_betreibungsferien', fristnatur: 'frist' }).diesAdQuemISO;
  if (g.ferien === 'bgg' || g.ferien === 'vwvg') return berechneBggVwvgFrist({ regime: g.ferien, ...w }).diesAdQuemISO;
  return berechneAllgemeineFrist({ ...g, wochenendeVerschieben: true, feiertageVerschieben: true, ...(g.ferien === 'stpo' ? { kontext: 'stpo' as const } : {}) }).endDatumISO;
}
/** Fristende zu Datum und Kanton laut Formular und zu Dauer/Regime: bei gewählter Vorlage aus der TABELLE, sonst laut Formular. */
function rechne(b: Bild, handBgg: boolean) {
  const v = b.vorlage;
  const dauer = v?.doppel?.frueh ?? (v?.dauer && !(v.bgg && handBgg) ? v.dauer : b.dauer!);
  const w = { ereignis: b.start!, ...dauer, kanton: b.kanton ?? ('ZH' as Kanton) };
  if (b.reiter === 'allgemein') {
    const r = { ...b.allg!, ...v?.allg };
    const name = r.stpo ? 'Art. 90 StPO' : 'Art. 77/78 OR';
    return { dauer, name, ende: () => berechneAllgemeineFrist({ start: b.start!, ...dauer, kanton: w.kanton, wochenendeVerschieben: r.wochenende, feiertageVerschieben: r.feiertage,
      fristart: r.vertraglich ? 'vertraglich' : 'gesetzlich', kontext: r.stpo ? 'stpo' : 'allgemein' }).endDatumISO };
  }
  if (v?.bgg) return { dauer, name: 'Bundesgericht (BGG)', ende: () => berechneBggVwvgFrist({ regime: 'bgg', ...w }).diesAdQuemISO };
  if (b.reiter === 'zpo') {
    const verfahren = v?.verfahren ?? b.verfahren!;
    const zusatz = ({ schlichtung: ', Schlichtungsverfahren', summarisch: ', Summarisches Verfahren', rechtsmittel_summarisch: ', Rechtsmittel gegen summarischen Entscheid' } as Record<string, string>)[verfahren] ?? '';
    return { dauer, name: `Zivilprozess (ZPO)${zusatz}`, ende: () => berechneFrist({ ...w, verfahren, fristnatur: (v?.fristnatur ?? b.fristnatur) as ZpoFristnatur }).diesAdQuemISO };
  }
  if (v) expect(v.modi, 'Regime-Feld zeigt das Regime der Vorlage').toContain(b.modus);
  const modus = (b.override || b.modus) as SchkgModus;
  const zusatz = { schkg_betreibungsferien: '', kein: ', Kein Stillstand', zpo_stillstand: ', ZPO-Stillstand (gerichtliche Klage, Art. 56 Abs. 2 SchKG)',
    schkg_wechsel: ', Wechselbetreibung – keine Betreibungsferien, Rechtsstillstand (Art. 56 Ziff. 3/63)' }[modus];
  return { dauer, name: `Betreibung (SchKG)${zusatz}`, ende: () => berechneSchkgFrist({ ...w, einheit: w.einheit as SchkgEinheit, modus, ausloeser: b.ausloeser,
    fristnatur: (v?.doppel ? 'wartefrist' : v?.fristnatur ?? b.fristnatur) as SchkgFristnatur }).diesAdQuemISO };
}
/** Zusicherungen an EIN Bild: Chip-Regel, Fristende, Hinweis. `oben`: letzte gültige Eingabe; `leer`: oben gerade ungültig. */
function pruefe(d: Dom, b: Bild, oben: Oben | null, leer: boolean, handBgg: boolean, spur: string) {
  const t = unten(d);
  const h = hinweis(d);
  const nichts = !b.formular || b.vorlage?.info;
  expect(t.includes(LEER), `${spur}: Hinweis bei ungültiger Eingabe oben`).toBe(!!oben && leer && !nichts);
  if (nichts) { expect({ h, datum: endeVoll(d).datum }, spur).toEqual({}); return; }
  const hier = rechne(b, handBgg);
  // 1. Vorlage gewählt ⇒ die Felder zeigen ihre Dauer und ihr Regime; gerechnet wird genau das.
  if (b.dauer) expect(b.dauer, `${spur}: Dauerfeld`).toEqual(hier.dauer);
  if (b.vorlage?.allg) expect(b.allg, `${spur}: Regime der Vorlage`).toMatchObject(b.vorlage.allg);
  if (b.vorlage?.verfahren && !b.vorlage.bgg) expect([b.verfahren, b.fristnatur], `${spur}: Verfahren der Vorlage`).toEqual([b.vorlage.verfahren, b.vorlage.fristnatur]);
  if (!b.vorlage) expect(t, `${spur}: keine Vorlage behauptet`).not.toMatch(/gewählte Frist-Vorlage|Umgestellt auf|der Vorlage \(/);
  const rechnet = b.start !== '' && hier.dauer.laenge > 0;
  const ende = rechnet ? hier.ende() : undefined;
  expect(endeVoll(d), `${spur}: Fristende`).toEqual({ datum: ende && deutsch(ende), bgg: rechnet && !!b.vorlage?.bgg });
  // 2. Unten wie oben, oder der Hinweis nennt jede Abweichung.
  if (!oben || leer) { expect(h, spur).toBeUndefined(); return; }
  const teile: string[] = [];
  const name = FERIEN_OPTIONEN.find((o) => o.code === oben.ferien)!.label;
  if (b.reiter === 'allgemein') {
    if (hier.name !== { keine: 'Art. 77/78 OR', stpo: 'Art. 90 StPO' }[oben.ferien as string]) teile.push(`oben «${name}», hier ${hier.name}`);
    if (b.allg!.vertraglich) teile.push('hier Vertragsfrist (Samstag verschiebt nicht)');
  } else if (hier.name !== { zpo: 'Zivilprozess (ZPO)', schkg: 'Betreibung (SchKG)', bgg: 'Bundesgericht (BGG)' }[oben.ferien as string]) {
    teile.push(`oben gewählt «${name}», hier gerechnet «${hier.name}»`);
  }
  if (b.start !== oben.start) teile.push(`Datum oben ${deutsch(oben.start)}, hier ${b.start ? deutsch(b.start!) : 'kein gültiges Datum'}`);
  const dauer = b.vorlage?.doppel ? 'zwei Fristen der Vorlage (frühestens/spätestens)' : hier.dauer.laenge > 0 ? text(hier.dauer) : 'keine gültige Dauer';
  if (dauer !== text(oben)) teile.push(`Dauer oben ${text(oben)}, hier ${dauer}`);
  if (b.allg && !b.allg.feiertage) teile.push(`hier ohne Verschiebung ${b.allg.wochenende ? 'bei Feiertagen' : 'auf den nächsten Werktag'}`);
  else if (b.kanton !== oben.kanton) teile.push(`Kanton oben ${oben.kanton}, hier ${b.kanton}`);
  const o = endeOben(oben);
  if (teile.length === 0 && o !== ende) {
    const zusatz = [...(b.fristnatur === 'wartefrist' ? ['Rechtsnatur «Wartefrist (frühestens)»'] : []),
      ...(b.reiter === 'schkg' && betreibungsferien(oben.start) ? [`Auslöser «${b.ausloeser}»`] : [])];
    expect(zusatz.length, `${spur}: Grund genannt`).toBeGreaterThan(0);
    teile.push(`Fristende oben ${deutsch(o)}, hier ${deutsch(ende!)} (hier zusätzlich berücksichtigt: ${zusatz.join(', ')})`);
  }
  expect(h, spur).toBe(teile.length ? `Abweichend vom einfachen Rechner oben: ${teile.join('; ')}. ` : undefined);
}
/** Art. 56 Abs. 1 Ziff. 2 SchKG für die Daten der Folgen: 7 Tage vor/nach Ostern (5.4.2026), 15.–31.7., 18.12.–1.1. */
const betreibungsferien = (s: string) => (s >= '2026-03-29' && s <= '2026-04-12') || (s >= '2026-07-15' && s <= '2026-07-31') || (s >= '2025-12-18' && s <= '2026-01-01');
/** Die Dauer von oben, wie der Reiter sie führt (SchKG ohne Wochen). */
const dauerVonOben = (reiter: Reiter, o: Dauer): Dauer => (reiter === 'schkg' && o.einheit === 'wochen' ? { laenge: 7 * o.laenge, einheit: 'tage' } : { laenge: o.laenge, einheit: o.einheit });

describe('Invariante über Zufallsfolgen', () => {
  it(`${FOLGEN} Folgen zu ${SCHRITTE} Schritten (Seed ${SEED}): Vorlage gewählt ⇔ genau sie gerechnet; sonst wie oben oder mit Hinweis`, async () => {
    const r = zufall(SEED);
    const aus = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
    const zaehler: Record<string, number> = {};
    for (let f = 0; f < FOLGEN; f++) {
      const d = await seite();
      const ein = { start: HEUTE as string | null, laenge: 10 as number | null, einheit: 'tage' as Einheit, kanton: 'ZH' as Kanton, ferien: null as Ferien | null };
      let gueltig: Oben | null = null;
      /** Unten seit dem Öffnen des Reiters nichts bedient: dann gilt dort genau, was oben steht. */
      let unberuehrt = true;
      let handBgg = false;
      const spur: string[] = [];
      for (let n = 0; n < SCHRITTE; n++) {
        const vor = lies(d);
        const art = aus(['regime', 'regime', 'suche', 'suche', 'vorlage', 'vorlage', 'vorlage', 'abwahl', 'phase', 'laenge', 'einheit', 'kanton', 'start', 'ungueltig', 'reiter',
          'eigenDauer', 'eigenDauer', 'eigenEinheit', 'eigenStart', 'eigenKanton', 'eigenRegime', 'eigenRegime', 'eigenHaken', 'eigenNatur'] as const);
        const rechnet = vor.formular && !vor.vorlage?.info;
        const obenVor: Oben | null = gueltig;
        let hand: (Partial<Bild> & { loest: boolean }) | null = null;
        let gewaehlt: Vorlage | null = null;
        if (art === 'regime') {
          ein.ferien = aus(['keine', 'stpo', 'zpo', 'schkg', 'schkg', 'vwvg', 'bgg'] as const);
          if (ein.ferien === 'schkg' && ein.einheit === 'wochen') { ein.einheit = 'tage'; zaehler.umstellung = (zaehler.umstellung ?? 0) + 1; }
          spur.push(`oben ${ein.ferien}`);
          await oben.regime(d, ein.ferien);
        } else if (art === 'laenge') {
          ein.laenge = aus([1, 3, 20, 30, 45].filter((x) => x !== ein.laenge));
          spur.push(`oben Länge ${ein.laenge}`);
          await oben.laenge(d, ein.laenge);
        } else if (art === 'einheit') {
          ein.einheit = aus((['tage', 'wochen', 'wochen', 'monate'] as const).filter((e) => e !== ein.einheit && !(e === 'wochen' && ein.ferien === 'schkg')));
          spur.push(`oben ${ein.einheit}`);
          await oben.einheit(d, ein.einheit);
        } else if (art === 'kanton') {
          ein.kanton = aus((['ZH', 'NE', 'SO', 'GL'] as const).filter((k) => k !== ein.kanton));
          spur.push(`oben ${ein.kanton}`);
          await oben.kanton(d, ein.kanton);
        } else if (art === 'start') {
          ein.start = aus(['2026-02-01', '2026-03-07', '2026-03-17', '2026-03-27', '2026-04-21', '2025-12-23', '2026-05-25'].filter((x) => x !== ein.start));
          spur.push(`oben ${ein.start}`);
          await oben.start(d, ein.start);
        } else if (art === 'ungueltig') {
          const feld = aus(['start', 'laenge'] as const);
          spur.push(`oben ${feld} ungültig`);
          ein[feld] = null;
          await (feld === 'start' ? oben.start(d, '2026-02-31') : setze(d.querySelectorAll('input[type="number"]')[0], ''));
        } else if (art === 'reiter') {
          const x = aus((['allgemein', 'zpo', 'schkg'] as const).filter((y) => y !== vor.reiter));
          spur.push(`Reiter ${x}`);
          await klick(d, REITER[x]);
          unberuehrt = true;
        } else if (art === 'suche') {
          const reiter = aus(['allgemein', 'zpo', 'schkg'] as const);
          gewaehlt = aus(VORLAGEN.filter((x) => x.reiter === reiter));
          spur.push(`Suche ${gewaehlt.label}`);
          await suche(d, gewaehlt.label);
        } else if (art === 'vorlage') {
          const wahl = vorlage(d);
          const angebot = VORLAGEN.filter((x) => x.reiter === vor.reiter && x.key !== vor.vorlage?.key
            && (x.reiter === 'allgemein' ? knopf(d, x.label) : wahl?.querySelector(`option[value="${x.key}"]`)));
          if (angebot.length === 0) continue;
          gewaehlt = aus(angebot);
          spur.push(`Vorlage ${gewaehlt.label}`);
          await (gewaehlt.reiter === 'allgemein' ? klick(d, gewaehlt.label) : setze(wahl, gewaehlt.key));
        } else if (art === 'abwahl') {
          if (!vor.vorlage) continue;
          spur.push('Vorlage weg');
          await (vor.reiter === 'allgemein' ? klick(d, vor.vorlage.label) : setze(vorlage(d), ''));
          expect(lies(d).vorlage, spur.join(' → ')).toBeNull();
        } else if (art === 'phase') {
          if (vor.reiter === 'allgemein') continue;
          const p = aus<{ label: string }>(vor.reiter === 'zpo' ? PHASEN : PHASEN_SCHKG);
          if (knopf(d, p.label)!.getAttribute('aria-pressed') === 'true') continue;
          spur.push(`Phase ${p.label}`);
          await klick(d, p.label);
          expect(lies(d).vorlage, spur.join(' → ')).toBeNull();
          unberuehrt = false;
        } else if (!rechnet) continue;
        else if (art === 'eigenDauer' || art === 'eigenEinheit') {
          if (!vor.dauer) continue;
          const dauer = art === 'eigenDauer' ? { ...vor.dauer, laenge: aus([7, 10, 25, 30].filter((x) => x !== vor.dauer!.laenge)) }
            : { ...vor.dauer, einheit: aus((['tage', 'monate'] as const).filter((x) => x !== vor.dauer!.einheit)) };
          hand = { dauer, loest: !!vor.vorlage?.dauer };
          spur.push(`unten ${text(dauer)}`);
          await (art === 'eigenDauer' ? setze(feldUnten.laenge(d), String(dauer.laenge)) : setze(feldUnten.einheit(d), dauer.einheit));
        } else if (art === 'eigenStart') {
          const start = aus(['2026-03-11', '2026-07-03', ''].filter((x) => x !== vor.start));
          hand = { start, loest: false };
          spur.push(`unten ${start || '31.02.'}`);
          await setze(feldUnten.start(d), start ? deutsch(start) : '31.02.2026');
        } else if (art === 'eigenKanton') {
          if (!vor.kanton) continue;
          const kanton = aus((['NE', 'SO', 'BE'] as const).filter((x) => x !== vor.kanton));
          hand = { kanton, loest: false };
          spur.push(`unten ${kanton}`);
          await setze(feldUnten.kanton(d), kanton);
        } else if (art === 'eigenHaken') {
          if (!vor.allg || vor.allg.stpo) continue;
          const i = aus([0, 1] as const);
          const allg = { ...vor.allg };
          if (i === 0) { allg.wochenende = !allg.wochenende; allg.feiertage &&= allg.wochenende; } else { allg.feiertage = !allg.feiertage; allg.wochenende ||= allg.feiertage; }
          hand = { allg, loest: !!vor.vorlage };
          spur.push(`unten Haken ${i}`);
          await act(async () => { const e = verschiebeHaken(d)[i]; props(e).onChange!({ target: { checked: !props(e).checked } } as never); });
        } else if (art === 'eigenNatur') {
          if (vor.reiter === 'allgemein' || !vor.fristnatur) continue;
          const fristnatur = aus((vor.reiter === 'zpo' ? ['gesetzlich', 'gerichtlich'] : ['frist', 'verwirkung', 'wartefrist']).filter((x) => x !== vor.fristnatur));
          hand = { fristnatur, loest: !!vor.vorlage };
          spur.push(`unten ${fristnatur}`);
          await setze(mitOption(d, vor.reiter === 'zpo' ? 'gerichtlich' : 'ordnungsfrist')[0], fristnatur);
        } else if (vor.reiter === 'zpo') {
          const verfahren = aus((['ordentlich', 'vereinfacht', 'rechtsmittel_summarisch', 'schlichtung'] as const).filter((x) => x !== vor.verfahren));
          hand = { verfahren, loest: !!vor.vorlage };
          spur.push(`unten ${verfahren}`);
          await setze(mitOption(d, 'rechtsmittel_summarisch')[0], verfahren);
        } else if (vor.reiter === 'schkg') {
          const modus = aus((['schkg_betreibungsferien', 'zpo_stillstand', 'kein', 'schkg_wechsel'] as const).filter((x) => x !== vor.modus));
          hand = { modus, loest: !!vor.vorlage && !vor.vorlage.modi!.includes(modus), ...(vor.vorlage?.doppel ? { dauer: vor.vorlage.doppel.spaet, fristnatur: 'verwirkung' } : {}) };
          spur.push(`unten ${modus}`);
          await setze(mitOption(d, 'zpo_stillstand')[0], modus);
        } else {
          const jetzt = vor.allg!.stpo ? 'stpo' : vor.allg!.vertraglich ? 'vertraglich' : 'gesetzlich';
          const x = aus((['stpo', 'vertraglich', 'gesetzlich'] as const).filter((y) => y !== jetzt));
          const allg = { ...vor.allg!, stpo: x === 'stpo', vertraglich: x === 'vertraglich', ...(x === 'stpo' ? MIT : {}) };
          hand = { allg, loest: Object.entries(vor.vorlage?.allg ?? {}).some(([k, y]) => allg[k as keyof AllgRegime] !== y) };
          spur.push(`unten Fristart ${x}`);
          await setze(mitOption(d, 'vertraglich')[0], x);
        }
        zaehler[art] = (zaehler[art] ?? 0) + 1;

        // Nur eine gültige Eingabe mit Ferien-Wahl kommt unten an.
        const leer = ein.start === null || ein.laenge === null;
        if (['regime', 'laenge', 'einheit', 'kanton', 'start'].includes(art) && !leer && ein.ferien !== null) gueltig = { ...ein, start: ein.start!, laenge: ein.laenge!, ferien: ein.ferien };
        const nach = lies(d);
        const ort = `Folge ${f}: ${spur.join(' → ')}`;
        if (gewaehlt) {
          unberuehrt = false; handBgg = false;
          expect(nach.vorlage?.key, `${ort}: Vorlage gewählt`).toBe(gewaehlt.key);
        } else if (hand) {
          unberuehrt = false;
          // Handänderung: genau dieses Feld ändert; legt die Vorlage es fest, ist sie gelöst (BGG-Vorlage: bleibt).
          const { loest, ...neu } = hand;
          const bgg = !!vor.vorlage?.bgg;
          if (bgg && neu.dauer) handBgg = true;
          expect(nach.vorlage?.key, `${ort}: Vorlage nach Handänderung`).toBe(loest && !bgg ? undefined : vor.vorlage?.key);
          const soll: Partial<Bild> = { start: vor.start, ...(vor.dauer ? { dauer: vor.dauer } : {}), ...(vor.allg ? { allg: vor.allg } : {}),
            ...(vor.verfahren ? { verfahren: vor.verfahren } : {}), ...(vor.modus ? { modus: (loest && vor.override ? vor.override : vor.modus) as SchkgModus } : {}),
            ...(vor.fristnatur ? { fristnatur: vor.fristnatur } : {}), ...neu };
          expect(nach, `${ort}: übrige Werte bleiben stehen`).toMatchObject(soll);
          if (nach.kanton && vor.kanton) expect(nach.kanton, `${ort}: Kanton`).toBe(neu.kanton ?? vor.kanton);
        } else if (gueltig !== obenVor && gueltig) {
          const ziel = ({ keine: 'allgemein', stpo: 'allgemein', zpo: 'zpo', schkg: 'schkg' } as Partial<Record<Ferien, Reiter>>)[gueltig.ferien];
          if (gueltig.ferien !== obenVor?.ferien && ziel) {
            expect(nach.reiter, `${ort}: Reiter`).toBe(ziel);
            if (ziel !== vor.reiter) unberuehrt = true;
          } else expect(nach.reiter, `${ort}: Reiter`).toBe(vor.reiter);
          if (nach.reiter === vor.reiter) {
            // Von oben ändert sich nie die gewählte Vorlage; ein oben geändertes Feld gilt unten, ein anderes bleibt.
            expect(nach.vorlage?.key, `${ort}: Vorlage bleibt`).toBe(vor.vorlage?.key);
            if (obenVor && nach.formular) {
              const g: Oben = gueltig;
              expect(nach.start, `${ort}: Datum`).toBe(g.start !== obenVor.start ? g.start : vor.start);
              if (nach.kanton && vor.kanton) expect(nach.kanton, `${ort}: Kanton`).toBe(g.kanton !== obenVor.kanton ? g.kanton : vor.kanton);
              const dauerNeu = g.laenge !== obenVor.laenge || g.einheit !== obenVor.einheit;
              if (dauerNeu) handBgg = false;
              if (nach.dauer) expect(nach.dauer, `${ort}: Dauer`).toEqual(dauerNeu ? nach.vorlage?.dauer ?? dauerVonOben(nach.reiter, g) : vor.dauer);
              expect([nach.verfahren, nach.modus, nach.fristnatur], ort).toEqual([vor.verfahren, vor.modus, vor.fristnatur]);
              if (nach.allg && g.ferien !== obenVor.ferien && nach.vorlage?.allg?.stpo === undefined) {
                if (g.ferien === 'stpo') expect(nach.allg, `${ort}: StPO wie oben`).toMatchObject({ stpo: true, vertraglich: false, ...MIT });
                if (g.ferien === 'keine') expect(nach.allg.stpo, `${ort}: OR wie oben`).toBe(false);
              }
            }
          }
        }
        if (unberuehrt && gueltig && nach.formular) {
          const g: Oben = gueltig;
          expect(nach, `${ort}: unberührt = wie oben`).toMatchObject({ vorlage: null, start: g.start, kanton: g.kanton, dauer: dauerVonOben(nach.reiter, g),
            ...(nach.allg ? { allg: { stpo: g.ferien === 'stpo', vertraglich: false, ...MIT } } : {}) });
        }
        pruefe(d, nach, gueltig, leer, handBgg, ort);
      }
    }
    // Jede Bedienart kommt wirklich vor (ein leerer Lauf könnte nicht scheitern).
    for (const art of ['regime', 'suche', 'vorlage', 'abwahl', 'phase', 'laenge', 'einheit', 'kanton', 'start', 'ungueltig', 'reiter', 'eigenDauer', 'eigenEinheit', 'eigenStart', 'eigenKanton', 'eigenRegime', 'eigenHaken', 'eigenNatur']) expect(zaehler[art], art).toBeGreaterThan(8);
    expect(zaehler.umstellung).toBeGreaterThan(3);
  }, 60_000);
});
