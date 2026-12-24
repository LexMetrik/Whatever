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

const SATZ = "Richtpunkt nach Streitwert: CHF 6'428.57 (§ 5 Abs. 2 RB 176.31)";

describe('RV-21 Richtpunkt TG sichtbar', () => {
  it('unskaliert: Karte und Bericht nennen Rahmen und Richtpunkt mit Norm', () => {
    for (const t of [karte('?kt=TG&sw=50000&ph=entscheid'), bericht(), karte('?kt=TG&sw=50000&ph=entscheid&vf=vereinfacht'), bericht({ verfahren: 'vereinfacht' })]) {
      expect(t).toContain("CHF 5'000 – CHF 10'000");
      expect(t).toContain(SATZ);
    }
  });

  it('Annahme zum untersten Band ist in Karte und Bericht als Annahme bezeichnet (§8)', () => {
    for (const t of [karte('?kt=TG&sw=1000&ph=entscheid'), bericht({ streitwertCHF: 1000 })]) {
      expect(t).toContain('Richtpunkt nach Streitwert: CHF 600 (');
      expect(t).toContain("Annahme: Im Band bis CHF 2'000 wird ab Streitwert 0 interpoliert");
    }
    // Nur dort, wo sie wirkt: nicht in höheren Bändern, nicht beim skalierten Rahmen.
    for (const e of [{ streitwertCHF: 2001 }, { streitwertCHF: 1000, verfahren: 'summarisch' as const }]) expect(bericht(e)).not.toContain('Annahme');
  });

  it('skaliert (summarisch, Rechtsmittel): weder Zahl noch Satz, auch nicht im Engine-Hinweis', () => {
    const faelle: [string, Partial<ProzesskostenEingabe>, string][] = [
      ['&vf=summarisch', { verfahren: 'summarisch' }, "CHF 500 – CHF 6'000"],
      ['&in=rechtsmittel', { instanz: 'rechtsmittel' }, "CHF 1'665 – CHF 6'670"],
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

  it('jeder Kanton mit interpolierendem Tarif hat eine Richtpunkt-Norm und umgekehrt', () => {
    const interpoliert = KANTONE.filter((k) => {
      const r = PARTEIENTSCHAEDIGUNG[k].regel;
      return r.typ === 'staffel_rahmen' && r.baender.some((b) => b.interpoliert);
    });
    expect(interpoliert).toEqual(Object.keys(RICHTPUNKT_GRUNDLAGE));
  });

  it('über 2 Mio (offenes Band) und in den übrigen Kantonen: kein Richtpunkt', () => {
    expect(bericht({ streitwertCHF: 3_000_000 })).not.toContain('Richtpunkt nach Streitwert:');
    for (const kanton of KANTONE) if (kanton !== 'TG') expect(bericht({ kanton }), kanton).not.toContain('Richtpunkt');
  });
});
