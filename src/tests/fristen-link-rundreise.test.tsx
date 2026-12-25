// @vitest-environment node
// ─── RECHTSLOGIK · Fristenrechner: «Was gerechnet wird, steht da; was im Link steht, ist genau das Sichtbare» ─────
//
//  Nach jedem Bedienschritt: Link des Formulars → frischer Aufbau daraus (an einem anderen Tag, im Tagerechner oder im
//  Einzelrechner) → dieselben Felder, dieselbe Vorlage, dasselbe Ergebnis samt Rechenweg, PDF- und Kalenderinhalt.
//  Kein Datum im Link, das nicht in einem Feld steht. Ohne Link gibt es auch kein Ergebnis.
//  Nicht im Link und darum nicht verglichen: Aktenzeichen, die Zustell-Helfer (rechnen kein Fristende), der einfache
//  Rechner oben, auf- oder zugeklappt.
import { describe, expect, it, vi } from 'vitest';
import { act, type ReactNode } from 'react';
import { RechnerTagerechner } from '../pages/RechnerTagerechner';
import { ZpoFristenForm } from '../components/forms/ZpoFristenForm';
import { SchkgFristenForm } from '../components/forms/SchkgFristenForm';
import { BekannteFehlerRahmen } from '../components/BekannterFehler';
import { AllgemeineFristForm } from '../components/forms/AllgemeineFristForm';
import { PRESETS_SCHKG } from '../lib/schkgPresets';
import { PRESET_INDEX } from '../lib/presetIndex';
import { permalinkLesen } from '../lib/permalink';
import { SCHKG_LINK_SPEC } from '../lib/rechnerPermalinks';
import { ErbFristenForm } from '../components/forms/ErbFristenForm';
import { layoutPermalink } from '../components/layout/usePaneLayout';
import {
  type Dom, REITER, beruehre, daneben, daten, deutsch, eingabeUndAusgabe, enden, feld, hake, haken, HEMMUNG_LABEL, hemmungsFeld, klick, klickEl, oben, props, reiter, seite, setze, suche,
  uebernimm, wert,
} from './fristenSeite.helfer';

// «Link teilen» zeigt hier seinen Link, statt ihn in Adresse und Zwischenablage zu schreiben (das prüft e2e).
vi.mock('../components/LinkTeilenButton', () => ({ LinkTeilenButton: (p: { query: () => string }) => <button type="button" data-link={p.query()}>Link teilen</button> }));
// Ebenso die Adresse, die ein Formular ohne Ergebnis schreibt: hier nur festgehalten.
let ohneErgebnis: string | null = null;
vi.mock('../hooks/useAdresse', () => ({ useAdresse: (q: string | null) => { ohneErgebnis = q; } }));
vi.mock('../components/forms/FristKalenderKompakt', () => ({ FristKalenderKompakt: () => null })); // nur oben, nur Anzeige
// PDF, Kalendereintrag, Rechenweg, Kalenderansicht und Begründung als Rohtext ihrer Angaben: Der Vergleich umfasst sie ganz,
// und ihr aufwendiges Zeichnen entfällt.
vi.mock('../components/ErgebnisAnzeige', () => ({ ErgebnisAnzeige: (p: object) => <pre>{JSON.stringify(p)}</pre> }));
vi.mock('../components/FristenKalender', () => ({ FristenKalender: (p: object) => <pre>{JSON.stringify(p)}</pre> }));
vi.mock('../components/BegruendungSlot', () => ({ BegruendungSlot: (p: object) => <pre>{JSON.stringify(p)}</pre> }));
vi.mock('../components/PdfExport', () => ({ PdfExportButton: (p: { config: unknown }) => <pre>{JSON.stringify(p.config)}</pre> }));
vi.mock('../components/IcsExportButton', () => ({ IcsExportButton: (p: { query?: () => string }) => <code>{JSON.stringify({ ...p, query: p.query?.() })}</code> }));

const formular = (d: Dom) => [...d.querySelectorAll('.lc-rechner-spalten')].at(-1)!;
const optional = (d: Dom) => [...formular(d).querySelectorAll('button')].find((b) => b.textContent!.trim().startsWith('Optionale Funktionen'));
const offen = (d: Dom) => !!optional(d)?.textContent!.includes('▲');
const helfer = (e: Element) => !!e.closest('details') || /Zustellfiktion-Helfer|Aktenzeichen/.test(e.closest('.space-y-1')?.textContent ?? '');
const bedienbar = (d: Dom) => [...formular(d).querySelectorAll('input, select')].filter((e) => !helfer(e));
const texte = (e: Element): string[] => [...e.childNodes].flatMap((n) => (n.nodeType === 3 ? [n.textContent!] : texte(n as Element)));
/** Alles, was im Formular zu sehen ist: Felder, gedrückte Knöpfe, Text (samt PDF- und Kalenderinhalt). */
const stand = (d: Dom) => [
  ...bedienbar(d).map((e) => props(e).checked ?? wert(e)),
  ...[...formular(d).querySelectorAll('button')].filter((b) => b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-selected') === 'true').map((b) => b.textContent),
  ...texte(formular(d)),
].map(String);
/** Der Link, den das Formular jetzt teilt; `null`, wenn es keinen anbietet. */
const link = (d: Dom) => formular(d).querySelector('[data-link]')?.getAttribute('data-link') ?? null;

/** Keine Eingabe rechnet unsichtbar mit: Fehlt eine Angabe im Link und sieht das frisch geöffnete Formular (Blöcke zu,
 *  wie der Empfänger es sieht) trotzdem gleich aus, dann ist auch das Ergebnis gleich. */
let staende = 0;
async function nichtsVerborgen(search: string, hash: string, inhalt: ReactNode, spur: string, alle: boolean) {
  const paare = search.slice(1).split('&');
  if (paare.length < 2) return;
  const lies = (s: string) => daneben(s, hash, inhalt, async (n) => eingabeUndAusgabe(formular(n), bedienbar(n)));
  // Der angehakte Gerichtshinweis steht je nach Klickfolge als `gh=1` im Kalender-Rücklink oder fehlt; beides heisst dasselbe.
  const ohneHinweis = (x: string | null) => x!.replace(/&gh=1/g, '');
  const mit = await lies(search);
  for (const weg of alle ? paare : [paare[(staende / 6) % paare.length]]) {
    const ohne = await lies(`?${paare.filter((x) => x !== weg).join('&')}`);
    if (mit.eingabe === ohne.eingabe) expect(mit.ausgabe.map(ohneHinweis), `${spur}: ${weg} wirkt unsichtbar\n${search}${hash}`).toEqual(ohne.ausgabe.map(ohneHinweis));
  }
}

/** Prüft die Regel am jetzigen Stand; `false`, wenn er keinen Link hat. */
async function rundreise(d: Dom, spur: string, einzeln: boolean): Promise<boolean> {
  const search = link(d);
  if (search === null) {
    expect(enden(d), spur).toEqual([]);
    expect(formular(d).querySelector('pre, code'), spur).toBeNull();
    expect(ohneErgebnis, spur).toMatch(/^\?./);
    // Das Neuladen zeigt dieselben Felder und dieselbe Fehlermeldung, ebenfalls ohne Ergebnis.
    const felder = (x: Dom) => bedienbar(x).map((e) => props(e).checked ?? wert(e));
    const meldung = (x: Dom) => [...formular(x).querySelectorAll('[data-fehlerbox], [role="alert"]')].map((e) => e.textContent);
    await beruehre(formular(d));
    const [soll, auf] = [[[], felder(d), meldung(d)], offen(d)];
    await daneben(ohneErgebnis!, reiter(d) === 'allgemein' ? '' : `#${reiter(d)}`, <RechnerTagerechner />, async (n) => {
      if (auf !== offen(n)) await klickEl(n, optional(n)!);
      expect([enden(n), felder(n), meldung(n)], `${spur}\n${ohneErgebnis}`).toEqual(soll);
    });
    return false;
  }
  const [soll, r, auf] = [stand(d), reiter(d), offen(d)];
  const hash = r === 'allgemein' ? '' : `#${r}`;
  for (const [, x] of search.matchAll(/=(\d{4}-\d\d-\d\d)/g)) expect(bedienbar(d).map(wert), `${spur}: ${x} im Link`).toContain(deutsch(x));
  // Einzelrechner: das Formular ohne «oben». Die Rahmen nennen dieselben bekannten Fehler wie im Tagerechner.
  const rahmen = (werkzeug: 'zpo-fristen' | 'schkg-fristen', form: ReactNode) => <BekannteFehlerRahmen werkzeug={werkzeug}>{form}</BekannteFehlerRahmen>;
  const inhalt = !einzeln ? <RechnerTagerechner /> : (
    <BekannteFehlerRahmen werkzeug="tagerechner">
      {r === 'zpo' ? rahmen('zpo-fristen', <ZpoFristenForm />) : r === 'schkg' ? rahmen('schkg-fristen', <SchkgFristenForm />) : <AllgemeineFristForm />}
    </BekannteFehlerRahmen>);
  await daneben(search, hash, inhalt, async (n) => {
    if (auf !== offen(n)) await klickEl(n, optional(n)!);
    expect(stand(n), `${spur}\n${search}${hash}`).toEqual(soll);
    if (!einzeln) expect(reiter(n), spur).toBe(r);
  });
  // War der Block offen, sieht der Empfänger dessen Angaben nicht: dort zuweilen jede prüfen, sonst der Reihe nach eine.
  if (++staende % 6 === 0) await nichtsVerborgen(search, hash, inhalt, spur, auf && staende % 30 === 0);
  return true;
}
const vorlage = (d: Dom, key: string) => suche(d, PRESET_INDEX.find((x) => x.key === key)!.label);
const hemmung = async (d: Dom, ...tage: string[]) => {
  await hake(hemmungsFeld(d)!, true);
  for (const [i, x] of tage.entries()) await setze(daten(d)[i + 1], x);
};
const regel = (d: Dom) => HEMMUNG_LABEL.findIndex((l) => haken(d, l));

describe('Feste Fälle der sechsten Gegenprüfung (Ereignis 7.3.2026)', () => {
  it('F1 · zugeklappter zweiter Zeitraum einer abgewählten Vorlage: 20.04.2026 vor und nach dem Neuladen', async () => {
    // Art. 188 Abs. 2 SchKG: 7.4. + 11 + 30 Tage = 18.5.; Art. 88/166 kennt nur den ersten Zeitraum: Sa 18.4. → Mo 20.4.
    for (const ab of [(d: Dom) => setze(feld.vorlage(d), ''), (d: Dom) => klick(d, 'Nachlass')]) {
      const d = await seite();
      await vorlage(d, 'schkg:konkursbegehren_wechsel');
      await hemmung(d, '10.03.2026', '20.03.2026', '01.04.2026', '30.04.2026');
      expect(enden(d)).toEqual(['18.05.2026']);
      await rundreise(d, 'mit Vorlage', false);
      await hake(hemmungsFeld(d)!, false);
      await rundreise(d, 'Haken aus', false);
      await ab(d);
      await rundreise(d, 'abgewählt', false);
      await hake(hemmungsFeld(d)!, true);
      expect([enden(d), regel(d)]).toEqual([['20.04.2026'], 0]);
      for (const einzeln of [false, true]) expect(await rundreise(d, 'Haken wieder an', einzeln)).toBe(true);
      expect(permalinkLesen(SCHKG_LINK_SPEC, link(d)!)).not.toHaveProperty('hemmung2Von');
    }
  });
  it('F2 · die Hemmungs-Regel steht im Link (Art. 188 und 154 SchKG), mit und ohne Haken', async () => {
    const d = await seite();
    await vorlage(d, 'schkg:konkursbegehren_wechsel');
    await setze(feld.natur(d), 'klagefrist');
    expect(await rundreise(d, 'Art. 188 ohne Haken', true)).toBe(true);
    await hemmung(d, '10.03.2026', '20.03.2026');
    expect([enden(d), regel(d)]).toEqual([['20.04.2026'], 2]);
    expect(await rundreise(d, 'Art. 188', true)).toBe(true);
    await vorlage(d, 'schkg:pfandverwertung_faust');
    await hemmung(d, '10.04.2026', '20.04.2026');
    await setze(feld.modus(d), 'kein');
    expect(await rundreise(d, 'Art. 154, beide Fristen', false)).toBe(true);
    await setze(feld.vorlage(d), '');
    expect([enden(d), regel(d)]).toEqual([['18.03.2027'], 1]); // 7.3.2027 + 11
    for (const einzeln of [false, true]) expect(await rundreise(d, 'Art. 154 ohne Vorlage', einzeln)).toBe(true);
  });
  it('BGG steht im Link: als Vorlage, mit anderer Länge und nach Abwahl', async () => {
    const d = await seite();
    await vorlage(d, 'zpo:schied_bger');
    await setze(feld.kanton(d), 'SO');
    await setze(feld.start(d), '17.03.2026');
    expect(enden(d)).toEqual(['01.05.2026']);
    expect(await rundreise(d, 'Vorlage', true)).toBe(true);
    await setze(feld.laenge(d), '31');
    expect(await rundreise(d, '31 Tage', true)).toBe(true);
    await setze(feld.laenge(d), '30');
    await setze(feld.vorlage(d), '');
    expect(await rundreise(d, 'abgewählt', false)).toBe(true);
    expect(enden(d)).toEqual(['01.05.2026']);
  });
  it('Auch was kein Fristende rechnet, hat einen Link: Info-Vorlage, materielle Frist, «Rückwärts», «Tage zwischen»', async () => {
    const d = await seite();
    for (const tun of [
      () => vorlage(d, 'schkg:anerkennungsklage'),
      async () => { await klick(d, REITER.zpo); await klick(d, 'Materielle Frist'); },
      async () => { await klick(d, REITER.allgemein); await klick(d, 'Rückwärts (spätester Tag)'); await setze(feld.kanton(d), 'SO'); },
      () => klick(d, 'Tage zwischen zwei Daten'),
    ]) {
      await tun();
      for (const einzeln of [false, true]) expect(await rundreise(d, String(link(d)), einzeln)).toBe(true);
    }
  });
  it('Mindermeinung aus dem Link: Der zugeklappte Block nennt sie in seinem Kopf', async () => {
    const d = await seite('?e=2026-03-07&u=monate&l=1&v=ordentlich&k=ZH&n=gesetzlich&m=mindermeinung', '#zpo');
    expect([offen(d), optional(d)!.textContent!.includes('gewählt: Mindermeinung')]).toEqual([false, true]);
  });
  it('Verborgenes rechnet nicht: Erstreckung bei gesetzlicher Frist, Gerichtshinweis im ordentlichen Verfahren', async () => {
    const d = await seite('?e=2026-03-07&u=tage&l=10&v=summarisch&k=ZH&n=gerichtlich&ea=1&el=5&eu=tage&gh=0', '#zpo');
    expect(formular(d).textContent).toContain('gewählt: Erstreckung 5 Tage'); // auch zugeklappt
    expect(await rundreise(d, 'beides sichtbar', true)).toBe(true);
    await setze(feld.natur(d), 'gesetzlich');
    await setze(feld.verfahren(d), 'ordentlich');
    expect(await rundreise(d, 'beides verborgen', true)).toBe(true);
    expect(link(d)).not.toMatch(/[?&](ea|el|eu|gh)=/);
  });
});

describe('Link-Inhalt (Testlücken der siebten Gegenprüfung)', () => {
  /** Adresse, die «Layout-Link kopieren» mit einem Fenster daneben ergibt. */
  const mitFenster = (pfad: string, search: string) => {
    window.location.href = `https://lexmetrik.test${pfad}${search}`;
    return new URL(layoutPermalink(['/gesetze/bund/OR'])).search;
  };
  it('«Layout-Link kopieren» behält die Vorlage: ZPO, SchKG und Tatbestand der Erbfristen', async () => {
    const d = await seite();
    for (const [key, form, soll] of [
      ['zpo:berufung', <ZpoFristenForm />, ['21.04.2026']], ['schkg:pfandverwertung_faust', <SchkgFristenForm />, ['08.04.2026', '08.03.2027']],
    ] as const) {
      await vorlage(d, key);
      const search = mitFenster('/rechner/fristen', link(d)!);
      expect(search).toContain('p=%2Fgesetze');
      await daneben(search, '', form, async (n) => {
        const text = formular(n).textContent!;
        expect([wert([...n.querySelectorAll('select')].find((e) => e.textContent!.startsWith('– Vorlage wählen'))!), soll.every((x) => text.includes(x))], key)
          .toEqual([key.split(':')[1], true]);
      });
    }
    const tatbestand = (n: Dom) => wert(n.querySelector('select')!);
    // Inventar (Art. 580 Abs. 2 ZGB): 1 Monat, 10.4.2026 statt 10.6.2026 (Ausschlagung). Der Link vor dem 25.12.2026 trägt `p`.
    await daneben('?p=oeff_inventar_begehren&t=2026-03-10&w=1&k=ZH', '', <ErbFristenForm />, async (n) => {
      expect([tatbestand(n), formular(n).textContent!.includes('10.04.2026')]).toEqual(['oeff_inventar_begehren', true]);
      const search = mitFenster('/rechner/erb-fristen', link(n)!);
      await daneben(search, '', <ErbFristenForm />, async (m) => {
        expect([tatbestand(m), formular(m).textContent!.includes('10.04.2026')]).toEqual(['oeff_inventar_begehren', true]);
      });
    });
  });
  it('alter Link mit Override ohne Vorlage: Es gilt das sichtbare Regime, wie auf main', async () => {
    // Do 26.3.2026 + 10 Tage = So 5.4. in den Betreibungsferien (29.3.–12.4.): bis zum dritten Werktag danach, Mi 15.4. (Art. 63 SchKG).
    const d = await seite('?e=2026-03-26&u=tage&l=10&m=schkg_betreibungsferien&n=frist&k=ZH&o=zpo_stillstand', '#schkg');
    expect([wert(feld.vorlage(d)), wert(feld.modus(d)), enden(d)]).toEqual(['', 'schkg_betreibungsferien', ['15.04.2026']]);
  });
  it('Doppelfrist und Info-Vorlage: Der Link nennt keine Dauer und Natur, die nicht dastehen', async () => {
    const d = await seite();
    for (const key of ['schkg:pfandverwertung_faust', 'schkg:anerkennungsklage']) {
      await vorlage(d, key);
      expect(link(d), key).toContain('vl=');
      expect(link(d), key).not.toMatch(/[?&](u|l|n)=/);
    }
  });
});

// ── Zufallsfolgen über alle Bedienelemente ────────────────────────────────────────────────────────
const SEED = Number(process.env.FRISTEN_SEED ?? 20261225);
const FOLGEN = Number(process.env.FRISTEN_RUNDREISEN ?? 2000);
const SCHRITTE = 6;
function zufall(seed: number) { // mulberry32
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const DATEN = ['2026-03-07', '2026-03-17', '2025-12-23', '2026-02-01', '2026-07-10', '2026-07-20'];
const HEMMUNG_VORLAGEN = new Set(PRESETS_SCHKG.filter((p) => p.hemmungMoeglich).map((p) => `schkg:${p.key}`));
const ZEITRAUM = ['10.03.2026', '20.03.2026', '01.04.2026', '30.04.2026'];

describe('Zufallsfolgen', () => {
  it(`${FOLGEN} Folgen zu ${SCHRITTE} Schritten (Seed ${SEED}): nach jedem Schritt Link → Neuaufbau → derselbe Stand`, { timeout: 900_000 }, async () => {
    const r = zufall(SEED);
    const aus = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
    const zahl = { link: 0, ohne: 0, vorlage: 0, abgewaehlt: 0, phase: 0, haken: 0, zeitraum: 0, datum: 0, zahl: 0, auswahl: 0, reiter: 0, knopf: 0, oben: 0 };
    let d = await seite();
    for (let f = 0; f < FOLGEN; f++) {
      // Neue Folge auf derselben Seite: Reiter neu öffnen (leert das Formular), dann Vorlage oder nicht.
      const start = aus(['allgemein', 'zpo', 'schkg', 'schkg'] as const);
      if (f % 50 === 0) d = await seite();
      if (reiter(d) === start) await uebernimm(d);
      if (reiter(d) !== start) await klick(d, REITER[start]);
      const spur: string[] = [start];
      for (let s = 0; s < SCHRITTE; s++) {
        const felder = (sel: string) => bedienbar(d).filter((e) => e.matches(sel));
        const knoepfe = [...formular(d).querySelectorAll('button')].filter((b) => !helfer(b));
        const phasen = knoepfe.filter((b) => b.getAttribute('role') === 'tab' || (b.hasAttribute('aria-pressed') && !b.className.includes('lc-chip')) || b.textContent!.includes('Optionale Funktionen'));
        const vorlagenFeld = [...formular(d).querySelectorAll('select')].find((e) => e.textContent!.startsWith('– Vorlage wählen'));
        const w = r();
        if (w < 0.2) {
          const mitHemmung = reiter(d) === 'schkg' && r() < 0.4; // die Fälle mit den meisten verborgenen Feldern öfter
          const e = aus(PRESET_INDEX.filter((x) => (mitHemmung ? HEMMUNG_VORLAGEN.has(x.key) : x.regime === reiter(d))));
          await suche(d, e.label);
          spur.push(`Vorlage ${e.key}`); zahl.vorlage++;
        } else if (w < 0.27 && vorlagenFeld) {
          await setze(vorlagenFeld, ''); spur.push('abgewählt'); zahl.abgewaehlt++;
        } else if (w < 0.34 && phasen.length) {
          const b = aus(phasen); spur.push(`Knopf ${b.textContent}`);
          await klickEl(d, b); zahl.phase++;
        } else if (w < 0.54 && felder('[type=checkbox]').length) {
          const i = Math.floor(r() * felder('[type=checkbox]').length);
          const c = felder('[type=checkbox]')[i];
          if (props(c).checked === undefined || (props(c) as { disabled?: boolean }).disabled) continue;
          const an = !props(c).checked;
          spur.push(`Haken ${i} ${an}`);
          await hake(c, an); zahl.haken++;
          const leer = felder('[placeholder="TT.MM.JJJJ"]').slice(1).filter((e) => !wert(e));
          if (an && leer.length && r() < 0.8) {
            const n = leer.length === 4 && r() < 0.3 ? 2 : leer.length;
            for (let k = 0; k < n; k++) await setze(felder('[placeholder="TT.MM.JJJJ"]').slice(1).filter((e) => !wert(e))[0], ZEITRAUM[k % 4]);
            spur.push(`${n} Daten`); zahl.zeitraum++;
          }
        } else if (w < 0.62 && felder('[placeholder="TT.MM.JJJJ"]').length) {
          const i = Math.floor(r() * felder('[placeholder="TT.MM.JJJJ"]').length);
          const x = r() < 0.04 ? '' : r() < 0.06 ? '31.02.2026' : r() < 0.6 ? deutsch(aus(DATEN)) : aus(ZEITRAUM);
          spur.push(`Datum ${i} ${x}`);
          const e = felder('[placeholder="TT.MM.JJJJ"]')[i];
          await setze(e, x); if (x === '') await act(async () => { props(e).onBlur?.(); });
          zahl.datum++;
        } else if (w < 0.7 && felder('[type=number]').length) {
          const [e, x] = [aus(felder('[type=number]')), aus(['', '1', '2', '10', '15', '30', '1.5'])];
          spur.push(`Zahl ${x}`);
          await setze(e, x); zahl.zahl++;
        } else if (w < 0.9) {
          const alle = felder('select').filter((e) => e !== vorlagenFeld);
          if (!alle.length) continue;
          const i = Math.floor(r() * alle.length);
          const x = aus([...alle[i].querySelectorAll('option')].map((o) => o.getAttribute('value') ?? ''));
          spur.push(`Auswahl ${i} ${x}`);
          await setze(alle[i], x); zahl.auswahl++;
        } else if (w < 0.93) {
          const ziel = aus(['allgemein', 'zpo', 'schkg'] as const);
          spur.push(`Reiter ${ziel}`);
          await klick(d, REITER[ziel]); zahl.reiter++;
        } else if (w < 0.96) { spur.push('von oben'); await uebernimm(d); zahl.knopf++; } else {
          await oben.kanton(d, aus(['ZH', 'NE', 'SO', 'GL'] as const));
          await oben.start(d, aus(DATEN));
          await oben.regime(d, aus(['keine', 'stpo', 'zpo', 'schkg', 'vwvg', 'bgg'] as const));
          spur.push('oben'); zahl.oben++;
        }
        // Tagerechner und Einzelrechner im Wechsel; «Allgemein» hat keinen Einzelrechner, das Formular allein genügt.
        if (await rundreise(d, spur.join(' | '), r() < 0.9)) zahl.link++; else zahl.ohne++;
      }
    }
    if (FOLGEN >= 2000) for (const [k, n] of Object.entries(zahl)) expect(n, k).toBeGreaterThan(200);
    if (process.env.FRISTEN_ZAHLEN) process.stderr.write(`ZAHLEN ${JSON.stringify(zahl)}\n`);
  });
});
