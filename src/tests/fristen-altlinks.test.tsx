// @vitest-environment node
// ─── RECHTSLOGIK · Fristenrechner: Links aus der Zeit vor der Entkoppelung (#1465) ergeben dasselbe wie damals ─────
//
// Fixture src/tests/fixtures/fristen-altlinks.json, auf dem Stand von `origin/main` bda934518 (25.12.2026), nach #1489 neu erzeugt: Dort
// bedient der Erzeuger das Formular, nimmt den geteilten Link, öffnet ihn und hält das Ergebnis fest. BGG und fp= gab es nur
// in der Adresse nach der Suche, ohne Datum; dort hängt der Erzeuger Datum und Kanton an. Neu erzeugen nur auf einem Stand von vor #1465:
//   git worktree add --detach <ordner> bda934518; diese Datei und fristenSeite.helfer.ts dorthin kopieren;
//   FRISTEN_ALTLINKS_SCHREIBEN=1 npx vitest run src/tests/fristen-altlinks.test.tsx
import { describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PRESET_INDEX } from '../lib/presetIndex';
import {
  type Dom, REITER, type Reiter, daten, enden, feld, hake, haken, HEMMUNG_LABEL, hemmungAn, hemmungsFeld, klick, klickEl, seite, setze, suche, unten,
} from './fristenSeite.helfer';

vi.mock('../lib/liveUrlSync', async (orig) => ({ ...await orig<object>(), planeLiveSync: () => undefined }));
vi.mock('../components/LinkTeilenButton', () => ({ LinkTeilenButton: (p: { query: () => string }) => <button type="button" data-link={p.query()}>Link teilen</button> }));

type Ergebnis = { enden: string[]; erstreckt?: string; regel?: string; normen: string[] };
type Fall = { name: string; reiter: Reiter; link: string } & Ergebnis;
const DATEI = join(__dirname, 'fixtures', 'fristen-altlinks.json');

function lies(d: Dom): Ergebnis {
  const block = [...d.querySelectorAll('[id^="lc-ergebnis"]')].filter((e) => e.id !== 'lc-ergebnis-einfach').map((e) => e.textContent).join(' ');
  return {
    enden: enden(d),
    erstreckt: /Nach Erstreckung: (?:\S+, )?(\d\d\.\d\d\.\d{4})/.exec(unten(d))?.[1],
    regel: hemmungAn(d) ? HEMMUNG_LABEL.find((l) => haken(d, l)) : undefined, // welche Regel rechnet
    normen: [...new Set([...block.matchAll(/Art\. \d+[a-z]?(?: Abs\. \d+(?:bis|ter)?)?/g)].map((m) => m[0]))].sort(),
  };
}

type Schritt = (d: Dom) => Promise<unknown>;
const START = '07.03.2026';
const v = (key: string): Schritt => (d) => suche(d, PRESET_INDEX.find((x) => x.key === key)!.label);
const start = (x = START): Schritt => (d) => setze(feld.start(d), x);
const f = (was: 'laenge' | 'einheit' | 'kanton' | 'modus' | 'natur' | 'verfahren' | 'override' | 'fristart' | 'vorlage', x: string): Schritt => (d) => setze(feld[was](d), x);
const k = (text: string): Schritt => (d) => klick(d, text);
const h = (text: string, an: boolean): Schritt => (d) => hake(haken(d, text)!, an);
const hemmung = (...tage: string[]): Schritt => async (d) => {
  await hake(hemmungsFeld(d)!, true);
  for (const [i, x] of tage.entries()) await setze(daten(d)[i + 1], x);
};
const zeit = (text: string, ...tage: string[]): Schritt => async (d) => {
  await hake(haken(d, text)!, true);
  for (const [i, x] of tage.entries()) await setze(daten(d).at(i - tage.length)!, x);
};
const EINS = ['10.03.2026', '20.03.2026'], ZWEI = [...EINS, '01.04.2026', '30.04.2026'];
const auf: Schritt = (d) => klickEl(d, [...d.querySelectorAll('button')].find((b) => b.textContent!.trim().startsWith('Optionale Funktionen'))!);
const DOPPEL = ['fortsetzungsbegehren', 'verwertung_beweglich', 'verwertung_grundstueck', 'pfandverwertung_faust', 'pfandverwertung_grund'];

const FAELLE: [Reiter, string, Schritt[]][] = [
  // SchKG
  ['schkg', 'ohne Vorlage', [start()]],
  ['schkg', 'ohne Vorlage, 3 Monate, NE, ZPO-Stillstand', [start(), f('laenge', '3'), f('einheit', 'monate'), f('kanton', 'NE'), f('modus', 'zpo_stillstand')]],
  ['schkg', 'ohne Vorlage, Hemmung', [start(), f('laenge', '1'), f('einheit', 'jahre'), hemmung(...EINS)]],
  ['schkg', 'ohne Vorlage, Rechtsstillstand', [start(), zeit('Schuldnerbezogener Rechtsstillstand', ...EINS)]],
  ...DOPPEL.flatMap((p): [Reiter, string, Schritt[]][] => [
    ['schkg', `Doppelfrist ${p}`, [v(`schkg:${p}`), start()]],
    ['schkg', `Doppelfrist ${p}, Regime kein`, [v(`schkg:${p}`), start(), f('modus', 'kein')]],
    ['schkg', `Doppelfrist ${p}, Regime ZPO`, [v(`schkg:${p}`), start('10.07.2026'), f('modus', 'zpo_stillstand')]],
  ]),
  ...['fortsetzungsbegehren', 'pfandverwertung_faust', 'pfandverwertung_grund'].flatMap((p): [Reiter, string, Schritt[]][] => [
    ['schkg', `Doppelfrist ${p}, Hemmung`, [v(`schkg:${p}`), start(), hemmung(...EINS)]],
    ['schkg', `Doppelfrist ${p}, Hemmung, Regime kein`, [v(`schkg:${p}`), start(), hemmung(...EINS), f('modus', 'kein')]],
  ]),
  ['schkg', 'Art. 188, ohne Hemmung', [v('schkg:konkursbegehren_wechsel'), start()]],
  ['schkg', 'Art. 188, ein Zeitraum', [v('schkg:konkursbegehren_wechsel'), start(), hemmung(...EINS)]],
  ['schkg', 'Art. 188, zwei Zeiträume', [v('schkg:konkursbegehren_wechsel'), start(), hemmung(...ZWEI)]],
  ['schkg', 'Art. 188, zwei Zeiträume, Klagefrist', [v('schkg:konkursbegehren_wechsel'), start(), hemmung(...ZWEI), f('natur', 'klagefrist')]],
  ['schkg', 'Art. 188, zwei Zeiträume, abgewählt', [v('schkg:konkursbegehren_wechsel'), start(), hemmung(...ZWEI), f('vorlage', '')]],
  ['schkg', 'Art. 188, zwei Zeiträume, Phase gewechselt', [v('schkg:konkursbegehren_wechsel'), start(), hemmung(...ZWEI), k('Nachlass')]],
  ['schkg', 'Art. 166, Hemmung', [v('schkg:konkursbegehren_verwirkung'), start(), hemmung(...EINS)]],
  ['schkg', 'Art. 116 Abs. 2', [v('schkg:verwertung_lohn'), start()]],
  ['schkg', 'Vorlage, andere Länge', [v('schkg:rechtsvorschlag'), start('20.07.2026'), f('laenge', '12')]],
  ['schkg', 'Vorlage, dann abgewählt', [v('schkg:rechtsvorschlag_nachtraeglich'), start('10.07.2026'), f('vorlage', '')]],
  ['schkg', 'Override', [v('schkg:rechtsvorschlag_nachtraeglich'), start('10.07.2026'), f('override', 'schkg_betreibungsferien')]],
  ['schkg', 'Betreibungshandlung ja', [v('schkg:beschwerde_aufsicht'), start('10.07.2026'), h('Angefochten ist eine Betreibungshandlung', true)]],
  ['schkg', 'Wechselbetreibung mit Rechtsstillstand', [v('schkg:rechtsvorschlag_wechsel'), start('13.07.2026'), zeit('Schuldnerbezogener Rechtsstillstand', '15.07.2026', '25.07.2026')]],
  // ZPO
  ...['ordentlich', 'vereinfacht', 'familienrecht', 'klagefrist_klagebewilligung', 'schlichtung', 'summarisch', 'rechtsmittel_summarisch']
    .map((x): [Reiter, string, Schritt[]] => ['zpo', `Verfahren ${x}`, [start(), f('laenge', '30'), f('verfahren', x)]]),
  ['zpo', 'summarisch ohne Gerichtshinweis', [start(), f('verfahren', 'summarisch'), f('laenge', '30'), h('Gericht hat hingewiesen', false)]],
  ['zpo', 'ordentlich, verborgener Gerichtshinweis', [start(), f('laenge', '30'), f('verfahren', 'summarisch'), h('Gericht hat hingewiesen', false), f('verfahren', 'ordentlich')]],
  ['zpo', '3 Monate, NE', [start(), f('laenge', '3'), f('einheit', 'monate'), f('kanton', 'NE')]],
  ['zpo', 'gewöhnliche Post', [start('10.07.2026'), (d) => setze(d.querySelector('option[value="gewoehnliche_post"]')!.parentElement!, 'gewoehnliche_post')]],
  ['zpo', 'Mindermeinung', [start(), f('einheit', 'monate'), f('laenge', '1'), auf, (d) => setze(d.querySelector('option[value="mindermeinung"]')!.parentElement!, 'mindermeinung')]],
  ['zpo', 'Erstreckung', [start(), f('natur', 'gerichtlich'), auf, h('Erstreckung berechnen', true)]],
  ['zpo', 'verborgene Erstreckung', [start(), f('natur', 'gerichtlich'), auf, h('Erstreckung berechnen', true), f('natur', 'gesetzlich')]],
  ...['berufung', 'berufung_summar', 'klageantwort', 'arrestprosekution', 'stellungnahme_summar']
    .map((x): [Reiter, string, Schritt[]] => ['zpo', `Vorlage ${x}`, [v(`zpo:${x}`), start()]]),
  ['zpo', 'Vorlage berufung, andere Länge', [v('zpo:berufung'), start(), f('laenge', '31')]],
  ['zpo', 'BGG, Adresse', [v('zpo:schied_bger')]],
  // Allgemein
  ['allgemein', 'ohne Vorlage', [start()]],
  ...PRESET_INDEX.filter((x) => x.regime === 'allgemein').map((x): [Reiter, string, Schritt[]] => ['allgemein', `Vorlage ${x.key}`, [v(x.key), start()]]),
  ['allgemein', 'StPO, GL, Berchtoldstag', [start('23.12.2025'), f('kanton', 'GL'), f('fristart', 'stpo')]],
  ['allgemein', '3 Monate, NE', [start(), f('laenge', '3'), f('einheit', 'monate'), f('kanton', 'NE')]],
  ['allgemein', 'Familien-Vorlage, Adresse', [v('allgemein:kesb_beschwerde')]],
  ['allgemein', 'StPO, NE', [start('27.03.2026'), f('kanton', 'NE'), f('fristart', 'stpo')]],
  ['allgemein', 'Vertragsfrist', [start('11.03.2026'), f('fristart', 'vertraglich')]],
  ['allgemein', 'ohne Feiertage', [start('25.03.2026'), h('zusätzlich', false)]],
  ['allgemein', 'ohne Verschiebung', [start('11.03.2026'), h('zusätzlich', false), h('nächster Werktag', false)]],
  ['allgemein', '2 Wochen, SO', [start('17.04.2026'), f('laenge', '2'), f('einheit', 'wochen'), f('kanton', 'SO')]],
  ['allgemein', '1 Jahr', [start(), f('laenge', '1'), f('einheit', 'jahre')]],
];

const hash = (r: Reiter) => (r === 'allgemein' ? '' : `#${r}`);

if (process.env.FRISTEN_ALTLINKS_SCHREIBEN === '1') {
  it('schreibt die Fixture', { timeout: 300_000 }, async () => {
    const aus: Fall[] = [];
    for (const [reiter, name, schritte] of FAELLE) {
      const d = await seite();
      if (reiter !== 'allgemein') await klick(d, REITER[reiter]);
      for (const s of schritte) await s(d);
      const block = d.querySelector(`[id="lc-ergebnis-${reiter}"]`);
      const link = name.includes('Adresse') ? `${window.location.search}&${reiter === 'zpo' ? 'e' : 's'}=2026-03-17&k=SO` : block!.querySelector('[data-link]')!.getAttribute('data-link')!;
      aus.push({ name, reiter, link, ...lies(await seite(link, hash(reiter))) });
    }
    writeFileSync(DATEI, `[\n${aus.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`);
  });
} else {
  const faelle: Fall[] = existsSync(DATEI) ? JSON.parse(readFileSync(DATEI, 'utf8')) : [];
  describe('Alte Links', () => {
    it('je Formular mindestens 20, darunter Doppelfrist, Art. 154, Art. 188 und BGG', () => {
      for (const r of ['schkg', 'zpo', 'allgemein']) expect(faelle.filter((x) => x.reiter === r).length, r).toBeGreaterThanOrEqual(20);
      expect(faelle.map((x) => [x.reiter, x.name])).toEqual(FAELLE.map(([r, name]) => [r, name]));
    });
    for (const { name, reiter, link, ...soll } of faelle) {
      it(`${reiter}: ${name}`, async () => { expect(JSON.parse(JSON.stringify(lies(await seite(link, hash(reiter)))))).toEqual(soll); });
    }
  });
}
