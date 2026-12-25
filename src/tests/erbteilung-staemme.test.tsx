// RV-08 (Stämme in allen Graden), RV-29 (Todesdatum) und RV-38 (überschuldeter
// Nachlass). Soll-Brüche von Hand aus dem Wortlaut: Fedlex SR 210, Fassung
// 1.7.2026, https://www.fedlex.admin.ch/eli/cc/24/233_245_233/de.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { LocaleProvider } from '../components/locale';
import { RechnerErbteilung } from '../pages/RechnerErbteilung';
import { berechneErbteilung } from '../lib/erbteilung';
import { addB, br, fmtB, mulB, NULL_BRUCH } from '../lib/bruch';
import type { ErbteilungInput } from '../types/erbrecht';

const rechne = (over: Partial<ErbteilungInput>) =>
  berechneErbteilung({ todesdatum: '2025-06-01', zivilstand: 'ledig', kinderLebend: 0, ...over });

/** «Bezeichnung ×Anzahl» → Erbteil je Person; prüft nebenbei Summe = 1. */
function erbteile(over: Partial<ErbteilungInput>): Record<string, string> {
  const { erben } = rechne(over);
  expect(fmtB(erben.reduce((s, e) => addB(s, mulB(e.erbteil, br(e.anzahl ?? 1))), NULL_BRUCH))).toBe('1');
  return Object.fromEntries(erben.map((e) => [e.bezeichnung + (e.anzahl ? ` ×${e.anzahl}` : ''), fmtB(e.erbteil)]));
}

const LEBT = { lebt: true };
const TOT = { lebt: false };

describe('RV-08 · Art. 457 Abs. 3 ZGB: Eintritt in allen Graden nach Stämmen', () => {
  it('Kind 1 lebt; Kind 2 vorverstorben mit 1 Enkel und vorverstorbenem Enkel mit 3 Urenkeln: 1/2, 1/4, je 1/12', () => {
    const over = { kinderLebend: 1, kinderVorverstorben: [{ lebend: 1, vorverstorben: [{ lebend: 3 }] }] };
    expect(erbteile(over)).toEqual({
      'Kind': '1/2',
      'Nachkommen des vorverstorbenen Kindes 2 (je) ×1': '1/4',
      'Nachkommen des vorverstorbenen Enkelkindes 2.2 (je) ×3': '1/12',
    });
    const r = rechne(over);
    expect(r.erben.map((e) => fmtB(e.pflichtteil))).toEqual(['1/4', '1/8', '1/24']);
    expect(fmtB(r.verfuegbareQuote)).toBe('1/2');
  });

  it('nur Urenkel leben (neben Ehegatte): die 1. Parentel bleibt berufen, Ehegatte 1/2, Urenkel je 1/4', () => {
    expect(erbteile({ zivilstand: 'verheiratet', vater: LEBT, kinderVorverstorben: [{ lebend: 0, vorverstorben: [{ lebend: 2 }] }] })).toEqual({
      'Ehegatte/Partner': '1/2',
      'Nachkommen des vorverstorbenen Enkelkindes 1.1 (je) ×2': '1/4',
    });
  });

  it('ein Zweig ohne lebende Nachkommen zählt auf keiner Stufe', () => {
    expect(erbteile({ kinderVorverstorben: [{ lebend: 0, vorverstorben: [{ lebend: 0 }] }, { lebend: 1, vorverstorben: [{ lebend: 0 }] }] }))
      .toEqual({ 'Nachkommen des vorverstorbenen Kindes 2 (je) ×1': '1' });
  });
});

describe('RV-08 · Art. 458 ZGB: elterlicher Stamm', () => {
  it('Mutter lebt, Vater vorverstorben, 2 Vollgeschwister und 1 Halbbruder väterlicherseits: Mutter 1/2, je 1/6', () => {
    expect(erbteile({ vater: TOT, mutter: LEBT, geschwister: { voll: { lebend: 2 }, halbVater: { lebend: 1 } } })).toEqual({
      'Mutter': '1/2', 'Vollgeschwister (je) ×2': '1/6', 'Halbgeschwister väterlicherseits (je) ×1': '1/6',
    });
  });

  it('beide Eltern vorverstorben: Vollgeschwister erben in beiden Hälften, Halbgeschwister in einer (1/4 + 1/2; 1/4)', () => {
    expect(erbteile({ vater: TOT, mutter: TOT, geschwister: { voll: { lebend: 1 }, halbVater: { lebend: 1 } } })).toEqual({
      'Vollgeschwister (je) ×1': '3/4', 'Halbgeschwister väterlicherseits (je) ×1': '1/4',
    });
  });

  it('neben Ehegatte (3/4): Bruder 1/8, zwei Nichten je 1/24, zwei Grossnichten je 1/48; kein Pflichtteil der Seitenlinie', () => {
    const over: Partial<ErbteilungInput> = {
      zivilstand: 'verheiratet', vater: TOT, mutter: TOT,
      geschwister: { voll: { lebend: 1, vorverstorben: [{ lebend: 2, vorverstorben: [{ lebend: 2 }] }] } },
    };
    expect(erbteile(over)).toEqual({
      'Ehegatte/Partner': '3/4',
      'Vollgeschwister (je) ×1': '1/8',
      'Nachkommen der vorverstorbenen Person 2 im Stamm «Vollgeschwister» (je) ×2': '1/24',
      'Nachkommen der vorverstorbenen Person 2.3 im Stamm «Vollgeschwister» (je) ×2': '1/48',
    });
    expect(fmtB(rechne(over).verfuegbareQuote)).toBe('5/8');
  });

  it('Widerspruch wird gemeldet statt falsch angewachsen: Vollgeschwister, aber keine Angabe zur Mutter', () => {
    expect(() => rechne({ vater: TOT, geschwister: { voll: { lebend: 1 } } })).toThrow(/^Mutter: Es sind Nachkommen erfasst/);
  });
});

describe('RV-08 · Art. 459 ZGB: grosselterlicher Stamm', () => {
  it('Grossmutter vs. lebt, Grossvater vs. vorverstorben mit 2 Kindern, Grossvater ms. allein: 1/4, je 1/8, 1/2', () => {
    expect(erbteile({
      grosselternVaeterlich: { vater: TOT, mutter: LEBT, kinder: { voll: { lebend: 2 } } },
      grosselternMuetterlich: { vater: LEBT, mutter: { lebt: false, stammNachkommen: false } }, // Abs. 4
    })).toEqual({
      'Grossmutter väterlicherseits': '1/4', 'Onkel/Tanten väterlicherseits (je) ×2': '1/8', 'Grossvater mütterlicherseits': '1/2',
    });
  });

  it('leere Seite: die ganze Erbschaft fällt an die andere (Abs. 5), dort samt Cousins', () => {
    expect(erbteile({
      grosselternVaeterlich: { vater: TOT, mutter: TOT, kinder: { voll: { lebend: 1, vorverstorben: [{ lebend: 2 }] } } },
      grosselternMuetterlich: { vater: { lebt: false, stammNachkommen: false }, mutter: { lebt: false, stammNachkommen: false } },
    })).toEqual({
      'Onkel/Tanten väterlicherseits (je) ×1': '1/2',
      'Nachkommen der vorverstorbenen Person 2 im Stamm «Onkel/Tanten väterlicherseits» (je) ×2': '1/4',
    });
  });

  it('alle vier Grosseltern ohne Nachkommen: Gemeinwesen (Art. 460, 466), auch wenn «3. Parentel vorhanden» gesetzt ist', () => {
    const ohne = { lebt: false, stammNachkommen: false };
    const leer = { vater: ohne, mutter: ohne };
    expect(erbteile({ dritteParentelVorhanden: true, grosselternVaeterlich: leer, grosselternMuetterlich: leer })).toEqual({ 'Gemeinwesen (Kanton/Gemeinde)': '1' });
    expect(erbteile({ dritteParentelVorhanden: true, grosselternVaeterlich: leer })).toEqual({ 'Stamm der Grosseltern (3. Parentel, zusammen)': '1' });
  });

  it('Ehegatte verdrängt die 3. Parentel (Art. 462 Ziff. 3)', () => {
    expect(erbteile({ zivilstand: 'verheiratet', grosselternVaeterlich: { vater: LEBT } })).toEqual({ 'Ehegatte/Partner': '1' });
  });
});

describe('RV-38 · überschuldeter Nachlass', () => {
  it('kein negativer Anteil; Hinweise auf Haftung, Ausschlagung samt Vermutung und öffentliches Inventar', () => {
    const r = rechne({ zivilstand: 'verheiratet', kinderLebend: 2, nachlassDirekt: -50_000 });
    expect(r.nachlassChf).toBe(-50_000);
    for (const e of r.erben) expect([e.erbteilChf, e.pflichtteilChf]).toEqual([0, 0]);
    expect(r.verfuegbareQuoteChf).toBe(0);
    expect(r.ergebnis).toMatch(/^Der Nachlass ist überschuldet/);
    const text = r.warnungen.join('\n');
    for (const norm of ['Art. 560 Abs. 2', 'Art. 566 Abs. 1, 567', 'Art. 566 Abs. 2', 'Art. 571', 'Art. 580']) expect(text).toContain(norm);
    expect(r.normverweise.map((n) => n.artikel)).toContain('Art. 566 ZGB');
  });

  it('Gemeinwesen: beschränkte Haftung nach Art. 592 statt Ausschlagung', () => {
    const r = rechne({ nachlassDirekt: -5_000 });
    const text = [r.ergebnis, ...r.warnungen.slice(0, 1)].join('\n');
    expect(text).toContain('Art. 592 ZGB');
    expect(r.normverweise.map((n) => n.artikel)).not.toContain('Art. 566 ZGB');
    expect(r.warnungen.join() + r.ergebnis).not.toMatch(/haftet persönlich|drei Monaten/);
  });

  it.each([0, 100])('Nachlass CHF %d: kein Überschuldungs-Hinweis', (nachlassDirekt) => {
    const r = rechne({ kinderLebend: 1, nachlassDirekt });
    expect(r.warnungen.join()).not.toContain('überschuldet');
    expect(r.erben[0].erbteilChf).toBe(nachlassDirekt);
  });
});

describe('RV-29 · Todesdatum und Voraussetzungen', () => {
  it.each(['x', '', '2025-02-30', '1.6.2025'])('ungültiges Todesdatum «%s» gibt kein Ergebnis', (todesdatum) => {
    expect(() => rechne({ todesdatum, kinderLebend: 1 })).toThrow(/kein gültiges Datum/);
  });

  it('Grenzen: vor 1.1.1988 und Partnerschaft vor 1.1.2007 nicht abgebildet, am Tag selbst schon', () => {
    expect(() => rechne({ todesdatum: '1987-12-31', kinderLebend: 1 })).toThrow(/1\.1\.1988/);
    expect(rechne({ todesdatum: '1988-01-01', kinderLebend: 1 }).rechtsstand).toBe('alt');
    expect(() => rechne({ todesdatum: '2006-12-31', zivilstand: 'eingetragene_partnerschaft' })).toThrow(/1\.1\.2007/);
    expect(rechne({ todesdatum: '2007-01-01', zivilstand: 'eingetragene_partnerschaft' }).rechtsstand).toBe('alt');
  });

  it('ohne Ehe keine Vorschlagsteilung', () => {
    expect(() => rechne({ kinderLebend: 1, gueterstand: 'errungenschaftsbeteiligung', vorschlagErblasser: 100 })).toThrow(/setzt eine Ehe/);
  });

  it('eingetragene Partnerschaft: Teilung des Vorschlags nur mit Vermögensvertrag (Art. 18, 25 PartG)', () => {
    const ep = { zivilstand: 'eingetragene_partnerschaft', kinderLebend: 1 } as const;
    expect(rechne({ ...ep, gueterstand: 'errungenschaftsbeteiligung', vorschlagErblasser: 100 }).annahmen.join()).toContain('Art. 25 PartG');
    const eigen = rechne({ ...ep, gueterstand: 'guetertrennung', vermoegenErblasser: 100 });
    expect(eigen.nachlassChf).toBe(100);
    expect(eigen.rechenweg.flatMap((s) => s.normen.map((n) => n.artikel))).toContain('Art. 18 PartG');
    expect(() => rechne({ ...ep, gueterstand: 'guetergemeinschaft', gesamtgut: 100 })).toThrow(/Art\. 25 PartG/);
  });

  it('Art. 472 mit Stämmen: Pflichtteile wie unverheiratet (Kind 1/4, Enkel je 1/8), Ehegatte 0', () => {
    const r = rechne({ zivilstand: 'verheiratet', kinderLebend: 1, kinderVorverstorben: [{ lebend: 2 }], scheidungHaengig: true, scheidung472Erfuellt: true });
    expect(r.erben.map((e) => fmtB(e.erbteil))).toEqual(['1/2', '1/4', '1/8']);
    expect(r.erben.map((e) => fmtB(e.pflichtteil))).toEqual(['0', '1/4', '1/8']);
  });

  it('fehlende Angaben zu den Eltern werden als Annahme genannt', () => {
    expect(rechne({ zivilstand: 'verheiratet', vater: LEBT }).annahmen.join()).toMatch(/Keine Angabe zu: Mutter\./);
    expect(rechne({ kinderLebend: 1 }).annahmen.join()).not.toContain('Keine Angabe zu');
  });
});

describe('Formular · Link', () => {
  afterEach(() => vi.unstubAllGlobals());
  const seite = (query: string) => {
    vi.stubGlobal('window', { location: { search: query, hash: '', pathname: '/rechner/erbteilung', origin: 'https://lexmetrik.ch' } });
    return renderToString(<LocaleProvider><MemoryRouter initialEntries={[`/rechner/erbteilung${query}`]}><RechnerErbteilung /></MemoryRouter></LocaleProvider>);
  };
  const st = (v: unknown) => `?td=2025-06-01&zs=ledig&kl=1&st=${encodeURIComponent(JSON.stringify(v))}`;

  it('liest alte Links (`enkel`) und neue verschachtelte Stämme', () => {
    expect(seite(st([{ enkel: 2 }]))).toContain('Nachkommen des vorverstorbenen Kindes 2 (je)');
    expect(seite(st([{ lebend: 1, vorverstorben: [{ lebend: 3 }] }]))).toContain('Nachkommen des vorverstorbenen Enkelkindes 2.2 (je)');
    expect(seite(st([{ enkel: 31 }]))).toMatch(/aria-invalid="true"[^>]*value="31"/); // bleibt sichtbar statt still zu verschwinden
  });

  it('Partnerschaft: Gütergemeinschaft aus einem Link fällt auf «eigenes Vermögen» zurück', () => {
    const html = seite('?td=2025-06-01&zs=eingetragene_partnerschaft&kl=1&ga=1&gs=guetergemeinschaft');
    expect(html).toContain('Vermögen des Erblassers (CHF)');
    expect(html).not.toContain('Gesamtgut (CHF)');
  });

  it('ausgeblendete Linien gelangen nicht ins Ergebnis: Halbgeschwister der lebenden Mutter', () => {
    const ge = encodeURIComponent(JSON.stringify({ voll: { lebend: 1 }, halbMutter: { lebend: 2 } }));
    const html = seite(`?td=2025-06-01&zs=ledig&kl=0&va=vorverstorben_mit&mu=lebt&ge=${ge}`);
    expect(html).toContain('Vollgeschwister (je)');
    expect(html).not.toContain('Halbgeschwister mütterlicherseits');
  });
});
