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
import { RechnerErbteilung } from '../pages/RechnerErbteilung';
import { RechnerInkassoStrecke } from '../pages/RechnerInkassoStrecke';
import { RechnerKuendigung } from '../pages/RechnerKuendigung';
import { RechnerMietrecht } from '../pages/RechnerMietrecht';
import { RechnerTagerechner } from '../pages/RechnerTagerechner';
import { RechnerTeuerung } from '../pages/RechnerTeuerung';
import { RechnerVerjaehrung } from '../pages/RechnerVerjaehrung';
import { RechnerVerzugszins } from '../pages/RechnerVerzugszins';
import { afterEach, describe, expect, it } from 'vitest';
import { BEKANNTE_FEHLER, BEKANNTER_FEHLER_TITEL, bekannteFehlerFuer, bekannterFehlerZeile, bekannteFehlerTextblock, type BekannterFehler } from '../lib/bekannteFehler';
import { ALLE_KARTEN } from '../lib/startseiteConfig';
import { BekannteFehlerRahmen } from '../components/BekannterFehler';
import { ErgebnisBlock } from '../components/ErgebnisBlock';
import { buildPdfModel, modelText, type PdfDocConfig } from '../lib/pdf/pdfModel';
import { alleQuellen, liesOhneKommentare, rel } from './appDateien';

const FB = readFileSync(join(__dirname, '..', '..', 'plan', 'FEHLERBESTAND.md'), 'utf8');
const BEREICH_5 = FB.slice(FB.indexOf('\n## 5 · '), FB.indexOf('\n## 6 · '));
const WERKZEUGE = Object.keys(BEKANNTE_FEHLER);

// DEKLARIERTE ÄNDERUNG (25.12.2026, §6.3): Mit RV-06, RV-33, RV-40 und RV-44 (Mietrecht, Kündigung) war die Liste
// leer; seit 26.12.2026 steht dort die Lohnfortzahlung (RV-282, RV-284, RV-285). Anzeige und Vereinigung prüfen darum Beispiel-Einträge, die nur im einzelnen Test in der Liste stehen.
const LISTE = BEKANNTE_FEHLER as Record<string, readonly BekannterFehler[]>;
const beispiel = (eintraege: Record<string, readonly BekannterFehler[]>) => { Object.assign(LISTE, eintraege); };
afterEach(() => { for (const w of Object.keys(LISTE)) if (!WERKZEUGE.includes(w)) delete LISTE[w]; });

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
  // DEKLARIERTE ÄNDERUNG (RV-21, RV-111, RV-131, RV-134, 25.12.2026, §6.3): SG/AI/AR, Handelsgericht BE/SG und VS erste Instanz sind behoben.
  // DEKLARIERTE ÄNDERUNG (RV-22, 25.12.2026, §6.3): zehn Deutschschweizer Kantone rechnen eigene Tarife; offen bleiben sechs.
  // DEKLARIERTE ÄNDERUNG (RV-22, 25.12.2026, §6.3): auch FR, TI, VD, NE, GE und JU rechnen eigene Tarife; RV-22 ist behoben.
  // DEKLARIERTE ÄNDERUNG (RV-18, 25.12.2026, §6.3): Höchstbetrag plus Prozentsatz (SO, BL) ist gerechnet; RV-18 ist auch beim Notariat behoben (RV-96, RV-97).
  it('Prozesskosten: kein bekannter Fehler mehr offen', () => {
    expect(BEKANNTE_FEHLER).not.toHaveProperty('prozesskosten');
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
    beispiel({ 'beispiel-a': [{ fb: 'RV-901', text: 'Beispiel.' }] });
    const html = block(['beispiel-a']);
    expect(html).toContain(BEKANNTER_FEHLER_TITEL);
    expect(html).toContain('role="status"');
    expect(html).toContain('lc-notice-danger');
    expect(html).toContain('(RV-901)');
    expect(block(['notariat-grundbuch'])).not.toContain(BEKANNTER_FEHLER_TITEL);
    expect(html.indexOf(BEKANNTER_FEHLER_TITEL)).toBeLessThan(html.indexOf('<p>Ergebnis</p>'));
  });

  // DEKLARIERTE ÄNDERUNG (RV-22, RV-18, 25.12.2026, §6.3): alle Fehler des Prozesskosten-Rechners sind behoben.
  it('Prozesskosten: kein Hinweis mehr am Ergebnis', () => {
    expect(block(['prozesskosten'])).not.toContain(BEKANNTER_FEHLER_TITEL);
  });

  it.each([
    ['RV-282', ['nur der Franken-Betrag', '4200 statt 28 200', '12 000 statt 2000']],
    ['RV-285', ['Nur bei Teil-Arbeitsunfähigkeit', '6000 bei Lohnausfall 4800', '12 000 bei 14 400']],
    ['RV-284', ['Nur bei Unfall', '80 % des Lohns für die 2 Karenztage']],
  ])('Lohnfortzahlung: %s steht mit den Zahlen der Fehlerbestand-Zeile am Ergebnis', (fb, teile) => {
    const html = block(['lohnfortzahlung']);
    const zeile = BEREICH_5.split('\n').find((z) => z.startsWith(`| ${fb} |`))!;
    expect(html).toContain(`(${fb})`);
    for (const t of teile) expect(html).toContain(t);
    for (const t of teile.slice(1)) expect(zeile).toContain(t);
  });

  it('ohne Rahmen und bei Werkzeug ohne Eintrag: kein Hinweis', () => {
    expect(block([])).not.toContain(BEKANNTER_FEHLER_TITEL);
    for (const w of ['verzugszins', 'verjaehrung']) expect(block([w])).not.toContain(BEKANNTER_FEHLER_TITEL);
    expect(block([])).not.toContain('data-bekannter-fehler');
  });

  it('verschachtelte Rahmen vereinigen sich ohne Doppel', () => {
    const a = { fb: 'RV-901', text: 'Beispiel.' }, b = { fb: 'RV-902', text: 'Zweites Beispiel.' };
    beispiel({ 'beispiel-a': [a], 'beispiel-b': [a, b] });
    const html = block(['beispiel-a', 'beispiel-b']);
    expect(html.split('(RV-901)').length - 1).toBe(1);
    expect(html).toContain('(RV-902)');
    expect(bekannteFehlerFuer(['beispiel-a', 'beispiel-b'])).toEqual([a, b]);
    for (const w of ['streitwert', 'bgg-fristen', 'zustaendigkeit', 'mietrecht', 'kuendigung-sperrfristen']) expect(bekannteFehlerFuer([w]), w).toEqual([]);
  });
});

describe('WARNHINWEIS · echte Seiten (Vorgabewerte tragen schon ein Ergebnis)', () => {
  const seite = (C: () => ReactElement, pfad: string) => renderToString(
    <LocaleProvider><MemoryRouter initialEntries={[pfad]}><C /></MemoryRouter></LocaleProvider>);

  it('echte Seite zeigt den Eintrag ihres Werkzeugs am Ergebnis', () => {
    beispiel({ mietrecht: [{ fb: 'RV-901', text: 'Beispiel.' }] });
    expect(seite(RechnerMietrecht, '/rechner/mietrecht')).toContain('(RV-901)');
  });

  it('Mietrecht, Kündigung (B+C), Tagerechner und Verjährung rechnen und tragen keinen Hinweis mehr', () => {
    // RV-103 behoben (Voll-Formular und Permalink kennen den StPO-Kontext): der Tagerechner trägt keinen Warnhinweis mehr.
    expect(seite(RechnerTagerechner, '/rechner/tagerechner')).not.toContain(BEKANNTER_FEHLER_TITEL);
    for (const [C, pfad] of [
      [RechnerMietrecht, '/rechner/mietrecht'],
      [RechnerKuendigung, '/rechner/kuendigung#kuendigung'],
      [RechnerVerjaehrung, '/rechner/verjaehrung'],
    ] as const) {
      const html = seite(C, pfad);
      expect(html, pfad).toContain('id="lc-ergebnis');
      expect(html, pfad).not.toContain(BEKANNTER_FEHLER_TITEL);
    }
  });

  it('Verzugszins, Inkasso-Strecke, Teuerung und Erbteilung rechnen und tragen keinen Hinweis mehr (RV-08, RV-29, RV-38, RV-80 behoben)', () => {
    for (const [C, pfad] of [
      [RechnerVerzugszins, '/rechner/verzugszins'],
      [RechnerInkassoStrecke, '/rechner/inkasso-strecke'],
      [RechnerTeuerung, '/rechner/teuerung'],
      [RechnerErbteilung, '/rechner/erbteilung'],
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

  it('Lohnfortzahlung: PDF und Kopie nennen alle drei Einträge', () => {
    const fehler = bekannteFehlerFuer(['lohnfortzahlung']);
    const pdf = modelText(buildPdfModel({ ...cfg, bekannteFehler: { titel: BEKANNTER_FEHLER_TITEL, eintraege: fehler.map(bekannterFehlerZeile) } }, jetzt));
    for (const fb of ['RV-282', 'RV-284', 'RV-285']) {
      expect(pdf).toContain(`(${fb})`);
      expect(bekannteFehlerTextblock(fehler).join()).toContain(`(${fb})`);
    }
  });
});
