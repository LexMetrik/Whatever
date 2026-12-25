// RV-180: Nach einer Unterbrechung laufen die Fristen ab dem Neubeginn; nach Urkunde/Urteil
// läuft EINE zehnjährige Frist (Art. 137 Abs. 2 OR). Die Eckdaten sagen dann nicht mehr
// «ab Kenntnis» bzw. «ab schädigendem Verhalten» (§8).
import { afterEach, expect, it, vi } from 'vitest';
import { prerenderToNodeStream } from 'react-dom/static';
import { MemoryRouter } from 'react-router-dom';
import { parseHTML } from 'linkedom';
import { LocaleProvider } from '../components/locale';
import { VerjaehrungForm } from '../components/forms/VerjaehrungForm';
import { VJ_LINK_SPEC } from '../components/forms/verjaehrungTexte';
import { permalinkKodieren } from '../lib/permalink';
import type { Unterbrechung } from '../lib/verjaehrung';

async function kacheln(unterbrechungen: Unterbrechung[]): Promise<string[]> {
  const search = permalinkKodieren(VJ_LINK_SPEC, {
    regime: 'delikt', beginnRelativ: '2020-06-01', beginnAbsolut: '2020-01-01', stichtag: '2026-06-01', kanton: 'ZH', unterbrechungen,
  });
  vi.stubGlobal('window', { location: { search, hash: '', pathname: '/rechner/verjaehrung', origin: 'https://lexmetrik.ch' } });
  const { prelude } = await prerenderToNodeStream(
    <MemoryRouter><LocaleProvider><VerjaehrungForm /></LocaleProvider></MemoryRouter>,
  );
  let html = '';
  for await (const teil of prelude) html += String(teil);
  return [...parseHTML(`<body>${html}</body>`).document.querySelectorAll('.lc-tile')].map((k) => (k.textContent ?? '').replace(/\s+/g, ' '));
}
afterEach(() => { vi.unstubAllGlobals(); });

it('Betreibung: beide Fristen ab Neubeginn', async () => {
  const text = (await kacheln([{ typ: 'betreibungsakt', datum: '2023-05-10' }])).join('|');
  expect(text).toContain('11.05.2026ab Neubeginn durch Unterbrechung (10.05.2023)');
  expect(text).toContain('10.05.2033ab Neubeginn durch Unterbrechung (10.05.2023)');
});
it('Urkunde: eine neue Frist von 10 Jahren, keine absolute Frist', async () => {
  const text = (await kacheln([{ typ: 'urkunde_urteil', datum: '2022-01-03' }])).join('|');
  expect(text).toContain('Neue Frist – 10 Jahre (Art. 137 Abs. 2)');
  expect(text).not.toContain('Absolute Frist');
});
it('hängige Klage: auch die absolute Frist steht still', async () => {
  const text = (await kacheln([{ typ: 'klage_schlichtung', datum: '2022-01-10' }])).join('|');
  expect(text.match(/steht still \(Art\. 138 Abs\. 1\)/g)).toHaveLength(2);
});
