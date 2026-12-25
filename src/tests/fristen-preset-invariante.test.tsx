// @vitest-environment node
// ─── RECHTSLOGIK · FB RV-104–106, RV-115–117, RV-121: oben und unten sind entkoppelt ─────────────────────
//
//  I   Was oben geschieht, ändert unten nichts, ausser über den Knopf «Werte von oben übernehmen».
//  II  Das Ergebnis unten ist das Engine-Ergebnis der unten SICHTBAREN Werte.
//  III Eine Vorlage ist genau dann als gewählt sichtbar, wenn sie zuletzt gewählt wurde und alle Felder, die sie vorgibt,
//      so dastehen. «Zuletzt gewählt» braucht es, weil mehrere Vorlagen dieselben Werte vorgeben (viermal «1 Jahr»).
//  IV  Der Knopf und das Öffnen eines Reiters übernehmen genau die Werte, die oben stehen, ohne Vorlage.
// Die Folgen laufen auf der echten Seite (linkedom); der Test liest nur die Anzeige und die Vorlagen-Tabellen.
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { LIVE_SYNC_DEBOUNCE_MS } from '../lib/liveUrlSync';
import { berechneAllgemeineFrist, type Einheit } from '../lib/allgemeineFrist';
import { berechneFrist } from '../lib/zpoFristen';
import { berechneSchkgFrist } from '../lib/schkgFristen';
import { berechneBggVwvgFrist } from '../lib/bggVwvgFristen';
import { PRESETS as ZPO_PRESETS } from '../lib/zpoPresets';
import { PRESETS_SCHKG } from '../lib/schkgPresets';
import { PRESET_INDEX } from '../lib/presetIndex';
import { FAM_STATUS_PRESETS } from '../lib/famStatusPresets';
import type { ZpoFristnatur, ZpoVerfahren } from '../types/zpo';
import type { SchkgEinheit, SchkgFristnatur, SchkgModus } from '../types/schkg';
import { type Ferien } from '../components/forms/einfacheFristTexte';
import type { Kanton } from '../types/legal';
import {
  type Dom, HEUTE, deutsch, seite, props, setze, klickEl, knopf, klick, oben, suche, wege, wert, uebernimm, elementeUnten, unten, enden, ende, daten, haken, hake, feld, REITER, reiter, gedrueckt, dauer, ohneAenderung, iso, dauerOderNichts, HEMMUNG_LABEL, hemmungsFeld, hemmungAn, gezeigt,
} from './fristenSeite.helfer';

const TAGE = 'Tagesfrist (Kalendertage)';
const PUR = 'Kalendertage ohne Verschiebung';
const KESB = 'KESB-Beschwerde – 30 Tage';
const VORSORGLICH = 'KESB-Beschwerde gegen vorsorgliche Massnahmen – 10 Tage';
const EG = 'Kündigung einfache Gesellschaft – 6 Monate';
const MONAT = 'Monatsfrist (gesetzlich)';
const BGER = 'Beschwerde ans Bundesgericht – 30 Tage';
const BERUFUNG = 'Berufung (ordentlich) – 30 Tage';
const FAUST = 'Pfandverwertung Faustpfand – frühestens 1 Monat / spätestens 1 Jahr';
const NICHT_STPO = 'Diese Frist-Vorlage rechnet nach Art. 77/78 OR, nicht nach der StPO.';

// Soll-Daten von Hand, sofern nicht anders vermerkt: Ereignis Sa 7.3.2026 zählt nicht; im März bleiben 24 Tage.
describe('Übernahme von oben: beim Öffnen und mit dem Knopf, sonst nie', () => {
  it('Seitenaufruf: unten stehen die Anfangswerte von oben (heute, 10 Tage), keine Vorlage', async () => {
    const d = await seite();
    expect([wert(feld.start(d)), ...dauer(d), wert(feld.kanton(d))]).toEqual([deutsch(HEUTE), 10, 'tage', 'ZH']);
    expect(ende(d)).toBe('17.03.2026');
    expect(elementeUnten(d).filter((e) => e.getAttribute('aria-pressed') === 'true')).toHaveLength(0);
  });
  it('RV-121 · danach ändert oben unten nichts, auch nicht den Reiter; der Knopf übernimmt Werte und Regime', async () => {
    for (const [ferien, ziel, soll] of [
      ['keine', 'allgemein', '08.06.2026'], // So 7.6. → Mo 8.6. (Art. 78 OR)
      ['zpo', 'zpo', '22.06.2026'], // + 15 Tage Stillstand (Art. 145 Abs. 1 lit. a ZPO)
      ['schkg', 'schkg', '08.06.2026'],
    ] as const) {
      const d = await seite();
      await ohneAenderung(d, async () => {
        await oben.laenge(d, 3);
        await oben.einheit(d, 'monate');
        await oben.kanton(d, 'NE');
        await oben.regime(d, ferien);
      }, ferien);
      await uebernimm(d);
      expect([reiter(d), ...dauer(d), wert(feld.kanton(d)), ende(d)], ferien).toEqual([ziel, 3, 'monate', 'NE', soll]);
    }
  });
  it('Wechsel auf einen Reiter öffnet ihn mit den Werten von oben; zurück ebenso', async () => {
    const d = await seite();
    await oben.laenge(d, 30);
    await oben.kanton(d, 'NE');
    await oben.regime(d, 'stpo');
    await klick(d, REITER.zpo);
    expect([...dauer(d), wert(feld.kanton(d))]).toEqual([30, 'tage', 'NE']);
    await klick(d, REITER.allgemein);
    expect([wert(feld.fristart(d)), ende(d)]).toEqual(['stpo', '07.04.2026']); // Ostermontag 6.4. zählt in NE nur nach StPO
  });
  it('VwVG/BGG oder keine Wahl oben: der Knopf lässt den Reiter offen und nimmt Datum, Dauer und Kanton', async () => {
    for (const ferien of ['vwvg', 'bgg', null] as const) {
      const d = await seite();
      await klick(d, REITER.zpo);
      await oben.laenge(d, 12);
      if (ferien) await oben.regime(d, ferien);
      await uebernimm(d);
      expect([reiter(d), ...dauer(d)], String(ferien)).toEqual(['zpo', 12, 'tage']);
    }
  });
  it('Regime-Satz: nennt, was unten JETZT gilt, solange es vom Regime abweicht, das beim Öffnen oben stand', async () => {
    // SO, 17.3.2026, 30 Tage: nach BGG 01.05., nach ZPO 04.05. (1. Mai: SO kennt ihn nur nach ZPO/StPO/VRG).
    const d = await seite();
    const satz = () => d.querySelector('p[role="status"]')?.textContent ?? '';
    const [PARTEI, BGG, VWVG] = ['Wohnsitz/Sitz der Partei oder ihrer Vertretung', '«BGG-Stillstand (Bundesgericht)»', '«Verwaltungs-Stillstand (VwVG)»'];
    const text = (regeln: string, regime: string, kanton = '') => `Dieses Formular rechnet nach ${regeln}, nicht nach dem Fristenregime ${regime}, `
      + `das beim Öffnen oben gewählt war; das Ergebnis kann abweichen.${kanton && ` Der Kanton bedeutet hier: ${kanton}.`}`;
    await klick(d, REITER.zpo);
    await oben.start(d, '2026-03-17');
    await oben.laenge(d, 30);
    await oben.kanton(d, 'SO');
    await oben.regime(d, 'bgg');
    expect(satz()).toBe(''); // beim Öffnen stand oben noch keine Wahl
    await uebernimm(d);
    const nachZpo = text('ZPO', BGG, `Gerichtsort; dort: ${PARTEI}`);
    expect([ende(d), satz()]).toEqual(['04.05.2026', nachZpo]);
    // Fund N1 der siebten Gegenprüfung: Die BGG-Vorlage macht den Satz gegenstandslos, das Feld «Verfahrensart» wieder wahr.
    await klick(d, 'Schiedsverfahren');
    await setze(feld.vorlage(d), 'schied_bger');
    expect([ende(d), satz()]).toEqual(['01.05.2026', '']);
    await setze(feld.verfahren(d), 'ordentlich');
    expect([ende(d), satz()]).toEqual(['04.05.2026', nachZpo]);
    await klick(d, 'Materielle Frist'); // rechnet nichts
    expect(satz()).toBe('');
    await klick(d, REITER.schkg);
    expect(satz()).toBe(text('SchKG', BGG));
    await setze(feld.modus(d), 'zpo_stillstand');
    expect(satz()).toBe(text('SchKG mit dem Stillstand der ZPO', BGG));
    await suche(d, PRESETS_SCHKG.find((p) => p.infoOnly)!.label);
    expect(satz()).toBe('');
    await oben.regime(d, 'vwvg');
    await klick(d, REITER.allgemein);
    expect(satz()).toBe(text('Art. 77/78 OR', VWVG, `Erfüllungsort; dort: ${PARTEI}`));
    await setze(feld.fristart(d), 'stpo');
    expect(satz()).toBe(text('StPO', VWVG, `Wohnsitz/Sitz der Partei oder ihres Rechtsbeistands; dort: ${PARTEI}`));
    await klick(d, 'Rückwärts (spätester Tag)'); // zählt nach OR
    expect(satz()).toContain('rechnet nach Art. 77/78 OR, nicht');
    await klick(d, 'Tage zwischen zwei Daten');
    expect(satz()).toBe('');
    await oben.regime(d, 'zpo');
    await uebernimm(d);
    expect([reiter(d), satz()]).toEqual(['zpo', '']);
    await klick(d, REITER.schkg);
    expect(satz()).toBe(text('SchKG', '«Gerichtsferien (ZPO)»'));
    await setze(feld.modus(d), 'zpo_stillstand');
    expect(satz()).toBe('');
  });
  it('Regime-Satz auch, wenn die Vorlagen-Suche den Reiter wechselt: Datum und Kanton kommen dann ebenfalls von oben', async () => {
    const d = await seite();
    const satz = () => d.querySelector('p[role="status"]')?.textContent ?? '';
    await oben.start(d, '2026-03-17');
    await oben.kanton(d, 'SO');
    await oben.regime(d, 'bgg');
    await suche(d, BERUFUNG);
    expect([reiter(d), wert(feld.kanton(d)), ende(d)]).toEqual(['zpo', 'SO', '04.05.2026']);
    expect(satz()).toMatch(/^Dieses Formular rechnet nach ZPO, .* Der Kanton bedeutet hier: Gerichtsort; dort: Wohnsitz/);
    await suche(d, BGER);
    expect([ende(d), satz()]).toEqual(['01.05.2026', '']);
  });
  it('der Knopf beginnt neu: eigene Eingaben und Vorlage sind weg', async () => {
    const d = await seite();
    await klick(d, EG);
    await setze(feld.start(d), '01.02.2026');
    await setze(feld.fristart(d), 'vertraglich');
    await uebernimm(d);
    expect([wert(feld.start(d)), ...dauer(d), wert(feld.fristart(d)), gedrueckt(d, EG), ende(d)])
      .toEqual([deutsch(HEUTE), 10, 'tage', 'gesetzlich', false, '17.03.2026']);
  });
  it('oben unvollständig: der Knopf übernimmt, was dort steht; unten wird dann ebenfalls nichts gerechnet', async () => {
    for (const r of ['allgemein', 'zpo', 'schkg'] as const) {
      const d = await seite();
      if (r !== 'allgemein') await klick(d, REITER[r]);
      await setze(d.querySelectorAll('input[type="number"]')[0], '');
      expect(ende(d), r).toBe('17.03.2026');
      await uebernimm(d);
      expect(enden(d), r).toEqual([]);
      expect(Number(wert(feld.laenge(d))), r).toBe(0); // leeres Feld
    }
  });
  it('oben Wochen, Reiter SchKG (kennt keine Wochen): dieselbe Dauer in Tagen', async () => {
    const d = await seite();
    await oben.laenge(d, 2);
    await oben.einheit(d, 'wochen');
    await klick(d, REITER.schkg);
    expect([...dauer(d), ende(d)]).toEqual([14, 'tage', '23.03.2026']); // 21.3.2026 ist ein Samstag
  });
  it('RV-115 · 31.02. getippt, dann im selben Formular ein Datum übernommen: Das Feld zeigt dieses Datum, ohne Fehlertext', async () => {
    // Zustellversuch Mo 9.3.2026 + 7 Tage = 16.3. (Art. 138 Abs. 3 lit. a ZPO); das Formular bleibt dabei stehen.
    const d = await seite();
    await klick(d, REITER.zpo);
    await klickEl(d, elementeUnten(d).find((e) => e.textContent!.startsWith('Optionale Funktionen'))!);
    await setze(daten(d)[1], '09.03.2026');
    await setze(feld.start(d), '31.02.2026');
    expect([unten(d).includes('Dieses Datum gibt es nicht'), wert(feld.start(d))]).toEqual([true, '31.02.2026']);
    await klick(d, '→ als Ereignis übernehmen');
    expect([unten(d).includes('Dieses Datum gibt es nicht'), wert(feld.start(d)), ende(d)]).toEqual([false, '16.03.2026', '26.03.2026']);
  });
  it('unten 31.02. getippt, von oben übernommen: Das neue Formular zeigt das Datum von oben', async () => {
    for (const r of ['allgemein', 'zpo', 'schkg'] as const) {
      const d = await seite();
      if (r !== 'allgemein') await klick(d, REITER[r]);
      await setze(feld.start(d), '31.02.2026');
      expect([unten(d).includes('Dieses Datum gibt es nicht'), ende(d)], r).toEqual([true, undefined]);
      await uebernimm(d);
      expect([unten(d).includes('Dieses Datum gibt es nicht'), wert(feld.start(d)), ende(d)], r).toEqual([false, deutsch(HEUTE), '17.03.2026']);
    }
  });
  it('Link: seine Werte gelten, was fehlt kommt von oben; danach ändert oben nichts', async () => {
    for (const [r, search] of [['allgemein', '?s=2026-02-02&l=2&e=monate&w=1&f=1&k=GL'], ['zpo', '?e=2026-02-02&l=2&u=monate&k=GL'], ['schkg', '?e=2026-02-02&l=2&u=monate&k=GL']] as const) {
      const d = await seite(search, r === 'allgemein' ? '' : `#${r}`);
      const felder = () => [wert(feld.start(d)), ...dauer(d), wert(feld.kanton(d))];
      expect(felder(), r).toEqual(['02.02.2026', 2, 'monate', 'GL']);
      await ohneAenderung(d, async () => { await oben.start(d, '2026-03-10'); await oben.laenge(d, 12); await oben.kanton(d, 'NE'); await oben.regime(d, 'bgg'); }, r);
    }
    const d = await seite('?l=25&u=tage', '#zpo');
    expect([wert(feld.start(d)), ...dauer(d)]).toEqual([deutsch(HEUTE), 25, 'tage']);
  });
});

describe('Adresse bei Fehlermeldung: nie der letzte gerechnete Stand', () => {
  const warte = () => act(async () => { await new Promise((r) => setTimeout(r, LIVE_SYNC_DEBOUNCE_MS + 100)); });
  const adresse = () => window.location.search;
  const leereOderSetze = async (e: Element, x: string) => { await setze(e, x); if (x === '') await act(async () => { props(e).onBlur?.(); }); };
  it('leeres Datum oder ungültige Länge: Die Adresse nennt genau das, bis wieder ein Ergebnis dasteht', async () => {
    for (const r of ['allgemein', 'zpo', 'schkg'] as const) {
      const d = await seite();
      if (r !== 'allgemein') await klick(d, REITER[r]);
      for (const [f, falsch, gut, nennt] of [[feld.start, '', '17.03.2026', /[?&](e=(&|$)|sx=1)/], [feld.start, '31.02.2026', '17.03.2026', /[?&][es]=2026-02-31/], [feld.laenge, '', '12', /[?&]lx?=0/]] as const) {
        await setze(f(d), gut);
        await warte();
        expect(adresse(), r).toContain('2026-03-17');
        await leereOderSetze(f(d), falsch);
        await warte();
        expect(enden(d), r).toEqual([]);
        expect(adresse(), r).toMatch(nennt);
        expect(adresse(), r).not.toMatch(f === feld.start ? /2026-03-17/ : /[?&]l=12/);
        await setze(f(d), gut);
        await warte();
        expect(adresse(), r).toContain('2026-03-17');
      }
    }
    const d = await seite();
    await klick(d, 'Tage zwischen zwei Daten');
    await warte();
    expect(adresse()).toContain('zv=');
    await setze(daten(d)[0], '31.02.2026');
    await warte();
    expect(adresse()).toMatch(/[?&]zv=2026-02-31&zb=/);
  });
  it('SchKG, Hemmung ohne Daten: Die Adresse trägt den Haken, das Neuladen zeigt kein Ergebnis', async () => {
    const d = await seite();
    await klick(d, REITER.schkg);
    await setze(feld.start(d), '17.03.2026');
    await hake(hemmungsFeld(d)!, true);
    await warte();
    expect(adresse()).toMatch(/e=2026-03-17.*ha=1/);
    const neu = await seite(adresse(), '#schkg');
    expect([wert(feld.start(neu)), hemmungAn(neu), enden(neu)]).toEqual(['17.03.2026', true, []]);
  });
});

describe('Vorlagen «Allgemein»', () => {
  it('Runde 5 Fund 1 · «Tagesfrist» / «ohne Verschiebung» sind nie gedrückt neben Wochen, Monaten oder Jahren', async () => {
    for (const [label, soll] of [[TAGE, '10.03.2026'], [PUR, '10.03.2026']] as const) {
      for (const [weg, waehle] of wege) {
        const d = await seite();
        await oben.laenge(d, 3);
        await oben.einheit(d, 'monate');
        await oben.regime(d, 'keine');
        await uebernimm(d);
        expect(ende(d)).toBe('08.06.2026');
        await waehle(d, label);
        expect([gedrueckt(d, label), ...dauer(d), ende(d)], `${weg} ${label}`).toEqual([true, 3, 'tage', soll]); // 3 Tage: Di 10.3.
        await setze(feld.einheit(d), 'wochen');
        expect([gedrueckt(d, label), ende(d)], `${weg} ${label}`).toEqual([false, label === TAGE ? '30.03.2026' : '28.03.2026']); // Sa 28.3.
        await setze(feld.einheit(d), 'tage');
        await setze(feld.laenge(d), '30');
        expect(gedrueckt(d, label), `${weg} ${label}`).toBe(true); // keine eigene Länge
      }
    }
  });
  it('RV-117 · «1 Monat» und Tagesfrist: Das Feld zeigt «1 Tag», gerechnet wird genau das', async () => {
    const d = await seite('?s=2026-03-06&l=1&e=monate&w=1&f=1&k=ZH');
    expect(ende(d)).toBe('07.04.2026'); // 6.4. = Ostermontag
    await klick(d, TAGE);
    expect([...dauer(d), ende(d)]).toEqual([1, 'tage', '09.03.2026']);
  });
  it('RV-121 · StPO oben, Familien-Vorlage, Kantonswechsel oben: bleibt nach OR gerechnet und sagt es', async () => {
    // NE: Ostermontag 6.4. ist nur nach Art. 90 Abs. 2 StPO Feiertag → OR 6.4., StPO 7.4.
    for (const [weg, waehle] of wege) {
      const d = await seite();
      await oben.kanton(d, 'NE');
      await oben.regime(d, 'stpo');
      await uebernimm(d);
      await waehle(d, KESB);
      expect([gedrueckt(d, KESB), ende(d)], weg).toEqual([true, '06.04.2026']);
      expect(unten(d), weg).toContain(NICHT_STPO);
      await ohneAenderung(d, async () => { await oben.kanton(d, 'ZH'); await oben.laenge(d, 45); await oben.regime(d, 'keine'); }, weg);
      await setze(feld.fristart(d), 'stpo');
      expect([gedrueckt(d, KESB), ende(d), unten(d).includes(NICHT_STPO)], weg).toEqual([false, '07.04.2026', false]);
    }
  });
  it('Handänderung löst den Chip, gleiche Werte drücken ihn wieder; zweiter Klick wählt ab, die Werte bleiben', async () => {
    // Art. 546 Abs. 1 OR: 6 Monate ab 1.2.2026 = Sa 1.8.2026, Wirkungstermin ohne Verschiebung.
    const d = await seite();
    await setze(feld.start(d), '01.02.2026');
    await klick(d, EG);
    expect([gedrueckt(d, EG), ende(d)]).toEqual([true, '01.08.2026']);
    for (const [name, hin, zurueck] of [
      ['Fristart', () => setze(feld.fristart(d), 'vertraglich'), () => setze(feld.fristart(d), 'gesetzlich')],
      ['Länge', () => setze(feld.laenge(d), '7'), () => setze(feld.laenge(d), '6')],
      ['Einheit', () => setze(feld.einheit(d), 'tage'), () => setze(feld.einheit(d), 'monate')],
      ['Haken', () => hake(haken(d, 'nächster Werktag')!, true), () => hake(haken(d, 'nächster Werktag')!, false)],
    ] as const) {
      await hin();
      expect([gedrueckt(d, EG), unten(d).includes('Art. 546 Abs. 1 OR: ')], name).toEqual([false, false]);
      await zurueck();
      expect([gedrueckt(d, EG), ende(d)], name).toEqual([true, '01.08.2026']);
    }
    await klick(d, EG);
    expect([gedrueckt(d, EG), ...dauer(d), ende(d)]).toEqual([false, 6, 'monate', '01.08.2026']);
  });
  it('gleiche Werte, vier Vorlagen «1 Jahr»: gedrückt ist nur die gewählte, mit ihrem Auslöser', async () => {
    const d = await seite();
    const VATER = 'Vaterschaftsklage der Mutter – 1 Jahr';
    const KIND = 'Status-Klagen des Kindes – 1 Jahr ab Volljährigkeit';
    await klick(d, VATER);
    expect([gedrueckt(d, VATER), gedrueckt(d, KIND), unten(d).includes('Start = Geburt.')]).toEqual([true, false, true]);
    await klick(d, KIND);
    expect([gedrueckt(d, VATER), gedrueckt(d, KIND), unten(d).includes('Start = 18. Geburtstag')]).toEqual([false, true, true]);
  });
  it('Suche im offenen Reiter wirkt wie der Chip: eigenes Datum, Kanton und StPO bleiben; auch zweimal dieselbe', async () => {
    // GL 23.12.2025 + 10 Tage = Fr 2.1.2026: nach StPO kein Feiertag, nach Art. 78 OR schon (→ Mo 5.1.).
    for (const [weg, waehle] of wege) {
      const d = await seite();
      await setze(feld.start(d), '23.12.2025');
      await setze(feld.kanton(d), 'GL');
      await setze(feld.fristart(d), 'stpo');
      for (let i = 0; i < 2; i++) {
        await setze(feld.einheit(d), 'monate');
        await waehle(d, TAGE);
        expect([wert(feld.start(d)), wert(feld.kanton(d)), wert(feld.fristart(d)), ende(d)], weg).toEqual(['23.12.2025', 'GL', 'stpo', '02.01.2026']);
      }
    }
  });
  it('Familien-Vorlage nach «Vertragsfrist»: gesetzliche Frist, Samstag verschiebt (Art. 445 Abs. 3 ZGB, SR 173.110.3)', async () => {
    const d = await seite();
    await setze(feld.start(d), '11.03.2026');
    await setze(feld.fristart(d), 'vertraglich');
    expect(ende(d)).toBe('21.03.2026');
    await klick(d, VORSORGLICH);
    expect([wert(feld.fristart(d)), ende(d)]).toEqual(['gesetzlich', '23.03.2026']);
  });
  it('«Monatsfrist» legt StPO/OR nicht fest; «ohne Verschiebung» aus der Suche rechnet nach OR und sagt es', async () => {
    const d = await seite();
    await setze(feld.fristart(d), 'stpo');
    await klick(d, MONAT);
    expect([gedrueckt(d, MONAT), wert(feld.fristart(d)), unten(d).includes(NICHT_STPO)]).toEqual([true, 'stpo', false]);
    await suche(d, PUR);
    expect([gedrueckt(d, PUR), wert(feld.fristart(d)), unten(d).includes(NICHT_STPO)]).toEqual([true, 'gesetzlich', true]);
  });
});

describe('Vorlagen ZPO', () => {
  it('RV-105 · «Beschwerde ans Bundesgericht»: BGG bleibt als sichtbarer Wert, auch bei anderer Länge und nach Abwahl', async () => {
    // SO, 17.3.2026, Stillstand 29.3.–12.4. (Art. 46 BGG): 30 Tage → Fr 1.5. (nur nach ZPO/StPO/VRG Feiertag), 31 → Sa 2.5. → Mo 4.5.
    const d = await seite();
    await klick(d, REITER.zpo);
    await setze(feld.start(d), '17.03.2026');
    await suche(d, BGER);
    await setze(feld.kanton(d), 'SO');
    const stand = () => [wert(feld.vorlage(d)), wert(feld.verfahren(d)), ende(d)];
    expect(stand()).toEqual(['schied_bger', 'bgg', '01.05.2026']);
    await ohneAenderung(d, async () => { await oben.kanton(d, 'NE'); await oben.laenge(d, 20); await oben.regime(d, 'zpo'); });
    await setze(feld.laenge(d), '31');
    expect(stand()).toEqual(['', 'bgg', '04.05.2026']);
    await setze(feld.laenge(d), '30');
    expect(stand()).toEqual(['schied_bger', 'bgg', '01.05.2026']);
    await setze(feld.vorlage(d), '');
    expect(stand()).toEqual(['', 'bgg', '01.05.2026']);
    await setze(feld.verfahren(d), 'ordentlich');
    expect(stand()).toEqual(['', 'ordentlich', '04.05.2026']);
  });
  it('Phasenwechsel wählt die Vorlage ab, die Werte bleiben', async () => {
    const d = await seite();
    await klick(d, REITER.zpo);
    await suche(d, BERUFUNG);
    await klick(d, 'Schlichtung');
    expect([wert(feld.vorlage(d)), ...dauer(d), ende(d)]).toEqual(['', 30, 'tage', '21.04.2026']);
  });
  it('RV-106 · Berufung behält 30 Tage → 21.04.2026, was immer oben geschieht', async () => {
    // Stillstand 29.3.–12.4. (Art. 145 Abs. 1 lit. a ZPO): 21 Tage bis 28.3., 9 ab 13.4.
    for (const [weg, waehle] of [['Auswahl', (d: Dom) => setze(feld.vorlage(d), 'berufung')], ['Suche', (d: Dom) => suche(d, BERUFUNG)]] as const) {
      const d = await seite();
      await oben.laenge(d, 8);
      await klick(d, REITER.zpo);
      expect(dauer(d)).toEqual([8, 'tage']);
      await waehle(d);
      await ohneAenderung(d, async () => { await oben.kanton(d, 'NE'); await oben.laenge(d, 9); await oben.regime(d, 'zpo'); await oben.einheit(d, 'wochen'); }, weg);
      expect([wert(feld.vorlage(d)), ende(d)], weg).toEqual(['berufung', '21.04.2026']);
    }
  });
  it('RV-117 · Vorlage ohne eigene Dauer («Klageantwort» u. a.) lässt Länge UND Einheit stehen', async () => {
    const ohne = ZPO_PRESETS.filter((p) => p.laenge === undefined);
    expect(ohne.map((p) => p.key)).toEqual(['klageantwort', 'stellungnahme_summar', 'prosekution']);
    for (const p of ohne) {
      for (const offen of [true, false]) {
        const d = await seite();
        await oben.laenge(d, 3);
        await oben.einheit(d, 'monate');
        if (offen) await klick(d, REITER.zpo);
        await suche(d, p.label);
        expect([wert(feld.vorlage(d)), ...dauer(d)], p.key).toEqual([p.key, 3, 'monate']);
        if (p.verfahren === 'ordentlich') expect(ende(d)).toBe('22.06.2026');
        await setze(feld.laenge(d), '20');
        await setze(feld.einheit(d), 'tage');
        expect(wert(feld.vorlage(d)), p.key).toBe(p.key);
        await setze(feld.natur(d), 'gesetzlich');
        expect(wert(feld.vorlage(d)), p.key).toBe('');
      }
    }
  });
  it('Arrestprosekution (ohne Hinweis-Regel): nach geänderter Länge steht der Gerichtshinweis auf «hingewiesen», nie auf einem verborgenen Wert', async () => {
    const d = await seite();
    await klick(d, REITER.zpo);
    await setze(feld.verfahren(d), 'summarisch');
    await hake(haken(d, 'Gericht hat hingewiesen')!, false);
    await suche(d, 'Arrestprosekution durch Klage – 10 Tage');
    expect(haken(d, 'Gericht hat hingewiesen')).toBeNull();
    await setze(feld.laenge(d), '11');
    expect(props(haken(d, 'Gericht hat hingewiesen')!).checked).toBe(true);
  });
});

describe('Vorlagen SchKG', () => {
  const rechtsvorschlagUndKlage = async (d: Dom) => {
    await hake(haken(d, 'Stillstand im Rechtsvorschlags- und Klageverfahren')!, true);
    const felder = () => daten(d).slice(1, 5);
    for (const [i, x] of ['10.03.2026', '20.03.2026', '01.04.2026', '30.04.2026'].entries()) await setze(felder()[i], x);
  };
  it('Runde 5 Fund 2 · Konkursbegehren Wechselbetreibung: Der zweite Zeitraum bleibt, gleich in welcher Reihenfolge geändert wird', async () => {
    // Art. 188 Abs. 2 SchKG: beide Zeiten «fallen nicht in Berechnung»: Di 7.4. + 11 + 30 Tage = Mo 18.5.2026.
    for (const [name, tun, soll] of [
      ['Rechtsnatur', (d: Dom) => setze(feld.natur(d), 'klagefrist'), '18.05.2026'],
      ['Rechtsnatur hin und zurück', async (d: Dom) => { await setze(feld.natur(d), 'klagefrist'); await setze(feld.natur(d), 'verwirkung'); }, '18.05.2026'],
      ['Regime', (d: Dom) => setze(feld.modus(d), 'kein'), '18.05.2026'],
      ['Länge hin und zurück', async (d: Dom) => { await setze(feld.laenge(d), '2'); await setze(feld.laenge(d), '1'); }, '18.05.2026'],
      ['Abwahl', (d: Dom) => setze(feld.vorlage(d), ''), '18.05.2026'],
      ['Phase', (d: Dom) => klick(d, 'Arrest'), '18.05.2026'],
    ] as const) {
      for (const zuerst of [false, true]) {
        if (zuerst && !['Rechtsnatur', 'Regime'].includes(name)) continue;
        const d = await seite();
        await klick(d, REITER.schkg);
        await suche(d, 'Konkursbegehren Wechselbetreibung – 1 Monat');
        if (zuerst) await tun(d);
        await rechtsvorschlagUndKlage(d);
        expect(ende(d), name).toBe('18.05.2026');
        if (!zuerst) await tun(d);
        expect([ende(d), unten(d).includes('Nur bei Bewilligung – Klageverfahren')], name).toEqual([soll, true]);
      }
    }
  });
  it('RV-121 · Konkursbegehren 15 Monate → 07.06.2027, was immer oben geschieht', async () => {
    const d = await seite();
    await klick(d, REITER.schkg);
    await suche(d, 'Konkursbegehren – Verwirkung – 15 Monate');
    await ohneAenderung(d, async () => { await oben.einheit(d, 'wochen'); await oben.laenge(d, 5); await oben.kanton(d, 'NE'); await oben.regime(d, 'schkg'); });
    expect([wert(feld.vorlage(d)), ende(d)]).toEqual(['konkursbegehren_verwirkung', '07.06.2027']);
  });
  it('Doppelfrist: Ein anderes Regime lässt beide Fristen stehen (Art. 116 und 154 SchKG geben sie ohne Rücksicht darauf vor)', async () => {
    // «Frühestens» = Tag nach Ablauf: Di 7.4. → Mi 8.4.2026.
    const d = await seite();
    await klick(d, REITER.schkg);
    for (const [label, key] of [[FAUST, 'pfandverwertung_faust'], ['Verwertungsbegehren bewegliche Sachen – frühestens 1 Monat / spätestens 1 Jahr', 'verwertung_beweglich']]) {
      await suche(d, label);
      expect([wert(feld.vorlage(d)), enden(d)]).toEqual([key, ['08.04.2026', '08.03.2027']]); // 7.3.2027 = So
      await setze(feld.modus(d), 'kein');
      expect([wert(feld.vorlage(d)), wert(feld.modus(d)), enden(d)]).toEqual([key, 'kein', ['08.04.2026', '08.03.2027']]);
    }
  });
  it('Doppelfrist: Die Hemmung wirkt bei Art. 88 SchKG nur auf die Jahresfrist («diese Frist»), bei Art. 154 auf beide («diese Fristen»)', async () => {
    // Stillstand 16.–25.3.2026 (10 Tage). Art. 88: 20 Tage laufen Fr 27.3. ab (ungehemmt), frühestens Mo 30.3.; 1 Jahr =
    // 7.3.2027 + 10. Art. 154: 1 Monat läuft Fr 17.4. ab (7.4. + 10), frühestens Mo 20.4.; 1 Jahr ebenso 17.3.2027.
    for (const [key, soll] of [['fortsetzungsbegehren', ['30.03.2026', '17.03.2027']], ['pfandverwertung_faust', ['20.04.2026', '17.03.2027']]] as const) {
      const d = await seite();
      await klick(d, REITER.schkg);
      await suche(d, PRESETS_SCHKG.find((p) => p.key === key)!.label);
      await setze(feld.modus(d), 'kein');
      await hake(hemmungsFeld(d)!, true);
      await setze(daten(d)[1], '16.03.2026');
      await setze(daten(d)[2], '25.03.2026');
      expect(enden(d), key).toEqual(soll);
    }
  });
  it('Abwahl ohne Eingaben zur Hemmung: Die Regel fällt auf Art. 88/166 SchKG zurück', async () => {
    const d = await seite();
    await klick(d, REITER.schkg);
    for (const ab of [() => setze(feld.vorlage(d), ''), () => klick(d, 'Arrest')]) {
      await suche(d, 'Konkursbegehren Wechselbetreibung – 1 Monat');
      expect(haken(d, HEMMUNG_LABEL[2])).not.toBeNull();
      await ab();
      expect([!!haken(d, HEMMUNG_LABEL[0]), !!haken(d, HEMMUNG_LABEL[2])]).toEqual([true, false]);
    }
  });
  it('Link kann keine Hemmung einschalten, die seine Vorlage nicht kennt; auch nicht, wenn die Dauer abweicht', async () => {
    // Art. 116 Abs. 2 SchKG (15 bzw. 16 Monate) kennt keinen Stillstand.
    const q = PRESET_INDEX.find((x) => x.key === 'schkg:verwertung_lohn')!.query;
    for (const [l, soll] of [[15, '07.06.2027'], [16, '07.07.2027']] as const) {
      const d = await seite(`${q.replace('l=15', `l=${l}`)}&e=2026-03-07&ha=1&hv=2026-03-10&hb=2026-03-20`, '#schkg');
      expect([hemmungAn(d), enden(d)], String(l)).toEqual([false, [soll]]);
    }
  });
  it('Override und «Betreibungshandlung» sind das Regime-Feld: Vorlage bleibt gewählt; nach anderer Länge oder Abwahl gilt das Regime weiter', async () => {
    const d = await seite();
    await klick(d, REITER.schkg);
    await suche(d, 'Nachträglicher Rechtsvorschlag – 10 Tage');
    await setze(feld.override(d), 'zpo_stillstand');
    expect([wert(feld.vorlage(d)), wert(feld.modus(d)), wert(feld.override(d))]).toEqual(['rechtsvorschlag_nachtraeglich', 'zpo_stillstand', 'zpo_stillstand']);
    await setze(feld.laenge(d), '9');
    expect([wert(feld.vorlage(d)), wert(feld.modus(d)), feld.override(d)]).toEqual(['', 'zpo_stillstand', undefined]);
    const bh = PRESETS_SCHKG.find((p) => p.modusBeiBetreibungshandlung === 'schkg_betreibungsferien')!;
    await suche(d, bh.label);
    await hake(haken(d, 'Angefochten ist eine Betreibungshandlung')!, true);
    expect([wert(feld.vorlage(d)), wert(feld.modus(d))]).toEqual([bh.key, 'schkg_betreibungsferien']);
    await setze(feld.vorlage(d), '');
    expect(wert(feld.modus(d))).toBe('schkg_betreibungsferien');
  });
  it('Info-Vorlage: es wird nichts gerechnet, auch nach geändertem Regime-Feld', async () => {
    const d = await seite();
    await klick(d, REITER.schkg);
    const info = PRESETS_SCHKG.find((p) => p.infoOnly)!;
    await suche(d, info.label);
    await setze(feld.modus(d), 'kein');
    expect([wert(feld.vorlage(d)), enden(d)]).toEqual([info.key, []]);
  });
  it('Hemmung von Hand neben einer Vorlage, die keine kennt: wird nicht verschluckt, wenn die Dauer wieder passt', async () => {
    const d = await seite();
    await klick(d, REITER.schkg);
    await suche(d, 'Verwertungsbegehren Lohn – bis 15 Monate');
    await setze(feld.laenge(d), '16');
    await hake(haken(d, 'Hemmung der Verwirkungsfrist')!, true);
    await setze(daten(d)[1], '10.03.2026');
    await setze(daten(d)[2], '20.03.2026');
    await setze(feld.laenge(d), '15');
    expect([wert(feld.vorlage(d)), ende(d)]).toEqual(['', '18.06.2027']); // Mo 7.6.2027 + 11 Tage = Fr 18.6.
  });
  it('Link: abweichende Dauer → Vorlage nicht gewählt; Doppelfrist-Link mit alter Dauer daneben rechnet beide Fristen; Override bleibt', async () => {
    const link = (key: string) => PRESET_INDEX.find((x) => x.key === key)!.query;
    const rv = link('schkg:rechtsvorschlag');
    expect(wert(feld.vorlage(await seite(rv, '#schkg')))).toBe('rechtsvorschlag');
    expect(wert(feld.vorlage(await seite(rv.replace('u=tage', 'u=monate'), '#schkg')))).toBe('');
    expect(wert(feld.vorlage(await seite(rv.replace('l=10', 'l=25'), '#schkg')))).toBe('');
    expect(enden(await seite(`${link('schkg:pfandverwertung_faust')}&u=tage&l=10`, '#schkg'))).toHaveLength(2);
    const o = await seite(`${link('schkg:rechtsvorschlag_nachtraeglich')}&o=zpo_stillstand`, '#schkg');
    expect([wert(feld.vorlage(o)), wert(feld.override(o))]).toEqual(['rechtsvorschlag_nachtraeglich', 'zpo_stillstand']);
  });
  it('jede Vorlage über die Suche: gewählt, und ihre Dauer steht im Feld', async () => {
    const d = await seite();
    await klick(d, REITER.schkg);
    for (const p of PRESETS_SCHKG) {
      await suche(d, p.label);
      expect([wert(feld.vorlage(d)), enden(d).length], p.key).toEqual([p.key, p.infoOnly ? 0 : p.wartefrist ? 2 : 1]);
      if (p.laenge) expect(dauer(d), p.key).toEqual([p.laenge, p.einheit]);
    }
  });
});

// ── Zufallsfolgen ───────────────────────────────────────────────────────────────────────────────
const SEED = Number(process.env.FRISTEN_SEED ?? 20261225);
const FOLGEN = Number(process.env.FRISTEN_FOLGEN ?? 150);
const SCHRITTE = 14;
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
/** Angaben der Vorlagen aus den Tabellen, je Reiter als Vergleich mit den sichtbaren Feldern. */
function vorgabeSteht(d: Dom, key: string): boolean {
  const [l, e] = dauerOderNichts(d);
  if (reiter(d) === 'allgemein') {
    const fam = FAM_STATUS_PRESETS.find((p) => p.key === key);
    const [we, ft] = [!!props(haken(d, 'nächster Werktag')!).checked, !!props(haken(d, 'zusätzlich')!).checked];
    const art = wert(feld.fristart(d));
    if (fam) return l === fam.laenge && e === fam.einheit && art === 'gesetzlich' && we === !fam.ohneVerschiebung && ft === we;
    if (key === 'monatsfrist_or') return l === 1 && e === 'monate' && we && ft && art !== 'vertraglich';
    return e === 'tage' && (key === 'tagesfrist' ? we && ft : !we && !ft && art !== 'stpo');
  }
  if (reiter(d) === 'zpo') {
    const p = ZPO_PRESETS.find((x) => x.key === key)!;
    return (p.laenge == null || (l === p.laenge && e === p.einheit)) && wert(feld.natur(d)) === p.fristnatur
      && wert(feld.verfahren(d)) === (p.engine ?? p.verfahren) && (!p.hinweispflichtEntfaellt || props(haken(d, 'Gericht hat hingewiesen') ?? d.body).checked !== false);
  }
  const p = PRESETS_SCHKG.find((x) => x.key === key)!;
  if (p.infoOnly) return true;
  const m = wert(feld.modus(d));
  const regime = m === p.modus || !!p.modusUmstritten || !!p.wartefrist || m === p.modusBeiBetreibungshandlung;
  const hemmungFrei = !!p.hemmungMoeglich || !hemmungAn(d);
  if (l === undefined) return regime; // gewählte Doppelfrist: Dauer und Natur stehen nicht als Felder da
  const { laenge, einheit } = p.verwirkung ?? p;
  return regime && hemmungFrei && l === laenge && e === einheit && wert(feld.natur(d)) === p.fristnatur;
}
/** Fristenden aus der Engine, nur mit dem gerechnet, was unten sichtbar ist. */
function soll(d: Dom): string[] {
  const start = iso(feld.start(d));
  const [laenge, einheit] = dauerOderNichts(d) as [number, Einheit];
  const kantonFeld = feld.kanton(d);
  const kanton = kantonFeld ? wert(kantonFeld) as Kanton : undefined;
  if (!/^\d{4}-\d\d-\d\d$/.test(start) || start === '2026-02-31' || (laenge !== undefined && !(laenge > 0))) return [];
  if (reiter(d) === 'allgemein') {
    const art = wert(feld.fristart(d));
    return [berechneAllgemeineFrist({
      start, laenge, einheit, kanton, kontext: art === 'stpo' ? 'stpo' : 'allgemein', fristart: art === 'vertraglich' ? 'vertraglich' : 'gesetzlich',
      wochenendeVerschieben: !!props(haken(d, 'nächster Werktag')!).checked, feiertageVerschieben: !!props(haken(d, 'zusätzlich')!).checked,
    }).endDatum];
  }
  if (reiter(d) === 'zpo') {
    const verfahren = String(wert(feld.verfahren(d)));
    if (verfahren === 'bgg') return [berechneBggVwvgFrist({ regime: 'bgg', ereignis: start, laenge, einheit, kanton: kanton! }).diesAdQuem];
    const gericht = haken(d, 'Gericht hat hingewiesen');
    return [berechneFrist({
      ereignis: start, laenge, einheit, kanton: kanton!, verfahren: verfahren as ZpoVerfahren, fristnatur: wert(feld.natur(d)) as ZpoFristnatur,
      ...(gericht ? { gerichtshinweisStillstand: !!props(gericht).checked } : {}),
      ...(ZPO_PRESETS.find((p) => p.key === gezeigt(d))?.hinweispflichtEntfaellt ? { hinweispflichtEntfaellt: true } : {}),
    }).diesAdQuem];
  }
  const p = PRESETS_SCHKG.find((x) => x.key === gezeigt(d));
  if (p?.infoOnly) return [];
  const zwei = unten(d).includes('Nur bei Bewilligung – Klageverfahren');
  const [v1, b1, v2, b2] = hemmungAn(d) ? daten(d).slice(1, zwei ? 5 : 3).map(iso) : [];
  if (hemmungAn(d) && (!v1 || !b1 || (zwei && !v2 !== !b2))) return [];
  const art154 = !!haken(d, HEMMUNG_LABEL[1]);
  const ausloeser = [...new Set(PRESETS_SCHKG.map((x) => x.ausloeser))].sort((a, b) => b.length - a.length)
    .find((a) => unten(d).includes(`Auslösendes Ereignis (Datum)${a}`) || feld.start(d).closest('div.space-y-1, div')!.parentElement!.textContent!.includes(a)) ?? '';
  const rechne = (f: { laenge: number; einheit: string }, fristnatur: string, mitHemmung: boolean) => berechneSchkgFrist({
    ereignis: start, laenge: f.laenge, einheit: f.einheit as SchkgEinheit, kanton: kanton!, modus: wert(feld.modus(d)) as SchkgModus,
    fristnatur: fristnatur as SchkgFristnatur, ausloeser, hemmungNorm: zwei ? 'art188' : art154 ? 'art154' : undefined,
    ...(mitHemmung && v1 ? { hemmungVon: v1, hemmungBis: b1, ...(v2 ? { hemmung2Von: v2, hemmung2Bis: b2 } : {}) } : {}),
  }).diesAdQuem;
  return p?.wartefrist ? [rechne(p.wartefrist, 'wartefrist', art154), rechne(p.verwirkung!, 'verwirkung', true)]
    : [rechne({ laenge, einheit }, String(wert(feld.natur(d))), true)];
}

describe('Zufallsfolgen', () => {
  it(`${FOLGEN} Folgen zu ${SCHRITTE} Schritten (Seed ${SEED}): I–IV gelten nach jedem Schritt`, { timeout: 600_000 }, async () => {
    const r = zufall(SEED);
    const aus = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
    const zahl = { oben: 0, unten: 0, mitVorlage: 0, geloest: 0, hemmung: 0, wieder: 0 };
    const DATEN = ['2026-03-07', '2026-03-17', '2025-12-23', '2026-02-01', '2026-07-10'];
    const KT = ['ZH', 'NE', 'SO', 'GL'] as const;
    for (let f = 0; f < FOLGEN; f++) {
      const d = await seite();
      let gewaehlt = '';
      const spur: string[] = [];
      const steht = { start: HEUTE, laenge: 10, einheit: 'tage' as Einheit, kanton: 'ZH' as Kanton, ferien: null as Ferien | null };
      const frisch = () => { // IV
        const schkgWochen = reiter(d) === 'schkg' && steht.einheit === 'wochen';
        expect([iso(feld.start(d)), Number(wert(feld.laenge(d))), wert(feld.einheit(d)), wert(feld.kanton(d)), gezeigt(d)], spur.join(' | '))
          .toEqual([steht.start, schkgWochen ? 7 * steht.laenge : steht.laenge, schkgWochen ? 'tage' : steht.einheit, steht.kanton, '']);
        if (reiter(d) === 'allgemein') expect(wert(feld.fristart(d)), spur.join(' | ')).toBe(steht.ferien === 'stpo' ? 'stpo' : 'gesetzlich');
        gewaehlt = '';
      };
      for (let s = 0; s < SCHRITTE; s++) {
        const w = r();
        if (w < 0.3) { // oben
          zahl.oben++;
          await ohneAenderung(d, async () => {
            const was = aus(['start', 'laenge', 'einheit', 'kanton', 'ferien', 'leer'] as const);
            if (was === 'start') await oben.start(d, steht.start = aus(DATEN));
            else if (was === 'laenge') await oben.laenge(d, steht.laenge = aus([1, 3, 10, 30]));
            else if (was === 'leer') { await setze(d.querySelectorAll('input[type="number"]')[0], ''); steht.laenge = 0; }
            else if (was === 'kanton') await oben.kanton(d, steht.kanton = aus(KT));
            else if (was === 'einheit') await oben.einheit(d, steht.einheit = aus(steht.ferien === 'schkg' ? ['tage', 'monate', 'jahre'] : ['tage', 'wochen', 'monate', 'jahre']));
            else {
              await oben.regime(d, steht.ferien = aus(['keine', 'stpo', 'zpo', 'schkg', 'vwvg', 'bgg'] as const));
              if (steht.ferien === 'schkg' && steht.einheit === 'wochen') steht.einheit = 'tage';
            }
            spur.push(`oben ${was} ${JSON.stringify(steht)}`);
          }, spur.join(' | ')); // I
        } else if (w < 0.37) {
          spur.push('Knopf');
          await uebernimm(d);
          const ziel = { keine: 'allgemein', stpo: 'allgemein', zpo: 'zpo', schkg: 'schkg' }[steht.ferien as string];
          if (ziel) expect(reiter(d)).toBe(ziel);
          frisch();
        } else if (w < 0.42) {
          const ziel = aus(['allgemein', 'zpo', 'schkg'] as const);
          const neu = ziel !== reiter(d);
          spur.push(`Reiter ${ziel}`);
          await klick(d, REITER[ziel]);
          if (neu) frisch();
        } else if (w < 0.62) { // Vorlage über Suche, Chip oder Auswahl
          const e = aus(PRESET_INDEX.filter((x) => r() < 0.3 || x.regime === reiter(d)));
          const key = e.key.slice(e.key.indexOf(':') + 1);
          const chip = e.regime === 'allgemein' && reiter(d) === 'allgemein' && r() < 0.5 ? knopf(d, e.label) : undefined;
          spur.push(`${chip ? 'Chip' : 'Suche'} ${e.key}`);
          const ab = chip && gezeigt(d) === key;
          if (chip) await klickEl(d, chip); else await suche(d, e.label);
          gewaehlt = ab ? '' : key;
          expect(gezeigt(d), spur.join(' | ')).toBe(gewaehlt);
        } else if (w < 0.66 && reiter(d) !== 'allgemein') {
          spur.push('Vorlage leer');
          await setze(feld.vorlage(d), '');
          gewaehlt = '';
        } else { // Feld unten
          zahl.unten++;
          const dauerDa = !!feld.laenge(d);
          const wahl: [string, () => Promise<void>][] = [
            ['Datum', () => setze(feld.start(d), deutsch(aus(DATEN)))],
            ...(feld.kanton(d) ? [['Kanton', () => setze(feld.kanton(d), aus(KT))] as [string, () => Promise<void>]] : []),
            ...(dauerDa ? [
              ['Länge', () => setze(feld.laenge(d), aus(['', '1', '10', '15', '30']))],
              ['Einheit', () => setze(feld.einheit(d), aus(['tage', 'monate', 'jahre']))],
            ] as [string, () => Promise<void>][] : []),
            ...(reiter(d) === 'allgemein' ? [
              ['Fristart', () => setze(feld.fristart(d), aus(['gesetzlich', 'vertraglich', 'stpo']))],
              ...(wert(feld.fristart(d)) === 'stpo' ? [] : [['Haken', () => hake(haken(d, aus(['nächster Werktag', 'zusätzlich']))!, r() < 0.5)]]),
            ] as [string, () => Promise<void>][] : reiter(d) === 'zpo' ? [
              ['Verfahren', () => setze(feld.verfahren(d), aus(['ordentlich', 'summarisch', 'schlichtung']))],
              ['Natur', () => setze(feld.natur(d), aus(['gesetzlich', 'gerichtlich']))],
              ...(haken(d, 'Gericht hat hingewiesen') ? [['Gerichtshinweis', () => hake(haken(d, 'Gericht hat hingewiesen')!, r() < 0.5)]] : []),
            ] as [string, () => Promise<void>][] : [
              ['Regime', () => setze(feld.modus(d), aus(['schkg_betreibungsferien', 'zpo_stillstand', 'kein', 'schkg_wechsel']))],
              ...(dauerDa ? [['Natur', () => setze(feld.natur(d), aus(['frist', 'verwirkung', 'klagefrist', 'wartefrist']))]] : []),
              ...(hemmungsFeld(d) ? [['Hemmung', async () => {
                await hake(hemmungsFeld(d)!, r() < 0.8);
                if (!hemmungAn(d)) return;
                const n = unten(d).includes('Nur bei Bewilligung – Klageverfahren') ? 4 : 2;
                for (const [i, x] of ['10.03.2026', '20.03.2026', '01.04.2026', '30.04.2026'].slice(0, n).entries()) await setze(daten(d)[i + 1], x);
                zahl.hemmung++;
              }]] : []),
            ] as [string, () => Promise<void>][]),
          ];
          const [name, tun] = aus(wahl);
          const vorher = gezeigt(d);
          await tun();
          spur.push(`unten ${name}`);
          if (vorher && !gezeigt(d)) zahl.geloest++;
          if (!vorher && gezeigt(d)) zahl.wieder++;
        }
        const wo = spur.join(' | ');
        expect(enden(d), wo).toEqual(soll(d)); // II
        const zeigt = gezeigt(d);
        if (zeigt) { zahl.mitVorlage++; expect(zeigt, wo).toBe(gewaehlt); }
        if (gewaehlt) expect(vorgabeSteht(d, gewaehlt), wo).toBe(zeigt === gewaehlt); // III
      }
    }
    // Die Folgen erreichen, was sie prüfen sollen.
    for (const [k, n] of Object.entries(zahl)) expect(n, k).toBeGreaterThan(k === 'wieder' ? 0 : k === 'hemmung' ? 10 : 50);
  });
});
