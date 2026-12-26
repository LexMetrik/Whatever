// WARNHINWEIS bei der Lohnfortzahlung (RV-282, RV-284, RV-285): Er steht am Lohnfortzahlungs-Ergebnis, in dessen Kopie und
// im PDF, das es enthält, nie am Kündigungs-Ergebnis. Die Knöpfe sind umhüllt: Kopier-Text und Fehler des PDF werden sichtbar.
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { parseHTML } from 'linkedom';
import { LocaleProvider } from '../components/locale';
import { KombinierteAnsicht } from '../components/forms/KombinierteAnsicht';
import { RechnerKuendigung } from '../pages/RechnerKuendigung';
import { BEKANNTER_FEHLER_TITEL } from '../lib/bekannteFehler';

vi.mock('../components/PdfExport', async () => {
  const { useBekannteFehler } = await import('../components/bekannteFehlerKontext');
  return { PdfExportButton: () => <i data-pdf={useBekannteFehler().map((f) => f.fb).join()} /> };
});
vi.mock('../components/vorlagen/ui', async (orig) => ({ ...(await orig<object>()), KopierButton: ({ text }: { text: string }) => <i data-kopie={text} /> }));

const lies = (knoten: React.ReactNode, pfad = '/') => {
  const html = renderToStaticMarkup(<LocaleProvider><MemoryRouter initialEntries={[pfad]}>{knoten}</MemoryRouter></LocaleProvider>);
  const doc = parseHTML(`<!doctype html><html><body>${html}</body></html>`).document;
  const attr = (a: string) => [...doc.querySelectorAll(`[${a}]`)].map((e) => e.getAttribute(a)!);
  return {
    text: doc.body.textContent!, hinweise: [...doc.querySelectorAll('[data-bekannter-fehler]')].map((e) => e.textContent!),
    kopien: attr('data-kopie').map((k) => k.startsWith(BEKANNTER_FEHLER_TITEL) ? `Hinweis: ${k.split('\n\n')[1].slice(0, 5)}` : k.slice(0, 5)), pdf: attr('data-pdf'),
  };
};
const ALLE = 'RV-282,RV-285,RV-284';

describe('Warnhinweis Lohnfortzahlung', () => {
  it('Reiter «A – Lohnfortzahlung»: einmal am Ergebnis, in Kopie und PDF', () => {
    const r = lies(<RechnerKuendigung />, '/rechner/kuendigung#lohnfortzahlung');
    expect(r.hinweise).toHaveLength(1);
    for (const fb of ALLE.split(',')) expect(r.hinweise[0]).toContain(`(${fb})`);
    // Die zweite Kopie ist der Absatz «Für die Rechtsschrift»; er trägt bei keinem Werkzeug einen Hinweis.
    expect([r.kopien, r.pdf]).toEqual([['Hinweis: Lohnf', 'Lohnf'], [ALLE]]);
  });
  it('«Kombiniert»: einmal, direkt vor Teil A; die Kopie des Kündigungs-Ergebnisses bleibt ohne', () => {
    const r = lies(<RechnerKuendigung />, '/rechner/kuendigung#kombiniert');
    expect(r.hinweise).toHaveLength(1);
    expect([r.kopien, r.pdf]).toEqual([['Hinweis: A – L', 'B+C –'], [ALLE]]);
    const [hinweis, a, bc] = [BEKANNTER_FEHLER_TITEL, 'A – Lohnfortzahlung (Art. 324a OR)', 'B+C – Kündigung & Sperrfristen ('].map((t) => r.text.lastIndexOf(t));
    expect(hinweis).toBeGreaterThan(-1);
    expect(hinweis).toBeLessThan(a);
    expect(a).toBeLessThan(bc);
  });
  it('«Kombiniert» ohne Lohnfortzahlung und Reiter «Kündigung»: kein Hinweis', () => {
    for (const r of [lies(<KombinierteAnsicht startwerte={{ verhinderungBeginn: '' }} />), lies(<RechnerKuendigung />, '/rechner/kuendigung#kuendigung')]) {
      expect([r.hinweise, r.pdf]).toEqual([[], ['']]);
      expect(r.kopien.length).toBeGreaterThan(0);
      expect(r.kopien.join()).not.toContain('Hinweis');
    }
  });
});
