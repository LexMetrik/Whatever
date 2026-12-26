// @vitest-environment node
// ─── RECHTSLOGIK · RV-156: Seiten mit Formular und Block «Ereignis-Fristen» ─────────────────────────────────────────
//
//  Nach jedem Bedienschritt in einem der beiden Werkzeuge: Adresse → frischer Aufbau daraus (anderer Tag, anderer
//  Standard-Kanton) → beide Werkzeuge zeigen dieselben Felder und dasselbe Ergebnis, mit oder ohne Fehlermeldung.
//  Ergänzt fristen-link-rundreise (dort «Link teilen» je Formular, hier die echte Adresse mit ihrer Wartezeit).
//  Dazu: Keine Eingabe rechnet unsichtbar mit (`nichtsVerborgen`), auch nicht aus einem zugeklappten Block.
//  Nicht in der Adresse: Aktenzeichen, Zustell-Helfer, auf/zu.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, type ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { RechnerZpo } from '../pages/RechnerZpo';
import { RechnerSchkg } from '../pages/RechnerSchkg';
import { RechnerErbFristen } from '../pages/RechnerErbFristen';
import { RechnerKuendigung } from '../pages/RechnerKuendigung';
import { adresseMitTeil, adressTeil } from '../lib/permalink';
import { KOMBI_LINK_SPEC, LF_LINK_SPEC } from '../lib/rechnerPermalinks';
import { type Dom, beruehre, daneben, deutsch, eingabeUndAusgabe, hake, klickEl, props, seite, setze, wert } from './fristenSeite.helfer';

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
const tippe = async (e: Element, x: string) => { await setze(e, x); if (x === '') await verlasse(e); };
const verlasse = (e: Element) => act(async () => { flushSync(() => props(e).onBlur?.()); });
/** Fehlt eine Angabe in der Adresse und sieht die frisch geöffnete Seite trotzdem gleich aus (Blöcke zu, wie der
 *  Empfänger sie sieht), dann ist auch das Ergebnis gleich. */
async function nichtsVerborgen(name: string, teil: Teil, nr: number, spur: string) {
  const { search, hash } = window.location;
  const paare = adressTeil(search, teil).slice(1).split('&');
  if (paare.length < 2) return false;
  const weg = paare[nr % paare.length];
  const { Seite } = SEITEN[name];
  const lies = (s: string) => daneben(s, hash, <Seite />, async (n) => (teil === 'block'
    ? { eingabe: JSON.stringify(felder(n, teil).map((e) => props(e).checked ?? wert(e))), ausgabe: texte(block(n)) }
    : eingabeUndAusgabe(n.getElementById('app')!, felder(n, teil), (x) => x === block(n))));
  const [mit, ohne] = [await lies(search), await lies(adresseMitTeil(search, teil, paare.filter((x) => x !== weg).join('&')))];
  if (mit.eingabe !== ohne.eingabe) return false;
  expect(mit.ausgabe, `${name}: ${weg} wirkt unsichtbar (${spur})\n${search}${hash}`).toEqual(ohne.ausgabe);
  return true;
}

/** Die Regel: Die Adresse gibt beide Werkzeuge so wieder, wie sie dastehen, und bleibt dabei dieselbe. */
async function pruefe(d: Dom, name: string, spur: string) {
  await oeffneAlles(d);
  await warte();
  const { search, hash } = window.location;
  const soll = { formular: stand(d, 'formular'), block: stand(d, 'block') };
  const { Seite } = SEITEN[name];
  const vorher = standard.kanton;
  standard.kanton = vorher === 'ZH' ? 'TI' : 'ZH';
  await daneben(search, hash, <Seite />, async (n) => {
    await oeffneAlles(n);
    for (const wann of ['sofort', 'nach der Wartezeit']) {
      expect({ formular: stand(n, 'formular'), block: stand(n, 'block') }, `${name}: ${spur}\n${search}${hash} (${wann})`).toEqual(soll);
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
  it('Kündigung: Das von Hand gesetzte Ende im Block 336b bleibt bei jeder Änderung im Formular, bis es im Block selbst übernommen wird', async () => {
    let d = await oeffne('kuendigung');
    await setze(datum(d, 'formular', 1), '10.03.2026');
    expect(wert(datum(d, 'block'))).toBe('31.05.2026'); // Vorgabe aus dem Formular
    await setze(datum(d, 'block'), '30.06.2026');
    await pruefe(d, 'kuendigung', 'Block von Hand');
    d = await oeffne('kuendigung', window.location.search);
    await warte();
    expect([wert(datum(d, 'formular', 1)), wert(datum(d, 'block'))]).toEqual(['10.03.2026', '30.06.2026']);
    // Zugang 10.05.2026 ergibt 31.07.2026, nicht den Handwert: Übernähme der Block ungefragt, fiele es hier auf.
    await setze(datum(d, 'formular', 1), '10.05.2026');
    expect(wert(datum(d, 'block'))).toBe('30.06.2026');
    await klickEl(d, felder(d, 'block', 'button').find((b) => b.textContent === 'Ende von oben übernehmen')!);
    expect(wert(datum(d, 'block'))).toBe('31.07.2026');
    await setze(datum(d, 'formular', 1), '10.03.2026');
    expect(wert(datum(d, 'block'))).toBe('31.05.2026');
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

describe('Kündigung: Angaben aus der Adresse stehen sichtbar da (achte Gegenprüfung)', () => {
  const text = (d: Dom) => stand(d, 'formular').join(' ');
  const auf = async (search: string, hash = '#kuendigung') => { const d = await seite(search, hash, <RechnerKuendigung />, true); await warte(); return d; };
  const erweitert = (d: Dom) => felder(d, 'formular', 'button').find((b) => b.textContent!.startsWith('Erweiterte Eingaben'))!;
  const feldMit = (d: Dom, label: string) => [...d.querySelectorAll('label')].find((l) => l.textContent!.startsWith(label))!.closest('.space-y-1')!;
  const LF = '?vb=2026-01-01&a=2026-02-15&au=100&k=ZH&kt=0';

  for (const [angabe, kopf] of [
    ['ve=2026-05-31', 'Verhinderung bis 31.05.2026'], ['bz=5', 'bereits bezogen 5 Tage'], ['ave=2026-06-30', 'Arbeitsverhältnis bis 30.06.2026'],
    ['kf=6', 'Kündigungsfrist 6 Monate'], ['vd=4', 'Vordienstzeit 4 Monate'], ['bf=1', 'befristet über 3 Monate'], ['dm=1', '13. Monatslohn'],
  ]) {
    it(`Lohnfortzahlung, ${angabe}: Der Block ist offen, zugeklappt nennt sein Kopf die Angabe`, async () => {
      const d = await auf(`${LF}&ml=6000&${angabe}`, '#lohnfortzahlung');
      expect(erweitert(d).getAttribute('aria-expanded')).toBe('true');
      await klickEl(d, erweitert(d));
      expect(erweitert(d).textContent).toContain(`gewählt: ${kopf}`);
    });
  }
  it('Lohnfortzahlung mit 6 Monaten Kündigungsfrist: bezahlt bis 07.03.2026; ohne Angaben bleibt der Block zu', async () => {
    // Kündigungsfrist über 3 Monate: Anspruch ab dem ersten Tag (Art. 324a Abs. 1 OR), Zürcher Skala 3 Wochen ab 15.2.2026.
    expect(text(await auf(`${LF}&kf=6`, '#lohnfortzahlung'))).toContain('bis und mit 07.03.2026');
    const d = await auf(LF, '#lohnfortzahlung');
    expect(erweitert(d).getAttribute('aria-expanded')).toBe('false');
    expect(erweitert(d).textContent).not.toContain('gewählt');
  });
  it('Die KTG-Checkliste reist nur mit, wenn sie dasteht', async () => {
    const kk = encodeURIComponent('{"taggeldProzent":50}');
    await auf(`${LF}&kk=${kk}`, '#lohnfortzahlung');
    expect(window.location.search).not.toContain('kk=');
    await auf(`${LF.replace('kt=0', 'kt=1')}&kk=${kk}`, '#lohnfortzahlung');
    expect(window.location.search).toContain('kk=');
  });

  // DEKLARIERTE ÄNDERUNG (RV-184, 25.12.2026, §6.3): Der Fehler ist behoben; geprüft wird die Aussage statt des Warnhinweises.
  // DEKLARIERTE ÄNDERUNG (RV-258, 25.12.2026, §6.3): «Alle Risiken abgedeckt» zählt ohne Eingabe nicht mehr als «ja»; vollständig sind erst sechs Angaben.
  // DEKLARIERTE ÄNDERUNG (RV-282, RV-284, RV-285, 26.12.2026, §6.3): Die Lohnfortzahlung trägt wieder einen Warnhinweis; RV-184 steht nicht darin.
  for (const hash of ['#lohnfortzahlung', '#kombiniert']) {
    it(`RV-184, ${hash}: «Kriterien erfüllt» nur bei vollständiger KTG-Checkliste, nicht mehr im Warnhinweis`, async () => {
      const fuenf = { taggeldProzent: 80, leistungsdauerTage: 720, karenzTage: 2, praemienAnteilArbeitgeberProzent: 50, schriftlichVereinbart: true };
      const voll = { ...fuenf, alleRisikenAbgedeckt: true };
      const saetze = ['Kriterien erfüllt', 'Angaben unvollständig', 'Gleichwertigkeit fraglich'];
      for (const [kk, satz] of [[{}, saetze[1]], [{ taggeldProzent: 80 }, saetze[1]], [{ taggeldProzent: 50 }, saetze[2]], [fuenf, saetze[1]], [voll, saetze[0]], [null, null]] as const) {
        const d = await auf(`${LF.replace('kt=0', 'kt=1')}${kk ? `&kk=${encodeURIComponent(JSON.stringify(kk))}` : ''}`, hash);
        expect(text(d)).toContain('KTG-Regime');
        expect(saetze.filter((s) => text(d).includes(s)), JSON.stringify(kk)).toEqual(satz ? [satz] : []);
        expect(d.querySelector('[data-bekannter-fehler]')!.textContent!.match(/RV-\d+/g)).toEqual(['RV-282', 'RV-285', 'RV-284']);
      }
    });
  }

  const KSP = '?vb=2026-01-01&z=2026-09-20&kp=arbeitgeber&me=1';
  // Zugang 20.9.2026, erstes Dienstjahr: 1 Monat, Monatsende (Art. 335c Abs. 1 OR).
  it('Vergleichswert ohne besondere Angaben: Ende 31.10.2026, im Block 336b schon eingetragen', async () => {
    const d = await auf(KSP);
    expect(text(d)).toContain('Beendigungsdatum: 31.10.2026');
    expect(wert(datum(d, 'block'))).toBe('31.10.2026');
  });
  for (const hash of ['#kuendigung', '#kombiniert']) {
    for (const [angabe, label, eingabe, meldung] of [
      ['pm=1.5', 'Probezeit (Monate)', '1.5', 'nur ganze Monate'], ['pm=-1', 'Probezeit (Monate)', '-1', 'nur ganze Monate'],
      ['af=-1&ag=1&aq=1', 'Abweichende Frist (Monate)', '-1', 'nur ganze oder halbe Monate'], ['af=1.25&ag=1', 'Abweichende Frist (Monate)', '1.25', 'nur ganze oder halbe Monate'],
      ['vu=-1', 'Urlaub des andern', '-1', 'nur ganze Tage'], ['vu=1.5', 'Urlaub des andern', '1.5', 'nur ganze Tage'],
    ]) {
      it(`${hash}, ${angabe}: Eingabe und Meldung am Feld, kein Ergebnis`, async () => {
        const d = await auf(`${KSP}&${angabe}`, hash);
        const feld = feldMit(d, label);
        expect(String(wert(feld.querySelector('input')!))).toBe(eingabe);
        expect(feld.textContent).toContain(meldung);
        expect(d.querySelector('[data-fehlerbox]')!.textContent).toContain(meldung);
        expect(text(d)).not.toContain('Beendigungsdatum');
        expect(window.location.search).toContain(angabe.split('&')[0]);
      });
    }
    it(`${hash}: halber Monat (GAV, erstes Dienstjahr) und Probezeit über 3 Monaten rechnen weiter`, async () => {
      // Art. 77 Abs. 1 Ziff. 3 OR: 15 Tage ab 10.9.2026 = 25.9., Monatsende 30.9.2026.
      expect(text(await auf(`${KSP.replace('09-20', '09-10')}&pm=0&af=0.5&ag=1&aq=1`, hash))).toContain('Beendigungsdatum: 30.09.2026');
      // Art. 335b Abs. 2 OR: höchstens drei Monate, Zugang 10.2.2026 darin: 7 Tage.
      const d = await auf('?vb=2026-01-01&z=2026-02-10&kp=arbeitgeber&pm=4&me=1', hash);
      expect(text(d)).toContain('17.02.2026');
      expect(feldMit(d, 'Probezeit (Monate)').textContent).toContain('Gerechnet wird mit 3 Monaten');
    });
  }
  for (const [angabe, meldung] of [['bz=-1', 'nur ganze Tage'], ['bz=1.5', 'nur ganze Tage'], ['vd=-1', 'nur ganze Monate'], ['vd=1.5', 'nur ganze Monate'], ['kf=-1', 'nicht negativ']]) {
    it(`Lohnfortzahlung, ${angabe}: Meldung, kein Ergebnis`, async () => {
      const d = await auf(`${LF}&${angabe}`, '#lohnfortzahlung');
      expect(felder(d, 'formular').map((e) => String(wert(e)))).toContain(angabe.split('=')[1]);
      expect(d.querySelector('[data-fehlerbox]')!.textContent).toContain(meldung);
      expect(d.querySelector('[data-ergebnisplatz]')).toBeNull();
    });
  }
  for (const [hash, angabe] of [
    ['#kuendigung', 'af=100000000&ag=1'], ['#kombiniert', 'af=100000000&ag=1'], ['#kombiniert', 'vu=100000000'],
    ['#lohnfortzahlung', 'vd=100000000'], ['#kombiniert', 'vd=100000000'],
  ]) {
    it(`RV-185, ${hash}, ${angabe}: nicht berechenbar wird gemeldet`, async () => {
      const lohn = angabe.startsWith('vd');
      const d = await auf(`${KSP}${lohn ? `&${LF.slice(1)}` : ''}&${angabe}`, hash);
      expect(d.querySelector('[data-fehlerbox]')?.textContent).toContain('Mit diesen Angaben nicht berechenbar');
      // Der andere Teil von «Kombiniert» rechnet weiter.
      expect(text(d).includes('Beendigungsdatum: 31.10.2026')).toBe(lohn && hash === '#kombiniert');
    });
  }
  it('Leeres Zugangsdatum: Das Feld bleibt leer, gemeldet, kein Ergebnis aus dem Beispieldatum', async () => {
    const d = await auf(KSP.replace('2026-09-20', ''));
    expect(wert(datum(d, 'formular', 1))).toBe('');
    expect(d.querySelector('[data-fehlerbox]')!.textContent).toContain('Zugang der Kündigung');
    expect(d.querySelector('[data-ergebnisplatz]')).toBeNull();
  });
  it('Leeres Datum eines Sperrereignisses: Alle Ereignisse bleiben erfasst, gemeldet, kein Ergebnis', async () => {
    const se = encodeURIComponent('[{"typ":"krankheit_unfall","von":"2026-10-01","bis":"2026-10-20"},{"typ":"militaer_zivil","von":"","bis":"2026-11-20"}]');
    const d = await auf(`${KSP}&se=${se}`);
    expect(felder(d, 'formular', '[placeholder="TT.MM.JJJJ"]').map(wert)).toEqual(['01.01.2026', '20.09.2026', '01.10.2026', '20.10.2026', '', '20.11.2026']);
    expect(d.querySelector('[data-fehlerbox]')!.textContent).toContain('Sperrereignis 2');
    expect(d.querySelector('[data-ergebnisplatz]')).toBeNull();
  });
  it('Ausgeblendete Felder reisen nicht mit: Urlaubstage bei Arbeitnehmerkündigung', async () => {
    const d = await auf(`${KSP}&vu=5`);
    await setze(felder(d, 'formular', 'select')[0], 'arbeitnehmer');
    await warte();
    expect(window.location.search).not.toContain('vu=');
  });
  it('«Kombiniert»: Ein Fehler der Lohnfortzahlung verdeckt das Ende der Kündigung nicht, und umgekehrt', async () => {
    const ohneA = await auf(`${KSP}&a=2025-12-31`, '#kombiniert');
    expect(text(ohneA)).toContain('Beendigungsdatum: 31.10.2026');
    expect(text(ohneA)).not.toContain('A – Lohnfortzahlung (Art');
    expect(ohneA.querySelector('[data-fehlerbox]')!.textContent).toContain('vor dem Vertragsbeginn');
    const ohneBC = await auf(`${KSP}&a=2026-05-01&pm=1.5`, '#kombiniert');
    expect(text(ohneBC)).toContain('A – Lohnfortzahlung (Art');
  });
  it('«Kombiniert» übernimmt die Adresse und schreibt sie: B+C 10.03.2026 → Reiter → neu laden', async () => {
    let d = await auf('?vb=2019-02-01&z=2026-03-10&kp=arbeitgeber&pm=1&me=1');
    await klickEl(d, [...d.querySelectorAll('[role="tab"]')].find((t) => t.textContent!.startsWith('Kombiniert'))!);
    const daten = () => felder(d, 'formular', '[placeholder="TT.MM.JJJJ"]').map(wert).slice(0, 3);
    expect(daten()).toEqual(['01.02.2019', '10.03.2026', '01.04.2025']);
    await setze(datum(d, 'formular', 2), '05.04.2026');
    await pruefe(d, 'kuendigung', 'Kombiniert');
    d = await auf(window.location.search, window.location.hash);
    expect([window.location.hash, daten()]).toEqual(['#kombiniert', ['01.02.2019', '10.03.2026', '05.04.2026']]);
  });
});

describe('Unmögliches Datum (31.02.): Text und Meldung überstehen das Neuladen, ohne Ergebnis', () => {
  for (const [name, hash, teil, i] of [ // «Kombiniert»: Feld 1, weil Feld 3 nur die Lohnfortzahlung hindert
    ['zpo-fristen', '', 'formular', 0], ['schkg-fristen', '', 'formular', 0], ['erb-fristen', '', 'formular', 0], ['erb-fristen', '', 'block', 0],
    ['kuendigung', '#kuendigung', 'formular', 0], ['kuendigung', '#kuendigung', 'formular', 1], ['kuendigung', '#kuendigung', 'block', 0],
    ['kuendigung', '#lohnfortzahlung', 'formular', 1], ['kuendigung', '#lohnfortzahlung', 'formular', 2], ['kuendigung', '#kombiniert', 'formular', 0],
  ] as const) {
    it(`${name}${hash}, ${teil}, Datum ${i + 1}`, async () => {
      let d = await oeffne(name, '', hash);
      for (const neu of [false, true]) {
        if (neu) d = await oeffne(name, window.location.search, hash); else await setze(datum(d, teil, i), '31.02.2026');
        const feld = datum(d, teil, i);
        expect([wert(feld), feld.getAttribute('aria-invalid')], `neu geladen: ${neu}`).toEqual(['31.02.2026', 'true']);
        expect(feld.closest('.relative')!.textContent).toContain('Dieses Datum gibt es nicht');
        if (teil === 'formular') expect(d.querySelector('[data-ergebnisplatz]')).toBeNull();
        await warte();
      }
    });
  }
  it('Ein neues Datum löscht die Meldung, Leeren ergibt ein leeres Feld', async () => {
    const d = await oeffne('kuendigung', '?vb=2026-02-31&z=2026-09-20');
    await setze(datum(d, 'formular'), '');
    await act(async () => { props(datum(d, 'formular')).onBlur?.(); });
    expect([wert(datum(d, 'formular')), datum(d, 'formular').getAttribute('aria-invalid')]).toEqual(['', 'false']);
    await setze(datum(d, 'formular'), '01.02.2026');
    expect(stand(d, 'formular').join(' ')).toContain('Beendigungsdatum');
  });
});

// ── Reiterwechsel der Kündigungsseite (neunte Gegenprüfung) ──────────────────────────────────────
// Regel: Wer in andere Reiter geht und zurückkehrt, findet jede Angabe und das Ergebnis wieder, auch nach blossem Ansehen.
describe('Kündigung: Ein Reiterwechsel verliert und verändert keine Angabe', () => {
  const REITER = ['A –', 'B+C', 'Kombiniert'] as const;
  type R = typeof REITER[number];
  const HASH: Record<R, string> = { 'A –': '#lohnfortzahlung', 'B+C': '#kuendigung', Kombiniert: '#kombiniert' };
  const gehe = (d: Dom, r: R) => klickEl(d, [...d.querySelectorAll('[role="tab"]')].find((t) => t.textContent!.startsWith(r))!);
  const bild = async (d: Dom) => { await oeffneAlles(d); return { formular: stand(d, 'formular'), block: stand(d, 'block') }; };
  const paare = () => adressTeil(window.location.search, 'formular').slice(1).split('&');

  const LF = 'vb=2024-01-01&a=2026-02-01&g=krankheit&ve=2026-12-01&au=100&pp=90&k=ZH&ml=6000&bz=3&ave=2026-12-31&kf=2&vd=2&bf=0&dm=0';
  const KSP = `vb=2024-01-01&z=2026-04-10&kp=arbeitgeber&pm=1&af=2&ag=1&aq=0&me=1&vu=2&at=${encodeURIComponent('[1,2,3,4,5]')}&se=${encodeURIComponent('[{"typ":"schwangerschaft","von":"2026-04-20","bis":"2026-05-20"}]')}`;
  const kk = encodeURIComponent('{"taggeldProzent":70,"leistungsdauerTage":720,"karenzTage":2,"praemienAnteilArbeitgeberProzent":50,"alleRisikenAbgedeckt":true}');
  const START: [R, string][] = [['A –', `${LF}&kt=0`], ['A –', `${LF}&kt=1&kk=${kk}`], ['B+C', KSP], ['Kombiniert', `${KSP}&a=2026-02-01&au=100&k=ZH`]];
  const geaendert = new Set<string>();

  for (const [von, start] of START) {
    it(`${von} (${start.includes('kt=1') ? 'KTG-Regime' : 'Grundfall'}): jedes Feld einzeln geändert, alle Wege, mit und ohne Wartezeit`, { timeout: 300_000 }, async () => {
      const [x, y] = REITER.filter((r) => r !== von);
      const neu = () => oeffne('kuendigung', `?${start}`, HASH[von]);
      const alle = (d: Dom) => [...felder(d, 'formular'), ...felder(d, 'formular', 'button[aria-pressed]')];
      const anzahl = alle(await neu()).length;
      expect(anzahl).toBeGreaterThan(8);
      for (let i = 0; i < anzahl; i++) {
        const d = await neu();
        await warte();
        const vorher = paare();
        const e = alle(d)[i];
        const typ = e.getAttribute('type');
        if (e.tagName === 'BUTTON') await klickEl(d, e);
        else if (e.tagName === 'SELECT') await setze(e, [...e.querySelectorAll('option')].map((o) => o.getAttribute('value')!).find((o) => o !== '' && o !== wert(e))!);
        else if (typ === 'checkbox' || typ === 'radio') await hake(e, !props(e).checked);
        else await setze(e, e.getAttribute('placeholder') === 'TT.MM.JJJJ' ? '15.03.2026' : '40');
        await beruehre(felder(d, 'formular')[0]);
        const soll = await bild(d);
        for (const ruhe of [false, true]) {
          for (const weg of [[x], [y], [x, y], [y, x]]) {
            for (const r of [...weg, von]) { await gehe(d, r); if (ruhe) await warte(); }
            expect(await bild(d), `Feld ${i}: ${von} → ${weg.join(' → ')} → ${von}, Wartezeit: ${ruhe}\n${window.location.search}`).toEqual(soll);
          }
        }
        for (const p of paare()) if (!vorher.includes(p)) geaendert.add(p.split('=')[0]);
      }
    });
  }
  it('Die Fälle oben haben jede Angabe aller Reiter einmal geändert', () => {
    expect([...geaendert].sort()).toEqual([...new Set([LF_LINK_SPEC, KOMBI_LINK_SPEC].flatMap((s) => Object.values(s).map((f) => f!.p)))].sort());
  });
  it('40 bezogene Tage: nach einem Blick auf «Kombiniert» weiter bis und mit 23.02.2026, auch nach Neuladen dort', async () => {
    let d = await oeffne('kuendigung', '?vb=2024-01-01&a=2026-02-01&au=100&k=ZH&kt=0&bz=40', '#lohnfortzahlung');
    const text = () => stand(d, 'formular').join(' ');
    expect(text()).toContain('bis und mit 23.02.2026');
    await gehe(d, 'Kombiniert'); await warte();
    d = await oeffne('kuendigung', window.location.search, window.location.hash);
    await gehe(d, 'A –'); await warte();
    expect(text()).toContain('bis und mit 23.02.2026');
  });
  it('«Link teilen» trägt nur, womit der offene Reiter rechnet: B+C ohne, «Kombiniert» mit den bezogenen Tagen', async () => {
    const d = await oeffne('kuendigung', '?vb=2024-01-01&a=2026-02-01&au=100&k=ZH&kt=0&bz=40', '#lohnfortzahlung');
    const teile = async (r: R) => { await gehe(d, r); await warte(); await klickEl(d, felder(d, 'formular', 'button').find((b) => b.textContent === 'Link teilen')!); return geteilt.link; };
    expect(await teile('B+C')).not.toMatch(/[?&](bz|kt)=/);
    expect(window.location.search).toContain('bz=40');
    expect(await teile('Kombiniert')).toContain('bz=40');
  });

  // ── Auflagen der zehnten Gegenprüfung ──
  const lies = (d: Dom) => stand(d, 'formular').join(' ');
  const blockText = (d: Dom) => texte(block(d)).join(' ');
  const plus180 = (tag: string) => {
    const [t, m, j] = tag.split('.').map(Number);
    return new Date(Date.UTC(j, m - 1, t + 180)).toISOString().slice(0, 10).split('-').reverse().join('.');
  };
  /** Das Ergebnis, das der offene Reiter unter diesem Titel zeigt, oder keines. */
  const ergebnis = (d: Dom, titel: RegExp): { status: string; beendigungISO?: string } | null =>
    [...d.querySelectorAll('pre')].map((p) => JSON.parse(p.textContent!)).find((p) => titel.test(p.titel ?? ''))?.ergebnis ?? null;
  /** Zeigt der Reiter ein Ende, steht im Block 336b genau dieses und die Klagefrist daraus (Art. 336b Abs. 2 OR), sonst nichts.
   *  DEKLARIERTE ÄNDERUNG (RV-33 aus #1476, 25.12.2026, §6.3): für beide Parteien, vorher nur nach Arbeitgeberkündigung. */
  const blockFolgt = (d: Dom, spur: string) => {
    const e = ergebnis(d, /Sperrfristen/);
    const ende = e && e.status !== 'nichtig' ? deutsch(e.beendigungISO!) : '';
    if (ende) expect(lies(d), spur).toContain(ende);
    expect(wert(datum(d, 'block')), spur).toBe(ende);
    expect(blockText(d), spur).toContain(ende ? plus180(ende) : 'Ereignisdatum eingeben');
    return ende;
  };
  const BASIS = '?vb=2015-01-01&z=2026-04-10&kp=arbeitgeber&me=1';

  it('Block 336b: Zugang in «Kombiniert» geändert, zurück auf B+C: Ende 31.05.2026, Klage bis 27.11.2026', async () => {
    const d = await oeffne('kuendigung', BASIS);
    await warte();
    expect(blockFolgt(d, 'Start')).toBe('31.07.2026');
    expect(blockText(d)).toContain('27.01.2027');
    await gehe(d, 'Kombiniert'); await warte();
    await setze(datum(d, 'formular', 1), '10.02.2026');
    expect(blockFolgt(d, 'in «Kombiniert»')).toBe('31.05.2026');
    await gehe(d, 'B+C'); await warte();
    expect(blockFolgt(d, 'zurück')).toBe('31.05.2026');
    expect(blockText(d)).toContain('27.11.2026');
  });
  it('Block 336b: Beispiel «Krankheit 3. DJ (BS)» auf A, zurück auf B+C: Ende 30.06.2026 in beiden', async () => {
    const d = await oeffne('kuendigung', BASIS);
    await warte();
    await gehe(d, 'A –'); await warte();
    await klickEl(d, felder(d, 'formular', 'button').find((b) => b.textContent === 'Krankheit 3. DJ (BS)')!);
    await gehe(d, 'B+C'); await warte();
    expect(blockFolgt(d, 'zurück')).toBe('30.06.2026');
  });
  it('Block 336b: Ein eigenes Datum übersteht Reiterwechsel und Neuladen und ist als solches bezeichnet', async () => {
    let d = await oeffne('kuendigung', BASIS);
    await setze(datum(d, 'block'), '15.08.2026');
    for (const r of ['Kombiniert', 'A –', 'B+C'] as const) { await gehe(d, r); await warte(); }
    d = await oeffne('kuendigung', window.location.search, window.location.hash);
    await warte();
    expect(wert(datum(d, 'block'))).toBe('15.08.2026');
    expect(blockText(d)).toContain('Eigenes Datum; nach dem Reiter «B+C – Kündigung» endet das Arbeitsverhältnis am 31.07.2026');
  });
  it('Block 336b: Zeigt der Rechner kein Ende mehr, bleibt auch ein unmögliches eigenes Datum mit seiner Meldung; geleert folgt der Block wieder', async () => {
    const d = await oeffne('kuendigung', BASIS);
    await setze(datum(d, 'block'), '31.02.2026');
    await tippe(datum(d, 'formular', 1), '');
    await pruefe(d, 'kuendigung', 'Zugang geleert');
    expect([wert(datum(d, 'block')), blockText(d).includes('Dieses Datum gibt es nicht')]).toEqual(['31.02.2026', true]);
    await tippe(datum(d, 'block'), '');
    expect([wert(datum(d, 'block')), blockText(d).includes('Dieses Datum gibt es nicht')]).toEqual(['', false]);
    await setze(datum(d, 'formular', 1), '10.04.2026');
    expect(blockFolgt(d, 'geleert')).toBe('31.07.2026');
  });

  // ── Auflage der elften Gegenprüfung: Ein eigenes Datum im Block 336b ändert nur, wer im Block handelt ──
  const EIGEN = '15.08.2026';
  const bleibt = (d: Dom, wo: string) => { expect(wert(datum(d, 'block')), wo).toBe(EIGEN); expect(blockText(d), wo).toContain(plus180(EIGEN)); expect(blockText(d), wo).toContain('Eigenes Datum'); };
  const partei = (d: Dom, x: string) => setze(felder(d, 'formular', 'select')[0], x);
  it('F1a: blanke Seite, eigenes Datum, auf A Vertragsbeginn 01.03.2024: 15.08.2026 bleibt; geleert ist der Block leer', async () => {
    const d = await oeffne('kuendigung');
    await setze(datum(d, 'block'), EIGEN);
    await gehe(d, 'A –');
    await setze(datum(d, 'formular'), '01.03.2024'); await warte();
    bleibt(d, 'A');
    expect(blockText(d)).not.toContain('30.06.2025');
    await gehe(d, 'B+C'); await warte();
    bleibt(d, 'B+C');
    await tippe(datum(d, 'block'), '');
    expect(wert(datum(d, 'block'))).toBe('');
  });
  it('F1b, F1c: gleiches Ende oben, anderer Vertragsbeginn, Parteiwechsel hin und zurück: 15.08.2026 bleibt', async () => {
    const d = await oeffne('kuendigung', BASIS);
    await setze(datum(d, 'block'), EIGEN);
    await setze(datum(d, 'formular'), '01.02.2015'); await warte();
    bleibt(d, 'Vertragsbeginn');
    await partei(d, 'arbeitnehmer'); await warte();
    bleibt(d, 'Arbeitnehmer');
    expect(blockText(d)).toContain('endet das Arbeitsverhältnis am 31.07.2026'); // RV-33: auch bei Kündigung durch den Arbeitnehmer
    await partei(d, 'arbeitgeber'); await warte();
    bleibt(d, 'Arbeitgeber');
    expect(blockText(d)).toContain('endet das Arbeitsverhältnis am 31.07.2026');
  });
  it('F1d: Vertragsbeginn und Beispiel auf A: 15.08.2026 bleibt; der Knopf übernimmt danach 30.06.2026', async () => {
    const d = await oeffne('kuendigung', BASIS);
    await setze(datum(d, 'block'), EIGEN);
    await gehe(d, 'A –');
    await setze(datum(d, 'formular'), '01.02.2015'); await warte();
    bleibt(d, 'Vertragsbeginn');
    await klickEl(d, felder(d, 'formular', 'button').find((b) => b.textContent === 'Krankheit 3. DJ (BS)')!); await warte();
    bleibt(d, 'Beispiel');
    await klickEl(d, felder(d, 'block', 'button').find((b) => b.textContent === 'Ende von oben übernehmen')!);
    await gehe(d, 'B+C'); await warte();
    expect(blockFolgt(d, 'übernommen')).toBe('30.06.2026');
    expect(blockText(d)).not.toContain('Eigenes Datum');
    expect(window.location.search).not.toContain('ef.');
  });
  it('Der Beispiel-Zugang füllt den Block nie, auch nicht nach Änderung einer anderen Angabe, Reiterwechsel und Neuladen; eingegeben zählt er', async () => {
    let d = await oeffne('kuendigung');
    await setze(datum(d, 'formular'), '01.03.2024');
    for (const r of ['Kombiniert', 'A –', 'B+C'] as const) { await gehe(d, r); await warte(); expect(wert(datum(d, 'block')), r).toBe(''); }
    d = await oeffne('kuendigung', window.location.search, window.location.hash); await warte();
    expect([wert(datum(d, 'formular')), wert(datum(d, 'formular', 1)), wert(datum(d, 'block'))]).toEqual(['01.03.2024', '15.04.2025', '']);
    expect(blockText(d)).toContain('sobald dort der Zugang der Kündigung eingegeben ist');
    await setze(datum(d, 'formular', 1), '15.04.2025');
    expect(blockFolgt(d, 'eingegeben')).toBe('30.06.2025');
    d = await oeffne('kuendigung', '?vb=2024-03-01&z=unsinn&kp=arbeitgeber'); await warte();
    expect(wert(datum(d, 'block'))).toBe('');
  });
  it('Geleert zeigt der Block sofort wieder das Ende von oben', async () => {
    const d = await oeffne('kuendigung', BASIS);
    await tippe(datum(d, 'block'), '');
    expect(blockFolgt(d, 'leer ohne eigenes Datum')).toBe('31.07.2026');
    await setze(datum(d, 'block'), EIGEN);
    await tippe(datum(d, 'block'), '');
    expect(blockFolgt(d, 'eigenes geleert')).toBe('31.07.2026');
  });
  it('Wer das Feld im Block nur betritt und verlässt, sieht danach trotzdem das neue Ende, nicht das alte neben neuer Tabelle', async () => {
    const d = await oeffne('kuendigung', BASIS); await warte();
    await verlasse(datum(d, 'block'));
    await setze(datum(d, 'formular', 1), '10.02.2026');
    expect(blockFolgt(d, 'nach blossem Verlassen')).toBe('31.05.2026');
  });
  it('«Link teilen» im Block und sein Kalendereintrag tragen denselben Zustand: folgend samt Kündigung, eigenes Datum als solches', async () => {
    const teile = async (d: Dom) => { await klickEl(d, felder(d, 'block', 'button').find((b) => b.textContent === 'Link teilen')!); return new URL(geteilt.link); };
    const d = await oeffne('kuendigung', BASIS); await warte();
    const folgend = await teile(d);
    expect(blockText(d)).not.toContain('(eigenes Datum)');
    await setze(datum(d, 'block'), EIGEN);
    const eigen = await teile(d);
    expect(blockText(d)).toContain('Ende der Kündigungsfrist: 15.08.2026 (eigenes Datum)');
    expect(eigen.search).toBe('?ev=agkuendigung&zu=2026-08-15');
    let n = await oeffne('kuendigung', folgend.search, folgend.hash); await warte();
    expect(blockFolgt(n, 'Empfänger')).toBe('31.07.2026');
    await setze(datum(n, 'formular', 1), '10.02.2026');
    expect(blockFolgt(n, 'folgt beim Empfänger weiter')).toBe('31.05.2026');
    n = await oeffne('kuendigung', eigen.search, eigen.hash); await warte();
    bleibt(n, 'Empfänger');
  });
  it('Block 336b: Die blossen Beispielwerte füllen ihn nicht', async () => {
    const d = await oeffne('kuendigung');
    for (const r of ['B+C', 'Kombiniert', 'A –', 'B+C'] as const) { await gehe(d, r); await warte(); expect(wert(datum(d, 'block'))).toBe(''); }
  });

  const teilA = (d: Dom) => ergebnis(d, /Lohnfortzahlung/);
  for (const [angabe, soll, genannt] of [
    ['bz=40', 'bis und mit 23.02.2026', 'bereits bezogen 40 Tage'], ['ave=2026-02-28', '28.02.2026', 'Arbeitsverhältnis bis 28.02.2026'],
    ['kt=1', 'findet keine Anwendung', 'KTG gleichwertig'], ['g=unfall', 'UVG', 'Unfall (UVG)'], ['g=dienst', 'EO', 'Militär-/Zivil-/Schutzdienst (EO)'],
    ['ve=2027-02-01', '01.02.2027', 'Verhinderung bis 01.02.2027'],
  ]) {
    it(`«Kombiniert» rechnet Teil A wie Reiter A und nennt die Angabe: ${angabe}`, async () => {
      const d = await oeffne('kuendigung', `?vb=2024-01-01&a=2026-02-01&au=100&k=ZH&${angabe}`, '#lohnfortzahlung');
      const inA = teilA(d);
      expect(JSON.stringify(inA)).toContain(soll);
      await gehe(d, 'Kombiniert'); await warte();
      expect(teilA(d)).toEqual(inA);
      expect(lies(d)).toContain(genannt);
    });
  }
  // DEKLARIERTE ÄNDERUNG (RV-184, 25.12.2026, §6.3): behoben; statt des Warnhinweises steht die Aussage im Rechenweg.
  it('RV-184: «Angaben unvollständig» steht auch in «Kombiniert», wenn die KTG-Checkliste unvollständig ist', async () => {
    const auf = async (x: string) => { const d = await oeffne('kuendigung', `?vb=2024-01-01&a=2026-02-01&k=ZH${x}`, '#kombiniert'); return lies(d).includes('Angaben unvollständig'); };
    expect([await auf(`&kt=1&kk=${encodeURIComponent('{"taggeldProzent":80}')}`), await auf('&kt=1'), await auf('&bz=40')]).toEqual([true, false, false]);
  });

  it('Zufallsfolgen über alle drei Reiter: Block 336b folgt der Anzeige, Teil A ist in beiden Reitern gleich', { timeout: 900_000 }, async () => {
    const r = zufall(SEED + 1);
    const aus = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
    const zahl = { ende: 0, ohneEnde: 0, wechsel: 0, neu: 0, teilA: 0, mitAngaben: 0 };
    for (let f = 0; f < FOLGEN; f++) {
      let offen: R = aus(REITER);
      let d = await oeffne('kuendigung', aus([BASIS, `?${KSP}`, `?${LF}&kt=0&z=2026-04-10&kp=arbeitgeber`, `?${LF}&kt=1&kk=${kk}&z=2026-04-10&kp=arbeitgeber`]), HASH[offen]);
      const spur: string[] = [offen];
      for (let s = 0; s < 12; s++) {
        await oeffneAlles(d);
        const w = r();
        if (w < 0.3) { offen = aus(REITER); spur.push(`→ ${offen}`); await gehe(d, offen); zahl.wechsel++; } else if (w < 0.4) {
          await warte(); spur.push('NEU GELADEN'); d = await oeffne('kuendigung', window.location.search, window.location.hash); zahl.neu++;
        } else {
          const beispiele = felder(d, 'formular', 'button').filter((b) => /^(Krankheit 3\. DJ|Teil-AUF|DJ-übergreifend|KTG vorhanden)/.test(b.textContent!));
          const alle = [...felder(d, 'formular'), ...beispiele];
          const i = Math.floor(r() * alle.length);
          const e = alle[i];
          const typ = e.getAttribute('type');
          const istDatum = e.getAttribute('placeholder') === 'TT.MM.JJJJ';
          const x = e.tagName === 'SELECT' ? aus([...e.querySelectorAll('option')].map((o) => o.getAttribute('value') ?? ''))
            : istDatum ? aus([...TAGE, '15.04.2026', '20.05.2026']) : aus(['', '0', '1', '2', '40', '1.5', '80']);
          spur.push(`${e.tagName} ${i} ${e.tagName === 'BUTTON' ? e.textContent : x}`);
          if (e.tagName === 'BUTTON') await klickEl(d, e);
          else if (typ === 'checkbox' || typ === 'radio') { if (!(props(e) as { disabled?: boolean }).disabled) await hake(e, !props(e).checked); }
          else if (istDatum) await tippe(e, x);
          else await setze(e, x);
        }
        if (r() < 0.5) await warte();
        const wo = `${spur.join(' | ')}\n${window.location.search}${window.location.hash}`;
        if (offen !== 'A –') zahl[blockFolgt(d, wo) ? 'ende' : 'ohneEnde']++;
        if (offen !== 'B+C') {
          const hier = teilA(d);
          await gehe(d, offen === 'A –' ? 'Kombiniert' : 'A –');
          expect(teilA(d), wo).toEqual(hier);
          await gehe(d, offen);
          if (hier) zahl.teilA++;
          if (/[?&](bz|ave|ve|kf|vd)=/.test(window.location.search)) zahl.mitAngaben++;
        }
      }
    }
    for (const [k, n] of Object.entries(zahl)) expect(n, k).toBeGreaterThan(FOLGEN / 5);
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
const TAGE = ['07.03.2026', '17.03.2026', '23.12.2025', '10.07.2026', '20.07.2026', '01.02.2024', '31.02.2026', ''];

/** Modell des Blocks 336b: Ein eigenes Datum ändert nur eine Handlung im Block; ohne eigenes gilt das Ende, das B+C zeigt,
 *  oder nichts, solange der Zugang bloss das Beispiel ist. */
describe('Block 336b: genau zwei Zustände', () => {
  it(`Zufallsfolgen über alle Reiter, Beispiele, Neuladen und Links (Seed ${SEED})`, { timeout: 900_000 }, async () => {
    const r = zufall(SEED + 2);
    const aus = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
    const REITER = ['A –', 'B+C', 'Kombiniert'];
    const HASH = ['#lohnfortzahlung', '#kuendigung', '#kombiniert'];
    const LINKS = ['', '', '?vb=2015-01-01&z=2026-04-10&kp=arbeitgeber&me=1', '?vb=2024-01-01&a=2026-02-01&au=100&k=ZH&kt=0', '?vb=2020-01-01&z=2025-04-15&kp=arbeitgeber', '?ev=agkuendigung&zu=2026-08-15'];
    const gehe = (d: Dom, x: string) => klickEl(d, [...d.querySelectorAll('[role="tab"]')].find((t) => t.textContent!.startsWith(x))!);
    const zahl = { eigen: 0, folgt: 0, leer: 0, beispiel: 0, link: 0, neu: 0, uebernommen: 0 };
    for (let f = 0; f < FOLGEN; f++) {
      let offen = 0, eigen = '', erfasst = false, d!: Dom;
      const spur: string[] = [];
      const link = async () => {
        const l = aus(LINKS); offen = Math.floor(r() * 3);
        spur.push(`LINK ${l}${HASH[offen]}`); zahl.link++;
        eigen = l.startsWith('?ev') ? '15.08.2026' : ''; erfasst = l.includes('&z=');
        d = await oeffne('kuendigung', l, HASH[offen]);
      };
      await link();
      for (let s = 0; s < 14; s++) {
        await oeffneAlles(d);
        const w = r();
        if (w < 0.2) { offen = Math.floor(r() * 3); spur.push(`→ ${REITER[offen]}`); await gehe(d, REITER[offen]); } else if (w < 0.3) {
          await warte(); spur.push('NEU GELADEN'); zahl.neu++; d = await oeffne('kuendigung', window.location.search, window.location.hash);
        } else if (w < 0.34) await link(); else if (w < 0.62) {
          const knopf = felder(d, 'block', 'button').find((b) => b.textContent === 'Ende von oben übernehmen');
          if (knopf && r() < 0.7) { spur.push('ÜBERNOMMEN'); zahl.uebernommen++; await klickEl(d, knopf); eigen = ''; } else {
            eigen = aus(['15.08.2026', '30.06.2025', '31.02.2026', '']); spur.push(`BLOCK ${eigen}`); await tippe(datum(d, 'block'), eigen);
          }
        } else {
          const alle = [...felder(d, 'formular'), ...felder(d, 'formular', 'button').filter((b) => /^(Krankheit 3\. DJ|Teil-AUF|DJ-übergreifend|KTG vorhanden)/.test(b.textContent!))];
          const i = Math.floor(r() * alle.length);
          const e = alle[i];
          const typ = e.getAttribute('type');
          const istDatum = e.getAttribute('placeholder') === 'TT.MM.JJJJ';
          const x = e.tagName === 'SELECT' ? aus([...e.querySelectorAll('option')].map((o) => o.getAttribute('value') ?? ''))
            : istDatum ? aus([...TAGE, '15.04.2025', '10.04.2026', '10.04.2026']) : aus(['', '0', '1', '2', '40', '1.5']);
          spur.push(`${e.tagName} ${i} ${e.tagName === 'BUTTON' ? e.textContent : x}`);
          if (e.tagName === 'BUTTON') { await klickEl(d, e); zahl.beispiel++; } else if (typ === 'checkbox' || typ === 'radio') {
            if (!(props(e) as { disabled?: boolean }).disabled) await hake(e, !props(e).checked);
          } else if (istDatum) { if (offen > 0 && e === datum(d, 'formular', 1)) erfasst = true; await tippe(e, x); } else await setze(e, x);
        }
        if (r() < 0.5) await warte();
        const wo = `${spur.join(' | ')}\n${window.location.search}${window.location.hash}`;
        const steht = wert(datum(d, 'block'));
        expect(texte(block(d)).join(' ').includes('Eigenes Datum'), wo).toBe(eigen !== '');
        if (eigen) { expect(steht, wo).toBe(eigen); zahl.eigen++; continue; }
        if (!erfasst) { expect(steht, wo).toBe(''); zahl.leer++; continue; }
        // Was oben steht, liest der Test in B+C ab: die Kachel, nicht die Herleitung des Blocks.
        if (offen === 0) await gehe(d, 'B+C');
        const ende = /"beendigungISO":"([\d-]+)"/.exec([...d.querySelectorAll('pre')].map((p) => p.textContent!).find((t) => /^\{"titel":"(B\+C – )?Kündigung &/.test(t) && !t.includes('"status":"nichtig"')) ?? '')?.[1];
        if (offen === 0) await gehe(d, 'A –');
        expect(steht, wo).toBe(ende ? deutsch(ende) : '');
        zahl[ende ? 'folgt' : 'leer']++;
      }
    }
    for (const [k, n] of Object.entries(zahl)) expect(n, k).toBeGreaterThan(FOLGEN / 5);
  });
});

describe('Zufallsfolgen über beide Werkzeuge', () => {
  for (const name of Object.keys(SEITEN)) {
    it(`${name}: ${FOLGEN} Folgen zu ${SCHRITTE} Schritten (Seed ${SEED})`, { timeout: 900_000 }, async () => {
      const r = zufall(SEED);
      const aus = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
      const zahl = { formular: 0, block: 0, fehler: 0, neu: 0 };
      let nr = 0;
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
          } else { const x = aus(['', '0', '1', '3', '30', '1.5', '-1', '1.25', ...(typ === 'number' ? ['90'] : ['20000'])]); spur.push(`${teil} Zahl ${i} ${x}`); await setze(e, x); }
          if (teil === 'formular') await beruehre(felder(d, teil)[0]);
          zahl[teil]++;
          await pruefe(d, name, spur.join(' | '));
          await nichtsVerborgen(name, ++nr % 4 ? 'formular' : 'block', nr, spur.join(' | '));
          if (!stand(d, 'formular').includes('Link teilen')) zahl.fehler++;
          if (r() < 0.25) { spur.push('NEU GELADEN'); d = await oeffne(name, window.location.search, window.location.hash); zahl.neu++; }
        }
      }
      for (const [k, n] of Object.entries(zahl)) expect(n, k).toBeGreaterThan(FOLGEN / 5);
    });
  }
});
