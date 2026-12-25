// ─── RV-21 · Richtpunkt der Parteientschädigung TG in Karte und PDF-Bericht ──
//
// AnwT TG (RB 176.31, Fassung 1.1.2025) § 5 Abs. 2: «Das Grundhonorar wird
// vorbehältlich § 2 Abs. 2 innerhalb des Honorarrahmens nach dem Streitwert
// interpoliert.» Der Wert muss in der Ergebnis-Karte UND im Bericht stehen.
// Bei skaliertem Rahmen (summarisch § 6, Rechtsmittel § 11) steht weder Zahl
// noch Satz, bis RV-22 den Faktor auf das interpolierte Honorar rechnet.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { LocaleProvider } from '../components/locale';
import { ProzesskostenForm } from '../components/forms/ProzesskostenForm';
import { PARTEIENTSCHAEDIGUNG, RICHTPUNKT_GRUNDLAGE } from '../data/tarif/parteientschaedigung';
import { berechneProzesskosten, prozesskostenBericht, KANTONE, type ProzesskostenEingabe } from '../lib/prozesskosten';

afterEach(() => { vi.unstubAllGlobals(); });

/** Sichtbarer Text der Formular-Seite; Tausender-Zeichen vereinheitlicht. */
const text = (s: string): string => s.replace(/<[^>]+>/g, '').replace(/&#x27;|’/g, "'").replace(/\s+/g, ' ');
const karte = (query: string): string => {
  vi.stubGlobal('window', { location: { search: query, hash: '', pathname: '/rechner/prozesskosten', origin: 'https://lexmetrik.ch' } });
  return text(renderToStaticMarkup(<MemoryRouter><LocaleProvider><ProzesskostenForm /></LocaleProvider></MemoryRouter>));
};
const rechne = (e: Partial<ProzesskostenEingabe>) =>
  berechneProzesskosten({ kanton: 'TG', streitwertCHF: 50_000, phase: 'entscheid', materie: 'allgemein', ...e });
const bericht = (e: Partial<ProzesskostenEingabe> = {}): string => text(JSON.stringify(prozesskostenBericht(rechne(e))));

const SATZ = "Richtpunkt nach Streitwert, § 5 Abs. 2 AnwT (RB 176.31): CHF 6'428.57";

describe('RV-21 Richtpunkt TG sichtbar', () => {
  it('unskaliert: Karte und Bericht nennen Rahmen und Richtpunkt mit Norm', () => {
    for (const t of [karte('?kt=TG&sw=50000&ph=entscheid'), bericht(), karte('?kt=TG&sw=50000&ph=entscheid&vf=vereinfacht'), bericht({ verfahren: 'vereinfacht' })]) {
      expect(t).toContain("CHF 5'000 – CHF 10'000");
      expect(t).toContain(SATZ);
    }
  });

  it('Annahme zum untersten Band ist in Karte und Bericht als Annahme bezeichnet (§8)', () => {
    for (const t of [karte('?kt=TG&sw=1000&ph=entscheid'), bericht({ streitwertCHF: 1000 })]) {
      expect(t).toContain('AnwT (RB 176.31): CHF 600');
      expect(t).toContain("Annahme: Im Band bis CHF 2'000 wird ab Streitwert 0 interpoliert");
    }
    // Nur dort, wo sie wirkt: nicht in höheren Bändern, nicht beim skalierten Rahmen.
    for (const e of [{ streitwertCHF: 2001 }, { streitwertCHF: 1000, verfahren: 'summarisch' as const }]) expect(bericht(e)).not.toContain('Annahme');
  });

  it('skaliert (summarisch, Rechtsmittel): weder Zahl noch Satz, auch nicht im Engine-Hinweis', () => {
    const faelle: [string, Partial<ProzesskostenEingabe>, string][] = [
      ['&vf=summarisch', { verfahren: 'summarisch' }, "CHF 500 – CHF 6'000"],
      // DEKLARIERTE ÄNDERUNG (RV-22, 25.12.2026, §6.3): 1/3–2/3 genau statt 0,333–0,667
      ['&in=rechtsmittel', { instanz: 'rechtsmittel' }, "CHF 1'667 – CHF 6'667"],
    ];
    for (const [q, e, rahmen] of faelle) {
      const erg = rechne(e).parteientschaedigung.ergebnis!;
      expect('richtpunktChf' in erg).toBe(false);
      for (const t of [karte(`?kt=TG&sw=50000&ph=entscheid${q}`), bericht(e), text(JSON.stringify(erg))]) {
        expect(t).not.toMatch(/Richtpunkt/);
        expect(t).not.toContain("6'428");
      }
      expect(bericht(e)).toContain(rahmen);
      expect(karte(`?kt=TG&sw=50000&ph=entscheid${q}`)).toContain(rahmen);
    }
  });

  it('Tarifhinweis sagt nur dort «interpoliert», wo ein Richtpunkt steht (H6)', () => {
    expect(karte('?kt=TG&sw=50000&ph=entscheid')).toContain('Grundhonorar innerhalb des Rahmens nach dem Streitwert interpoliert (§ 5 Abs. 2');
    // DEKLARIERTE ÄNDERUNG (RV-22, 25.12.2026, §6.3): summarisch und Rechtsmittel nennen seither den Anteil am interpolierten
    // Grundhonorar in Franken (§§ 5, 6, 11 AnwT); der Satz zum Rahmen selbst bleibt dort weg.
    for (const q of ['sw=50000&ph=entscheid&vf=summarisch', 'sw=50000&ph=entscheid&in=rechtsmittel']) {
      expect(karte(`?kt=TG&${q}`), q).toContain('das nach dem Streitwert interpoliert wird (§ 5 Abs. 2 AnwT)');
      expect(karte(`?kt=TG&${q}`), q).not.toContain('Grundhonorar innerhalb des Rahmens');
    }
    for (const q of ['sw=50000&ph=schlichtung', 'sw=3000000&ph=entscheid', 'nv=1&ph=entscheid']) {
      const t = karte(`?kt=TG&${q}`);
      expect(t, q).toContain('RB 176.31');
      expect(t, q).not.toContain('interpoliert');
    }
    expect(karte('?kt=TG&sw=3000000&ph=entscheid')).toContain('2 Mio: CHF 60 000 bis 3 % des Streitwerts (§ 5 Abs. 1)');
  });

  it('Erlassname und Bemessungsnorm TG nach amtlichem Titel (H4)', () => {
    // Titelzeile rechtsbuch.tg.ch RB 176.31: «Anwaltstarif in Zivil- und Strafsachen (AnwT) vom 11.12.2024 (Stand 01.01.2025)»
    for (const t of [karte('?kt=TG&sw=50000&ph=entscheid'), bericht()]) {
      expect(t).toContain('Anwaltstarif in Zivil- und Strafsachen (AnwT) (RB 176.31)');
      expect(t).not.toContain('HonTV');
    }
    expect(PARTEIENTSCHAEDIGUNG.TG.kriterienNorm).toBe('§ 2 AnwT');
  });

  it('jeder Kanton mit interpolierendem Tarif hat eine Richtpunkt-Norm und umgekehrt', () => {
    const interpoliert = KANTONE.filter((k) => {
      const r = PARTEIENTSCHAEDIGUNG[k].regel;
      return r.typ === 'staffel_rahmen' && r.baender.some((b) => b.interpoliert);
    });
    expect(interpoliert).toEqual(Object.keys(RICHTPUNKT_GRUNDLAGE));
  });

  it('über 2 Mio (offenes Band) und in den übrigen Kantonen: kein Richtpunkt', () => {
    expect(bericht({ streitwertCHF: 3_000_000 })).not.toContain('Richtpunkt nach Streitwert');
    for (const kanton of KANTONE) if (kanton !== 'TG') expect(bericht({ kanton }), kanton).not.toContain('Richtpunkt');
  });
});

describe('RV-22 Rechtsmittel im Formular', () => {
  it('nennt die Verfahrensart der Vorinstanz und zeigt den Tarifhinweis OW auf der Karte', () => {
    const rm = karte('?kt=OW&sw=50000&ph=entscheid&in=rechtsmittel&vf=summarisch');
    expect(rm).toContain('Verfahrensart der Vorinstanz');
    expect(rm).toContain("CHF 140 – CHF 4'000");
    expect(rm).toContain('Nur die Beschwerde steht offen');
    expect(karte('?kt=OW&sw=50000&ph=entscheid&vf=summarisch')).not.toContain('Verfahrensart der Vorinstanz');
  });

  it('kein Tarifhinweis auf der Karte zu einem Posten, der nicht ausgewiesen ist (Art. 113/114 ZPO)', () => {
    expect(karte('?kt=LU&sw=50000&ph=entscheid')).toContain('Honorar = 75–150 %');
    const schlichtung = karte('?kt=LU&sw=50000&ph=schlichtung');
    expect(schlichtung).toContain('im Schlichtungsverfahren keine Parteientschädigung');
    expect(schlichtung).not.toContain('Honorar = 75–150 %');
    const frei = karte('?kt=OW&sw=20000&ph=entscheid&in=rechtsmittel&vf=vereinfacht&ma=arbeit');
    expect(frei).toContain('Art. 114 lit. c ZPO');
    expect(frei).not.toContain('Ausgewiesen ist der Rahmen von Berufung und Beschwerde');
  });
});
