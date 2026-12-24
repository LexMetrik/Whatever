// @vitest-environment node
// ─── RECHTSLOGIK · FB RV-104, Umbau zu #1465: Zustand abgeleitet statt gemerkt ──────────────────────────
//
// Was unten gilt, folgt aus dem sichtbaren Stand (nicht aus der Bedienfolge):
//  - Dauer (Länge und Einheit immer gemeinsam): eigene Eingabe unten → Frist-Vorlage mit eigener Länge → oben;
//  - Regime unter «Allgemein»: eigene Fristart → Vorlage, soweit sie eines festlegt → Ferien-Wahl oben;
//  - Datum und Kanton: eigene Eingabe unten → oben.
// Einzige Abhängigkeit von der Reihenfolge: Eine eigene Eingabe unten gilt, bis DASSELBE Feld oben geändert wird
// (die Dauer nicht, solange eine Vorlage mit eigener Länge gewählt ist).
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
const deutsch = (iso: string) => iso.split('-').reverse().join('.');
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
const hinweis = (d: Dom) => /Abweichend vom einfachen Rechner oben:.*?(?=Hier gilt die gewählte Frist-Vorlage bzw\. was in diesem Formular steht\.)/.exec(unten(d))?.[0];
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
  it('eigene Dauer unten und Vorlage: die Vorlage ersetzt sie; danach von Hand geändert gilt sie auch über die Abwahl hinaus', async () => {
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
      await oben.laenge(d, 45);
      expect(hinweis(d), ferien).toContain('Dauer oben 45 Tage, hier 25 Tage');
      await setze(vorlage(d), '');
      expect(hinweis(d), ferien).toContain('Dauer oben 45 Tage, hier 25 Tage');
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
    expect(hinweis(d)).toContain(`Fristende oben ${o}, hier ${u} wegen weiterer Angaben`);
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
    expect(hinweis(z)).toContain(`Fristende oben ${bg}, hier ${mm} wegen weiterer Angaben`);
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

// ── Zufallsfolgen ───────────────────────────────────────────────────────────────────────────────────────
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
type Regime = { stpo: boolean; vertraglich: boolean; verschiebt: boolean };
type Vorlage = {
  reiter: Reiter; key: string; label: string; phase?: string;
  /** Nur mit eigener Länge; `doppel`: die Vorlage rechnet zwei Fristen (hier die erste). */
  dauer: Dauer | null; doppel?: Dauer; info?: boolean;
  /** «Allgemein»: was die Vorlage am Regime festlegt. */
  regime: Partial<Regime>;
  /** ZPO/SchKG: Felder, die sie setzt. */
  verfahren?: ZpoVerfahren; modus?: SchkgModus; fristnatur?: string; ausloeser?: string; bgg?: boolean;
};
const VORLAGEN: Vorlage[] = [
  ...([[KESB, 30, 'tage'], [VATER, 1, 'jahre']] as const).map(([label, laenge, einheit]) =>
    ({ reiter: 'allgemein' as const, key: label, label, dauer: { laenge, einheit }, regime: { stpo: false, verschiebt: true } })),
  { reiter: 'allgemein', key: 'eg', label: 'Kündigung einfache Gesellschaft – 6 Monate', dauer: { laenge: 6, einheit: 'monate' }, regime: { stpo: false, verschiebt: false } },
  { reiter: 'allgemein', key: 'mf', label: MONAT, dauer: { laenge: 1, einheit: 'monate' }, regime: { vertraglich: false, verschiebt: true } },
  { reiter: 'allgemein', key: 'tf', label: 'Tagesfrist (Kalendertage)', dauer: null, regime: { verschiebt: true } },
  { reiter: 'allgemein', key: 'kt', label: 'Kalendertage ohne Verschiebung', dauer: null, regime: { stpo: false, verschiebt: false } },
  ...ZPO_PRESETS.map((p) => ({
    reiter: 'zpo' as const, key: p.key, label: p.label, phase: p.phase, dauer: p.laenge ? { laenge: p.laenge, einheit: p.einheit } : null, regime: {},
    verfahren: p.verfahren, fristnatur: p.fristnatur, bgg: p.engine === 'bgg',
  })),
  ...PRESETS_SCHKG.map((p) => ({
    reiter: 'schkg' as const, key: p.key, label: p.label, phase: p.phase, dauer: p.laenge ? { laenge: p.laenge, einheit: p.einheit! } : null, regime: {},
    doppel: p.wartefrist, info: !!p.infoOnly, modus: p.modus, fristnatur: p.fristnatur, ausloeser: p.ausloeser,
  })),
];
type Werte = Dauer & { start: string; kanton: Kanton };
/** Der sichtbare Stand der Seite. */
type Stand = {
  oben: { start: string | null; laenge: number | null; einheit: Einheit; kanton: Kanton }; ferien: Ferien | null;
  /** Letzter gültiger Stand oben mit Ferien-Wahl (nur er kommt unten an) und die bis dahin je geänderten Felder. */
  gueltig: (Werte & { ferien: Ferien }) | null; geaendert: Set<keyof Werte>;
  reiter: Reiter; phase: string; vorlage: Vorlage | null;
  /** Unten von Hand gesetzt. */
  eigen: { start?: string; kanton?: Kanton; dauer?: Dauer; regime?: Regime };
  /** Dauerfeld unten, solange weder eigene Eingabe noch Vorlage noch oben etwas vorgeben. */
  beispiel: Dauer;
  verfahren: ZpoVerfahren; modus: SchkgModus; fristnatur: string; ausloeser: string;
};
const BEISPIEL: Record<Reiter, { start: string; dauer: Dauer; fristnatur: string; phase: string }> = {
  allgemein: { start: '2026-06-05', dauer: { laenge: 30, einheit: 'tage' }, fristnatur: 'gesetzlich', phase: '' },
  zpo: { start: '2025-01-15', dauer: { laenge: 30, einheit: 'tage' }, fristnatur: 'gesetzlich', phase: 'rechtsmittel' },
  schkg: { start: '2025-07-15', dauer: { laenge: 10, einheit: 'tage' }, fristnatur: 'frist', phase: 'einleitung' },
};
const WIE_OBEN: Regime = { stpo: false, vertraglich: false, verschiebt: true };
/** DIE Soll-Funktion: sichtbarer Stand → was unten gilt. */
function soll(z: Stand) {
  const g = z.gueltig;
  const oben = g && (z.reiter === 'schkg' && g.einheit === 'wochen' ? { laenge: g.laenge * 7, einheit: 'tage' as const } : { laenge: g.laenge, einheit: g.einheit });
  const ohneVorlage = z.eigen.regime ?? { ...WIE_OBEN, stpo: g?.ferien === 'stpo' };
  return {
    start: z.eigen.start ?? g?.start ?? BEISPIEL[z.reiter].start,
    kanton: z.eigen.kanton ?? g?.kanton ?? ('ZH' as Kanton),
    dauer: z.vorlage?.doppel ?? z.eigen.dauer ?? z.vorlage?.dauer ?? oben ?? z.beispiel,
    regime: { ...ohneVorlage, ...(z.vorlage?.regime.stpo === false && ohneVorlage.stpo ? { vertraglich: false } : {}), ...z.vorlage?.regime },
    stpoVerlassen: ohneVorlage.stpo && z.vorlage?.regime.stpo === false,
  };
}
const iso = (t: unknown) => String(t).split('.').reverse().join('-');
const wert = (e: Element) => props(e).value;
const EINZAHL: Record<Einheit, string> = { tage: 'Tag', wochen: 'Woche', monate: 'Monat', jahre: 'Jahr' };
const MEHRZAHL: Record<Einheit, string> = { tage: 'Tage', wochen: 'Wochen', monate: 'Monate', jahre: 'Jahre' };
const text = (d: Dauer) => `${d.laenge} ${(d.laenge === 1 ? EINZAHL : MEHRZAHL)[d.einheit]}`;
/** Was der einfache Rechner oben rechnet. */
function endeOben(g: Werte & { ferien: Ferien }): string {
  const w = { ereignis: g.start, laenge: g.laenge, einheit: g.einheit, kanton: g.kanton };
  if (g.ferien === 'zpo') return berechneFrist({ ...w, verfahren: 'ordentlich', fristnatur: 'gesetzlich' }).diesAdQuemISO;
  if (g.ferien === 'schkg') return berechneSchkgFrist({ ...w, einheit: w.einheit as SchkgEinheit, modus: 'schkg_betreibungsferien', fristnatur: 'frist' }).diesAdQuemISO;
  if (g.ferien === 'bgg' || g.ferien === 'vwvg') return berechneBggVwvgFrist({ regime: g.ferien, ...w }).diesAdQuemISO;
  return berechneAllgemeineFrist({ ...g, wochenendeVerschieben: true, feiertageVerschieben: true, ...(g.ferien === 'stpo' ? { kontext: 'stpo' as const } : {}) }).endDatumISO;
}
function pruefe(d: Dom, z: Stand, spur: string) {
  const s = soll(z);
  const t = unten(d);
  const h = hinweis(d);
  const nichtsGerechnet = z.vorlage?.info || z.phase === 'materiell';
  const leer = z.gueltig !== null && (z.oben.start === null || z.oben.laenge === null);
  expect(t.includes(LEER), `${spur}: Hinweis bei ungültiger Eingabe oben`).toBe(leer && !nichtsGerechnet);
  if (nichtsGerechnet) { expect({ h, datum: endeVoll(d).datum }, spur).toEqual({}); return; }

  // 1. Die Felder unten zeigen genau das Soll.
  if (!z.vorlage?.doppel) expect({ laenge: Number(wert(feldUnten.laenge(d))), einheit: wert(feldUnten.einheit(d)) }, `${spur}: Dauer`).toEqual(s.dauer);
  expect(iso(wert(feldUnten.start(d))), `${spur}: Datum`).toBe(s.start);
  if (s.regime.verschiebt) expect(wert(feldUnten.kanton(d)), `${spur}: Kanton`).toBe(s.kanton);
  const w = { ereignis: s.start, ...s.dauer, kanton: s.kanton };

  // 2. Das Fristende unten ist das der Engine zu diesem Soll.
  let hier: string; const abweichend: string[] = [];
  const g = z.gueltig;
  const name = FERIEN_OPTIONEN.find((o) => o.code === g?.ferien)?.label;
  if (z.reiter === 'allgemein') {
    const { stpo, vertraglich, verschiebt } = s.regime;
    expect(wert(mitOption(d, 'vertraglich')[0]), `${spur}: Fristart`).toBe(stpo ? 'stpo' : vertraglich ? 'vertraglich' : 'gesetzlich');
    hier = berechneAllgemeineFrist({ ...s, ...s.dauer, wochenendeVerschieben: verschiebt, feiertageVerschieben: verschiebt,
      fristart: vertraglich ? 'vertraglich' : 'gesetzlich', kontext: stpo ? 'stpo' : 'allgemein' }).endDatumISO;
    expect(t.includes(WECHSEL), `${spur}: StPO verlassen`).toBe(s.stpoVerlassen);
    if (g && g.ferien !== (stpo ? 'stpo' : 'keine')) abweichend.push(`oben «${name}», hier ${stpo ? 'Art. 90 StPO' : 'Art. 77/78 OR'}`);
    if (vertraglich) abweichend.push('hier Vertragsfrist (Samstag verschiebt nicht)');
  } else {
    let regime: string;
    if (z.vorlage?.bgg) { hier = berechneBggVwvgFrist({ regime: 'bgg', ...w }).diesAdQuemISO; regime = 'Bundesgericht (BGG)'; }
    else if (z.reiter === 'zpo') {
      hier = berechneFrist({ ...w, verfahren: z.verfahren, fristnatur: z.fristnatur as ZpoFristnatur }).diesAdQuemISO;
      const v = mitOption(d, 'rechtsmittel_summarisch')[0];
      expect(wert(v), `${spur}: Verfahrensart`).toBe(z.verfahren);
      regime = `Zivilprozess (ZPO)${['schlichtung', 'summarisch', 'rechtsmittel_summarisch'].includes(z.verfahren) ? `, ${v.querySelector(`option[value="${z.verfahren}"]`)!.textContent}` : ''}`;
    } else {
      hier = berechneSchkgFrist({ ...w, einheit: w.einheit as SchkgEinheit, modus: z.modus, ausloeser: z.ausloeser,
        fristnatur: (z.vorlage?.doppel ? 'wartefrist' : z.fristnatur) as SchkgFristnatur }).diesAdQuemISO;
      const v = mitOption(d, 'zpo_stillstand')[0];
      expect(wert(v), `${spur}: Stillstand-Regime`).toBe(z.modus);
      regime = `Betreibung (SchKG)${z.modus === 'schkg_betreibungsferien' ? '' : `, ${v.querySelector(`option[value="${z.modus}"]`)!.textContent}`}`;
    }
    expect(endeVoll(d).bgg, `${spur}: BGG`).toBe(!!z.vorlage?.bgg);
    if (g && regime !== { zpo: 'Zivilprozess (ZPO)', schkg: 'Betreibung (SchKG)', bgg: 'Bundesgericht (BGG)' }[g.ferien as string]) {
      abweichend.push(`oben gewählt «${name}», hier gerechnet «${regime}»`);
    }
  }
  expect(z.reiter === 'allgemein' ? ende(d) : endeVoll(d).datum, `${spur}: Fristende`).toBe(deutsch(hier));

  // 3. Der Hinweis nennt genau die Abweichungen von oben; ohne Hinweis dasselbe Fristende wie oben.
  if (!g || leer) { expect(h, spur).toBeUndefined(); return; }
  if (s.start !== g.start) abweichend.push(`Datum oben ${deutsch(g.start)}, hier ${deutsch(s.start)}`);
  const dauerHier = z.vorlage?.doppel ? 'zwei Fristen der Vorlage (frühestens/spätestens)' : text(s.dauer);
  if (dauerHier !== text(g)) abweichend.push(`Dauer oben ${text(g)}, hier ${dauerHier}`);
  if (!s.regime.verschiebt) abweichend.push('hier ohne Verschiebung auf den nächsten Werktag');
  else if (s.kanton !== g.kanton) abweichend.push(`Kanton oben ${g.kanton}, hier ${s.kanton}`);
  const o = endeOben(g);
  if (abweichend.length === 0 && o !== hier) abweichend.push(`Fristende oben ${deutsch(o)}, hier ${deutsch(hier)} wegen weiterer Angaben in diesem Formular`);
  expect(h, spur).toBe(abweichend.length ? `Abweichend vom einfachen Rechner oben: ${abweichend.join('; ')}. ` : undefined);
}

describe('Invariante über Zufallsfolgen', () => {
  it(`${FOLGEN} Folgen zu ${SCHRITTE} Schritten (Seed ${SEED}): unten gilt das Soll, der Hinweis nennt jede Abweichung`, async () => {
    const r = zufall(SEED);
    const aus = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
    const zaehler: Record<string, number> = {};
    const zaehle = (art: string) => { zaehler[art] = (zaehler[art] ?? 0) + 1; };
    for (let f = 0; f < FOLGEN; f++) {
      const d = await seite();
      const z: Stand = {
        oben: { start: HEUTE, laenge: 10, einheit: 'tage', kanton: 'ZH' }, ferien: null, gueltig: null, geaendert: new Set(),
        reiter: 'allgemein', phase: '', vorlage: null, eigen: {}, beispiel: BEISPIEL.allgemein.dauer,
        verfahren: 'ordentlich', modus: 'schkg_betreibungsferien', fristnatur: 'gesetzlich', ausloeser: 'Zustellung Zahlungsbefehl',
      };
      const spur: string[] = [];
      const oeffne = (reiter: Reiter) => {
        const { dauer, fristnatur, phase } = BEISPIEL[reiter];
        Object.assign(z, { reiter, phase, vorlage: null, eigen: {}, beispiel: dauer, fristnatur, verfahren: 'ordentlich', modus: 'schkg_betreibungsferien', ausloeser: 'Zustellung Zahlungsbefehl' });
      };
      const waehle = (v: Vorlage) => {
        z.vorlage = v;
        if (v.dauer) delete z.eigen.dauer;
        else if (!v.info && !v.doppel) { // ohne eigene Länge setzt sie im Feld unten nur «Tage» (wie im Einzelrechner)
          z.beispiel = { ...z.beispiel, einheit: 'tage' };
          if (z.eigen.dauer) z.eigen.dauer = { ...z.eigen.dauer, einheit: 'tage' };
        }
        if (v.dauer && v.reiter !== 'allgemein') z.beispiel = v.dauer;
        if (v.reiter !== 'allgemein') Object.assign(z, Object.fromEntries((['verfahren', 'modus', 'fristnatur', 'ausloeser'] as const).filter((k) => v[k]).map((k) => [k, v[k]])));
      };
      /** Oben hat sich etwas geändert: nur ein gültiger Stand mit Ferien-Wahl kommt unten an. */
      const melde = () => {
        const { start, laenge } = z.oben;
        if (start === null || laenge === null) return;
        const neu: Werte = { ...z.oben, start, laenge };
        const vorher = z.gueltig ?? { start: HEUTE, laenge: 10, einheit: 'tage', kanton: 'ZH' } as Werte;
        const felder = (['start', 'laenge', 'einheit', 'kanton'] as const).filter((k) => neu[k] !== vorher[k]);
        felder.forEach((k) => z.geaendert.add(k));
        if (z.ferien === null) return;
        const anders = z.gueltig ? new Set(felder) : z.geaendert;
        const wechsel = z.ferien !== z.gueltig?.ferien;
        z.gueltig = { ...neu, ferien: z.ferien };
        const ziel = ({ keine: 'allgemein', stpo: 'allgemein', zpo: 'zpo', schkg: 'schkg' } as Partial<Record<Ferien, Reiter>>)[z.ferien];
        if (wechsel && ziel && ziel !== z.reiter) { oeffne(ziel); return; }
        if (anders.has('start')) delete z.eigen.start;
        if (anders.has('kanton')) delete z.eigen.kanton;
        if ((anders.has('laenge') || anders.has('einheit')) && !z.vorlage?.dauer) delete z.eigen.dauer;
        if (wechsel && z.eigen.regime && (z.eigen.regime.stpo ? z.ferien === 'keine' : z.ferien === 'stpo')) delete z.eigen.regime;
      };
      for (let n = 0; n < SCHRITTE; n++) {
        const art = aus(['regime', 'regime', 'suche', 'suche', 'suche', 'vorlage', 'vorlage', 'vorlage', 'abwahl', 'phase', 'laenge', 'einheit', 'kanton', 'start',
          'ungueltig', 'reiter', 'eigenDauer', 'eigenEinheit', 'eigenStart', 'eigenKanton', 'eigenRegime'] as const);
        const formular = z.phase !== 'materiell' && !z.vorlage?.info;
        if (art === 'regime') {
          const x = aus(['keine', 'stpo', 'zpo', 'schkg', 'schkg', 'vwvg', 'bgg'] as const);
          spur.push(`oben ${x}`);
          await oben.regime(d, x);
          z.ferien = x;
          if (x === 'schkg' && z.oben.einheit === 'wochen') { z.oben.einheit = 'tage'; zaehle('umstellung'); }
          melde();
        } else if (art === 'suche') {
          const reiter = aus(['allgemein', 'zpo', 'schkg'] as const);
          const v = aus(VORLAGEN.filter((x) => x.reiter === reiter));
          spur.push(`Suche ${v.label}`);
          await suche(d, v.label);
          const stpo = z.reiter === 'allgemein' && z.eigen.regime?.stpo;
          oeffne(v.reiter);
          if (stpo && v.reiter === 'allgemein') z.eigen.regime = { ...WIE_OBEN, stpo: true };
          z.phase = v.phase ?? '';
          waehle(v);
        } else if (art === 'vorlage') {
          const wahl = vorlage(d);
          const angebot = VORLAGEN.filter((x) => x.reiter === z.reiter && x.key !== z.vorlage?.key
            && (x.reiter === 'allgemein' ? knopf(d, x.label) : wahl?.querySelector(`option[value="${x.key}"]`)));
          if (angebot.length === 0) continue;
          const v = aus(angebot);
          spur.push(`Vorlage ${v.label}`);
          await (v.reiter === 'allgemein' ? klick(d, v.label) : setze(wahl, v.key));
          waehle(v);
        } else if (art === 'abwahl') {
          if (!z.vorlage || (z.reiter === 'allgemein' && !knopf(d, z.vorlage.label))) continue; // im StPO-Modus nicht angeboten
          spur.push('Vorlage weg');
          if (z.reiter !== 'allgemein') { await setze(vorlage(d), ''); z.vorlage = null; } else {
            await klick(d, z.vorlage.label);
            if (z.vorlage.dauer && z.eigen.dauer) waehle(VORLAGEN.find((v) => v.key === z.vorlage!.key)!); // stellt sie wieder her
            else z.vorlage = null;
          }
        } else if (art === 'phase') {
          if (z.reiter === 'allgemein') continue;
          const p = aus((z.reiter === 'zpo' ? PHASEN : PHASEN_SCHKG).filter((x) => x.code !== z.phase));
          spur.push(`Phase ${p.label}`);
          await klick(d, p.label);
          z.phase = p.code; z.vorlage = null;
        } else if (art === 'laenge') {
          z.oben.laenge = aus([1, 3, 20, 30, 45].filter((x) => x !== z.oben.laenge));
          spur.push(`oben Länge ${z.oben.laenge}`);
          await oben.laenge(d, z.oben.laenge); melde();
        } else if (art === 'einheit') {
          z.oben.einheit = aus((['tage', 'wochen', 'wochen', 'monate'] as const).filter((e) => e !== z.oben.einheit && !(e === 'wochen' && z.ferien === 'schkg')));
          spur.push(`oben Einheit ${z.oben.einheit}`);
          await oben.einheit(d, z.oben.einheit); melde();
        } else if (art === 'kanton') {
          z.oben.kanton = aus((['ZH', 'NE', 'SO', 'GL'] as const).filter((k) => k !== z.oben.kanton));
          spur.push(`oben ${z.oben.kanton}`);
          await oben.kanton(d, z.oben.kanton); melde();
        } else if (art === 'start') {
          z.oben.start = aus(['2026-03-07', '2026-03-17', '2026-04-21', '2025-12-23', '2026-05-25'].filter((x) => x !== z.oben.start));
          spur.push(`oben ${z.oben.start}`);
          await oben.start(d, z.oben.start); melde();
        } else if (art === 'ungueltig') {
          const feld = aus(['start', 'laenge'] as const);
          spur.push(`oben ${feld} ungültig`);
          z.oben[feld] = null as never;
          await (feld === 'start' ? oben.start(d, '2026-02-31') : setze(d.querySelectorAll('input[type="number"]')[0], ''));
        } else if (art === 'reiter') {
          const x = aus((['allgemein', 'zpo', 'schkg'] as const).filter((y) => y !== z.reiter));
          spur.push(`Reiter ${x}`);
          await klick(d, REITER[x]);
          oeffne(x);
        } else if (!formular) continue;
        else if (art === 'eigenDauer' || art === 'eigenEinheit') {
          if (z.vorlage?.doppel) continue;
          const dauer = soll(z).dauer;
          z.eigen.dauer = art === 'eigenDauer' ? { ...dauer, laenge: aus([7, 25]) } : { ...dauer, einheit: aus(['tage', 'monate'] as const) };
          z.beispiel = z.eigen.dauer;
          spur.push(`unten ${text(z.eigen.dauer)}`);
          await (art === 'eigenDauer' ? setze(feldUnten.laenge(d), String(z.eigen.dauer.laenge)) : setze(feldUnten.einheit(d), z.eigen.dauer.einheit));
        } else if (art === 'eigenStart') {
          z.eigen.start = aus(['2026-03-11', '2026-07-03']);
          spur.push(`unten ${z.eigen.start}`);
          await setze(feldUnten.start(d), deutsch(z.eigen.start));
        } else if (art === 'eigenKanton') {
          if (!soll(z).regime.verschiebt) continue; // Feld ausgeblendet
          z.eigen.kanton = aus(['NE', 'SO', 'BE'] as const);
          spur.push(`unten ${z.eigen.kanton}`);
          await setze(feldUnten.kanton(d), z.eigen.kanton);
        } else if (z.reiter === 'zpo') {
          z.verfahren = aus(['ordentlich', 'rechtsmittel_summarisch', 'schlichtung'] as const);
          spur.push(`unten ${z.verfahren}`);
          await setze(mitOption(d, 'rechtsmittel_summarisch')[0], z.verfahren);
        } else if (z.reiter === 'schkg') {
          z.modus = aus(['schkg_betreibungsferien', 'zpo_stillstand', 'kein', 'schkg_wechsel'] as const);
          spur.push(`unten ${z.modus}`);
          await setze(mitOption(d, 'zpo_stillstand')[0], z.modus);
        } else {
          const x = aus(['stpo', 'vertraglich', 'gesetzlich'] as const);
          z.eigen.regime = { stpo: x === 'stpo', vertraglich: x === 'vertraglich', verschiebt: x === 'stpo' || soll(z).regime.verschiebt };
          if (z.vorlage) z.vorlage = { ...z.vorlage, regime: {} };
          spur.push(`unten Fristart ${x}`);
          await setze(mitOption(d, 'vertraglich')[0], x);
        }
        zaehle(art); // nur wirklich gespielte Schritte
        pruefe(d, z, `Folge ${f}: ${spur.join(' → ')}`);
      }
    }
    // Jede Bedienart kommt wirklich vor (ein leerer Lauf könnte nicht scheitern).
    for (const art of ['regime', 'suche', 'vorlage', 'phase', 'laenge', 'einheit', 'kanton', 'start', 'ungueltig', 'reiter', 'eigenDauer', 'eigenEinheit', 'eigenStart', 'eigenKanton', 'eigenRegime']) expect(zaehler[art], art).toBeGreaterThan(20);
    for (const art of ['abwahl', 'umstellung']) expect(zaehler[art], art).toBeGreaterThan(3);
  }, 60_000);
});
