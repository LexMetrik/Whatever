// Verzugszins-Formular (auch in der Inkasso-Strecke): Bedienung im DOM.
// Prüfer-Mutationen U01–U04 (Gegenprüfung #1474) und F1: leeres Ereignisdatum.
import { act, type ComponentType } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { parseHTML } from 'linkedom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '../components/locale';
import { permalinkKodieren, permalinkLesen } from '../lib/permalink';
import { DEFAULTS, VZ_LINK_SPEC, satzAusFeld, satzInsFeld, type VzLink } from '../components/forms/verzugszinsTexte';

vi.mock('../components/PdfExport', () => ({ PdfExportButton: ({ config }: { config: unknown }) => <i data-pdf={JSON.stringify(config)} /> }));

afterEach(() => { vi.unstubAllGlobals(); });

async function oeffne(Seite: ComponentType, search = '') {
  const { document, window } = parseHTML('<!doctype html><html><body><div id="app"></div></body></html>');
  (document as unknown as { oninput: null }).oninput = null;
  vi.stubGlobal('window', Object.assign(window, { location: { search, pathname: '/', href: `http://x/${search}` } }));
  vi.stubGlobal('document', document);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const { createRoot } = await import('react-dom/client');
  const ziel = document.getElementById('app') as unknown as HTMLElement;
  const root = createRoot(ziel);
  await act(async () => { root.render(<LocaleProvider><MemoryRouter><Seite /></MemoryRouter></LocaleProvider>); });
  /** Ruft den React-Handler des Elements auf (linkedom kennt keine echten Eingabe-Ereignisse). */
  const rufe = async (el: Element, handler: 'onChange' | 'onClick' | 'onBlur', wert: object = {}) => {
    const props = (el as unknown as Record<string, Record<string, (e: object) => void>>)[Object.keys(el).find((k) => k.startsWith('__reactProps$'))!];
    await act(async () => { props[handler]({ target: { ...wert } }); });
  };
  const knopf = (text: string) => [...ziel.querySelectorAll('button')].find((b) => b.textContent!.includes(text))!;
  const feld = (label: string) => [...ziel.querySelectorAll('label')].find((l) => l.textContent!.startsWith(label))!.parentElement!;
  return { ziel, rufe, knopf, feld };
}

describe.each([
  ['Verzugszins', async () => (await import('../pages/RechnerVerzugszins')).RechnerVerzugszins],
  ['Inkasso-Strecke', async () => (await import('../pages/RechnerInkassoStrecke')).RechnerInkassoStrecke],
] as const)('%s: fehlende Angaben ergeben eine Meldung am Feld, keinen Betrag (Art. 104 OR)', (_name, lade) => {
  it.each(['+ Teilzahlung', '+ Satzänderung'])('%s mit unmöglichem Datum', async (art) => {
    const s = await oeffne(await lade());
    expect(s.ziel.textContent).toContain('CHF 501.37');
    expect(s.ziel.querySelector('[data-pdf]')).not.toBeNull();
    await s.rufe(s.knopf(art.slice(2)), 'onClick');
    const datum = s.feld('Datum');
    await s.rufe(datum.querySelector('input')!, 'onChange', { value: '31.02.2024' });
    expect(s.feld('Datum').textContent).toContain('Datum fehlt oder ist ungültig.');
    expect(s.ziel.textContent).toContain(`Kein Ergebnis: Datum fehlt oder ist ungültig (${art.slice(2)} 1).`);
    expect(s.ziel.textContent).not.toContain('Verzugszins (gesamt)');
    // Kein PDF und kein Link ohne Ergebnis (U04).
    expect(s.ziel.querySelector('[data-pdf]')).toBeNull();
  });
});

describe('Verzugszins-Formular: Satzfeld, Häkchen, Link', () => {
  it('leeres Satzfeld heisst «fehlt», nicht 0 % (U01)', async () => {
    expect(satzAusFeld('')).toBeNaN();
    expect(satzAusFeld('0')).toBe(0);
    expect(satzInsFeld(NaN)).toBe('');
    const s = await oeffne((await import('../components/forms/VerzugszinsForm')).VerzugszinsForm);
    await s.rufe(s.feld('Zinssatz (%)').querySelector('input')!, 'onChange', { value: '' });
    expect(s.ziel.textContent).toContain('Kein Ergebnis: Zinssatz und Teilzahlungen müssen angegeben sein');
    expect(s.ziel.textContent).not.toContain('Verzugszins (gesamt)');
  });

  it('Häkchen Art. 105 OR stellt den Beginn auf «Anhebung» und zurück (U02)', async () => {
    const s = await oeffne((await import('../components/forms/VerzugszinsForm')).VerzugszinsForm);
    const haken = () => s.ziel.querySelector('input[type="checkbox"]')!;
    await s.rufe(haken(), 'onChange', { checked: true });
    expect(s.ziel.textContent).toContain('CHF 502.74'); // 1.1.2024 bis und mit 1.1.2025: 367 Tage
    expect(s.ziel.textContent).not.toContain('Kein Ergebnis');
    await s.rufe(haken(), 'onChange', { checked: false });
    expect(s.ziel.textContent).toContain('CHF 501.37');
  });

  it('Zeitstrahl nennt den Zahlungstag, nicht den Folgetag', async () => {
    const link = permalinkKodieren(VZ_LINK_SPEC, { ...DEFAULTS, rows: [{ typ: 'teilzahlung', datum: '2024-07-01', wert: 4000 }] } as VzLink);
    const s = await oeffne((await import('../components/forms/VerzugszinsForm')).VerzugszinsForm, link);
    const strahl = s.ziel.querySelector('[data-ansicht="verzugszins-zeitstrahl"]')!.textContent;
    expect(strahl).toContain('Teilzahlung am 01.07.2024');
    expect(strahl).toContain('366 Tage');
  });

  it('Zeitstrahl 30E/360: Volltilgung am Stichtag lässt keinen Rest «getilgt» (März: 31 Kalendertage, 30 Zinstage)', async () => {
    const link = permalinkKodieren(VZ_LINK_SPEC, {
      ...DEFAULTS, methode: '30E360', verzugsbeginn: '2025-02-28', stichtag: '2025-03-31',
      rows: [{ typ: 'teilzahlung', datum: '2025-03-31', wert: 20000 }],
    } as VzLink);
    const s = await oeffne((await import('../components/forms/VerzugszinsForm')).VerzugszinsForm, link);
    const strahl = s.ziel.querySelector('[data-ansicht="verzugszins-zeitstrahl"]')!.textContent;
    expect(strahl).toContain('30 Tage');
    expect(strahl).not.toContain('getilgt');
  });

  // 30E/360: Der 30. vor einem 31. zählt keinen Zinstag, seine Periode gehört trotzdem in den Zeitstrahl.
  const strahl30E = async (stichtag: string, rows: [string, string, number][], verzugsbeginn = '2024-12-31') => {
    const link = permalinkKodieren(VZ_LINK_SPEC, {
      ...DEFAULTS, methode: '30E360', verzugsbeginn, stichtag, rows: rows.map(([typ, datum, wert]) => ({ typ, datum, wert })),
    } as VzLink);
    const s = await oeffne((await import('../components/forms/VerzugszinsForm')).VerzugszinsForm, link);
    return s.ziel.querySelector('[data-ansicht="verzugszins-zeitstrahl"]')?.textContent;
  };

  it('Zeitstrahl 30E/360: Volltilgung am 30. = Stichtag, Teilzahlung am 29. (D1): kein Rest, kein falsches Tilgungsdatum', async () => {
    const strahl = await strahl30E('2025-03-30', [['teilzahlung', '2025-03-29', 1000], ['teilzahlung', '2025-03-30', 20000]]);
    expect(strahl).toContain('Teilzahlung am 29.03.2025');
    expect(strahl).not.toContain('getilgt');
  });

  it.each([
    ['Volltilgung am 30.', [['teilzahlung', '2025-01-29', 1000], ['teilzahlung', '2025-01-30', 20000]], ['Teilzahlung am 29.01.2025', 'vollständig getilgt am 30.01.2025']],
    ['zwei Zahlungen am 30.', [['teilzahlung', '2025-01-29', 1000], ['teilzahlung', '2025-01-30', 500], ['teilzahlung', '2025-01-30', 500]], ['Teilzahlung am 29.01.2025', 'Teilzahlung am 30.01.2025']],
    ['Satzwechsel am 31.', [['teilzahlung', '2025-01-29', 1000], ['satzaenderung', '2025-01-31', 8]], ['Teilzahlung am 29.01.2025', 'Zinssatz 8 % ab 31.01.2025']],
    ['Satz nur für den 30.', [['satzaenderung', '2025-01-30', 7], ['satzaenderung', '2025-01-31', 8]], ['Zinssatz 7 % ab 30.01.2025', 'Zinssatz 8 % ab 31.01.2025']],
  ] as [string, [string, string, number][], string[]][])('Zeitstrahl 30E/360, Periode ohne Zinstag: %s', async (_fall, rows, texte) => {
    const strahl = await strahl30E('2025-03-31', rows);
    for (const t of texte) expect(strahl).toContain(t);
  });

  it('Zeitstrahl 30E/360: Zeitraum ganz ohne Zinstag (nur der 30.) zeigt keinen Strahl', async () => {
    expect(await strahl30E('2025-01-30', [], '2025-01-29')).toBeUndefined();
  });

  it('Schnellform: ohne Ergebnis kein Link in den vollen Rechner, er rechnete sonst mit Vorgabewerten', async () => {
    const s = await oeffne((await import('../components/forms/VerzugszinsSchnellForm')).VerzugszinsSchnellForm);
    const link = () => s.ziel.querySelector('a[href^="/rechner/verzugszins"]');
    expect(link()).not.toBeNull();
    await s.rufe(s.feld('Zinssatz (%)').querySelector('input')!, 'onChange', { value: '' });
    expect(s.ziel.textContent).toContain('Kein Ergebnis');
    expect(s.ziel.textContent).toContain('Optionen im Verzugszinsrechner');
    expect(link()).toBeNull();
  });

  it('der Link trägt jeden Satz, mit dem gerechnet wurde, auch über 100 %', () => {
    const link = permalinkKodieren(VZ_LINK_SPEC, { ...DEFAULTS, zinssatzProzent: 120 } as VzLink);
    expect(permalinkLesen(VZ_LINK_SPEC, link).zinssatzProzent).toBe(120);
  });

  it('der geteilte Link trägt den Beginn «anhebung» (U03)', () => {
    const link = permalinkKodieren(VZ_LINK_SPEC, { ...DEFAULTS, beginnTyp: 'anhebung', zinsforderung: true } as VzLink);
    expect(permalinkLesen(VZ_LINK_SPEC, link)).toMatchObject({ beginnTyp: 'anhebung', zinsforderung: true });
  });
});
