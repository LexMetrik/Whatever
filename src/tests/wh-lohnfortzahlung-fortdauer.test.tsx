// Lohnfortzahlung: Fortdauer ohne Enddatum, Skala-Vorbehalt je Dienstjahr, Geldminimum aller Kredite (RV-280, RV-281, RV-282).
// Norm: Art. 324a Abs. 1 und 2 OR, Fedlex SR 220, Stand 1.10.2026. Neuer Kredit je Dienstjahr: BGer 4P.87/2002 vom
// 20.6.2002 E. 3; 4A_215/2011 vom 2.11.2011 E. 4.2 (entscheidsuche.ch, abgerufen 25.12.2026).
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { KombinierteAnsicht } from '../components/forms/KombinierteAnsicht';
import { ErgebnisAnzeige } from '../components/ErgebnisAnzeige';
import { rechneLohnfortzahlung } from '../components/forms/lohnfortzahlungEingaben';
import { buildPdfModel, modelText } from '../lib/pdf/pdfModel';
import type { LohnfortzahlungInput } from '../types/legal';

const fall = (x: Partial<LohnfortzahlungInput> = {}) => rechneLohnfortzahlung({
  vertragsbeginn: '2024-01-01', verhinderungBeginn: '2025-12-01', arbeitsunfaehigkeitProzent: 100, kanton: 'BS', ktgGleichwertigVorhanden: false, ...x }).ergebnis!;
type Ergebnis = ReturnType<typeof fall>;
const pdf = (e: Ergebnis) => modelText(buildPdfModel({ title: 'T', domain: 'arbeitsrecht', fileBase: 'T', inputs: {}, sections: [{ titel: 'T', ergebnis: e }], disclaimer: '' }));
const schritt = (e: Ergebnis, n: string) => e.rechenweg.find((s) => s.beschreibung.startsWith(`Schritt ${n}`))?.zwischenergebnis ?? '';
const NEU = 'Dauert die Verhinderung am';

describe('RV-281: ohne Ende der Verhinderung steht der neue Anspruch ab dem Jahrestag beim Ergebnis', () => {
  it('Kredit reicht über den Jahrestag: letzter Tag wie bisher, bedingter neuer Anspruch im Ergebnis, PDF und «Kombiniert»', () => {
    const e = fall();
    const satz = 'Dauert die Verhinderung am 01.01.2026 noch an, beginnt ein neuer Anspruch für das 3. Dienstjahr (2 Monate), dann bis und mit 28.02.2026; ebenso an jedem weiteren Jahrestag.';
    expect(e.ergebnis).toBe(`Lohnfortzahlung bis und mit 31.01.2026 (2 Monate). ${satz}`);
    expect([e.status, e.letzterTagISO]).toEqual(['ok', '2026-01-31']);
    expect(schritt(e, '6b')).toContain('01.01.2026 + 2 Monate − 1 Tag = 28.02.2026');
    expect(renderToStaticMarkup(<ErgebnisAnzeige titel="T" ergebnis={e} />)).toContain(satz);
    expect(pdf(e)).toContain('beginnt ein neuer Anspruch für das 3. Dienstjahr (2 Monate)');
    expect(renderToStaticMarkup(<MemoryRouter><KombinierteAnsicht startwerte={{ vertragsbeginn: '2024-01-01', verhinderungBeginn: '2025-12-01', kanton: 'BS' }} /></MemoryRouter>)).toContain(satz);
  });
  it('der bedingte Tag ist derselbe wie bei eingegebener Fortdauer', () => {
    for (const x of [{}, { kanton: 'ZH' }, { kanton: 'BE' }, { arbeitsunfaehigkeitProzent: 50 }] as Partial<LohnfortzahlungInput>[]) {
      const [j, m, t] = fall({ ...x, verhinderungEnde: '2026-12-31' }).letzterTagISO!.split('-');
      expect(fall(x).ergebnis).toContain(`dann bis und mit ${t}.${m}.${j};`);
    }
  });
  it('endet der Kredit am Vortag des Jahrestags, schliesst der neue lückenlos an', () => {
    const e = fall({ verhinderungBeginn: '2025-11-01' });
    expect(e.letzterTagISO).toBe('2025-12-31');
    expect(e.ergebnis).toContain(`${NEU} 01.01.2026 noch an`);
  });
  it('endet er früher, bleibt das Ergebnis ohne Zusatz; die Lücke nennt eine Annahme', () => {
    for (const x of [{ verhinderungBeginn: '2025-10-31' }, { verhinderungBeginn: '2026-01-01' }, { bereitsBezogeneTageImDienstjahr: 60 }]) {
      const e = fall(x);
      expect(e.ergebnis).not.toContain(NEU);
      expect(schritt(e, '6b')).toBe('');
      expect(e.annahmen.join()).toContain('Ende der Verhinderung nicht angegeben: Gezeigt ist nur der Anspruch des');
    }
  });
  it('kein Zusatz und keine Annahme mit Enddatum, bei Vertragsende bis zum Ende des Kredits oder im KTG-Regime', () => {
    for (const x of [{ verhinderungEnde: '2025-12-31' }, { verhinderungEnde: '2026-06-01' }, { arbeitsverhaeltnisEnde: '2025-12-31' },
      { arbeitsverhaeltnisEnde: '2026-01-20' }, { ktgGleichwertigVorhanden: true }]) {
      const e = fall(x);
      expect(e.ergebnis + e.annahmen.join(), JSON.stringify(x)).not.toMatch(/Dauert die Verhinderung am/);
    }
  });
  it('Vertragsende nach dem Kredit kürzt den neuen Anspruch', () => {
    expect(fall({ arbeitsverhaeltnisEnde: '2026-02-10' }).ergebnis).toMatch(/dann bis und mit 10\.02\.2026\.$/);
  });
  it('Unfall und Dienst: die beschränkte Zeit beginnt neu, kein eigener Lohnanspruch behauptet', () => {
    for (const verhinderungsgrund of ['unfall', 'dienst'] as const) {
      expect(fall({ verhinderungsgrund }).ergebnis).toContain('beginnt die beschränkte Zeit nach Skala für das 3. Dienstjahr neu (2 Monate), dann bis und mit 28.02.2026');
    }
  });
  it('fehlt die Skala-Dauer des nächsten Dienstjahrs (ZH ab dem 53.), steht das als Hinweis da', () => {
    for (const verhinderungEnde of [undefined, '2022-06-01']) {
      expect(fall({ vertragsbeginn: '1970-01-01', verhinderungBeginn: '2021-12-01', kanton: 'ZH', verhinderungEnde }).warnungen.join()).toContain('Für das 53. Dienstjahr (ab 01.01.2022) ist in der Zürcher Skala keine Dauer hinterlegt');
    }
  });
  it('Eintritt am 29.2.: beide Zählungen des Jahrestags stehen da, im Schaltjahr nur eine', () => {
    const f = (verhinderungBeginn: string) => fall({ vertragsbeginn: '2020-02-29', verhinderungBeginn }).ergebnis;
    expect(f('2021-02-15')).toMatch(/am 28\.02\.2021 noch an.*bis und mit 27\.04\.2021.*erst am 01\.03\.2021, gilt dasselbe ab diesem Tag, dann bis und mit 30\.04\.2021\.$/);
    expect(f('2022-02-28')).toMatch(/27\.04\.2022.*am 01\.03\.2022 noch an.*30\.04\.2022.*schon am 28\.02\.2022, kommt am 01\.03\.2022 kein neuer Anspruch dazu\.$/);
    expect(f('2024-02-15')).toMatch(/am 29\.02\.2024 noch an.*jedem weiteren Jahrestag\.$/);
  });
});

describe('RV-280: Vorbehalt zur Skala für jedes genannte Dienstjahr', () => {
  const w = (x: Partial<LohnfortzahlungInput>) => fall({ vertragsbeginn: '2010-01-01', verhinderungBeginn: '2020-12-01', ...x }).warnungen.join('\n');
  it('genau ein Jahrestag, mit und ohne Enddatum: 12. Dienstjahr nicht belegt', () => {
    expect(w({ verhinderungEnde: '2021-06-01' })).toContain('Skala-Fortschreibung für das 12. Dienstjahr');
    expect(w({})).toContain('Skala-Fortschreibung für das 12. Dienstjahr');
  });
  it('NW: Widerspruch für beide Dienstjahre', () => {
    expect(w({ kanton: 'NW', verhinderungEnde: '2021-06-01' })).toMatch(/für das 11\. Dienstjahr[\s\S]*für das 12\. Dienstjahr/);
  });
  it('belegte Dienstjahre: kein Vorbehalt', () => {
    expect(w({ vertragsbeginn: '2011-01-01', verhinderungEnde: '2021-06-01' })).not.toContain('Fortschreibung');
    expect(w({ kanton: 'BE', verhinderungEnde: '2021-06-01' })).not.toContain('Fortschreibung');
    expect(w({ verhinderungEnde: '2020-12-31' })).not.toContain('Fortschreibung');
  });
});

describe('RV-282: Geldminimum deckt alle zahlenden Kredite', () => {
  const geld = (x: Partial<LohnfortzahlungInput>) => schritt(fall({ monatslohnBrutto: 6000, ...x }), '7');
  it('zwei Kredite: drei lückenlos bezahlte Monate = 18000, auch im PDF', () => {
    const x = { monatslohnBrutto: 6000, verhinderungEnde: '2026-06-01' };
    expect(geld(x)).toContain('Bezahlt 01.12.2025 bis 28.02.2026: 3 Monate = 90 Tage = ~CHF 18000.00. Geldminimum (primär geschuldet) zusammen: 90 Tage × CHF 200.00 = ~CHF 18000.00.');
    expect(pdf(fall(x)).replace(/['’\s]/g, '')).toContain('90Tage×CHF200.00=~CHF18000.00');
  });
  it('drei Kredite: 4200 + 12000 + 12000 = 28200', () => {
    expect(geld({ vertragsbeginn: '2020-01-01', verhinderungBeginn: '2020-12-01', verhinderungEnde: '2022-12-31' })).toContain('zusammen: 141 Tage × CHF 200.00 = ~CHF 28200.00');
  });
  it('50 %: halber Dezember 3000 + vier halbe Monate 12000 = 15000', () => {
    expect(geld({ arbeitsunfaehigkeitProzent: 50, verhinderungEnde: '2026-06-01' })).toContain('zusammen: 75 Tage × CHF 200.00 = ~CHF 15000.00');
  });
  it('ein Kredit, früher beendet oder teils bezogen: nur die bezahlten Tage sind geschuldet', () => {
    expect(geld({ verhinderungEnde: '2025-12-10' })).toContain('davon geschuldet 10 Tage = ~CHF 2000.00');
    expect(geld({ verhinderungBeginn: '2025-06-01', bereitsBezogeneTageImDienstjahr: 40 })).toContain('davon geschuldet 20 Tage = ~CHF 4000.00');
    expect(geld({ verhinderungBeginn: '2025-06-01', bereitsBezogeneTageImDienstjahr: 60 })).toContain('Geldminimum (primär geschuldet): 0 Tage × CHF 200.00 = ~CHF 0.00');
  });
  it('ein voller Kredit: Satz unverändert; ohne Ende der Vermerk zum neuen Anspruch nur am Jahrestag', () => {
    const satz = 'Geldminimum (primär geschuldet): Skala-Dauer 2 Monate ≈ 60 Tage × CHF 200.00 = ~CHF 12000.00 voller Lohn. ';
    expect(geld({ verhinderungBeginn: '2025-06-01' })).toContain(satz + 'Die Kalenderdauer');
    expect(geld({})).toContain(satz + 'Ein neuer Anspruch bei Fortdauer über den 31.12.2025 hinaus ist nicht enthalten.');
  });
});

describe('Geldminimum hängt nur an den bezahlten Tagen, nicht an ihrer Verteilung auf die Kredite', () => {
  const f = (vertragsbeginn: string, verhinderungBeginn: string, verhinderungEnde: string, x: Partial<LohnfortzahlungInput> = {}) =>
    fall({ monatslohnBrutto: 6000, vertragsbeginn, verhinderungBeginn, verhinderungEnde, ...x });
  const geld = (e: Ergebnis) => schritt(e, '7').match(/Geldminimum.*?: .*?([\d.]+) Tage × CHF 200\.00 = ~CHF (\d+\.\d\d)/)!.slice(1);
  it.each<[string, string, string, Partial<LohnfortzahlungInput>, string, string]>([
    ['2020-02-15', '2022-01-01', '2022-02-28', {}, '60', '12000.00'], // Januar und Februar
    ['2020-02-15', '2022-02-01', '2022-02-28', {}, '30', '6000.00'], // Februar
    ['2020-07-15', '2022-07-01', '2022-08-31', {}, '60', '12000.00'], // Juli und August
    ['2020-02-15', '2022-01-01', '2022-02-28', { arbeitsunfaehigkeitProzent: 50 }, '30', '6000.00'],
    ['2020-02-15', '2022-02-01', '2022-02-28', { kanton: 'ZH' }, '30', '6000.00'],
  ])('ganze Kalendermonate, Jahrestag mittendrin (Eintritt %s, krank %s bis %s)', (vb, von, bis, x, tage, chf) => {
    expect(geld(f(vb, von, bis, x))).toEqual([tage, chf]);
  });
  it('Lücke zwischen zwei Krediten: jeder zusammenhängende Zeitraum für sich', () => {
    // 20.1.–30.4.2022: 3 Monate + 11 Tage = 101; Lücke; 1.–10.3.2023: 10 Tage.
    const e = f('2020-03-01', '2022-01-20', '2023-03-10');
    expect(e.mitUnterbruch).toBe(true);
    expect(geld(e)).toEqual(['111', '22200.00']);
    expect(schritt(e, '7')).toContain('Bezahlt 20.01.2022 bis 30.04.2022: 3 Monate und 11 Tage = 101 Tage = ~CHF 20200.00; 01.03.2023 bis 10.03.2023: 10 Tage = ~CHF 2000.00.');
  });
  it('zahlt nur ein Kredit, ist seine Skala-Dauer die Obergrenze', () => {
    // 70 %: 2 Monate werden gerundet 3. Einen Tag vor deren Ende wären es 90 Tage zu 70 % = 63, das Budget ist 60.
    for (const bis of ['2025-08-30', '2025-08-31']) expect(geld(f('2024-01-01', '2025-06-01', bis, { arbeitsunfaehigkeitProzent: 70 })), bis).toEqual(['60', '12000.00']);
    expect(geld(f('2024-01-01', '2025-06-01', '2025-07-31', { arbeitsunfaehigkeitProzent: 70 }))).toEqual(['42', '8400.00']);
  });
  it('Eintritt am 29.2.: gleiche bezahlte Tage, gleicher Betrag, kein Hinweis', () => {
    for (const [bis, tage, chf] of [['2022-03-15', '45', '9000.00'], ['2022-04-15', '75', '15000.00']]) {
      for (const vb of ['2020-02-28', '2020-02-29', '2020-03-01']) {
        const e = f(vb, '2022-02-01', bis);
        expect(geld(e), vb).toEqual([tage, chf]);
        expect(e.offeneRechtsfragen).toBeUndefined();
      }
    }
  });
  it('Eintritt am 29.2.: weicht der Betrag ab, nennt der Hinweis beide', () => {
    // 70 %: Ab 28.2. ist es ein ganzer Kredit (Budget 60 Tage), ab 1.3. ein Tag und ein abgebrochener Kredit (90 Tage zu 70 % = 63).
    const e = f('2020-02-29', '2022-02-28', '2022-05-27', { arbeitsunfaehigkeitProzent: 70 });
    expect(geld(e)).toEqual(['60', '12000.00']);
    expect(e.offeneRechtsfragen![0]).toMatch(/Geldminimum ~CHF 12000\.00\. Beginnt es erst am 1\. März, .*Geldminimum ~CHF 12600\.00\.$/);
    // Andere Tage, anderer Betrag: 28.2. ist ein Lohntag mehr oder weniger.
    expect(f('2020-02-29', '2021-01-01', '2021-03-15').offeneRechtsfragen![0]).toMatch(/Geldminimum ~CHF \d+\.\d\d\. Beginnt es .*01\.03\.2021 bis 15\.03\.2021, Geldminimum ~CHF 7200\.00\.$/);
  });
});
