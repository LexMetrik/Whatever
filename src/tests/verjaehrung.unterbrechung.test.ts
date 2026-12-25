// RV-180 (25.12.2026): Unterbrechung und absolute Frist (Art. 60, 67, 128a, 135, 137, 138 OR).
// Eine Unterbrechung setzt relative UND absolute Frist neu an (BGE 112 II 231 E. 3e/aa; BGE 123 III
// 213 E. 6a); nach Urkunde/Urteil läuft stets eine zehnjährige Frist, auch nach weiteren
// Unterbrechungen: Folgerung aus Art. 137 OR; dass die neue Frist gleich lang dauert wie die
// unterbrochene, sagt BGer 4A_671/2016 E. 2.4 (Schlichtungsgesuch, nicht Urkunde oder Urteil).
// Vorher kappte der Rechner an der ursprünglichen absoluten Frist und meldete «verjährt» vor
// einer wirksamen Unterbrechung. RV-181: Beginn der Frist während eines Stillstands.
// OR, SR 220, Fassung 1.10.2026: https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de#art_137
import { describe, expect, it } from 'vitest';
import { berechneVerjaehrung, fristbeginne, REGIME, type Unterbrechung, type VerjaehrungInput, type VerjaehrungRegime } from '../lib/verjaehrung';

const A = (datum: string): Unterbrechung => ({ typ: 'anerkennung', datum });
const B = (datum: string): Unterbrechung => ({ typ: 'betreibungsakt', datum });
const U = (datum: string): Unterbrechung => ({ typ: 'urkunde_urteil', datum });
const K = (datum: string, prozessEnde?: string, mitUrteil = false): Unterbrechung => ({ typ: 'klage_schlichtung', datum, prozessEnde, mitUrteil });
type Fall = [text: string, input: Partial<VerjaehrungInput>, soll: string | undefined];
const basis = { kanton: 'ZH', stichtag: '2031-06-01' } as const;
const rechne = (i: Partial<VerjaehrungInput>) => berechneVerjaehrung({ ...basis, ...i } as VerjaehrungInput);

// Fristbeginne: [Kenntnis/Fälligkeit, Verhalten/Entstehung]
const delikt = { regime: 'delikt', beginnRelativ: '2020-06-01', beginnAbsolut: '2020-01-01' } as const;       // absolut bis 1.1.2030 → Do 3.1.2030
const deliktSpaet = { regime: 'delikt', beginnRelativ: '2028-09-01', beginnAbsolut: '2020-02-01' } as const; // absolut bis Fr 1.2.2030, vor Ende der relativen
const bereicherung = { regime: 'bereicherung', beginnRelativ: '2022-03-15', beginnAbsolut: '2021-06-10' } as const; // absolut bis 10.6.2031
const person = { regime: 'delikt_person', beginnRelativ: '2023-06-15', beginnAbsolut: '2022-08-20' } as const;      // absolut bis 20.8.2042
const personSpaet = { ...person, beginnRelativ: '2038-02-01' } as const;
const vertrag = { regime: 'vertrag_person', beginnRelativ: '2030-04-05', beginnAbsolut: '2020-02-12' } as const;    // absolut bis So 12.2.2040 → Mo 13.2.
const vertragSpaet = { ...vertrag, beginnRelativ: '2038-04-05' } as const;
const kurz = { regime: 'kurz', beginnRelativ: '2024-01-10' } as const;
const kurzKuenftig = { regime: 'kurz', beginnRelativ: '2026-07-01' } as const;
const ordentlich = { regime: 'ordentlich', beginnRelativ: '2024-01-10' } as const;

const FAELLE: Fall[] = [
  // Die zwei Fälle der Gegenprüfung
  ['Urteil 1.3.2023, Betreibung 6.1.2031: wieder 10 Jahre → So 6.1.2041 → Mo', { ...delikt, unterbrechungen: [K('2022-01-10', '2023-03-01', true), B('2031-01-06')] }, '2041-01-07'],
  // 10 J. ab 1.1.2022 = 1.1.2032, davon stehen 25.12.2031–31.12.2039 still: am 5.1.2034 noch nicht abgelaufen.
  // Neubeginn im Stillstand: Anfang nach dem 31.12.2039 (Art. 134 Abs. 2 OR), 10 Jahre → Fr 31.12.2049.
  ['Urkunde 1.1.2022, Stillstand bis 31.12.2039, Anerkennung 5.1.2034', { ...delikt, unterbrechungen: [U('2022-01-01'), A('2034-01-05')], stillstaende: [{ von: '2031-12-25', bis: '2039-12-31' }] }, '2049-12-31'],
  // Delikt, 3/10 Jahre
  ['ohne Unterbrechung: 3 Jahre ab Kenntnis', delikt, '2023-06-01'],
  ['Anerkennung: + 3 J. = So 10.5.2026 → Mo', { ...delikt, unterbrechungen: [A('2023-05-10')] }, '2026-05-11'],
  ['zwei Anerkennungen', { ...delikt, unterbrechungen: [A('2023-05-10'), A('2026-05-08')] }, '2029-05-08'],
  ['drei Betreibungsakte: über die ursprüngliche absolute Frist (3.1.2030) hinaus', { ...delikt, unterbrechungen: [B('2023-05-10'), B('2026-05-08'), B('2029-05-04')] }, '2032-05-04'],
  ['vierter Akt nach dem 3.1.2030 wirksam: 3.5.2035 ist Auffahrt → Fr', { ...delikt, unterbrechungen: [B('2023-05-10'), B('2026-05-08'), B('2029-05-04'), B('2032-05-03')] }, '2035-05-04'],
  ['Anerkennung einen Tag zu spät: wirkungslos', { ...delikt, unterbrechungen: [A('2023-06-02')] }, '2023-06-01'],
  ['Klage ohne Urteil: 3 J. ab Abschluss = So 1.3.2026 → Mo', { ...delikt, unterbrechungen: [K('2022-01-10', '2023-03-01')] }, '2026-03-02'],
  ['Klage ohne Urteil, dann Anerkennung', { ...delikt, unterbrechungen: [K('2022-01-10', '2023-03-01'), A('2026-02-20')] }, '2029-02-20'],
  ['Klage mit Urteil: 10 J. ab Abschluss', { ...delikt, unterbrechungen: [K('2022-01-10', '2023-03-01', true)] }, '2033-03-01'],
  ['Urteil, dann Anerkennung: wieder 10 J., nicht 3', { ...delikt, unterbrechungen: [K('2022-01-10', '2023-03-01', true), A('2024-04-05')] }, '2034-04-05'],
  ['Urteil, dann Klage ohne Urteil: 10 J. ab deren Abschluss = So 15.9.2041 → Mo', { ...delikt, unterbrechungen: [K('2022-01-10', '2023-03-01', true), K('2030-02-01', '2031-09-15')] }, '2041-09-16'],
  ['Urkunde: 1.1.2032 Feiertag, Fr 2.1. Berchtoldstag, Wochenende → Mo', { ...delikt, unterbrechungen: [U('2022-01-01')] }, '2032-01-05'],
  ['Klage hängig: kein Ablauf', { ...delikt, unterbrechungen: [K('2022-01-10')] }, undefined],
  ['Klage bis nach dem 3.1.2030 hängig, ohne Urteil: 3 J. ab Abschluss', { ...delikt, unterbrechungen: [K('2022-01-10', '2031-03-01')] }, '2034-03-01'],
  ['Betreibung während des Verfahrens verlegt den Beginn nicht vor', { ...delikt, unterbrechungen: [K('2022-01-10', '2025-03-01'), B('2023-06-05')] }, '2028-03-01'],
  ['Urkunde während des Verfahrens: 10 J. ab Abschluss', { ...delikt, unterbrechungen: [K('2022-01-10', '2025-03-01'), U('2023-06-05')] }, '2035-03-01'],
  // Delikt, späte Kenntnis: die absolute Frist endet zuerst
  ['späte Kenntnis: 10 J. ab Verhalten', deliktSpaet, '2030-02-01'],
  ['Unterbrechung vor der Kenntnis: relativ 1.9.2031 vor absolut 14.10.2035', { ...deliktSpaet, unterbrechungen: [A('2025-10-14')] }, '2031-09-01'],
  ['Unterbrechung vor der Kenntnis: absolut neu 5.3.2031 vor relativ 1.9.2031', { ...deliktSpaet, unterbrechungen: [A('2021-03-05')] }, '2031-03-05'],
  ['Betreibung kurz vor der absoluten Frist: + 3 J. = So 30.1.2033 → Mo', { ...deliktSpaet, unterbrechungen: [B('2030-01-30')] }, '2033-01-31'],
  ['Betreibung nach der absoluten Frist: wirkungslos', { ...deliktSpaet, unterbrechungen: [B('2030-02-04')] }, '2030-02-01'],
  // Bereicherung, 3/10 Jahre
  ['Bereicherung: Sa 15.3.2025 → Mo', bereicherung, '2025-03-17'],
  ['Anerkennung am verschobenen letzten Tag ist rechtzeitig', { ...bereicherung, unterbrechungen: [A('2025-03-17')] }, '2028-03-17'],
  ['Kette über die ursprüngliche absolute Frist (10.6.2031)', { ...bereicherung, unterbrechungen: [A('2025-03-17'), B('2028-03-17'), B('2031-03-14')] }, '2034-03-14'],
  ['Urkunde, dann Betreibung: 10 + 10 J.', { ...bereicherung, unterbrechungen: [U('2024-05-04'), B('2034-05-02')] }, '2044-05-02'],
  ['Klage ohne Urteil, Abschluss nach der ursprünglichen absoluten Frist', { ...bereicherung, unterbrechungen: [K('2025-02-03', '2032-08-20')] }, '2035-08-20'],
  // Personenschaden, 3/20 Jahre
  ['Delikt Person: 3 J. ab Kenntnis', person, '2026-06-15'],
  ['Delikt Person: Anerkennung', { ...person, unterbrechungen: [A('2024-09-08')] }, '2027-09-08'],
  ['Delikt Person: Kette über die ursprünglichen 20 Jahre (20.8.2042)', { ...person, unterbrechungen: ['2024-09-08', '2027-09-06', '2030-09-04', '2033-09-02', '2036-08-31', '2039-08-28', '2042-08-25'].map(A) }, '2045-08-25'],
  ['Delikt Person: Urteil, 10 J.', { ...person, unterbrechungen: [K('2025-02-01', '2027-11-04', true)] }, '2037-11-04'],
  ['Delikt Person: Anerkennung 8 J. vor der Kenntnis, relativ ab Kenntnis', { ...personSpaet, unterbrechungen: [A('2030-05-10')] }, '2041-02-01'],
  ['Delikt Person: Urkunde lange vor der Kenntnis, stets 10 J. = Sa 10.5.2036 → Mo', { ...personSpaet, unterbrechungen: [U('2026-05-10')] }, '2036-05-12'],
  ['Vertrag Person: 3 J. ab Kenntnis', vertrag, '2033-04-05'],
  ['Vertrag Person: Betreibung am verschobenen letzten Tag der 20 Jahre', { ...vertragSpaet, unterbrechungen: [B('2040-02-13')] }, '2043-02-13'],
  ['Vertrag Person: Betreibung einen Tag danach ist wirkungslos', { ...vertragSpaet, unterbrechungen: [B('2040-02-14')] }, '2040-02-13'],
  // 5.4.2033, es fehlen 1.–5.4. = 5 Tage → 5.10.2033; Anerkennung 3.10.2033 rechtzeitig
  ['Vertrag Person: Stillstand 1.4.–30.9.2033, dann Anerkennung', { ...vertrag, stillstaende: [{ von: '2033-04-01', bis: '2033-09-30' }], unterbrechungen: [A('2033-10-03')] }, '2036-10-03'],
  // Eine Frist (Art. 127/128 OR)
  ['kurze Frist: Urkunde, dann Anerkennung: wieder 10 J., nicht 5', { ...kurz, unterbrechungen: [U('2026-03-05'), A('2035-03-06')] }, '2045-03-06'],
  ['Anerkennung vor der Fälligkeit: 5 J. ab Fälligkeit (Art. 130 Abs. 1 OR)', { ...kurzKuenftig, unterbrechungen: [A('2025-05-01')] }, '2031-07-01'],
  ['Anerkennung vor der Fälligkeit: 10 J. ab Fälligkeit', { ...kurzKuenftig, regime: 'ordentlich', unterbrechungen: [A('2025-05-01')] }, '2036-07-01'],
  ['Urteil vor der Fälligkeit: 5 J. (BGer 5C.171/2000 E. 6a)', { ...kurzKuenftig, unterbrechungen: [K('2024-05-02', '2026-05-01', true)] }, '2031-07-01'],
  // Am Tag des Urteils fällig genügt (Art. 137 Abs. 2 OR; BGer 5C.171/2000 E. 6a): 10 J. ab 10.1.2024 = Di 10.1.2034, nicht 5
  ['kurze Frist: Urteil am Fälligkeitstag', { ...kurz, unterbrechungen: [K('2023-12-05', '2024-01-10', true)] }, '2034-01-10'],
  // Massgeblich ist die Fälligkeit beim Urteil, nicht bei der Klage; Neubeginn mit dem Abschluss (Art. 138 Abs. 1 OR): Mi 20.9.2034
  ['kurze Frist: Klage vor, Urteil nach der Fälligkeit', { ...kurz, unterbrechungen: [K('2023-12-05', '2024-09-20', true)] }, '2034-09-20'],
  // Es zählt die zeitliche Folge, nicht die Reihenfolge der Eingabe: 10.5.2023 rechtzeitig (bis 1.6.2023) → So 10.5.2026 → Mo;
  // 8.5.2026 also rechtzeitig → 3 J. = Di 8.5.2029 (Art. 135, 137 Abs. 1 OR)
  ['Handlungen in umgekehrter Reihenfolge eingegeben', { ...delikt, unterbrechungen: [B('2026-05-08'), B('2023-05-10')] }, '2029-05-08'],
  // Rückzug oder Einigung am Tag der Klage: unterbrochen, neue Frist ab diesem Tag (Art. 135 Ziff. 2, 138 Abs. 1 OR) → Fr 10.1.2025
  ['Verfahren am Tag der Klage abgeschlossen', { ...delikt, unterbrechungen: [K('2022-01-10', '2022-01-10')] }, '2025-01-10'],
  // Stillstand rund um den Fristbeginn (RV-181)
  // Der Tag des Fristbeginns zählt nicht mit (Art. 132 Abs. 1 OR); erster Tag der Frist ist der 11.1.2024
  ['Stillstand nur am Tag des Fristbeginns: ohne Wirkung', { ...ordentlich, stillstaende: [{ von: '2024-01-10', bis: '2024-01-10' }] }, '2034-01-10'],
  ['Stillstand nur am ersten Tag der Frist: 10 J. ab 11.1.2024', { ...ordentlich, stillstaende: [{ von: '2024-01-11', bis: '2024-01-11' }] }, '2034-01-11'],
  ['Stillstand von vor Fristbeginn bis 1.2.2024: 10 J. ab 1.2.2024', { ...ordentlich, stillstaende: [{ von: '2024-01-01', bis: '2024-02-01' }] }, '2034-02-01'],
  ['Stillstand bis 31.3.2024 mit 29.2.2024: 10 J. ab 31.3.2024, nicht 1.4.2034', { ...ordentlich, stillstaende: [{ von: '2024-01-01', bis: '2024-03-31' }] }, '2034-03-31'],
  ['ebenso, wenn er am ersten Tag nach dem Fristbeginn einsetzt', { ...ordentlich, stillstaende: [{ von: '2024-01-11', bis: '2024-03-31' }] }, '2034-03-31'],
  ['Stillstand vor Fristbeginn zählt nicht, der spätere (10 Tage) schon', { ...ordentlich, stillstaende: [{ von: '2023-01-01', bis: '2023-01-05' }, { von: '2025-03-01', bis: '2025-03-10' }] }, '2034-01-20'],
];

describe('Verjährung: Unterbrechungsketten, von Hand gerechnet (RV-180, RV-181)', () => {
  it.each(FAELLE)('%s', (_text, input, soll) => {
    const r = rechne(input);
    expect(r.verjaehrungISO).toBe(soll);
    expect(r.verjaehrtAmStichtag).toBe(soll !== undefined && soll < basis.stichtag);
  });

  it('nach der Unterbrechung nennen Text und Eckdaten den Neubeginn, nicht Kenntnis und Verhalten', () => {
    const r = rechne({ ...delikt, unterbrechungen: [B('2023-05-10')] });
    expect(r.absolutEndeISO).toBe('2033-05-10');
    expect(r.ergebnis).toContain('3 Jahre ab Neubeginn durch Unterbrechung');
    expect(r.annahmen.some((a) => a.includes('BGE 112 II 231'))).toBe(true);
    const titel = rechne({ ...delikt, unterbrechungen: [U('2022-01-01'), A('2024-04-05')] });
    expect(titel.absolutEndeISO).toBeUndefined();
    expect(fristbeginne({ ...basis, ...delikt, unterbrechungen: [U('2022-01-01'), A('2024-04-05')] }))
      .toEqual({ relativ: { abISO: '2024-04-05', grund: 'neubeginn' }, stetsZehnJahre: true });
    expect(titel.ergebnis).toContain('stets 10 Jahre, Art. 137 Abs. 2 OR');
  });

  it('Rechenweg, Annahmen und Ergebnis nennen Dauer und Beginn, von denen gerechnet ist', () => {
    const weg = (i: Partial<VerjaehrungInput>) => rechne(i).rechenweg.map((s) => `${s.beschreibung}: ${s.zwischenergebnis}`).join('\n');
    // Urkunde: eine zehnjährige Frist, nicht «relativ und absolut neu»
    const urkunde = weg({ ...delikt, unterbrechungen: [U('2022-01-03')] });
    expect(urkunde).toContain('die Verjährung beginnt neu mit einer Frist von 10 Jahren (stets 10 Jahre, Art. 137 Abs. 2 OR)');
    expect(urkunde).not.toContain('absolute Frist von');
    // Hängiges Verfahren: spätere Handlungen setzen nichts neu an (Art. 138 Abs. 1 OR)
    expect(weg({ ...delikt, unterbrechungen: [K('2022-01-10'), B('2023-02-01')] }).match(/^Unterbrechung –/gm)).toHaveLength(1);
    // Annahme zur absoluten Frist nur nach Unterbrechung, Zusatz nur bei 20 Jahren
    const annahmen = (i: Partial<VerjaehrungInput>) => rechne(i).annahmen.join(' ');
    expect(annahmen(delikt)).not.toContain('BGE 112 II 231');
    expect(annahmen({ ...delikt, unterbrechungen: [B('2023-05-10')] })).not.toContain('20-jährige');
    expect(annahmen({ ...person, unterbrechungen: [A('2024-09-08')] })).toContain('Für die 20-jährige Frist haben wir keinen Entscheid gefunden');
    // Unterbrechung vor der Kenntnis: absolut ab Neubeginn, relativ ab Kenntnis
    expect(weg({ ...deliktSpaet, unterbrechungen: [A('2021-03-05')] })).toContain('10 Jahre ab Neubeginn durch Unterbrechung (05.03.2021) → 05.03.2031');
    expect(rechne({ ...deliktSpaet, unterbrechungen: [A('2021-03-05')] }).ergebnis).toContain('absolute Frist (10 Jahre ab Neubeginn durch Unterbrechung)');
    expect(rechne({ ...deliktSpaet, unterbrechungen: [A('2025-10-14')] }).ergebnis).toContain('relative Frist (3 Jahre ab Kenntnis');
    // Beginn im Stillstand: 11.1.–1.2.2024 = 22 Tage, die Frist läuft ab dessen Ende
    const still = rechne({ ...ordentlich, stillstaende: [{ von: '2024-01-01', bis: '2024-02-01' }] });
    expect(still.gehemmtTage).toBe(22);
    expect(still.rechenweg.some((s) => s.zwischenergebnis.includes('sie beginnt erst nach dem Ende des Stillstands am 01.02.2024'))).toBe(true);
    expect(rechne({ ...delikt, stillstaende: [{ von: '2019-12-01', bis: '2020-08-31' }] }).ergebnis).toContain('relative Frist (3 Jahre ab Ende des Stillstands)');
  });

  it('zwei offene Fragen zugleich: beide stehen im Ergebnis', () => {
    // 5 J. ab Fälligkeit 5.7.2026 = Sa 5.7.2031 → Mo 7.7.2031 = erster Tag des Stillstands; dazu Urkunde vor der Fälligkeit
    const r = rechne({ regime: 'kurz', beginnRelativ: '2026-07-05', unterbrechungen: [U('2025-05-01')], stillstaende: [{ von: '2031-07-07', bis: '2031-09-30' }] });
    expect(r.verjaehrungISO).toBe('2031-07-07');
    expect(r.ergebnis.match(/Nicht geklärt:/g)).toHaveLength(2);
  });

  it('«wirkungslos» trägt den Vorbehalt nur, wenn die Handlung nach der anderen Lesart rechtzeitig wäre', () => {
    const spaet = (datum: string) => rechne({ ...kurzKuenftig, unterbrechungen: [U('2025-05-01'), A(datum)] }).warnungen.find((w) => w.includes('bleibt wirkungslos'))!;
    expect(spaet('2034-01-10')).toContain('nach der anderen ist die Handlung rechtzeitig'); // vor dem 1.7.2036
    expect(spaet('2037-01-10')).not.toContain('nach der anderen'); // nach beiden Enden
  });

  it('offene Fragen: beide Daten nur in den abhängigen Fällen', () => {
    const urkunde = rechne({ ...kurzKuenftig, unterbrechungen: [U('2025-05-01')] });
    expect(urkunde.verjaehrungISO).toBe('2031-07-01');
    expect(urkunde.ergebnis).toContain('endet die Frist erst am 01.07.2036');
    const person20 = rechne({ ...personSpaet, stichtag: '2037-01-01', unterbrechungen: [U('2026-05-10')] });
    expect(person20.ergebnis).toMatch(/^Verjährt nach der hier gerechneten Lesart, aber nicht geklärt:/);
    expect(person20.ergebnis).toContain('endet die Frist erst am 01.02.2041');
    expect(person20.verdiktOffen).toBe(true);
    expect(person20.warnungen[0]).toContain('nach der anderen Lesart ist die Forderung noch nicht verjährt');
    for (const [, i] of FAELLE.filter(([t]) => !t.includes('lange vor der Kenntnis'))) {
      expect(rechne(i).ergebnis).not.toContain('Nicht geklärt');
    }
  });
});

describe('Verjährung: Unterbrechung und Stillstand verkürzen nie (Art. 134, 137 OR)', () => {
  it('ein weiterer Akt oder Stillstand verlegt das Ende nie nach vorne (4000 Fälle, feste Saat)', () => {
    let z = 20261225;
    const zufall = () => { z = (z + 0x6D2B79F5) | 0; let t = Math.imul(z ^ (z >>> 15), 1 | z); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const bis = (n: number) => Math.floor(zufall() * n);
    const tag = (n: number) => new Date(Date.UTC(2020, 0, 1 + n)).toISOString().slice(0, 10);
    const akt = (t: number) => [A(tag(t)), B(tag(t)), U(tag(t)), K(tag(t), tag(t + bis(1200))), K(tag(t), tag(t + bis(1200)), true), K(tag(t))][bis(20) ? bis(5) : 5];
    const still = (t: number) => ({ von: tag(t), bis: tag(t + bis([30, 400, 3500][bis(3)])) });
    const regimes = Object.keys(REGIME) as VerjaehrungRegime[];
    const ende = (i: VerjaehrungInput) => berechneVerjaehrung(i).verjaehrungISO ?? '9999';
    let ausnahmen = 0;
    for (let n = 0; n < 4000; n++) {
      const regime = regimes[n % regimes.length];
      const v = bis(2000);
      const kette: Unterbrechung[] = [];
      for (let k = bis(4), t = v - 60 + bis(1000); k > 0; k--, t += bis(1500)) kette.push(akt(t));
      const input: VerjaehrungInput = {
        ...basis, regime, beginnAbsolut: tag(v), beginnRelativ: tag(v + bis([400, 3000, 6500][bis(3)])),
        unterbrechungen: kette, stillstaende: Array.from({ length: bis(3) }, () => still(v - 300 + bis(5500))),
      };
      const mehr = n % 2
        ? { ...input, stillstaende: [...input.stillstaende!, still(v + bis(5000))] }
        : { ...input, unterbrechungen: [...kette, akt(v + bis(4000))] };
      const [vorher, nachher] = [ende(input), ende(mehr)];
      if (nachher >= vorher) continue;
      // Einzige gewollte Ausnahme: Art. 137 Abs. 2 OR «stets die zehnjährige», auch wenn die bisherige
      // Frist länger war (BGer 5A_730/2018 E. 3.2.1); nur bei 20 Jahren absolut, mit beiden Daten im Ergebnis.
      expect(REGIME[regime].absolutJahre, JSON.stringify(mehr)).toBe(20);
      expect(berechneVerjaehrung(mehr).ergebnis, JSON.stringify(mehr)).toContain('Verkürzen Urkunde oder Urteil eine längere Frist nicht');
      ausnahmen++;
    }
    expect(ausnahmen).toBeGreaterThan(0); // die Ausnahme kommt im Raster vor
  });
});
