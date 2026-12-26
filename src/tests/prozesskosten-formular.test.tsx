// ─── Formular ZPO-Kosten und GebV SchKG: Vorgabe, Hand-Wahl, Bundesgericht (RV-28, RV-149) ──
// Echtes React in linkedom (Stil entscheid-erw-entprellung.test.tsx): die Hand-Wahl ist
// Zustand über mehrere Eingaben, ein statisches Rendern sähe sie nicht. Soll: Art. 243 ZPO
// (1.7.2026), Art. 62 Abs. 2 BGG (1.4.2026), Art. 48 GebV SchKG (1.1.2026).
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { parseHTML } from 'linkedom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '../components/locale';
import { ProzesskostenForm } from '../components/forms/ProzesskostenForm';
import { GebvKostenForm } from '../components/forms/GebvKostenForm';

// PDF-Konfiguration abgreifen: der Export muss dieselben Texte tragen wie die Karte (§5).
let pdf = '';
let link = () => '';
vi.mock('../components/ErgebnisExport', () => ({ ErgebnisExport: (p: { pdf: unknown; query: () => string }) => { pdf = JSON.stringify(p.pdf); link = p.query; return null; } }));

let root: Root | null = null;
let doc: Document;

async function oeffnen(form: ReactElement, search: string) {
  const { window: w, document } = parseHTML('<!doctype html><html><body><div id="app"></div></body></html>');
  doc = document as unknown as Document;
  vi.stubGlobal('window', Object.assign(w, { location: { search, pathname: '/', href: `http://localhost/${search}` } }));
  vi.stubGlobal('document', document);
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(doc.getElementById('app')!);
  await act(async () => root!.render(<LocaleProvider><MemoryRouter>{form}</MemoryRouter></LocaleProvider>));
}
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.unstubAllGlobals();
});

const feld = (name: string) => doc.querySelector<HTMLSelectElement>(`select[aria-label="${name}"]`);
/** Gewählte Option, wie React sie gesetzt hat. */
const wert = (name: string) => [...feld(name)!.querySelectorAll('option')].find((o) => o.selected)?.value;
/** Ruft den Handler des Elements direkt: linkedom kennt für `select` kein natives `change` mit Wert. */
const props = (el: Element) => (el as unknown as Record<string, { onChange?: (e: unknown) => void; onClick?: () => void }>)[Object.keys(el).find((k) => k.startsWith('__reactProps$'))!];
const waehle = (name: string, value: string) => act(async () => props(feld(name)!).onChange!({ target: { value } }));
const tippe = (value: string) => act(async () => props(doc.querySelector('input[placeholder="z. B. 50\'000"]')!).onChange!({ target: { value } }));
const klick = (text: string) => act(async () => props([...doc.querySelectorAll('button')].find((b) => b.textContent!.startsWith(text))!).onClick!());
const haken = (text: string) => act(async () => props([...doc.querySelectorAll('label')].find((l) => l.textContent!.includes(text))!.querySelector('input')!).onChange!({ target: { checked: true } }));
const text = () => doc.body.textContent!.replace(/\s+/g, ' ');

describe('Prozesskosten: Verfahrensart', () => {
  it('Vorgabe folgt Streitwert und Materie, solange nichts gewählt ist', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=50000');
    expect(wert('Verfahrensart')).toBe('ordentlich');
    await waehle('Materie', 'gleichstellung');
    expect(wert('Verfahrensart')).toBe('vereinfacht');
    expect(text()).toContain('Art. 243 Abs. 2 lit. a ZPO');
    await waehle('Materie', 'miete_pacht');
    expect(wert('Verfahrensart')).toBe('ordentlich');
    expect(text()).toContain('Kündigungsschutz');
    expect(text()).not.toContain('Gewählt ist «');
  });
  it('Hand-Wahl bleibt bei späteren Eingaben, mit Hinweis; «Vorgabe übernehmen» löst sie', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=20000');
    expect(wert('Verfahrensart')).toBe('vereinfacht');
    await waehle('Verfahrensart', 'ordentlich');
    expect(text()).toContain('Gewählt ist «Ordentliches Verfahren», die Vorgabe wäre «Vereinfachtes Verfahren');
    expect(pdf).toContain('Gewählt ist «Ordentliches Verfahren»');
    await waehle('Materie', 'gleichstellung');
    expect(wert('Verfahrensart')).toBe('ordentlich');
    await klick('Vorgabe übernehmen');
    expect(wert('Verfahrensart')).toBe('vereinfacht');
    expect(text()).not.toContain('Gewählt ist «');
  });
  // Vorgabe und Hand-Wahl unterscheiden sich in jedem Zustand mit Feld: eine gelöschte Wahl fiele auf.
  it('Hand-Wahl bleibt beim Wechsel der Instanz, auch über Bundes- und Handelsgericht', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=20000');
    await waehle('Verfahrensart', 'ordentlich');
    await waehle('Instanz', 'rechtsmittel');
    expect(wert('Verfahrensart der Vorinstanz')).toBe('ordentlich');
    for (const instanz of ['bundesgericht', 'handelsgericht', 'erstinstanz']) await waehle('Instanz', instanz);
    expect(wert('Verfahrensart')).toBe('ordentlich');
    expect(text()).toContain('Gewählt ist «Ordentliches Verfahren»');
  });
  it('Hand-Wahl bleibt bei geändertem und gelöschtem Streitwert', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=50000');
    await waehle('Verfahrensart', 'vereinfacht');
    await tippe('80000');
    expect(wert('Verfahrensart')).toBe('vereinfacht');
    await tippe('');
    expect(wert('Verfahrensart')).toBe('vereinfacht');
    await tippe('60000');
    expect(wert('Verfahrensart')).toBe('vereinfacht');
    expect(text()).toContain('Gewählt ist «Vereinfachtes Verfahren');
    expect(pdf).toContain('"Verfahrensart":"Vereinfachtes Verfahren');
  });
  it('nicht vermögensrechtlich: Vorgabe ordentlich, auch mit eingegebenem Streitwert (Abs. 1)', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=20000&nv=1');
    expect(wert('Verfahrensart')).toBe('ordentlich');
    expect(text()).toContain('In nicht vermögensrechtlichen Streitigkeiten gilt das ordentliche Verfahren');
  });
  it('Miete über 30 000: abgesetzter Hinweis sagt, was zu wählen ist; danach nicht mehr', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=50000&ma=miete_pacht');
    expect([...doc.querySelectorAll('.lc-notice[role="status"]')].map((n) => n.textContent).join()).toContain('(Art. 243 Abs. 2 lit. c ZPO). Dann bitte «Vereinfachtes Verfahren» wählen.');
    await waehle('Verfahrensart', 'vereinfacht');
    expect(text()).not.toContain('Dann bitte «Vereinfachtes Verfahren» wählen');
    // Wer dem Rat folgt, bekommt keine Warnung; zurück zur Vorgabe bleibt möglich, PDF und Link tragen die Wahl.
    expect(doc.querySelector('.lc-notice-warn[role="status"]')).toBeNull();
    for (const t of [text(), pdf]) expect(t).toContain('Gewählt ist das vereinfachte Verfahren. Es gilt hier nur, wenn');
    expect(link()).toContain('vf=vereinfacht');
    await waehle('Verfahrensart', 'summarisch');
    expect(doc.querySelector('.lc-notice-warn[role="status"]')?.textContent).toContain('die Vorgabe wäre «Ordentliches Verfahren»');
    await waehle('Verfahrensart', 'vereinfacht');
    await klick('Vorgabe übernehmen');
    expect(wert('Verfahrensart')).toBe('ordentlich');
  });
  it('Rechtsmittel: das Streitwert-Feld sagt, welcher Streitwert für die Verfahrensart zählt', async () => {
    const zusatz = 'für die Verfahrensart zählt der Streitwert vor der Vorinstanz';
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=50000');
    expect(text()).not.toContain(zusatz);
    await waehle('Instanz', 'rechtsmittel');
    expect(text()).toContain(zusatz);
  });
  it('Schlichtung mit Instanzenzug: Verfahrensart steht beim Instanzenzug, wirkt auf die Rechnung und reist im Link', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=LU&sw=20000&ph=schlichtung');
    expect(text()).not.toContain('Vorgabe nach Streitwert');
    await klick('Gesamtkosten über den Instanzenzug');
    expect(feld('Verfahrensart')).toBeNull();
    for (const t of [text(), pdf]) {
      expect(t).toContain('Verfahrensart des Instanzenzugs, Vorgabe nach Streitwert und Materie: Bis CHF 30 000');
      expect(t).toContain('Verfahrensart der kantonalen Gerichte in dieser Rechnung: Vereinfachtes Verfahren');
      expect(t).not.toContain('selbst wählen');
    }
    const gesamt = () => /Gesamt: [^(U]*/.exec(text())![0];
    const vereinfacht = gesamt();
    await waehle('Verfahrensphase', 'entscheid');
    await waehle('Verfahrensart', 'ordentlich');
    await waehle('Verfahrensphase', 'schlichtung');
    expect(text()).toContain('Für den Instanzenzug gewählt ist «Ordentliches Verfahren»');
    expect(text()).toContain('in dieser Rechnung: Ordentliches Verfahren.');
    expect(gesamt()).not.toBe(vereinfacht);
    expect(link()).toContain('vf=ordentlich');
  });
  it('geteilter Link mit vf gilt als Hand-Wahl', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=20000&vf=ordentlich');
    expect(wert('Verfahrensart')).toBe('ordentlich');
    expect(text()).toContain('Gewählt ist «Ordentliches Verfahren»');
  });
});

describe('Prozesskosten: Sicherheit und Bundesgericht', () => {
  it('Schlichtung gewählt, dann Bundesgericht: Entscheid, Art. 62 BGG statt Art. 99 ZPO', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=50000&ph=schlichtung&ma=datenschutz');
    expect(text()).toContain('Schlichtungstarif');
    expect(text()).toContain('Art. 48 GebV SchKG (Art. 96 Abs. 1 ZPO'); // Querverweis Bundestarif (RV-28)
    await waehle('Instanz', 'bundesgericht');
    await klick('Sicherheit für die Parteientschädigung (Art. 62 BGG)');
    expect(text()).toContain('keinen festen Wohnsitz hat oder nachweislich zahlungsunfähig ist');
    for (const t of [text(), pdf]) expect(t).not.toMatch(/Schlichtungstarif|Schlichtungsverfahren|Art\. 99/);
    expect(pdf).toContain('Gründe nach Art. 62 Abs. 2 BGG');
  });
  it('allgemein bis 30 000: die Karte nennt den offenen Punkt der Kinderbelange', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=20000');
    await klick('Sicherheit für die Parteientschädigung');
    expect(text()).toContain('dürfte auch bis CHF 30 000 keine Sicherheit zu leisten sein');
  });
  it('Ausschlusstext steht einmal', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=50000&ma=mitwirkung');
    await klick('Sicherheit für die Parteientschädigung');
    expect(text().split('Keine Sicherheit für die Parteientschädigung').length - 1).toBe(1);
  });
});

describe('Prozesskosten: Instanzenzug, BGG-Texte, Staatsverträge (RV-170, RV-171, RV-172)', () => {
  it('Schlichtung offen: beide Summen auf Karte und im PDF; Gewaltschutz: keine Stufe Schlichtung', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=50000');
    await klick('Gesamtkosten über den Instanzenzug');
    expect(text()).toMatch(/Summe mit Schlichtung, zwei kantonale Instanzen.*Summe ohne Schlichtung, eine kantonale Instanz.*Gesamt: .*\(mit Schlichtung, zwei kantonale Instanzen\).*Gesamt: .*\(ohne Schlichtung, eine kantonale Instanz\)/);
    expect(pdf).toMatch(/Mit Schlichtung, zwei kantonale Instanzen: Gerichtskosten .*Ohne Schlichtung, eine kantonale Instanz: Gerichtskosten /);
    await waehle('Materie', 'gewaltschutz');
    for (const t of [text(), pdf]) {
      expect(t).toContain('Art. 198 lit. abis ZPO');
      expect(t).not.toMatch(/Schlichtungsverfahren →|[Oo]hne Schlichtung|eine kantonale Instanz/);
    }
    expect([...doc.querySelectorAll('td')].map((z) => z.textContent)).not.toContain('Schlichtungsverfahren');
  });
  it('Bundesgericht mit Kostenrisiko und unentgeltlicher Rechtspflege: BGG statt ZPO', async () => {
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=50000&in=bundesgericht&q=50');
    await haken('Unentgeltliche Rechtspflege bewilligt (Art. 64 BGG)');
    for (const t of [text(), pdf]) {
      expect(t).toContain('Art. 64 Abs. 4 BGG');
      expect(t).not.toMatch(/ZPO|10 Jahre/);
    }
    await waehle('Verfahrensausgang', 'rueckzug');
    expect(text()).toContain('beschwerdeführende Partei als unterliegend');
    // Zurück an die kantonale Instanz: wieder ZPO.
    await waehle('Instanz', 'erstinstanz');
    expect(text()).toContain('Art. 123 ZPO');
  });
  it('Sicherheit: Links auf beide Staatsverträge, auch vor Bundesgericht; nicht bei Ausschluss', async () => {
    const links = () => [...doc.querySelectorAll('a')].map((a) => a.getAttribute('href')).filter((h) => h?.includes('/eli/cc/1957/467_467_485') || h?.includes('/eli/cc/1994/2835_2835_2835'));
    await oeffnen(<ProzesskostenForm />, '?kt=ZH&sw=50000');
    await klick('Sicherheit für die Parteientschädigung');
    expect(links()).toHaveLength(2);
    expect(pdf).toContain('SR 0.274.133');
    await waehle('Instanz', 'bundesgericht');
    expect(links()).toHaveLength(2);
    await waehle('Instanz', 'erstinstanz');
    await waehle('Verfahrensart', 'summarisch');
    expect(links()).toHaveLength(0);
  });
});

describe('Prozesskosten: einzige kantonale Instanz im summarischen Verfahren (RV-271)', () => {
  it.each([['SG', '300–5000 (Art. 10 Ziff. 211)'], ['AR', '30–2000 (Art. 16 Abs. 1)'], ['AI', '300–5000 für Endentscheide (Art. 12 lit. a)']])('%s: Instanzenzug auch bei Instanz «Rechtsmittel» auf Karte und im PDF; Kantonsvergleich', async (kanton, rahmen) => {
    await oeffnen(<ProzesskostenForm />, `?kt=${kanton}&sw=20000`);
    await waehle('Verfahrensart', 'summarisch');
    await waehle('Instanz', 'rechtsmittel');
    expect(text()).not.toContain(rahmen);
    await klick('Gesamtkosten über den Instanzenzug');
    for (const t of [text(), pdf]) { expect(t).toContain(rahmen); expect(t).toContain('ine kantonale Instanz ('); }
    await waehle('Kanton', 'ZH');
    await waehle('Instanz', 'erstinstanz');
    expect(text()).not.toContain(rahmen);
    await klick('Was würde es in anderen Kantonen kosten?');
    expect(text()).toContain(rahmen);
  });
});

describe('Betreibungskosten: Art. 48 Abs. 2 und 3 GebV SchKG', () => {
  it('beide Angaben wirken; Abs. 3 geht vor', async () => {
    await oeffnen(<GebvKostenForm />, '?f=50000&sw=50000');
    expect(text()).toContain('Art. 48 GebV SchKG');
    expect(text()).toContain('nach Art. 28b ZGB oder betreffend die elektronische Überwachung nach Art. 28c ZGB'); // Art. 114 lit. f ZPO
    await haken('Vollstreckbarkeit eines ausländischen Entscheids');
    expect(text()).toContain('(Art. 48 Abs. 2 GebV SchKG)');
    await haken('Sicherung oder Vollstreckung eines Anspruchs');
    expect(text()).toContain('keine Gebühr erhoben (Art. 48 Abs. 3 GebV SchKG)');
    expect(link()).toMatch(/ex=1.*a114=1/);
  });
  it('aus dem geteilten Link', async () => {
    await oeffnen(<GebvKostenForm />, '?f=50000&sw=50000&a114=1');
    expect(text()).toContain('keine Gebühr erhoben (Art. 48 Abs. 3 GebV SchKG)');
  });
});
