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
import { act, useState, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Router } from 'react-router-dom';
import { RechnerTagerechner } from '../pages/RechnerTagerechner';
import { parseHTML } from 'linkedom';
import { AllgemeineFristForm } from '../components/forms/AllgemeineFristForm';
import { EinfacheFristForm } from '../components/forms/EinfacheFristForm';
import { FERIEN_OPTIONEN, SCHKG_WECHSEL_ZUSATZ, type EinfacheFristMeldung, type Ferien } from '../components/forms/einfacheFristTexte';
import { LocaleProvider } from '../components/locale';
import { berechneAllgemeineFrist } from '../lib/allgemeineFrist';
import { hinweisBedingteFeiertage } from '../data/zpoFeiertage';
import { berechneSchkgFrist } from '../lib/schkgFristen';

const ics = vi.hoisted(() => [] as string[]);
vi.mock('../components/icsDownload', () => ({ ladeIcs: (_name: string, inhalt: string) => { ics.push(inhalt); } }));
const pdf = vi.hoisted(() => ({ letzte: null as unknown }));
vi.mock('../components/PdfExport', () => ({ PdfExportButton: ({ config }: { config: unknown }) => { pdf.letzte = config; return null; } }));

describe('RV-104 · SO 1. Mai: der Hinweis nennt alle drei Verfahrenserlasse', () => {
  it('SO 21.4.2026 + 10 Tage (Standard-Kontext): Ende bleibt 01.05.2026, Hinweis mit ZPO, StPO und VRG', () => {
    const r = berechneAllgemeineFrist({
      start: '2026-04-21', laenge: 10, einheit: 'tage', wochenendeVerschieben: true, feiertageVerschieben: true, kanton: 'SO',
    });
    expect(r.endDatum).toBe('01.05.2026');
    const h = r.hinweise.find((x) => x.includes('der 1. Mai im Kanton SO'))!;
    expect(h).toContain('ganztags Feiertag für Fristen nach der ZPO (EG ZPO SO § 22 Abs. 2, BGS 221.2), der StPO (EG StPO SO § 10bis, BGS 321.3) '
      + 'und im kantonalen Verwaltungsverfahren (VRG SO § 9 Abs. 1, BGS 124.11)');
    expect(h).toContain('für andere Fristen sagen diese Bestimmungen es nicht ausdrücklich');
    expect(h).toContain('Allgemein ist er erst ab 12.00 Uhr Ruhetag');
    expect(h).not.toMatch(/\bnur für Fristen/);
  });
  it('SO Fronleichnam/Mariä Himmelfahrt/Allerheiligen: Ende und Warndatum unverändert, Hinweis nennt auch das VRG', () => {
    // Kataloge EG ZPO § 22 Abs. 2, EG StPO § 10bis, VRG § 9 Abs. 1: alle drei Tage ohne Bucheggberg-Ausnahme.
    for (const [start, ende, streng] of [
      ['2026-05-25', '05.06.2026', '04.06.2026'], ['2025-08-05', '18.08.2025', '15.08.2025'], ['2027-10-22', '02.11.2027', '01.11.2027'],
    ] as const) {
      const r = berechneAllgemeineFrist({
        start, laenge: 10, einheit: 'tage', wochenendeVerschieben: true, feiertageVerschieben: true, kanton: 'SO',
      });
      expect(r.endDatum, start).toBe(ende);
      const h = r.hinweise.find((x) => x.includes('Bezirk Bucheggberg'))!;
      expect(h, start).toContain(`Sicherheitshalber bis ${streng} handeln`);
      expect(h, start).toContain('ohne diese Ausnahme ist er Feiertag für Fristen nach der ZPO (EG ZPO SO § 22 Abs. 2, BGS 221.2), '
        + 'der StPO (EG StPO SO § 10bis, BGS 321.3) und im kantonalen Verwaltungsverfahren (VRG SO § 9 Abs. 1, BGS 124.11); '
        + 'für andere Fristen sagen diese Bestimmungen es nicht ausdrücklich');
      expect(h, start).not.toMatch(/\bnur für Fristen/);
    }
  });
});

describe('RV-104 Nachzug · SO Bucheggberg: zeitliche Geltung der Kataloge und massgebender Ort', () => {
  // Amtlich geöffnet am 24.12.2026 (https://bgs.so.ch/api/de/texts_of_law/<BGS>/versions/<id>):
  //  - EG StPO § 10bis: eingefügt 12.11.2014, in Kraft 1.3.2015 (Fassung 4367; Fassung 4291 bis 28.2.2015 ohne § 10bis).
  //  - VRG § 9 Abs. 1: Katalog seit 1.3.2015 (Fassung 4362); Fassung 4089 bis 28.2.2015 stellte nur den 2. Januar,
  //    den Ostermontag und den Pfingstmontag gleich.
  //  - EG ZPO § 22 Abs. 2: Fronleichnam, Mariä Himmelfahrt, Allerheiligen gleichgestellt seit 1.1.2011 (Fassung 3367).
  //  - Art. 78 Abs. 1 OR (Fassung 1.10.2026): «am Erfüllungsorte staatlich anerkannten Feiertag».
  const fall = (start: string, kontext?: 'stpo') => {
    const r = berechneAllgemeineFrist({
      start, laenge: 10, einheit: 'tage', wochenendeVerschieben: true, feiertageVerschieben: true, kanton: 'SO', ...(kontext ? { kontext } : {}),
    });
    return { ende: r.endDatum, h: r.hinweise.find((x) => x.includes('Bezirk Bucheggberg'))! };
  };
  const GELTUNG = 'EG StPO § 10bis und VRG § 9 Abs. 1 nennen ihn erst seit 1.3.2015, EG ZPO § 22 Abs. 2 seit 1.1.2011';
  it('StPO-Frist auf Allerheiligen 1.11.2013: Ende unverändert 04.11.2013, Hinweis nennt das Inkrafttreten und Wohnsitz/Sitz', () => {
    const { ende, h } = fall('2013-10-22', 'stpo');
    expect(ende).toBe('04.11.2013');
    expect(h).toContain('Sicherheitshalber bis 01.11.2013 handeln');
    expect(h).toContain(GELTUNG);
    expect(h).toContain('Liegt der massgebende Wohnsitz oder Sitz im Bezirk Bucheggberg');
    expect(h).not.toContain('Erfüllungsort');
  });
  it('Fundstelle vor dem 1.9.2014: Hinweis nennt § 1 Abs. 1 lit. c des Ruhetagsgesetzes 1964', () => {
    // BGS 512.41, https://bgs.so.ch/api/de/versions/3717/pdf_file (Fassung 1.10.2010 bis 31.8.2014, geöffnet 24.12.2026):
    // § 1 Abs. 1 lit. c «Fronleichnam, Mariä Himmelfahrt und Allerheiligen, mit Ausnahme für den Bezirk Bucheggberg»;
    // geltendes Ruhetagsgesetz vom 18.5.2014 in Kraft seit 1.9.2014 (§ 2 Abs. 1 lit. b, Fassung 4319).
    expect(fall('2013-10-22', 'stpo').h).toContain('Ruhetagsgesetz SO § 2 Abs. 1 lit. b (BGS 512.41), jedoch «mit Ausnahme Bezirk Bucheggberg» '
      + '(bis 31.8.2014 inhaltlich gleich: § 1 Abs. 1 lit. c des Ruhetagsgesetzes vom 24.5.1964); ohne diese Ausnahme');
  });
  it('OR-Frist (Fronleichnam 4.6.2026): Erfüllungsort statt Wohnsitz/Sitz; SchKG-, VwVG- und BGG-Wortlaut unverändert', () => {
    const { ende, h } = fall('2026-05-25');
    expect(ende).toBe('05.06.2026');
    expect(h).toContain(GELTUNG);
    expect(h).toContain('Liegt der massgebende Ort (bei Fristen nach OR der Erfüllungsort, Art. 78 Abs. 1 OR) im Bezirk Bucheggberg');
    expect(h).not.toContain('Wohnsitz oder Sitz');
    for (const kontext of ['schkg', 'vwvg', 'bgg'] as const) {
      const v = hinweisBedingteFeiertage(new Date(2026, 5, 4), 'SO', kontext)!;
      expect(v, kontext).toContain('Liegt der massgebende Wohnsitz oder Sitz im Bezirk Bucheggberg, zählt er sonst möglicherweise nicht. Er ist hier');
      expect(v, kontext).not.toContain('Erfüllungsort');
    }
  });
});

describe('RV-104 · SchKG-Ferienhinweis nimmt die Wechselbetreibung aus', () => {
  it('derselbe Wortlaut wie im SchKG-Rechner (Regime schkg_wechsel)', () => {
    const satz = 'Wechselbetreibung (keine Betreibungsferien, Art. 56 Abs. 1 Ziff. 2 SchKG';
    expect(FERIEN_OPTIONEN.find((o) => o.code === 'schkg')!.sub).toContain(`gilt nicht in der ${satz})`);
    const r = berechneSchkgFrist({ ereignis: '2026-03-02', einheit: 'tage', laenge: 5, modus: 'schkg_wechsel', fristnatur: 'frist', kanton: 'ZH' });
    expect(JSON.stringify(r)).toContain(satz);
  });
  it('Auswahlfeld der Startseite (minimal/zeile): Zusatz erscheint nur bei der Wahl «Betreibungsferien (SchKG)»', async () => {
    for (const props of [{ minimal: true }, { variante: 'zeile' as const }]) {
      const d = await zeigeElement('', <LocaleProvider><MemoryRouter><EinfacheFristForm {...props} /></MemoryRouter></LocaleProvider>);
      const wahl = d.querySelector('option[value="schkg"]')!.parentElement!;
      for (const [code, sichtbar] of [['zpo', false], ['schkg', true]] as const) {
        await act(async () => {
          wahl.querySelectorAll('option').forEach((o) => o.removeAttribute('selected'));
          wahl.querySelector(`option[value="${code}"]`)!.setAttribute('selected', '');
          wahl.dispatchEvent(new d.defaultView.Event('change', { bubbles: true }));
        });
        expect(text(d), code).toContain('Fristende');
        expect(text(d).includes(`Diese Wahl ${SCHKG_WECHSEL_ZUSATZ}.`), code).toBe(sichtbar);
      }
    }
  });
  it('Kalendereintrag (.ics) ohne SchKG-Wahl trägt den Zusatz nicht', async () => {
    for (const code of ['keine', 'stpo', 'zpo', 'vwvg', 'bgg']) {
      const d = await zeigeElement('', <LocaleProvider><MemoryRouter><EinfacheFristForm /></MemoryRouter></LocaleProvider>);
      const radio = d.querySelector(`input[value="${code}"]`) as HTMLInputElement;
      radio.checked = true;
      await act(async () => { radio.dispatchEvent(new d.defaultView.Event('click', { bubbles: true })); });
      ics.length = 0;
      await klick(d, 'In Kalender (.ics)');
      expect(ics, code).toHaveLength(1);
      const inhalt = ics[0].replace(/\r?\n /g, '').replaceAll('\\,', ',');
      expect(inhalt, code).toContain('Fristenlauf: ');
      expect(inhalt, code).not.toContain(SCHKG_WECHSEL_ZUSATZ);
    }
  });
  it('Kalendereintrag (.ics) trägt denselben Zusatz', async () => {
    const d = await zeigeElement('', <LocaleProvider><MemoryRouter><EinfacheFristForm /></MemoryRouter></LocaleProvider>);
    const radio = d.querySelector('input[value="schkg"]') as HTMLInputElement;
    radio.checked = true;
    await act(async () => { radio.dispatchEvent(new d.defaultView.Event('click', { bubbles: true })); });
    ics.length = 0;
    await klick(d, 'In Kalender (.ics)');
    expect(ics).toHaveLength(1);
    // RFC 5545: Zeilen gefaltet (CRLF + Leerzeichen), Kommas maskiert.
    expect(ics[0].replace(/\r?\n /g, '').replaceAll('\\,', ',')).toContain(`Betreibungsferien (SchKG) – ${SCHKG_WECHSEL_ZUSATZ}`);
  });
});

type Dom = Document & { defaultView: Window & typeof globalThis };
let root: Root | null = null;
async function raeume() {
  if (root) { const r = root; root = null; await act(async () => r.unmount()); }
}
afterEach(async () => { await raeume(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const meldung = (ferien: Ferien): EinfacheFristMeldung => ({
  ferien, werte: { start: '2026-03-27', laenge: 10, einheit: 'tage', kanton: 'NE' }, beruehrt: [],
});
const el = (live?: EinfacheFristMeldung) =>
  <LocaleProvider><MemoryRouter><AllgemeineFristForm live={live} /></MemoryRouter></LocaleProvider>;
async function zeige(search: string, live?: EinfacheFristMeldung): Promise<Dom> { return zeigeElement(search, el(live)); }
async function zeigeElement(search: string, element: ReactElement): Promise<Dom> {
  await raeume();
  const { document } = parseHTML('<!doctype html><html><body><div id="app"></div></body></html>');
  const ort = { search, hash: '', pathname: '/rechner/tagerechner', origin: 'https://lexmetrik.test' };
  vi.stubGlobal('window', { document, location: ort });
  vi.stubGlobal('document', document);
  vi.stubGlobal('location', ort);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.getElementById('app') as unknown as HTMLElement);
  await act(async () => { root!.render(element); });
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

describe('PDF-Bericht «Allgemein»: Einzahl der Dauer', () => {
  it('«1 Monat» statt «1 Monate»; Mehrzahl unverändert', async () => {
    for (const [l, e, soll] of [[1, 'monate', '1 Monat'], [1, 'tage', '1 Tag'], [30, 'tage', '30 Tage']] as const) {
      await zeige(`?s=2026-03-27&l=${l}&e=${e}&w=1&f=1&k=NE`);
      expect(pdf.letzte).toMatchObject({ inputs: { 'Fristlänge': soll }, hero: { kontext: `${soll} ab 27.03.2026` } });
    }
  });
});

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
  it('der im Hinweis empfohlene Weg (Fristart unten wieder auf StPO) räumt ihn weg und rechnet nach StPO', async () => {
    const d = await zeige(NE_Q + '&r=s');
    await klick(d, KESB);
    expect(text(d)).toContain(WECHSEL);
    const fristart = d.querySelector('option[value="stpo"]')!.parentElement!;
    await act(async () => {
      // linkedom: `value` hat nur einen Getter — Auswahl über das selected-Attribut (Muster RV-103).
      fristart.querySelector('option[selected]')?.removeAttribute('selected');
      fristart.querySelector('option[value="stpo"]')!.setAttribute('selected', '');
      fristart.dispatchEvent(new d.defaultView.Event('change', { bubbles: true }));
    });
    expect(text(d)).toContain('Strafprozessuale Frist (Art. 90 StPO)');
    expect(text(d)).not.toContain(WECHSEL);
  });
});

describe('RV-104 · Familienrecht-Preset über die Suche des Tagerechners', () => {
  const seite = <LocaleProvider><MemoryRouter initialEntries={['/rechner/tagerechner']}><RechnerTagerechner /></MemoryRouter></LocaleProvider>;
  /** Sucht das KESB-Preset und wählt den Treffer; `fp=` steht danach in der Adresse (MemoryRouter schreibt window.location nicht). */
  async function ueberSuche(d: Dom) {
    // React erkennt «input»-Ereignisse nur, wenn beim Laden ein DOM da ist (hier: node) — darum der Handler direkt.
    const feld = d.getElementById('preset-suche') as unknown as Record<string, { onChange: (e: unknown) => void }>;
    const props = feld[Object.keys(feld).find((k) => k.startsWith('__reactProps'))!];
    await act(async () => { props.onChange({ target: { value: 'KESB-Beschwerde – 30' } }); });
    const treffer = [...d.querySelectorAll('li button')].find((b) => b.textContent!.startsWith(KESB))!;
    (window.location as unknown as { search: string }).search = '?fp=kesb_beschwerde';
    await act(async () => { treffer.dispatchEvent(new d.defaultView.Event('click', { bubbles: true })); });
  }
  it('aus dem StPO-Modus: Umstellung auf OR wird angekündigt; aus dem Standard-Modus nicht', async () => {
    for (const [q, sichtbar] of [[NE_Q + '&r=s', true], [NE_Q, false]] as const) {
      const d = await zeigeElement(q, seite);
      expect(text(d).includes('Strafprozessuale Frist (Art. 90 StPO)'), q).toBe(sichtbar);
      await ueberSuche(d);
      expect(text(d), q).toContain('Art. 450b Abs. 1 ZGB: Start = Mitteilung des Entscheids');
      expect(text(d), q).toContain('Allgemeine Frist (Art. 77/78 OR)');
      expect(text(d).includes(WECHSEL), q).toBe(sichtbar);
    }
  });
});

describe('RV-104 Nachzug · das über ein Preset gewählte Regime bleibt, bis das Regime selbst gewechselt wird', () => {
  // Soll-Datum, von Hand aus der Norm: KESB-Beschwerde 30 Tage (Art. 450b Abs. 1 ZGB), Ereignis Sa 7.3.2026.
  // Der Ereignistag zählt nicht (Art. 77 Abs. 1 Ziff. 1 OR; gleich Art. 90 Abs. 1 StPO): 8.–31.3. = 24 Tage,
  // + 6 Tage → Mo 6.4.2026 = Ostermontag (Ostern 5.4.2026). Kanton NE:
  //  - Standard-Regime (Art. 78 Abs. 1 OR, «staatlich anerkannter Feiertag»): der Ostermontag ist in NE nur
  //    Schliesstag der Verwaltung, die Gleichstellung ist hierfür nicht belegt → Ende 06.04.2026.
  //  - Art. 90 Abs. 2 StPO i.V.m. LI-CPP NE Art. 9a (Schliesstag = Feiertag) → Ende 07.04.2026 (einen Tag zu spät).
  const OR_ENDE = '06.04.2026';
  const STPO_ENDE = '07.04.2026';
  const OR_TITEL = 'Allgemeine Frist (Art. 77/78 OR)';
  const STPO_TITEL = 'Strafprozessuale Frist (Art. 90 StPO)';
  const OBEN_STPO = 'Der einfache Rechner oben rechnet weiter nach der StPO.';
  /** Router wie im Browser: `navigate` ändert window.location sofort, vor dem Neurendern (MemoryRouter tut das nicht). */
  function Browser({ children }: { children: ReactNode }) {
    const [ort, setOrt] = useState<{ pathname: string; search: string; hash: string }>({ pathname: '/rechner/tagerechner', search: '', hash: '' });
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
  async function seite(): Promise<Dom> {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 2, 7, 10, 0, 0));
    return zeigeElement('', <LocaleProvider><Browser><RechnerTagerechner /></Browser></LocaleProvider>);
  }
  const wert = (e: Element, value: string) => {
    const props = (e as unknown as Record<string, { onChange: (x: unknown) => void }>)[Object.keys(e).find((k) => k.startsWith('__reactProps'))!];
    return act(async () => { props.onChange({ target: { value } }); });
  };
  const oben = {
    regime: async (d: Dom, code: Ferien) => {
      const radio = d.querySelector(`input[name="einfache-frist-ferien"][value="${code}"]`) as HTMLInputElement;
      radio.checked = true;
      await act(async () => { radio.dispatchEvent(new d.defaultView.Event('click', { bubbles: true })); });
    },
    kanton: (d: Dom, k: string) => wert(d.querySelector('select option[value="NE"]')!.parentElement!, k),
    laenge: (d: Dom, n: number) => wert(d.querySelectorAll('input[type="number"]')[0], String(n)),
  };
  async function suche(d: Dom, label: string) {
    await wert(d.getElementById('preset-suche')!, label);
    const treffer = [...d.querySelectorAll('li button')].find((b) => b.textContent!.startsWith(label))!;
    await act(async () => { treffer.dispatchEvent(new d.defaultView.Event('click', { bubbles: true })); });
  }
  const unten = (d: Dom) => { const t = text(d); return t.slice(t.indexOf('Mit Vorauswahl')); };
  const ende = (d: Dom) => /Fristende \(dies ad quem\)\s*(\d\d\.\d\d\.\d{4}) · 24\.00 Uhr/.exec(unten(d))?.[1];
  const wege = [['Suche', suche], ['Chip', klick]] as const;

  it('oben StPO → KESB-Preset → oben Kanton NE: unten weiter 06.04.2026 nach OR (nicht 07.04.2026 nach StPO), Hinweis bleibt', async () => {
    for (const [weg, waehle] of wege) {
      const d = await seite();
      await oben.regime(d, 'stpo');
      expect(unten(d), weg).toContain(STPO_TITEL);
      await waehle(d, KESB);
      expect(unten(d), weg).toContain(WECHSEL);
      await oben.kanton(d, 'NE');
      expect(ende(d), weg).toBe(OR_ENDE);
      expect(unten(d), weg).toContain(OR_TITEL);
      expect(unten(d), weg).not.toContain(STPO_TITEL);
      expect(unten(d), weg).toContain(WECHSEL);
      expect(unten(d), weg).toContain(OBEN_STPO);
      // zweite Änderung oben (gleiches Regime): weiterhin OR
      await oben.kanton(d, 'ZH');
      await oben.kanton(d, 'NE');
      expect(ende(d), weg).toBe(OR_ENDE);
    }
  });
  it('vorher oben eingegebene Länge (20) überschreibt die 30 Tage des Presets bei der Kantonsänderung nicht', async () => {
    for (const [weg, waehle] of wege) {
      const d = await seite();
      await oben.laenge(d, 20);
      await oben.regime(d, 'stpo');
      await waehle(d, KESB);
      await oben.kanton(d, 'NE');
      expect(ende(d), weg).toBe(OR_ENDE);
    }
  });
  it('oben die Länge (31 Tage) geändert: das Preset behält 30 Tage und OR, beide Abweichungen stehen da', async () => {
    for (const [weg, waehle] of wege) {
      const d = await seite();
      await oben.kanton(d, 'NE');
      await oben.regime(d, 'stpo');
      await waehle(d, KESB);
      await oben.laenge(d, 31);
      expect(ende(d), weg).toBe(OR_ENDE);
      expect(unten(d), weg).toContain('oben «Strafverfahren (StPO)», hier Art. 77/78 OR; Dauer oben 31 Tage, hier 30 Tage');
      expect(unten(d), weg).toContain(WECHSEL);
    }
  });
  it('Regime-Wechsel oben im selben Reiter ändert das Preset nicht (weiter OR, mit Hinweis); über den Reiter ZPO fällt es weg', async () => {
    for (const zwischen of ['keine', 'vwvg', 'zpo'] as const) {
      for (const [weg, waehle] of wege) {
        const d = await seite();
        await oben.kanton(d, 'NE');
        await oben.regime(d, 'stpo');
        await waehle(d, KESB);
        await oben.regime(d, zwischen);
        await oben.regime(d, 'stpo');
        const neu = zwischen === 'zpo'; // Formular neu geöffnet: StPO und 10 Tage wie oben
        expect(unten(d), `${weg} ${zwischen}`).toContain(neu ? STPO_TITEL : OR_TITEL);
        expect(unten(d).includes(WECHSEL), `${weg} ${zwischen}`).toBe(!neu);
        expect(ende(d), `${weg} ${zwischen}`).toBe(neu ? '17.03.2026' : OR_ENDE);
        // Der im Hinweis genannte Weg: Fristart unten auf StPO, die 30 Tage des Presets bleiben.
        if (!neu) {
          await wert(d.querySelector('option[value="vertraglich"]')!.parentElement!, 'stpo');
          expect(ende(d), `${weg} ${zwischen}`).toBe(STPO_ENDE);
          expect(unten(d), `${weg} ${zwischen}`).not.toContain(WECHSEL);
        }
      }
    }
  });
  it('oben ZPO → KESB-Preset → oben Kanton: der Tab bleibt «Allgemein», nicht zurück zur ZPO', async () => {
    const d = await seite();
    await oben.regime(d, 'zpo');
    expect(unten(d)).not.toContain(OR_TITEL);
    await suche(d, KESB);
    await oben.kanton(d, 'NE');
    expect(unten(d)).toContain(OR_TITEL);
    expect(unten(d)).toContain('Art. 450b Abs. 1 ZGB: Start = Mitteilung des Entscheids');
  });
  it('Tab von Hand gewechselt und zurück: unten gilt wieder die StPO wie oben, auch nach einer Kantonsänderung', async () => {
    const d = await seite();
    await oben.regime(d, 'stpo');
    await klick(d, 'Zivilprozess (ZPO)');
    await klick(d, 'Allgemein (Vertrag/OR)');
    await oben.kanton(d, 'NE');
    expect(unten(d)).toContain(STPO_TITEL);
    expect(unten(d)).not.toContain(OR_TITEL);
  });
  it('zweites Familien-Preset (Suche nach Suche, Suche nach Chip, Chip nach Suche): der Hinweis bleibt', async () => {
    const ZWEITES = 'Vaterschaftsklage der Mutter – 1 Jahr';
    for (const [erst, zweit] of [[suche, suche], [klick, suche], [suche, klick]] as const) {
      const d = await seite();
      await oben.regime(d, 'stpo');
      await erst(d, KESB);
      await zweit(d, ZWEITES);
      expect(unten(d)).toContain('Art. 263 Abs. 1 Ziff. 1 ZGB: Start = Geburt');
      expect(unten(d)).toContain(WECHSEL);
    }
  });
  it('Mechanik-Preset über die Suche: Tagesfrist bleibt im StPO-Modus (kein Hinweis); «ohne Verschiebung» wechselt mit Hinweis', async () => {
    const d = await seite();
    await oben.regime(d, 'stpo');
    await suche(d, 'Tagesfrist (Kalendertage)');
    expect(unten(d)).toContain(STPO_TITEL);
    expect(unten(d)).not.toContain(WECHSEL);
    await suche(d, 'Kalendertage ohne Verschiebung');
    expect(unten(d)).toContain(OR_TITEL);
    expect(unten(d)).toContain(WECHSEL);
  });
  it('Chip ohne eigene Länge («Tagesfrist») schützt die Länge nicht: die Regime-Wahl oben füllt sie (10 Tage → 17.03.2026)', async () => {
    const d = await seite();
    await klick(d, 'Tagesfrist (Kalendertage)');
    await oben.regime(d, 'keine');
    expect(ende(d)).toBe('17.03.2026');
  });
  it('Hinweis gehört zum Preset: nach Tab-Wechsel von Hand (ZPO → Allgemein) steht er nicht mehr', async () => {
    const d = await seite();
    await oben.regime(d, 'stpo');
    await suche(d, KESB);
    expect(unten(d)).toContain(WECHSEL);
    await klick(d, 'Zivilprozess (ZPO)');
    await klick(d, 'Allgemein (Vertrag/OR)');
    expect(unten(d)).toContain(STPO_TITEL);
    expect(unten(d)).not.toContain(WECHSEL);
  });
  it('oben StPO, Tab ZPO offen: auch von dort kündigt das Familien-Preset an, dass es nicht nach der StPO rechnet', async () => {
    const d = await seite();
    await oben.regime(d, 'stpo');
    await klick(d, 'Zivilprozess (ZPO)');
    await suche(d, KESB);
    expect(unten(d)).toContain(OR_TITEL);
    expect(unten(d)).toContain(WECHSEL);
  });
});
