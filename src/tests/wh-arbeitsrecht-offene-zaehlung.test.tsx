// Offene Zählweisen und stille Annahmen im Arbeitsrecht (RV-241, RV-243, RV-256, RV-258, RV-259, RV-275, RV-276, RV-278, RV-279).
// Normen: Art. 77, 324a, 335b, 335c, 336c OR — Fedlex SR 220, Stand 1.10.2026, abgerufen 25.12.2026.
// Offene Rechtsfragen: gerechnet ist die für die kündigende Partei vorsichtigere Lesart, die andere steht beim Ergebnis.
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { berechneSperrfristen } from '../lib/sperrfristen';
import { berechneKuendigungsfrist } from '../lib/kuendigungsfrist';
import { KAG_DEFAULTS, kagZusammenstellen, pruefeKagGates, type KagAntworten } from '../lib/vorlagen/kuendigungArbeitgeber';
import { KAN_DEFAULTS, kanZusammenstellen, pruefeKanGates, type KanAntworten } from '../lib/vorlagen/kuendigungArbeitnehmer';
import { dokumentAlsText } from '../lib/vorlagen/vorlagenText';
import { buildPdfModel, modelText } from '../lib/pdf/pdfModel';
import { MemoryRouter } from 'react-router-dom';
import { KombinierteAnsicht } from '../components/forms/KombinierteAnsicht';
import { ErgebnisAnzeige } from '../components/ErgebnisAnzeige';
import { kalenderLabels, nurInReiterA, rechneLohnfortzahlung } from '../components/forms/lohnfortzahlungEingaben';
import type { LohnfortzahlungInput, Sperrereignis, SperrfristenInput } from '../types/legal';

const krank = (von: string, bis: string, ref?: number): Sperrereignis =>
  ({ typ: 'krankheit_unfall', von, bis, ...(ref == null ? {} : { gleicheUrsacheWieEreignis: ref }) });
const basis: SperrfristenInput = {
  vertragsbeginn: '2020-05-22', zugangKuendigung: '2022-08-19', kuendigendePartei: 'arbeitgeber',
  probezeitMonate: 1, kuendigungsterminMonatsende: true, sperrereignisse: [],
};

describe('RV-241: Rückfall nach einer Krankheit ganz in der Probezeit', () => {
  // Rückfall ab 21.5.2022 im 2. Dienstjahr: 90 Tage, Anfangstag nicht mitgezählt (Art. 77 OR) → bis 19.8.2022.
  const fall = (zugangKuendigung: string, bis = '2022-12-31') => berechneSperrfristen({
    ...basis, zugangKuendigung, sperrereignisse: [krank('2020-06-08', '2022-04-21'), krank('2022-05-21', bis, 0)],
  });
  it('Zugang 19.8.2022: nichtig, neu ab 20.8.; die andere Zählung steht beim Ergebnis', () => {
    const e = fall('2022-08-19');
    expect([e.status, e.fruehesteNeueKuendigungISO]).toEqual(['nichtig', '2022-08-20']);
    const [frage, ...weitere] = e.offeneRechtsfragen!.filter((w) => w.startsWith('Erster Tag'));
    expect(weitere).toEqual([]);
    expect(frage).toContain('ersten Tag des Rückfalls (Ereignis 2)');
    expect(frage).toContain('Zählt er mit, ist die Kündigung gültig und das Arbeitsverhältnis endet am 31.10.2022');
    expect(e.sperrtage!.at(-1)).toMatchObject({ bisISO: '2022-08-19', beansprucht: 90, kontingent: 90, verbleibend: 0 });
  });
  it('Zugang 18.8.: neu ab 20.8. oder 19.8.; Zugang 20.8.: gültig, kein Hinweis zum ersten Tag', () => {
    const e = fall('2022-08-18');
    expect(e.fruehesteNeueKuendigungISO).toBe('2022-08-20');
    expect(e.offeneRechtsfragen!.join()).toContain('19.08.2022');
    const frei = fall('2022-08-20');
    expect(frei.status).toBe('ok');
    expect(frei.offeneRechtsfragen).toBeUndefined();
  });
  it('gleich lang wie eine erste Erkrankung am selben Tag', () => {
    const neu = berechneSperrfristen({ ...basis, sperrereignisse: [krank('2022-05-21', '2022-12-31')] });
    expect(fall('2022-08-19').fruehesteNeueKuendigungISO).toBe(neu.fruehesteNeueKuendigungISO);
  });
  it('Rückfall von einem Tag bleibt geschützt; der zweite Rückfall zählt jeden Tag', () => {
    const e = fall('2022-05-21', '2022-05-21');
    expect([e.status, e.fruehesteNeueKuendigungISO]).toEqual(['nichtig', '2022-05-22']);
    // 21.–30.5.: 9 Tage bezogen, Rest 81 → ab 10.6. bis 29.8.
    const zwei = berechneSperrfristen({ ...basis, zugangKuendigung: '2022-07-01', sperrereignisse: [
      krank('2020-06-08', '2022-04-21'), krank('2022-05-21', '2022-05-30', 0), krank('2022-06-10', '2022-12-31', 0)] });
    expect(zwei.fruehesteNeueKuendigungISO).toBe('2022-08-30');
  });
  it('schliesst der Eintrag lückenlos an die Probezeit an, gilt dasselbe wie für die Krankheit am Stück', () => {
    // Eintritt 4.3.2021, Probezeit bis 4.4.; nur montags Arbeit, darum keine Verlängerung. 30 Tage ab 5.4. bis 4.5.
    const am = (...sperrereignisse: Sperrereignis[]) => berechneSperrfristen({
      ...basis, vertragsbeginn: '2021-03-04', zugangKuendigung: '2021-04-18', arbeitstageWoche: [1], sperrereignisse }).fruehesteNeueKuendigungISO;
    expect(am(krank('2021-04-01', '2021-04-04'), krank('2021-04-05', '2021-05-17', 0))).toBe('2021-05-05');
    expect(am(krank('2021-04-01', '2021-05-17'))).toBe('2021-05-05');
  });
});

describe('RV-243: Eintritt am 29.2., Zugang am 28.2.', () => {
  const fall = (x: Partial<SperrfristenInput> = {}): SperrfristenInput =>
    ({ ...basis, vertragsbeginn: '2020-02-29', zugangKuendigung: '2021-02-28', probezeitMonate: 1, ...x });
  it.each(['arbeitgeber', 'arbeitnehmer'] as const)('Kündigung durch %s: zwei Monate gerechnet, ein Monat steht beim Ergebnis', (kuendigendePartei) => {
    const e = berechneSperrfristen(fall({ kuendigendePartei }));
    expect(e.beendigungISO).toBe('2021-04-30');
    expect(e.offeneRechtsfragen).toHaveLength(1);
    expect(e.offeneRechtsfragen![0]).toContain('31.03.2021');
    expect(e.warnungen).toContain(e.offeneRechtsfragen![0]);
    const html = renderToStaticMarkup(<ErgebnisAnzeige titel="T" ergebnis={e} />);
    expect(html).toContain('data-offene-rechtsfragen="1"');
    expect(html).toContain('31.03.2021');
  });
  it('auch ohne Sperrfristen-Rechner (Vorlage) und beim Übergang zum 10. Dienstjahr', () => {
    const r = berechneKuendigungsfrist(fall({ vertragsbeginn: '2016-02-29', zugangKuendigung: '2025-02-28', kuendigendePartei: 'arbeitnehmer' }));
    expect(r.fristMonate).toBe(3);
    expect(r.ergebnis.offeneRechtsfragen![0]).toMatch(/31\.05\.2025.*30\.04\.2025/);
  });
  it('mit Krankheit vergleicht der Hinweis beide Lesarten samt Sperrfrist', () => {
    // 30 Tage ab 1.1.2021 sind am 31.1. abgelaufen; beginnt am 28.2. das 2. Dienstjahr, lebt die Sperrfrist auf (BGE 133 III 517 E. 3.3).
    const e = berechneSperrfristen(fall({ sperrereignisse: [krank('2021-01-01', '2021-12-31')] }));
    expect(e.status).toBe('nichtig');
    expect(e.offeneRechtsfragen!.filter((w) => w.startsWith('Eintritt am 29. Februar'))).toHaveLength(1);
    expect(e.offeneRechtsfragen![0]).toContain('Beginnt es erst am 1. März, ist die Kündigung gültig');
  });
  it('kein Hinweis neben dem Grenztag, im Schaltjahr, bei anderem Eintritt oder gleichem Ergebnis', () => {
    for (const x of [
      { zugangKuendigung: '2021-02-27' }, { zugangKuendigung: '2021-03-01' }, { zugangKuendigung: '2024-02-28' }, { zugangKuendigung: '2024-02-29' },
      { zugangKuendigung: '2022-02-28' }, // 2. oder 3. Dienstjahr: beide zwei Monate
      { vertragsbeginn: '2020-02-28' }, { vertragsbeginn: '2020-03-01' },
      { abweichendeFristMonate: 3, abweichendeFristFormGueltig: true },
    ]) expect(berechneSperrfristen(fall(x)).offeneRechtsfragen, JSON.stringify(x)).toBeUndefined();
    expect(berechneSperrfristen(fall({ zugangKuendigung: '2021-02-27' })).beendigungISO).toBe('2021-03-31');
    expect(berechneSperrfristen(fall({ zugangKuendigung: '2021-03-01' })).beendigungISO).toBe('2021-05-31');
  });
});

describe('RV-275: Eintritt am 29.2., Arbeitsunfähigkeit am 28.2., anderer Zugang', () => {
  // Krank ab 1.1.2021: 30 Tage bis 31.1. Am Jahrestag leben 60 Tage auf (BGE 133 III 517 E. 3.3): ab 28.2. bis 28.4., ab 1.3. bis 29.4.
  const fall = (zugangKuendigung: string, x: Partial<SperrfristenInput> = {}) => berechneSperrfristen({
    ...basis, vertragsbeginn: '2020-02-29', zugangKuendigung, sperrereignisse: [krank('2021-01-01', '2021-12-31')], ...x });
  const hinweise = (e: ReturnType<typeof fall>) => (e.offeneRechtsfragen ?? []).filter((w) => w.startsWith('Eintritt am 29. Februar'));
  it('Zugang 29.4.: nichtig gerechnet (vorsichtiger), das gültige Gegenergebnis steht dabei', () => {
    const e = fall('2021-04-29');
    expect([e.status, e.fruehesteNeueKuendigungISO]).toEqual(['nichtig', '2021-04-30']);
    expect(hinweise(e)).toHaveLength(1);
    expect(hinweise(e)[0]).toMatch(/^Eintritt am 29\. Februar, Arbeitsunfähigkeit am 28\. Februar: .*Gerechnet ist der 1\. März .*frühestens am 30\.04\.2021 .*Beginnt es schon am 28\. Februar, ist die Kündigung gültig und das Arbeitsverhältnis endet am 30\.06\.2021\.$/);
    expect(e.warnungen).toContain(hinweise(e)[0]);
  });
  it('Zugang 28.4.: nach beiden Lesarten nichtig, neu ab 30.4. oder 29.4.', () => {
    const e = fall('2021-04-28');
    expect(e.fruehesteNeueKuendigungISO).toBe('2021-04-30');
    expect(hinweise(e)[0]).toContain('29.04.2021');
  });
  it('Zugang vor dem Jahrestag: die laufende Frist steht verschieden lang still (freies Datum)', () => {
    // Zugang 10.2., 1 Monat bis 10.3.; Stillstand ab 28.2. bis 28.4. oder ab 1.3. bis 29.4.: je 60 Tage, Ende 9.5. Endet die Krankheit am 15.3.: 16 oder 15 Tage.
    expect(hinweise(fall('2021-02-10', { kuendigungsterminMonatsende: false }))).toEqual([]);
    const e = fall('2021-02-10', { kuendigungsterminMonatsende: false, sperrereignisse: [krank('2021-01-01', '2021-03-15')] });
    expect(e.beendigungISO).toBe('2021-03-26');
    expect(hinweise(e)[0]).toMatch(/Gerechnet ist der 28\. Februar .*26\.03\.2021.*erst am 1\. März.*25\.03\.2021/);
  });
  it('kein Hinweis am Tag danach, bei Eintritt 28.2. oder 1.3. oder ohne Arbeitsunfähigkeit am 28.2.', () => {
    const faelle = [fall('2021-04-30'), fall('2021-01-20'),
      ...['2020-02-28', '2020-03-01'].flatMap((vertragsbeginn) => ['2021-04-28', '2021-04-29'].map((z) => fall(z, { vertragsbeginn }))),
      fall('2021-04-29', { sperrereignisse: [krank('2021-01-01', '2021-02-27')] }), fall('2021-04-29', { sperrereignisse: [krank('2021-03-01', '2021-12-31')] })];
    for (const e of faelle) expect(hinweise(e)).toEqual([]);
    expect([faelle[0].status, faelle[0].beendigungISO]).toEqual(['ok', '2021-06-30']);
  });
});

describe('RV-276: Lohnfortzahlung, Eintritt am 29.2., Arbeitsverhinderung am 28.2.', () => {
  const fall = (verhinderungBeginn: string, x: Partial<LohnfortzahlungInput> = {}) => rechneLohnfortzahlung({
    vertragsbeginn: '2020-02-29', verhinderungBeginn, arbeitsunfaehigkeitProzent: 100, kanton: 'BS', ktgGleichwertigVorhanden: false, ...x }).ergebnis!;
  it('Beginn am 28.2.: 3 Wochen gerechnet, 2 Monate stehen beim Ergebnis, in Kopie und PDF', () => {
    const e = fall('2021-02-28');
    expect(e.ergebnis).toContain('bis und mit 20.03.2021 (3 Wochen)');
    expect(e.offeneRechtsfragen).toHaveLength(1);
    const [frage] = e.offeneRechtsfragen!;
    expect(frage).toMatch(/^Eintritt am 29\. Februar, Arbeitsverhinderung am 28\. Februar: .*Gerechnet ist der 1\. März .*1\. Dienstjahr \(3 Wochen\).*20\.03\.2021\. Beginnt es schon am 28\. Februar, gilt das 2\. Dienstjahr \(2 Monate\) .*27\.04\.2021\.$/);
    expect(renderToStaticMarkup(<ErgebnisAnzeige titel="T" ergebnis={e} />)).toContain('data-offene-rechtsfragen="1"');
    expect(modelText(buildPdfModel({ title: 'T', domain: 'arbeitsrecht', fileBase: 'T', inputs: {}, sections: [{ titel: 'T', ergebnis: e }], disclaimer: '' }))).toContain('gilt das 2. Dienstjahr (2 Monate) und die beschränkte Zeit nach Skala reicht bis und mit 27.04.2021');
    expect(e.warnungen).toContain(frage);
  });
  it('«Kombiniert» zeigt denselben Hinweis', () => {
    const html = (verhinderungBeginn: string) => renderToStaticMarkup(
      <MemoryRouter><KombinierteAnsicht startwerte={{ vertragsbeginn: '2020-02-29', verhinderungBeginn, kanton: 'BS' }} /></MemoryRouter>);
    expect(html('2021-02-28')).toContain('Arbeitsverhinderung am 28. Februar');
    expect(html('2021-03-01')).not.toContain('Arbeitsverhinderung am 28. Februar');
  });
  it('mit Ende der Verhinderung beginnt der neue Kredit am 28.2. oder am 1.3.: beide Enden stehen da', () => {
    // 2 Monate ab 28.2. bis 27.4., ab 1.3. bis 30.4.
    for (const von of ['2021-02-01', '2021-02-28']) {
      const e = fall(von, { verhinderungEnde: '2021-06-01' });
      expect(e.letzterTagISO).toBe('2021-04-27');
      expect(e.offeneRechtsfragen![0]).toMatch(/Gerechnet ist der 28\. Februar .*27\.04\.2021\. Beginnt es erst am 1\. März, .*30\.04\.2021\.$/);
    }
  });
  it('schon bezogene Tage: aufgebraucht im alten, voller Kredit im neuen Dienstjahr', () => {
    const e = fall('2021-02-28', { bereitsBezogeneTageImDienstjahr: 21 });
    expect(e.status).toBe('kein_anspruch');
    expect(e.offeneRechtsfragen![0]).toMatch(/Kontingent des 1\. Dienstjahrs aufgebraucht.*2\. Dienstjahr \(2 Monate\).*27\.04\.2021/);
  });
  it('kein Hinweis neben dem Grenztag, bei anderem Eintritt, gleicher Dauer oder im KTG-Regime', () => {
    for (const e of [
      fall('2021-02-27'), fall('2021-03-01'), fall('2024-02-28'), fall('2024-02-29'), fall('2021-02-28', { vertragsbeginn: '2020-02-28' }),
      fall('2021-02-28', { vertragsbeginn: '2020-03-01' }), fall('2022-02-28'), // 2. oder 3. Dienstjahr: beide 2 Monate
      fall('2021-02-28', { verhinderungEnde: '2021-03-10' }), fall('2021-02-28', { ktgGleichwertigVorhanden: true }),
    ]) expect(e.offeneRechtsfragen).toBeUndefined();
    expect(fall('2021-02-27').letzterTagISO).toBe('2021-03-19');
    expect(fall('2021-03-01').letzterTagISO).toBe('2021-04-30');
  });
});

describe('RV-276: Lohntag am 28.2., wenn der alte Kredit schon aufgebraucht ist', () => {
  // Krank ab 1.1.2021, BS: 3 Wochen bis 21.1. Der neue Kredit zahlt ab 28.2. oder ab 1.3.; der letzte bezahlte Tag ist derselbe.
  const fall = (x: Partial<LohnfortzahlungInput> = {}) => rechneLohnfortzahlung({
    vertragsbeginn: '2020-02-29', verhinderungBeginn: '2021-01-01', verhinderungEnde: '2021-03-15', arbeitsunfaehigkeitProzent: 100, kanton: 'BS', ktgGleichwertigVorhanden: false, ...x }).ergebnis!;
  it('das gerechnete Ergebnis bleibt, beide Reihen bezahlter Tage stehen da', () => {
    const e = fall();
    expect(e.ergebnis).toContain('1. Kredit (1. DJ) bis 21.01.2021, 2. Kredit (2. DJ) ab 28.02.2021 bis und mit 15.03.2021.');
    expect(e.offeneRechtsfragen).toHaveLength(1);
    expect(e.offeneRechtsfragen![0]).toMatch(/Gerechnet ist der 28\. Februar .*01\.01\.2021 bis 21\.01\.2021 und 28\.02\.2021 bis 15\.03\.2021\. Beginnt es erst am 1\. März, .*01\.01\.2021 bis 21\.01\.2021 und 01\.03\.2021 bis 15\.03\.2021\.$/);
    expect(e.warnungen).toContain(e.offeneRechtsfragen![0]);
  });
  it.each<[string, Partial<LohnfortzahlungInput>, string]>([
    ['schon bezogene Tage', { bereitsBezogeneTageImDienstjahr: 21 }, '01.03.2021 bis 15.03.2021.'],
    ['ZH', { kanton: 'ZH', verhinderungBeginn: '2021-02-01', verhinderungEnde: '2021-04-15' }, '01.03.2021 bis 15.04.2021.'],
    ['BE', { kanton: 'BE', verhinderungBeginn: '2021-01-04' }, '01.03.2021 bis 15.03.2021.'],
    ['späterer Jahrestag', { verhinderungBeginn: '2021-11-01', verhinderungEnde: '2022-03-15' }, '01.03.2022 bis 15.03.2022.'],
    ['Ende am 28.2. selbst', { verhinderungEnde: '2021-02-28' }, 'gilt das 1. Dienstjahr (3 Wochen) und die beschränkte Zeit nach Skala reicht bis und mit 21.01.2021.'],
    ['Arbeitsverhältnis endet am 28.2.', { arbeitsverhaeltnisEnde: '2021-02-28' }, 'reicht bis und mit 21.01.2021.'],
    ['Beginn am 28.2., Tage bezogen', { verhinderungBeginn: '2021-02-28', bereitsBezogeneTageImDienstjahr: 21 }, '01.03.2021 bis 15.03.2021.'],
  ])('%s: Hinweis mit dem anderen Wert', (_, x, wert) => {
    const [frage] = fall(x).offeneRechtsfragen!;
    expect(frage.endsWith(wert), frage).toBe(true);
  });
  it('ohne Ende: gleicher letzter Tag, aber andere Dauer des Kredits', () => {
    // Arbeitsverhältnis bis 5.3.2021: 3 Wochen oder 2 Monate, beide bis 5.3. gekappt; Dauer und Geldminimum weichen ab.
    const [frage] = fall({ verhinderungBeginn: '2021-02-28', verhinderungEnde: undefined, arbeitsverhaeltnisEnde: '2021-03-05' }).offeneRechtsfragen!;
    expect(frage).toMatch(/1\. Dienstjahr \(3 Wochen\).*2\. Dienstjahr \(2 Monate\).*05\.03\.2021\.$/);
  });
  it('kein Hinweis, wo dieselben Tage bezahlt sind', () => {
    for (const x of [
      { vertragsbeginn: '2020-02-28' }, { vertragsbeginn: '2020-03-01' }, { verhinderungEnde: '2021-02-27' }, { verhinderungEnde: undefined },
      { verhinderungBeginn: '2021-02-10' }, // 3 Wochen decken den 28.2.; Ende vor dem Ende beider Kredite
      { verhinderungBeginn: '2023-12-01', verhinderungEnde: '2024-06-01' }, // Schaltjahr
      { ktgGleichwertigVorhanden: true },
    ]) expect(fall(x).offeneRechtsfragen, JSON.stringify(x)).toBeUndefined();
  });
});

describe('RV-278: ein Kredit für jedes Dienstjahr der Verhinderung (BGer 4P.87/2002 E. 3, 4A_215/2011 E. 4.2)', () => {
  const fall = (x: Partial<LohnfortzahlungInput> = {}) => rechneLohnfortzahlung({
    vertragsbeginn: '2020-01-01', verhinderungBeginn: '2020-12-01', verhinderungEnde: '2022-12-31', arbeitsunfaehigkeitProzent: 100, kanton: 'BS', ktgGleichwertigVorhanden: false, ...x }).ergebnis!;
  it('zwei Jahrestage: der Kredit des 3. Dienstjahrs steht da, auch im Rechenweg', () => {
    const e = fall();
    expect(e.ergebnis).toBe('Lohnfortzahlung über Dienstjahreswechsel: 1. Kredit (1. DJ) bis 21.12.2020, 2. Kredit (2. DJ) ab 01.01.2021 bis 28.02.2021, 3. Kredit (3. DJ) ab 01.01.2022 bis und mit 28.02.2022.');
    expect(e.letzterTagISO).toBe('2022-02-28');
    expect(e.rechenweg.find((s) => s.beschreibung.startsWith('Schritt 6b'))!.zwischenergebnis).toContain('über die Jahrestage 01.01.2021 und 01.01.2022 ins 3. Dienstjahr');
    expect(e.annahmen.join()).toContain('4P.87/2002');
  });
  it('vier Jahrestage, jeder Kredit nach der Dauer seines Dienstjahrs', () => {
    const ende = (kanton: LohnfortzahlungInput['kanton']) => fall({ kanton, verhinderungEnde: '2024-12-31' });
    expect(ende('BS').ergebnis).toContain('4. Kredit (4. DJ) ab 01.01.2023 bis 31.03.2023, 5. Kredit (5. DJ) ab 01.01.2024 bis und mit 31.03.2024');
    expect(ende('BE').ergebnis).toContain('2. Kredit (2. DJ) ab 01.01.2021 bis 31.01.2021, 3. Kredit (3. DJ) ab 01.01.2022 bis 28.02.2022');
    expect(ende('ZH').letzterTagISO).toBe('2024-03-17'); // 11 Wochen
  });
  it('gestreckter Kredit endet am Vortag des nächsten Jahrestags, kein Unterbruch', () => {
    // 10 %: 2 Monate werden 20 Monate; ab 1.1.2021 bis 31.12.2021, ab 1.1.2022 bis zum Ende der Verhinderung.
    const e = fall({ arbeitsunfaehigkeitProzent: 10 });
    expect(e.ergebnis).toContain('2. Kredit (2. DJ) ab 01.01.2021 bis 31.12.2021, 3. Kredit (3. DJ) ab 01.01.2022 bis und mit 31.12.2022');
    expect(e.mitUnterbruch).toBeUndefined();
  });
  it('Vortag des zweiten Jahrestags: zwei Kredite, unverändert; am Jahrestag selbst drei', () => {
    expect(fall({ verhinderungEnde: '2021-12-31' }).ergebnis).toBe('Lohnfortzahlung über Dienstjahreswechsel: 1. Kredit (1. DJ) bis 21.12.2020, 2. Kredit (2. DJ) ab 01.01.2021 bis und mit 28.02.2021.');
    expect(fall({ verhinderungEnde: '2022-01-01' }).ergebnis).toContain('3. Kredit (3. DJ) ab 01.01.2022 bis und mit 01.01.2022');
  });
  it('kein Kredit nach dem Ende des Arbeitsverhältnisses, auch nicht des zweiten Dienstjahrs', () => {
    expect(fall({ arbeitsverhaeltnisEnde: '2021-06-30' }).letzterTagISO).toBe('2021-02-28');
    const e = fall({ verhinderungBeginn: '2020-11-01', arbeitsverhaeltnisEnde: '2020-12-15' });
    expect(e.ergebnis).toBe('Lohnfortzahlung bis und mit 21.11.2020 (3 Wochen).');
    expect(fall({ arbeitsverhaeltnisEnde: '2020-12-15', bereitsBezogeneTageImDienstjahr: 21 }).status).toBe('kein_anspruch');
  });
  it('Eintritt 29.2.: der Hinweis nennt jeden Jahrestag', () => {
    const [frage] = fall({ vertragsbeginn: '2020-02-29' }).offeneRechtsfragen!;
    expect(frage).toContain('28.02.2021 (2. Dienstjahr) und 28.02.2022 (3. Dienstjahr)');
    expect(frage).toMatch(/01\.03\.2021 bis 30\.04\.2021 und 01\.03\.2022 bis 30\.04\.2022\.$/);
  });
  it('Vorbehalte zur Skala stehen auch für die weiteren Dienstjahre da', () => {
    expect(fall({ vertragsbeginn: '2010-01-01' }).warnungen.join()).toMatch(/12\. Dienstjahr.*13\. Dienstjahr/);
  });
  it('die Legende des Kalenders nennt den Unterbruch, sonst nicht', () => {
    expect(kalenderLabels(false, undefined, fall().mitUnterbruch).band).toContain('nicht jeder Tag ist bezahlt');
    const ohne = fall({ verhinderungBeginn: '2021-12-15', verhinderungEnde: '2022-05-01' });
    expect(kalenderLabels(false, undefined, ohne.mitUnterbruch).band).toBe('bezahlter Zeitraum');
  });
});

describe('RV-279: kein Kredit vor dem Beginn der Verhinderung', () => {
  const fall = (x: Partial<LohnfortzahlungInput> = {}) => rechneLohnfortzahlung({
    vertragsbeginn: '2020-02-29', verhinderungBeginn: '2021-02-28', verhinderungEnde: '2021-06-01', arbeitsunfaehigkeitProzent: 100, kanton: 'BS', ktgGleichwertigVorhanden: false, ...x }).ergebnis!;
  const text = (e: ReturnType<typeof fall>) => [e.ergebnis, e.rechenweg.find((s) => s.beschreibung.startsWith('Schritt 6b'))!.zwischenergebnis].join('\n');
  it('Beginn am Jahrestag: der 1. Kredit hat keinen bezahlten Tag, das Ende bleibt', () => {
    const e = fall();
    expect(text(e)).not.toContain('27.02.2021');
    expect(e.ergebnis).toContain('1. Kredit (1. DJ) ohne bezahlten Tag (die Verhinderung beginnt am Jahrestag), 2. Kredit (2. DJ) ab 28.02.2021 bis und mit 27.04.2021');
    expect([e.zeitraumVonISO, e.letzterTagISO, e.mitUnterbruch]).toEqual(['2021-02-28', '2021-04-27', undefined]);
  });
  it('schon bezogene Tage: «aufgebraucht» statt eines Endes vor dem Beginn', () => {
    const e = fall({ vertragsbeginn: '2020-05-01', verhinderungBeginn: '2021-03-01', bereitsBezogeneTageImDienstjahr: 21 });
    expect(text(e)).not.toContain('28.02.2021');
    expect(text(e).match(/1\. Kredit \(1\. DJ\) aufgebraucht/g)).toHaveLength(2);
  });
  it('Beginn am Vortag: der 1. Kredit endet am 27.2. wie bisher', () => {
    expect(fall({ verhinderungBeginn: '2021-02-27' }).ergebnis).toContain('1. Kredit (1. DJ) bis 27.02.2021, 2. Kredit (2. DJ) ab 28.02.2021');
  });
});

describe('RV-258: KTG-Checkliste ohne Angabe zu den Risiken', () => {
  const voll = { taggeldProzent: 80, leistungsdauerTage: 720, karenzTage: 2, praemienAnteilArbeitgeberProzent: 50, schriftlichVereinbart: true };
  const lf = (ktgKriterien: LohnfortzahlungInput['ktgKriterien']): LohnfortzahlungInput => ({
    vertragsbeginn: '2024-01-01', verhinderungBeginn: '2026-01-01', arbeitsunfaehigkeitProzent: 100, kanton: 'ZH', ktgGleichwertigVorhanden: true, ktgKriterien });
  const schritt = (k: LohnfortzahlungInput['ktgKriterien']) => rechneLohnfortzahlung(lf(k)).ergebnis!;
  it('fünf Angaben: unvollständig, die fehlende ist genannt; Regime unverändert', () => {
    const e = schritt(voll);
    expect(e.rechenweg[0].zwischenergebnis).toContain('Angaben unvollständig – Gleichwertigkeit nicht geprüft. Es fehlt: abgedeckte Risiken.');
    expect(e.rechenweg[0].zwischenergebnis).not.toContain('Kriterien erfüllt');
    expect(e.status).toBe('ktg_regime');
  });
  it('ja erfüllt, nein ist fraglich; «Kombiniert» nennt die Angabe', () => {
    expect(schritt({ ...voll, alleRisikenAbgedeckt: true }).rechenweg[0].zwischenergebnis).toContain('Kriterien erfüllt');
    expect(schritt({ ...voll, alleRisikenAbgedeckt: false }).rechenweg[0].zwischenergebnis).toContain('fraglich');
    expect(nurInReiterA(lf({ ...voll, alleRisikenAbgedeckt: true })).join()).toContain('alle Risiken abgedeckt: ja');
    expect(nurInReiterA(lf({ ...voll, alleRisikenAbgedeckt: false })).join()).toContain('alle Risiken abgedeckt: nein');
    expect(nurInReiterA(lf(voll)).join()).not.toContain('Risiken');
  });
});

describe('RV-256, RV-259: Vorlagen rechnen die Probezeit wie der Rechner', () => {
  const daten = { vertragsbeginn: '2026-01-01', zugangKuendigung: '2026-01-20', probezeit: 'vereinbart' as const };
  const kag = (x: Partial<KagAntworten>) => { const a = { ...KAG_DEFAULTS, ...daten, ...x }; const z = kagZusammenstellen(a); return { ende: z.engine?.beendigungISO, blocker: pruefeKagGates(a, z.engine, z.nichtBerechenbar).blocker, text: dokumentAlsText(z.ergebnis) }; };
  const kan = (x: Partial<KanAntworten>) => { const a = { ...KAN_DEFAULTS, ...daten, ...x }; const z = kanZusammenstellen(a); return { ende: z.engine?.beendigungsdatum?.toLocaleDateString('sv-SE'), blocker: pruefeKanGates(a, z.engine, z.nichtBerechenbar).blocker, text: dokumentAlsText(z.ergebnis) }; };
  it.each([0, 1, 2, 3, 4])('Probezeit %i: Rechner und beide Vorlagen gleich, Export frei', (probezeitMonate) => {
    for (const zugangKuendigung of ['2026-01-20', '2026-02-10', '2026-04-10']) {
      const soll = (kuendigendePartei: 'arbeitgeber' | 'arbeitnehmer') => berechneSperrfristen({ ...basis, vertragsbeginn: '2026-01-01', zugangKuendigung, kuendigendePartei, probezeitMonate }).beendigungISO;
      expect(kag({ probezeitMonate, zugangKuendigung })).toMatchObject({ ende: soll('arbeitgeber'), blocker: [] });
      expect(kan({ probezeitMonate, zugangKuendigung })).toMatchObject({ ende: soll('arbeitnehmer'), blocker: [] });
    }
  });
  it('Probezeit 0 (wegbedungen, Art. 335b Abs. 2 OR): ein Monat auf Monatsende, nicht sieben Tage', () => {
    expect(kag({ probezeitMonate: 0 }).ende).toBe('2026-02-28');
    expect(kan({ probezeitMonate: 0 }).ende).toBe('2026-02-28');
  });
  it.each([
    [{ probezeitMonate: 1.5, zugangKuendigung: '2026-02-10' }, 'Probezeit: nur ganze Monate'],
    [{ probezeitMonate: -1 }, 'Probezeit: nur ganze Monate'],
    [{ fristQuelle: 'abweichend' as const, abweichendeFristFormGueltig: true, probezeit: 'keine' as const, abweichendeFristMonate: 1.3 }, 'Abweichende Frist: nur ganze oder halbe Monate'],
    [{ fristQuelle: 'abweichend' as const, abweichendeFristFormGueltig: true, probezeit: 'keine' as const, abweichendeFristMonate: 1000000000 }, 'nicht berechenbar'],
  ])('%j: gemeldet, Export gesperrt, kein Datum im Brief, kein Absturz', (x, meldung) => {
    for (const r of [kag(x), kan(x)]) {
      expect(r.ende).toBeUndefined();
      expect(r.blocker.join()).toContain(meldung);
      expect(r.text).toContain('per ________');
    }
  });
});
