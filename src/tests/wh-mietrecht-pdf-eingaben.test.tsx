// RV-06: Auch die Eingaben im PDF-Rechenbericht zeigen nur Werte sichtbarer Felder
// (Art. 266a Abs. 1, 266e OR). Eigene Datei, weil der Export-Baustein ersetzt wird.
import { afterEach, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { LocaleProvider } from '../components/locale';
import { MietrechtForm } from '../components/forms/MietrechtForm';
import type { PdfDocConfig } from '../lib/pdf/pdfModel';

const pdf: PdfDocConfig[] = [];
vi.mock('../components/ErgebnisExport', () => ({
  ErgebnisExport: (p: { pdf: PdfDocConfig }) => { pdf.push(p.pdf); return null; },
}));
afterEach(() => { vi.unstubAllGlobals(); });

const eingaben = (search: string) => {
  vi.stubGlobal('window', { location: { search, hash: '', pathname: '/', origin: 'https://lexmetrik.ch' } });
  pdf.length = 0;
  renderToString(<LocaleProvider><MemoryRouter><MietrechtForm /></MemoryRouter></LocaleProvider>);
  return pdf.at(-1)!.inputs;
};

const q = '?a=ordentlich&z=2025-01-10&k=AG&pa=mieter&od=0&mb=2024-11-15&fm=6';
it('Art. 266a OR: Mietbeginn und vereinbarte Frist stehen im PDF nur, wenn sie rechnen', () => {
  expect(eingaben(q + '&o=wohnung&q=jedes_monatsende')).not.toHaveProperty('Mietbeginn');
  expect(eingaben(q + '&o=wohnung&q=jedes_monatsende')).toHaveProperty('Vereinbarte Frist (Monate)', '6');
  expect(eingaben(q + '&o=moebliertes_zimmer&q=jedes_monatsende')).toHaveProperty('Mietbeginn', '2024-11-15');
  expect(eingaben(q + '&o=moebliertes_zimmer&q=jedes_monatsende')).not.toHaveProperty('Vereinbarte Frist (Monate)');
});
