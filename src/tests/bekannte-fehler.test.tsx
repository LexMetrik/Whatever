// WARNHINWEIS (ROADMAP JETZT 3): «Bekannter Fehler – Ergebnis nicht verwenden».
// Sonden: (1) jede Karten-id der Datendatei existiert im Katalog und ist gebaut,
// (2) jede FB-ID steht als offene R-Zeile in plan/FEHLERBESTAND.md Bereich 5 —
// wird sie dort gelöscht oder als erledigt markiert, wird diese Sonde rot und
// verlangt das Entfernen hier (JETZT 4), (3) jede Karten-id ist auf einer Seite
// verdrahtet, (4) Hinweis, PDF-Modell und Vereinigung verschachtelter Rahmen.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement } from 'react';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { LocaleProvider } from '../components/locale';
import { RechnerInkassoStrecke } from '../pages/RechnerInkassoStrecke';
import { RechnerKuendigung } from '../pages/RechnerKuendigung';
import { RechnerMietrecht } from '../pages/RechnerMietrecht';
import { RechnerZpo } from '../pages/RechnerZpo';
import { RechnerSchkg } from '../pages/RechnerSchkg';
import { RechnerErbFristen } from '../pages/RechnerErbFristen';
import { RechnerTagerechner } from '../pages/RechnerTagerechner';
import { RechnerTeuerung } from '../pages/RechnerTeuerung';
import { RechnerVerjaehrung } from '../pages/RechnerVerjaehrung';
import { RechnerVerzugszins } from '../pages/RechnerVerzugszins';
import { describe, expect, it } from 'vitest';
import { BEKANNTE_FEHLER, BEKANNTER_FEHLER_TITEL, bekannteFehlerFuer } from '../lib/bekannteFehler';
import { ALLE_KARTEN } from '../lib/startseiteConfig';
import { BekannteFehlerRahmen } from '../components/BekannterFehler';
import { ErgebnisBlock } from '../components/ErgebnisBlock';
import { buildPdfModel, modelText, type PdfDocConfig } from '../lib/pdf/pdfModel';
import { alleQuellen, liesOhneKommentare, rel } from './appDateien';

const FB = readFileSync(join(__dirname, '..', '..', 'plan', 'FEHLERBESTAND.md'), 'utf8');
const BEREICH_5 = FB.slice(FB.indexOf('\n## 5 · '), FB.indexOf('\n## 6 · '));
const WERKZEUGE = Object.keys(BEKANNTE_FEHLER);

describe('WARNHINWEIS · Datendatei', () => {
  it('Bereich 5 wurde gefunden (sonst prüft die FB-Sonde ins Leere, §6.7)', () => {
    expect(BEREICH_5.length).toBeGreaterThan(1000);
    expect(BEREICH_5).toContain('| RV-17 |');
  });

  it('jede Karten-id existiert im Katalog und ist gebaut (nicht «geplant»)', () => {
    const katalog = new Map(ALLE_KARTEN.map((k) => [k.id, k.status]));
    const fehlend = WERKZEUGE.filter((w) => !katalog.has(w));
    const geplant = WERKZEUGE.filter((w) => katalog.get(w) === 'geplant');
    expect(fehlend, 'Karten-id nicht in startseiteConfig').toEqual([]);
    expect(geplant, 'Warnhinweis an einer ungebauten Karte').toEqual([]);
  });

  it('jede FB-ID ist eine offene R-Zeile in FEHLERBESTAND.md Bereich 5', () => {
    const probleme: string[] = [];
    for (const [w, liste] of Object.entries(BEKANNTE_FEHLER)) {
      expect(liste.length, `${w}: leere Liste — Schlüssel löschen`).toBeGreaterThan(0);
      for (const { fb } of liste) {
        // Identitäts-Treffer mit Wortgrenze: die ganze erste Zelle, nicht ein Substring.
        const zeile = BEREICH_5.split('\n').find((z) => z.startsWith(`| ${fb} |`));
        if (!zeile) { probleme.push(`${w}: ${fb} fehlt in Bereich 5`); continue; }
        const zellen = zeile.split('|').map((z) => z.trim());
        // zellen: ['', Nr, Kl., Klartext, Beispiel, offen?, David?, Posten, '']
        if (zellen[2] !== 'R') probleme.push(`${w}: ${fb} ist nicht Klasse R`);
        if (!/^ja\b/.test(zellen[5])) probleme.push(`${w}: ${fb} nicht mehr offen («${zellen[5]}»)`);
      }
    }
    expect(probleme).toEqual([]);
  });

  // DEKLARIERTE ÄNDERUNG (RV-22 Teil b, 24.12.2026, §6.3): SZ, SG, AI, AR, GR und BE haben eigene Tarife; offen bleiben die übrigen Kantone.
  // DEKLARIERTE ÄNDERUNG (25.12.2026, §6.3): VS Rechtsmittel nach Art. 19 und 35 LTar nachgeprüft.
  it('RV-22: nennt die nachgeprüften Kantone, dass die übrigen ungeprüft sind, und die Handelsgerichte BE und SG', () => {
    const { text } = BEKANNTE_FEHLER.prozesskosten.find((e) => e.fb === 'RV-22')!;
    expect(text).toContain('Nur BE, LU, UR, SZ, OW, AR, AI, SG und GR sind auf eigene kantonale Tarife nachgeprüft, in VS nur das Rechtsmittelverfahren.');
    expect(text).toContain('In den übrigen Kantonen wird, wo der Rechner abweicht, ein Faktor auf den ordentlichen Tarif gerechnet; ob das stimmt, ist noch nicht nachgeprüft.');
    expect(text).toContain('Für die Handelsgerichte BE und SG zeigt der Rechner den ordentlichen Tarif statt des eigenen.');
  });

  it('RV-21: nur noch die Verfahren ohne eingerechnete Erhöhung; RV-23 ist behoben und nicht mehr gewarnt', () => {
    const text = BEKANNTE_FEHLER.prozesskosten.find((e) => e.fb === 'RV-21')!.text;
    expect(text).toContain('Im vereinfachten Verfahren und im Rechtsmittelverfahren, in AR auch im summarischen Verfahren');
    expect(BEKANNTE_FEHLER.prozesskosten.some((e) => e.fb === 'RV-23')).toBe(false);
  });

  it('RV-131: nennt für VS, erste Instanz, den falschen Gebührenrahmen, den MwSt-Aufschlag und den fehlenden SchKG-Rahmen', () => {
    const { text } = BEKANNTE_FEHLER.prozesskosten.find((e) => e.fb === 'RV-131')!;
    expect(text).toContain('Ohne Streitwert zeigt der Rechner im summarischen Verfahren eine Gerichtsgebühr von CHF 280–9600 statt CHF 90–4800 (Art. 18 LTar).');
    expect(text).toContain('schlägt er auf Wunsch die MwSt. auf die Parteientschädigung, obwohl sie darin schon enthalten ist (Art. 27 Abs. 5 LTar)');
    expect(text).toContain('Parteientschädigung von CHF 250–3300 (Art. 33 LTar)');
  });

  it('RV-134: nennt für VS, Berufung im summarischen Verfahren ohne Endurteil, den richtigen und den falsch gezeigten Rahmen (zu tief, zu eng, zu hoch)', () => {
    const { text } = BEKANNTE_FEHLER.prozesskosten.find((e) => e.fb === 'RV-134')!;
    expect(text).toContain('gilt für die Parteientschädigung CHF 440–4400 (Art. 32 Abs. 2, 34 und 35 Abs. 1 LTar)');
    expect(text).toContain('bei 2000 Streitwert CHF 220–560 (zu tief), bei 20 000 CHF 1160–1600 (zu eng), bei 1 Mio CHF 13 240–16 480 (zu hoch)');
  });

  it('jede Karten-id ist auf einer Seite verdrahtet (BekannteFehlerRahmen)', () => {
    const quellen = alleQuellen()
      .map((p) => ({ p: rel(p), q: liesOhneKommentare(p) }))
      .filter(({ q }) => q.includes('BekannteFehlerRahmen'));
    const unverdrahtet = WERKZEUGE.filter((w) =>
      !quellen.some(({ q }) => q.includes(`werkzeug="${w}"`) || q.includes(`'${w}'`)));
    expect(unverdrahtet).toEqual([]);
  });
});

describe('WARNHINWEIS · Anzeige', () => {
  const block = (werkzeuge: string[]) => {
    let knoten = <ErgebnisBlock><p>Ergebnis</p></ErgebnisBlock>;
    for (const w of [...werkzeuge].reverse()) knoten = <BekannteFehlerRahmen werkzeug={w}>{knoten}</BekannteFehlerRahmen>;
    return renderToStaticMarkup(knoten);
  };

  it('zeigt Titel, Rolle und FB-IDs im Ergebnisblock vor dem Ergebnis', () => {
    const html = block(['notariat-grundbuch']);
    expect(html).toContain(BEKANNTER_FEHLER_TITEL);
    expect(html).toContain('role="status"');
    expect(html).toContain('lc-notice-danger');
    for (const id of ['RV-82']) expect(html).toContain(`(${id})`);
    expect(html.indexOf(BEKANNTER_FEHLER_TITEL)).toBeLessThan(html.indexOf('<p>Ergebnis</p>'));
  });

  it('Prozesskosten: RV-170 (Instanzenzug zählt eine Schlichtung mit, die nach Art. 198 ZPO entfällt) steht am Ergebnis', () => {
    expect(block(['prozesskosten'])).toMatch(/Gesamtbetrag ist dann um die Kosten der Schlichtung zu hoch.*\(RV-170\)/);
  });

  it('ohne Rahmen und bei Werkzeug ohne Eintrag: kein Hinweis', () => {
    expect(block([])).not.toContain(BEKANNTER_FEHLER_TITEL);
    expect(block(['verjaehrung'])).not.toContain(BEKANNTER_FEHLER_TITEL);
    expect(block([])).not.toContain('data-bekannter-fehler');
  });

  it('verschachtelte Rahmen vereinigen sich ohne Doppel (Streitwert + eingebetteter BGG-Fristenrechner)', () => {
    // RV-49/52/53/103 (Tagerechner) sind behoben; am Tagerechner steht kein Eintrag mehr. RV-26 steht an beiden Werkzeugen.
    // DEKLARIERTE ÄNDERUNG (25.12.2026, §6.3): RV-28 behoben; die Vereinigung prüft RV-33/79 (Zuständigkeit) mit.
    const bgg = block(['streitwert', 'bgg-fristen', 'zustaendigkeit']);
    expect(bgg.split('(RV-26)').length - 1).toBe(1);
    expect(bgg).toContain('(RV-33)');
    const ids = bekannteFehlerFuer(['streitwert', 'bgg-fristen', 'zustaendigkeit']).map((f) => f.fb);
    expect(ids).toEqual(['RV-26', 'RV-33', 'RV-79']);
  });
});

describe('WARNHINWEIS · echte Seiten (Vorgabewerte tragen schon ein Ergebnis)', () => {
  const seite = (C: () => ReactElement, pfad: string) => renderToString(
    <LocaleProvider><MemoryRouter initialEntries={[pfad]}><C /></MemoryRouter></LocaleProvider>);

  it('Mietrecht, Kündigung (B+C) zeigen ihre Fehler; Tagerechner und Verjährung (ohne Eintrag) nicht', () => {
    const miete = seite(RechnerMietrecht, '/rechner/mietrecht');
    for (const id of ['RV-06', 'RV-33', 'RV-40']) expect(miete).toContain(`(${id})`);
    // RV-103 behoben (Voll-Formular und Permalink kennen den StPO-Kontext): der Tagerechner trägt keinen Warnhinweis mehr.
    expect(seite(RechnerTagerechner, '/rechner/tagerechner')).not.toContain(BEKANNTER_FEHLER_TITEL);
    const kuend = seite(RechnerKuendigung, '/rechner/kuendigung#kuendigung');
    for (const id of ['RV-33', 'RV-44']) expect(kuend).toContain(`(${id})`);
    const verj = seite(RechnerVerjaehrung, '/rechner/verjaehrung');
    expect(verj).toContain('id="lc-ergebnis');
    expect(verj).not.toContain(BEKANNTER_FEHLER_TITEL);
  });

  // RV-156: nur auf den Seiten mit «Ereignis-Fristen»; die im Tagerechner eingebetteten Formulare teilen sich die Adresse mit keinem Block.
  it('RV-156: ZPO-, SchKG-, Erbfristen und Kündigung warnen vor dem Neuladen und nennen den Ausweg; der Tagerechner nicht', () => {
    for (const [C, pfad] of [
      [RechnerZpo, '/rechner/zpo-fristen'], [RechnerSchkg, '/rechner/schkg-fristen'], [RechnerErbFristen, '/rechner/erb-fristen'],
      [RechnerKuendigung, '/rechner/kuendigung#kuendigung'],
    ] as const) {
      const html = seite(C, pfad);
      expect(html, pfad).toContain('(RV-156)');
      expect(html, pfad).toContain('mit «Link teilen» sichern');
      expect(html.includes('Feiertagen des falschen Kantons'), pfad).toBe(C !== RechnerKuendigung); // dort fragt der Block keinen Kanton ab
    }
    for (const w of ['zpo-fristen', 'schkg-fristen']) expect(bekannteFehlerFuer(['tagerechner', w]).map((f) => f.fb)).not.toContain('RV-156');
  });

  it('Verzugszins, Inkasso-Strecke und Teuerung rechnen und tragen keinen Hinweis mehr (RV-29, RV-80 behoben)', () => {
    for (const [C, pfad] of [
      [RechnerVerzugszins, '/rechner/verzugszins'],
      [RechnerInkassoStrecke, '/rechner/inkasso-strecke'],
      [RechnerTeuerung, '/rechner/teuerung'],
    ] as const) {
      const html = seite(C, pfad);
      expect(html, pfad).toContain('id="lc-ergebnis');
      expect(html, pfad).not.toContain(BEKANNTER_FEHLER_TITEL);
    }
  });
});

describe('WARNHINWEIS · PDF', () => {
  const cfg: PdfDocConfig = {
    title: 'Test', domain: 'test', fileBase: 'Test', inputs: { Betrag: 'CHF 100.00' },
    sections: [{ titel: 'Ergebnis', ergebnis: { status: 'ok', ergebnis: 'CHF 1.00', rechenweg: [], normverweise: [], warnungen: [], annahmen: [] } }],
    disclaimer: 'Keine Rechtsberatung.',
  };
  const jetzt = new Date(2026, 9, 11, 12, 0);

  it('ohne Feld byte-gleich zum bisherigen Modell, mit Feld Hinweisbox direkt unter dem Kopf', () => {
    const ohne = buildPdfModel(cfg, jetzt);
    expect(JSON.stringify(buildPdfModel({ ...cfg, bekannteFehler: undefined }, jetzt))).toBe(JSON.stringify(ohne));
    const mit = buildPdfModel({ ...cfg, bekannteFehler: { titel: BEKANNTER_FEHLER_TITEL, eintraege: ['Grundpfand falsch. (RV-19)'] } }, jetzt);
    expect(mit.blocks[1]).toMatchObject({ art: 'hinweisbox', ton: 'warn' });
    expect(modelText(mit)).toContain('(RV-19)');
    expect(mit.blocks.length).toBe(ohne.blocks.length + 2);
  });
});
