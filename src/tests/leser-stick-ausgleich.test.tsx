/**
 * `useStickAusgleich` gleicht nur aus, solange der Leser-Kopf klebt. Am
 * Seitenanfang scrollte er sonst beim Aufklappen der Gliederung den Kopf nach
 * oben weg (Browser-Beweis: `e2e/leser-klapp-sonde.e2e.ts` (a), nur nachts).
 */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { parseHTML } from 'linkedom';
import { afterEach, expect, it, vi } from 'vitest';
import { useStickAusgleich, type StickAusgleich } from '../pages/gesetz-leser/v3/useStickAusgleich';

afterEach(() => vi.unstubAllGlobals());

/** Kopf mit `top: 98px`; beim Umschalten rückt der Artikel um 35 px nach unten. */
async function scrollBeimUmschalten(kopfOben: number): Promise<unknown[][]> {
  const { document, window } = parseHTML('<!doctype html><html><body><div id="r"></div></body></html>');
  const scrollBy = vi.fn();
  vi.stubGlobal('document', document);
  vi.stubGlobal('window', Object.assign(window, { scrollBy }));
  vi.stubGlobal('CSS', { escape: (s: string) => s });
  vi.stubGlobal('getComputedStyle', () => ({ top: '98px' }));
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);

  let artikelOben = 700;
  let api: StickAusgleich | null = null;
  function Probe({ lage }: { lage: string }) {
    const ausgleich = useStickAusgleich(lage, null, '1');
    api = ausgleich;
    return createElement('div', { ref: ausgleich.wurzelRef },
      createElement('div', { 'data-v3-kopf': '' }), createElement('div', { id: 'art-1' }));
  }
  const wurzel = createRoot(document.getElementById('r')!);
  await act(async () => { wurzel.render(createElement(Probe, { lage: 'zu' })); });
  document.querySelector('[data-v3-kopf]')!.getBoundingClientRect = () =>
    ({ top: kopfOben, bottom: kopfOben + 56 }) as DOMRect;
  document.getElementById('art-1')!.getBoundingClientRect = () => ({ top: artikelOben }) as DOMRect;

  await act(async () => {
    api!.mitAusgleich(() => { artikelOben += 35; wurzel.render(createElement(Probe, { lage: 'auf' })); });
  });
  await act(async () => { wurzel.unmount(); });
  return scrollBy.mock.calls;
}

it('Kopf klebt: die Lesestelle wird gehalten', async () => {
  expect(await scrollBeimUmschalten(98)).toEqual([[{ top: 35, behavior: 'auto' }]]);
});

it('Kopf steht noch im Fluss (Seitenanfang): es wird nicht gescrollt', async () => {
  expect(await scrollBeimUmschalten(129)).toEqual([]);
});
