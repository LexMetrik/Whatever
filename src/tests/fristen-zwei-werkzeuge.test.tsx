// @vitest-environment node
// ─── RECHTSLOGIK · RV-156: Seiten mit Formular und Block «Ereignis-Fristen» ─────────────────────────────────────────
//
//  Nach jedem Bedienschritt in einem der beiden Werkzeuge: Adresse → frischer Aufbau daraus (anderer Tag, anderer
//  Standard-Kanton) → beide Werkzeuge zeigen dieselben Felder und dasselbe Ergebnis, mit oder ohne Fehlermeldung.
//  Ergänzt fristen-link-rundreise (dort «Link teilen» je Formular, hier die echte Adresse mit ihrer Wartezeit).
//  Nicht in der Adresse: Aktenzeichen, Zustell-Helfer, auf/zu und der Reiter «Kombiniert» der Kündigung (kein Link).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, type ReactElement } from 'react';
import { RechnerZpo } from '../pages/RechnerZpo';
import { RechnerSchkg } from '../pages/RechnerSchkg';
import { RechnerErbFristen } from '../pages/RechnerErbFristen';
import { RechnerKuendigung } from '../pages/RechnerKuendigung';
import { adresseMitTeil, adressTeil } from '../lib/permalink';
import { type Dom, beruehre, daneben, hake, klickEl, props, seite, setze, wert } from './fristenSeite.helfer';

const { standard, geteilt } = vi.hoisted(() => ({ standard: { kanton: 'ZH' }, geteilt: { link: '' } }));
vi.mock('../lib/einstellungen', async (orig) => ({ ...await orig<object>(), getStandardKanton: () => standard.kanton }));
vi.mock('../components/useKopieren', () => ({ useKopieren: () => ({ kopiert: false, kopieren: (x: { text: string }) => { geteilt.link = x.text; } }) }));
vi.mock('../components/ErgebnisAnzeige', () => ({ ErgebnisAnzeige: (p: object) => <pre>{JSON.stringify(p)}</pre> }));
vi.mock('../components/FristenKalender', () => ({ FristenKalender: (p: object) => <pre>{JSON.stringify(p)}</pre> }));
vi.mock('../components/BegruendungSlot', () => ({ BegruendungSlot: () => null }));
vi.mock('../components/KuendigungTimeline', () => ({ KuendigungTimeline: () => null }));
vi.mock('../components/SperrtageZaehler', () => ({ SperrtageZaehler: () => null }));
vi.mock('../components/PdfExport', () => ({ PdfExportButton: (p: { config: unknown }) => <pre>{JSON.stringify(p.config)}</pre> }));
vi.mock('../components/IcsExportButton', () => ({ IcsExportButton: (p: { query?: () => string }) => <code>{JSON.stringify({ ...p, query: p.query?.() })}</code> }));
beforeEach(() => { standard.kanton = 'ZH'; vi.stubGlobal('requestAnimationFrame', () => 0); });

const SEITEN: Record<string, { Seite: () => ReactElement; hash: string }> = {
  'zpo-fristen': { Seite: RechnerZpo, hash: '' },
  'schkg-fristen': { Seite: RechnerSchkg, hash: '' },
  'erb-fristen': { Seite: RechnerErbFristen, hash: '' },
  kuendigung: { Seite: RechnerKuendigung, hash: '#kuendigung' },
};
type Teil = 'formular' | 'block';
const block = (d: Dom) => d.querySelector('[aria-label="Ereignis-Fristen"]')!;
const helfer = (e: Element) => !!e.closest('details') || /Zustellfiktion-Helfer|Aktenzeichen/.test(e.closest('.space-y-1')?.textContent ?? '');
const felder = (d: Dom, teil: Teil, sel = 'input, select') => [...d.querySelectorAll(sel)].filter((e) => (e.closest('[aria-label="Ereignis-Fristen"]') !== null) === (teil === 'block') && !helfer(e));
const datum = (d: Dom, teil: Teil, i = 0) => felder(d, teil, '[placeholder="TT.MM.JJJJ"]')[i];
const kanton = (d: Dom, teil: Teil) => felder(d, teil, 'select').find((e) => e.querySelector('option[value="NE"]'))!;
const texte = (e: Element, ohne?: Element): string[] => (e === ohne ? [] : [...e.childNodes].flatMap((n) => (n.nodeType === 3 ? [n.textContent!] : texte(n as Element, ohne))));
/** Alles Sichtbare eines Werkzeugs: Feldwerte, gewählte Knöpfe, Text samt Ergebnis, PDF- und Kalenderinhalt. */
const stand = (d: Dom, teil: Teil): string[] => [
  ...felder(d, teil).map((e) => String(props(e).checked ?? wert(e))),
  ...felder(d, teil, 'button').filter((b) => [b.getAttribute('aria-pressed'), b.getAttribute('aria-selected')].includes('true')).map((b) => b.textContent!),
  ...(teil === 'block' ? texte(block(d)) : texte(d.getElementById('app')!, block(d))),
];
/** Wartezeit der Adresse abwarten; mehrere Läufe, weil beide Werkzeuge gleichzeitig schreiben können. */
const warte = async () => { for (let i = 0; i < 4; i++) await act(async () => { vi.advanceTimersByTime(400); }); };
const oeffneAlles = async (d: Dom) => {
  for (const b of felder(d, 'formular', 'button').filter((x) => /^(Optionale Funktionen|Erweiterte Eingaben)/.test(x.textContent!.trim()) && x.textContent!.includes('▼'))) await klickEl(d, b);
};
async function oeffne(name: string, search = '', hash = SEITEN[name].hash) {
  const { Seite } = SEITEN[name];
  const d = await seite(search, hash, <Seite />, true);
  await oeffneAlles(d);
  return d;
}
const tippe = async (e: Element, x: string) => { await setze(e, x); if (x === '') await act(async () => { props(e).onBlur?.(); }); };
const kombiniert = () => window.location.hash === '#kombiniert';

/** Die Regel: Die Adresse gibt beide Werkzeuge so wieder, wie sie dastehen, und bleibt dabei dieselbe. */
async function pruefe(d: Dom, name: string, spur: string) {
  await oeffneAlles(d);
  await warte();
  const { search, hash } = window.location;
  const soll = { formular: kombiniert() ? [] : stand(d, 'formular'), block: stand(d, 'block') };
  const { Seite } = SEITEN[name];
  const vorher = standard.kanton;
  standard.kanton = vorher === 'ZH' ? 'TI' : 'ZH';
  await daneben(search, hash, <Seite />, async (n) => {
    await oeffneAlles(n);
    for (const wann of ['sofort', 'nach der Wartezeit']) {
      expect({ formular: kombiniert() ? [] : stand(n, 'formular'), block: stand(n, 'block') }, `${name}: ${spur}\n${search}${hash} (${wann})`).toEqual(soll);
      await warte();
    }
    expect(window.location.search, spur).toBe(search);
  });
  standard.kanton = vorher;
}

describe('RV-156 · Schrittfolge der siebten Gegenprüfung', () => {
  for (const name of ['zpo-fristen', 'schkg-fristen', 'erb-fristen']) {
    it(`${name}: Formular GE, Block SO, neu laden: Jedes behält Datum und Kanton`, async () => {
      let d = await oeffne(name);
      await setze(kanton(d, 'formular'), 'GE');
      await setze(datum(d, 'formular'), '07.03.2026');
      await setze(kanton(d, 'block'), 'SO');
      await setze(datum(d, 'block'), '10.04.2026');
      if (name === 'zpo-fristen') await setze(felder(d, 'block', '[aria-label="Streitwert in Franken"]')[0], '20000');
      await pruefe(d, name, 'beide ausgefüllt');
      d = await oeffne(name, window.location.search);
      const zeigt = () => (['formular', 'block'] as const).map((t) => [wert(datum(d, t)), wert(kanton(d, t))]);
      expect(zeigt()).toEqual([['07.03.2026', 'GE'], ['10.04.2026', 'SO']]);
      await setze(datum(d, 'formular'), '17.03.2026');
      expect(zeigt()).toEqual([['17.03.2026', 'GE'], ['10.04.2026', 'SO']]);
      // ZPO, 30 Tage: 1.5. ist in SO Feiertag, in GE nicht.
      if (name === 'zpo-fristen') expect(stand(d, 'formular').join(' ')).toContain('01.05.2026');
      await pruefe(d, name, 'nach Neuladen, Datum neu');
    });
  }
  it('Kündigung: Das von Hand gesetzte Ende im Block 336b bleibt, das Formular füllt es erst beim nächsten Ändern', async () => {
    let d = await oeffne('kuendigung');
    await setze(datum(d, 'formular', 1), '10.03.2026');
    expect(wert(datum(d, 'block'))).toBe('31.05.2026'); // Vorgabe aus dem Formular
    await setze(datum(d, 'block'), '30.06.2026');
    await pruefe(d, 'kuendigung', 'Block von Hand');
    d = await oeffne('kuendigung', window.location.search);
    await warte();
    expect([wert(datum(d, 'formular', 1)), wert(datum(d, 'block'))]).toEqual(['10.03.2026', '30.06.2026']);
    await setze(datum(d, 'formular', 1), '10.04.2026');
    expect(wert(datum(d, 'block'))).toBe('30.06.2026');
    await setze(datum(d, 'formular', 1), '10.05.2026');
    expect(wert(datum(d, 'block'))).toBe('31.07.2026');
  });
});

describe('Geteilte und alte Links', () => {
  const FORMULAR: Record<string, string> = {
    'zpo-fristen': '?e=2026-03-07&u=tage&l=30&v=ordentlich&k=GE&n=gesetzlich&z=empfangsbestaetigung&m=bundesgericht&ea=0&el=10&eu=tage',
    'schkg-fristen': '?e=2026-03-07&u=tage&l=10&m=schkg_betreibungsferien&n=frist&k=GE&a=Zustellung+Zahlungsbefehl&ph=einleitung&ha=0&ra=0',
    'erb-fristen': '?p=oeff_inventar_begehren&t=2026-03-07&w=1&k=GE',
  };
  const BLOCK: Record<string, string> = {
    'zpo-fristen': '?ev=klagebewilligung&k=SO&zu=2026-04-10&mp=1', 'schkg-fristen': '?ev=zahlungsbefehl&k=SO&zu=2026-04-10', 'erb-fristen': '?ev=erbgang&k=SO&zu=2026-04-10&es=eingesetzt',
  };
  for (const name of Object.keys(FORMULAR)) {
    it(`${name}: Der Link gehört seinem Werkzeug, das andere beginnt mit seinen Vorgaben`, async () => {
      const leer = await oeffne(name);
      const vorgabe = { formular: stand(leer, 'formular'), block: stand(leer, 'block') };
      const ausFormular = await oeffne(name, FORMULAR[name]);
      expect([wert(datum(ausFormular, 'formular')), wert(kanton(ausFormular, 'formular'))]).toEqual(['07.03.2026', 'GE']);
      expect(stand(ausFormular, 'block')).toEqual(vorgabe.block);
      await pruefe(ausFormular, name, 'Link des Formulars');
      const ausBlock = await oeffne(name, BLOCK[name]);
      expect([wert(datum(ausBlock, 'block')), wert(kanton(ausBlock, 'block'))]).toEqual(['10.04.2026', 'SO']);
      expect(stand(ausBlock, 'formular')).toEqual(vorgabe.formular);
      await pruefe(ausBlock, name, 'Link des Blocks');
    });
  }
  it('«Link teilen» kopiert nur das eigene Werkzeug und lässt das andere in der Adresse stehen', async () => {
    const d = await oeffne('schkg-fristen', FORMULAR['schkg-fristen']);
    await setze(kanton(d, 'block'), 'SO');
    await setze(datum(d, 'block'), '10.04.2026');
    await warte();
    const { search } = window.location;
    const teile = (t: Teil) => klickEl(d, felder(d, t, 'button').find((b) => b.textContent === 'Link teilen')!);
    await teile('block');
    expect([new URL(geteilt.link).search, window.location.search]).toEqual([BLOCK['schkg-fristen'], search]);
    await teile('formular');
    expect(geteilt.link).not.toContain('ef.');
    expect([new URL(geteilt.link).search, window.location.search]).toEqual([adressTeil(search, 'formular'), search]);
  });
  it('Adresse ohne Block bleibt genau der Link des Formulars; der alte Block-Link wird beim Schreiben getrennt', () => {
    expect(adresseMitTeil('?x=1', 'formular', '?a=1&b=%5B2%5D')).toBe('?a=1&b=%5B2%5D');
    expect(adresseMitTeil('?ev=erbgang&k=SO', 'formular', '?k=GE')).toBe('?k=GE&ef.ev=erbgang&ef.k=SO');
    expect(adresseMitTeil('?ev=erbgang&k=SO', 'block', '?ev=erbgang&k=BE')).toBe('?ef.ev=erbgang&ef.k=BE');
    expect(adresseMitTeil('?k=GE&ef.k=SO', 'formular', '')).toBe('?ef.k=SO');
  });
});

// ── Zufallsfolgen über beide Werkzeuge ───────────────────────────────────────────────────────────
const SEED = Number(process.env.FRISTEN_SEED ?? 20261225);
const FOLGEN = Number(process.env.FRISTEN_ZWEI_FOLGEN ?? 40);
const SCHRITTE = 8;
function zufall(seed: number) { // mulberry32
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const TAGE = ['07.03.2026', '17.03.2026', '23.12.2025', '10.07.2026', '20.07.2026', '01.02.2024', ''];

describe('Zufallsfolgen über beide Werkzeuge', () => {
  for (const name of Object.keys(SEITEN)) {
    it(`${name}: ${FOLGEN} Folgen zu ${SCHRITTE} Schritten (Seed ${SEED})`, { timeout: 900_000 }, async () => {
      const r = zufall(SEED);
      const aus = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
      const zahl = { formular: 0, block: 0, fehler: 0, neu: 0 };
      for (let f = 0; f < FOLGEN; f++) {
        standard.kanton = aus(['ZH', 'NE']);
        let d = await oeffne(name, '', name === 'kuendigung' ? aus(['#kuendigung', '#kuendigung', '#lohnfortzahlung']) : '');
        const spur: string[] = [];
        for (let s = 0; s < SCHRITTE; s++) {
          await oeffneAlles(d);
          const teil: Teil = r() < 0.35 ? 'block' : 'formular';
          const knoepfe = felder(d, teil, 'button').filter((b) => b.getAttribute('role') === 'tab' || b.hasAttribute('aria-pressed') || /hinzufügen|Entfernen/.test(b.textContent!));
          const alle = [...felder(d, teil), ...knoepfe];
          const i = Math.floor(r() * alle.length);
          const e = alle[i];
          const typ = e.getAttribute('type');
          if (e.tagName === 'BUTTON') { spur.push(`${teil} Knopf ${e.textContent}`); await klickEl(d, e); } else if (e.tagName === 'SELECT') {
            const x = aus([...e.querySelectorAll('option')].map((o) => o.getAttribute('value') ?? ''));
            spur.push(`${teil} Auswahl ${i} ${x}`); await setze(e, x);
          } else if (typ === 'checkbox' || typ === 'radio') {
            if ((props(e) as { disabled?: boolean }).disabled) continue;
            spur.push(`${teil} Haken ${i}`); await hake(e, !props(e).checked);
          } else if (e.getAttribute('placeholder') === 'TT.MM.JJJJ') {
            const x = aus(TAGE); spur.push(`${teil} Datum ${i} ${x}`); await tippe(e, x);
          } else { const x = aus(['', '0', '1', '3', '30', '1.5', ...(typ === 'number' ? ['90'] : ['20000'])]); spur.push(`${teil} Zahl ${i} ${x}`); await setze(e, x); }
          if (teil === 'formular') await beruehre(felder(d, teil)[0]);
          zahl[teil]++;
          await pruefe(d, name, spur.join(' | '));
          if (!stand(d, 'formular').includes('Link teilen')) zahl.fehler++;
          if (r() < 0.25) { spur.push('NEU GELADEN'); d = await oeffne(name, window.location.search, window.location.hash); zahl.neu++; }
        }
      }
      for (const [k, n] of Object.entries(zahl)) expect(n, k).toBeGreaterThan(FOLGEN / 5);
    });
  }
});
