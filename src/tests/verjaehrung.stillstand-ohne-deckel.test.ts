// RV-160 (25.12.2026): Stillstand (Art. 134 OR) ohne Rundendeckel. Vorher brach
// die Verlängerung nach 24 Runden still ab; ein Stillstand, der erst kurz vor
// Fristende beginnt, wurde nur zum Teil angehängt (falsches «Verjährt»).
// Norm: OR, SR 220, Fassung 1.10.2026, Art. 132 Abs. 1, 134 Abs. 1 und 2, 78:
// https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de#art_134
import { describe, expect, it } from 'vitest';
import { addDays, addYears, parseISO } from 'date-fns';
import { berechneVerjaehrung, werktagsEnde, type VerjaehrungInput, type Stillstand } from '../lib/verjaehrung';
import { formatISO } from '../lib/datumsUtils';

const basis: VerjaehrungInput = {
  regime: 'ordentlich', beginnRelativ: '2015-01-10', stichtag: '2026-01-01', kanton: 'ZH',
};

/** Unabhängige Kontrolle: jeden Tag einzeln; ein stillstehender Tag wird mit einem weiteren Tag nachgeholt. */
function endeTagFuerTag(beginn: string, jahre: number, perioden: Stillstand[]): string {
  const start = parseISO(beginn);
  let rest = Math.round((addYears(start, jahre).getTime() - start.getTime()) / 86_400_000);
  let tag = start;
  while (rest > 0) {
    tag = addDays(tag, 1);
    const t = formatISO(tag);
    if (!perioden.some((p) => p.von <= t && t <= p.bis)) rest -= 1;
  }
  return formatISO(werktagsEnde(tag, 'ZH'));
}

describe('Verjährung: Stillstand kurz vor Fristende (Art. 134 OR, RV-160)', () => {
  it('Beginn 10.1.2015, Stillstand 31.12.2024–31.12.2029: offen bis 11.1.2030, nicht verjährt per 1.10.2025', () => {
    // Von Hand: letzter Tag ohne Stillstand 10.1.2025. Bis 30.12.2024 gelaufen, es
    // fehlen 31.12.2024–10.1.2025 = 11 Tage. Fortgang nach Ablauf des 31.12.2029
    // (Art. 134 Abs. 2 OR): 11. Tag = 11.1.2030, ein Freitag.
    const r = berechneVerjaehrung({ ...basis, stillstaende: [{ von: '2024-12-31', bis: '2029-12-31' }] });
    expect(r.verjaehrungISO).toBe('2030-01-11');
    expect(r.gehemmtTage).toBe(1827);
    expect(r.verjaehrtAmStichtag).toBe(false);
    expect(r.ergebnis).toContain('Nicht verjährt');
  });

  it('Stillstand ab dem letzten Tag wirkt ganz, ab dem Folgetag nicht mehr (Art. 132 Abs. 1 OR)', () => {
    // Letzter Tag Fr 10.1.2025: nur dieser Tag fehlt → 1.1.2030 (Feiertag) → Do 3.1.2030 (2.1. Berchtoldstag ZH).
    const amLetzten = berechneVerjaehrung({ ...basis, stillstaende: [{ von: '2025-01-10', bis: '2029-12-31' }] });
    expect(amLetzten.gehemmtTage).toBe(1817);
    expect(amLetzten.verjaehrungISO).toBe('2030-01-03');
    const danach = berechneVerjaehrung({ ...basis, stillstaende: [{ von: '2025-01-11', bis: '2029-12-31' }] });
    expect(danach.gehemmtTage).toBeUndefined();
    expect(danach.verjaehrungISO).toBe('2025-01-10');
  });

  it('absolute Frist (Art. 60 Abs. 1 OR): derselbe Stillstand hält auch sie an', () => {
    const r = berechneVerjaehrung({
      ...basis, regime: 'delikt', beginnRelativ: '2022-01-10', beginnAbsolut: '2015-01-10',
      stillstaende: [{ von: '2024-12-31', bis: '2029-12-31' }],
    });
    expect(r.relativEndeISO).toBe('2030-01-11');
    expect(r.absolutEndeISO).toBe('2030-01-11');
  });

  it('Unterbrechung nach langem Stillstand ist rechtzeitig (Art. 135 OR), nicht «wirkungslos»', () => {
    const r = berechneVerjaehrung({
      ...basis, stillstaende: [{ von: '2024-12-31', bis: '2029-12-31' }],
      unterbrechungen: [{ typ: 'betreibungsakt', datum: '2030-01-09' }],
    });
    expect(r.warnungen.some((w) => w.includes('wirkungslos'))).toBe(false);
    expect(r.verjaehrungISO).toBe('2040-01-09');
  });

  it('längster denkbarer Fall: 300 Perioden über 75 Jahre und 200 Betreibungsakte ohne Abschneiden', () => {
    // Das Formular begrenzt die Zahl der Einträge nicht. Je Quartal 60 Tage Stillstand.
    const perioden: Stillstand[] = [];
    for (let i = 0; i < 300; i++) {
      const von = new Date(2015, 1 + 3 * i, 1);
      perioden.push({ von: formatISO(von), bis: formatISO(addDays(von, 59)) });
    }
    const r = berechneVerjaehrung({ ...basis, stillstaende: perioden });
    expect(r.verjaehrungISO).toBe(endeTagFuerTag('2015-01-10', 10, perioden));
    expect(r.gehemmtTage).toBeGreaterThan(24 * 60);

    const akte = Array.from({ length: 200 }, (_, i) => ({
      typ: 'betreibungsakt' as const, datum: formatISO(new Date(2016 + i, 5, 15)),
    }));
    expect(berechneVerjaehrung({ ...basis, unterbrechungen: akte }).verjaehrungISO)
      .toBe(formatISO(werktagsEnde(parseISO('2225-06-15'), 'ZH')));
  });

  it('gleich der Rechnung Tag für Tag, für Perioden rund um das Fristende', () => {
    for (let versatz = -40; versatz <= 5; versatz += 3) {
      for (const dauer of [0, 1, 20, 400, 3000]) {
        for (const zweite of [1, 2, 30]) {
          const von = addDays(parseISO('2025-01-10'), versatz);
          const bis = addDays(von, dauer);
          const von2 = addDays(bis, zweite);
          const stillstaende = [
            { von: formatISO(von2), bis: formatISO(addDays(von2, dauer)) },
            { von: formatISO(von), bis: formatISO(bis) },
          ];
          expect(berechneVerjaehrung({ ...basis, stillstaende }).verjaehrungISO, JSON.stringify(stillstaende))
            .toBe(endeTagFuerTag('2015-01-10', 10, stillstaende));
        }
      }
    }
  });
});
