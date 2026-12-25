// RV-180: Die Eckdaten nennen den Tag, ab dem die Frist wirklich gerechnet ist: Fälligkeit, Kenntnis
// oder Verhalten, den Neubeginn nach einer Unterbrechung oder das Ende eines Stillstands (§8).
// Dazu Altfälle (Art. 49 SchlT ZGB): Lautet das Ergebnis «Unsicher», behauptet keine Kachel ein Verdikt.
import { afterEach, expect, it, vi } from 'vitest';
import { prerenderToNodeStream } from 'react-dom/static';
import { MemoryRouter } from 'react-router-dom';
import { parseHTML } from 'linkedom';
import { LocaleProvider } from '../components/locale';
import { VerjaehrungForm } from '../components/forms/VerjaehrungForm';
import { VJ_LINK_SPEC, type VjLink } from '../components/forms/verjaehrungTexte';
import { permalinkKodieren } from '../lib/permalink';
import type { Unterbrechung } from '../lib/verjaehrung';

async function seite(eingabe: Partial<VjLink>) {
  const search = permalinkKodieren(VJ_LINK_SPEC, {
    regime: 'delikt', beginnRelativ: '2020-06-01', beginnAbsolut: '2020-01-01', stichtag: '2026-06-01', kanton: 'ZH', ...eingabe,
  });
  vi.stubGlobal('window', { location: { search, hash: '', pathname: '/rechner/verjaehrung', origin: 'https://lexmetrik.ch' } });
  const { prelude } = await prerenderToNodeStream(
    <MemoryRouter><LocaleProvider><VerjaehrungForm /></LocaleProvider></MemoryRouter>,
  );
  let html = '';
  for await (const teil of prelude) html += String(teil);
  const doc = parseHTML(`<body>${html}</body>`).document;
  const kacheln = [...doc.querySelectorAll('.lc-tile')].map((k) => (k.textContent ?? '').replace(/\s+/g, ' ')).join('|');
  return { kacheln, warnhinweis: doc.querySelector('[data-bekannter-fehler]')?.textContent ?? '' };
}
const kacheln = async (unterbrechungen: Unterbrechung[], eingabe: Partial<VjLink> = {}) => (await seite({ unterbrechungen, ...eingabe })).kacheln;
afterEach(() => { vi.unstubAllGlobals(); });

it('Betreibung: beide Fristen ab Neubeginn', async () => {
  const text = await kacheln([{ typ: 'betreibungsakt', datum: '2023-05-10' }]);
  expect(text).toContain('11.05.2026ab Neubeginn durch Unterbrechung (10.05.2023)');
  expect(text).toContain('10.05.2033ab Neubeginn durch Unterbrechung (10.05.2023)');
});
it('Urkunde: eine neue Frist von 10 Jahren, keine absolute Frist', async () => {
  const text = await kacheln([{ typ: 'urkunde_urteil', datum: '2022-01-03' }]);
  expect(text).toContain('Neue Frist – 10 Jahre (Art. 137 Abs. 2)');
  expect(text).not.toContain('Absolute Frist');
});
it('hängige Klage: auch die absolute Frist steht still, kein «ab Kenntnis»', async () => {
  const text = await kacheln([{ typ: 'klage_schlichtung', datum: '2022-01-10' }]);
  expect(text.match(/steht still \(Art\. 138 Abs\. 1\)Neubeginn frühestens mit Abschluss des Verfahrens/g)).toHaveLength(2);
});
it('hängige Klage nach einer Urkunde: nur die zehnjährige Frist', async () => {
  const text = await kacheln([{ typ: 'urkunde_urteil', datum: '2022-01-03' }, { typ: 'klage_schlichtung', datum: '2024-01-10' }]);
  expect(text).toContain('Neue Frist – 10 Jahre (Art. 137 Abs. 2)steht still');
  expect(text).not.toContain('3 Jahre');
});

type Klasse = [klasse: string, eingabe: Partial<VjLink>, soll: string[], nicht?: string];
const person = { regime: 'delikt_person', beginnAbsolut: '2022-08-20', beginnRelativ: '2038-02-01' };
const ordentlich = { regime: 'ordentlich', beginnRelativ: '2020-01-10', beginnAbsolut: undefined };
const KLASSEN: Klasse[] = [
  ['Art. 127 ohne Unterbrechung', ordentlich, ['10.01.2030ab Fälligkeit der Forderung']],
  // 3.6.2034 = Sa → Mo 5.6.2034
  ['Art. 127 nach Betreibung (F2)', { ...ordentlich, unterbrechungen: [{ typ: 'betreibungsakt', datum: '2024-06-03' }] },
    ['05.06.2034ab Neubeginn durch Unterbrechung (03.06.2024)'], 'ab Fälligkeit'],
  // Vor der Fälligkeit läuft keine Frist (Art. 130 Abs. 1 OR)
  ['Art. 127, Anerkennung vor der Fälligkeit', { ...ordentlich, unterbrechungen: [{ typ: 'anerkennung', datum: '2019-05-06' }] },
    ['10.01.2030ab Fälligkeit der Forderung'], 'Neubeginn'],
  ['Delikt ohne Unterbrechung', {}, ['01.06.2023ab Kenntnis von Schaden und Person', '03.01.2030ab Schädigendes Verhalten']],
  ['Anerkennung vor der Kenntnis: relativ ab Kenntnis, absolut ab Neubeginn', { beginnRelativ: '2028-09-01', unterbrechungen: [{ typ: 'anerkennung', datum: '2025-10-14' }] },
    ['01.09.2031ab Kenntnis von Schaden und Person', '15.10.2035ab Neubeginn durch Unterbrechung (14.10.2025)']],
  // 10.5.2036 = Sa → Mo
  ['Urkunde vor der Kenntnis (F1)', { ...person, unterbrechungen: [{ typ: 'urkunde_urteil', datum: '2026-05-10' }] },
    ['12.05.2036ab Neubeginn durch Unterbrechung (10.05.2026)'], 'ab Kenntnis'],
  ['Urkunde vor der Kenntnis, 10 Jahre (F1)', { beginnAbsolut: '2022-01-10', beginnRelativ: '2023-06-01', unterbrechungen: [{ typ: 'urkunde_urteil', datum: '2022-03-15' }] },
    ['15.03.2032ab Neubeginn durch Unterbrechung (15.03.2022)'], 'ab Kenntnis'],
  ['Urkunde vor dem Verhalten: ab Verhalten, nicht ab Kenntnis', { beginnAbsolut: '2022-01-10', beginnRelativ: '2023-06-01', unterbrechungen: [{ typ: 'urkunde_urteil', datum: '2021-12-15' }] },
    ['12.01.2032ab Schädigendes Verhalten'], 'ab Kenntnis'],
  // Art. 134 Abs. 2 OR
  ['Fristbeginn im Stillstand', { regime: 'ordentlich', beginnAbsolut: undefined, beginnRelativ: '2024-01-10', stillstaende: [{ von: '2024-01-01', bis: '2024-02-01' }] },
    ['01.02.2034ab Ende des Stillstands (01.02.2024)'], 'ab Fälligkeit'],
  ['Neubeginn im Stillstand', { unterbrechungen: [{ typ: 'urkunde_urteil', datum: '2022-01-01' }, { typ: 'anerkennung', datum: '2034-01-05' }], stillstaende: [{ von: '2031-12-25', bis: '2039-12-31' }] },
    ['31.12.2049ab Ende des Stillstands (31.12.2039)'], 'Neubeginn'],
  ['Stillstand später im Lauf: Beginn unverändert', { ...ordentlich, stillstaende: [{ von: '2025-03-01', bis: '2025-03-10' }] },
    ['ab Fälligkeit der Forderung'], 'Ende des Stillstands'],
  // Nach bisherigem Recht verjährt am 3.6.2019: die spätere Klage bewirkt nichts, die neuen Fristen gelten nicht
  ['Altfall, nach bisherigem Recht verjährt', { beginnRelativ: '2018-06-01', beginnAbsolut: '2018-05-01', unterbrechungen: [{ typ: 'klage_schlichtung', datum: '2021-01-11' }] },
    ['Relative Frist – 3 Jahre–gilt hier nicht (Art. 49 Abs. 1 SchlT ZGB)', '03.06.2019 · 24.00 Uhr', 'verjährt (Einrede'], 'steht still'],
];
it.each(KLASSEN)('Eckdaten: %s', async (_klasse, eingabe, soll, nicht) => {
  const { kacheln: text, warnhinweis } = await seite(eingabe);
  for (const s of soll) expect(text).toContain(s);
  if (nicht) expect(text).not.toContain(nicht);
  expect(warnhinweis).toBe('');
});

// Vertraglicher Personenschaden vor 2020 (RV-182)
const alt = { regime: 'vertrag_person', beginnRelativ: '2015-03-02', beginnAbsolut: '2015-03-02', stichtag: '2026-12-25' };
const klage: Unterbrechung[] = [{ typ: 'klage_schlichtung', datum: '2016-02-01', prozessEnde: '2019-06-03' }];
it.each<[string, Partial<VjLink>, boolean]>([
  ['mit Klage', { ...alt, unterbrechungen: klage }, true],
  ['ohne Klage', alt, false],
  ['Stichtag vor allen Enden', { ...alt, stichtag: '2017-01-01' }, false],
  ['mit Einredeverzicht', { ...alt, unterbrechungen: klage, verzichtAn: true, verzichtDatum: '2022-01-10', verzichtJahre: '8' }, true],
])('Ergebnis «Unsicher»: keine Kachel behauptet ein Verdikt (%s)', async (_fall, eingabe, hinweis) => {
  const { kacheln: text, warnhinweis } = await seite(eingabe);
  expect(text).toContain('Verjährungseintrittnicht geklärt, siehe Ergebnis');
  expect(text).toMatch(/Am Stichtag \([\d.]+\)nicht geklärt, siehe Ergebnis/);
  expect(text).not.toMatch(/verjährt|massgeblich|24\.00/);
  expect(warnhinweis.includes('(RV-182)')).toBe(hinweis);
});

it('Schnellform der Startseite: bei «Unsicher» weder Datum noch Verdikt als Tatsache', async () => {
  vi.resetModules();
  vi.doMock('../lib/verjaehrung', async (original) => {
    const m = await original<typeof import('../lib/verjaehrung')>();
    const rechne: typeof m.berechneVerjaehrung = (i) => m.berechneVerjaehrung({ ...i, regime: 'vertrag_person', beginnRelativ: '2015-03-02', beginnAbsolut: '2015-03-02' });
    return { ...m, berechneVerjaehrung: rechne };
  });
  const { VerjaehrungSchnellForm } = await import('../components/forms/VerjaehrungSchnellForm');
  const { LocaleProvider: Provider } = await import('../components/locale');
  const { prelude } = await prerenderToNodeStream(<MemoryRouter><Provider><VerjaehrungSchnellForm /></Provider></MemoryRouter>);
  let html = '';
  for await (const teil of prelude) html += String(teil);
  const text = parseHTML(`<body>${html}</body>`).document.querySelector('.lc-notice')?.textContent ?? '';
  expect(text).toMatch(/^Verjährungseintrittnicht geklärtUnsicher/);
  expect(text).not.toMatch(/24\.00|Am Stichtag|massgeblich:/);
  vi.doUnmock('../lib/verjaehrung');
});
