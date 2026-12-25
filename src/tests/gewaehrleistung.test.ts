import { describe, it, expect } from 'vitest';
import { berechneGewaehrleistung } from '../lib/gewaehrleistung';
import type { GewaehrleistungInput } from '../lib/gewaehrleistung';

const base = (over: Partial<GewaehrleistungInput>): GewaehrleistungInput => ({
  vertragstyp: 'fahrniskauf',
  vertragsdatum: '2025-05-01',
  objekt: 'beweglich',
  uebergabe: '2025-06-02',
  mangelTyp: 'offen',
  kanton: 'ZH',
  stichtag: '2026-06-04',
  ...over,
});

describe('Gewährleistung – Regime-Weiche und Grundfristen', () => {
  it('Fahrniskauf (Altrecht): 2 Jahre ab Ablieferung; Rüge «sofort» mit Richtwerten', () => {
    const r = berechneGewaehrleistung(base({}));
    expect(r.rechtsstand).toBe('alt');
    expect(r.verjaehrung.jahre).toBe(2);
    expect(r.verjaehrung.endeISO).toBe('2027-06-02'); // Mi
    expect(r.ruege.art).toBe('sofort');
    expect(r.ruege.sicherISO).toBe('2025-06-05');
    expect(r.ruege.richtwertISO).toBe('2025-06-09');
    expect(r.ruege.maximalISO).toBe('2025-06-13');
  });

  it('Fahrniskauf neu, integrierte Sache: 60-Tage-Rüge (zwingend) ab Entdeckung; Verjährung 5 Jahre', () => {
    const r = berechneGewaehrleistung(base({
      vertragsdatum: '2026-02-01', objekt: 'integriert',
      uebergabe: '2026-03-02', mangelTyp: 'versteckt', entdeckung: '2026-05-04',
    }));
    expect(r.rechtsstand).toBe('neu');
    expect(r.ruege.art).toBe('tage60');
    expect(r.ruege.zwingend).toBe(true);
    expect(r.ruege.endeISO).toBe('2026-07-03'); // Fr
    expect(r.verjaehrung.jahre).toBe(5);
    expect(r.verjaehrung.endeISO).toBe('2031-03-03'); // 02.03.2031 = So → Mo
  });

  it('Altrecht bleibt für Altverträge massgeblich (keine 60-Tage-Frist)', () => {
    const r = berechneGewaehrleistung(base({
      vertragsdatum: '2025-12-15', objekt: 'integriert', uebergabe: '2026-02-02',
    }));
    expect(r.rechtsstand).toBe('alt');
    expect(r.ruege.art).toBe('sofort');
    expect(r.verjaehrung.jahre).toBe(5); // Art. 210 Abs. 2 galt schon altrechtlich
  });

  it('Werkvertrag, unbewegliches Werk (neu): 60-Tage-Rüge; 5 Jahre ab Abnahme', () => {
    const r = berechneGewaehrleistung(base({
      vertragstyp: 'werkvertrag', vertragsdatum: '2026-01-15', objekt: 'unbeweglich',
      uebergabe: '2026-04-01',
    }));
    expect(r.ruege.art).toBe('tage60');
    expect(r.verjaehrung.jahre).toBe(5);
    expect(r.verjaehrung.teilzwingend).toBe(true);
    expect(r.verjaehrung.endeISO).toBe('2031-04-01'); // Di
  });

  it('Grundstückkauf (alt): Verjährung 5 Jahre ab Eigentumserwerb, Rüge «sofort» analog Art. 201', () => {
    const r = berechneGewaehrleistung(base({
      vertragstyp: 'grundstueckkauf', vertragsdatum: '2025-03-01',
      uebergabe: '2025-04-01', eigentumserwerb: '2025-04-15',
    }));
    expect(r.ruege.art).toBe('sofort');
    expect(r.verjaehrung.endeISO).toBe('2030-04-15'); // Mo
    expect(r.verjaehrung.teilzwingend).toBe(false);
  });

  it('Grundstückkauf (neu): 60-Tage-Rüge zwingend; 5 Jahre teilzwingend', () => {
    const r = berechneGewaehrleistung(base({
      vertragstyp: 'grundstueckkauf', vertragsdatum: '2026-03-01',
      uebergabe: '2026-05-01', eigentumserwerb: '2026-05-15',
    }));
    expect(r.ruege.art).toBe('tage60');
    expect(r.ruege.zwingend).toBe(true);
    expect(r.verjaehrung.teilzwingend).toBe(true);
  });

  it('Grundstückkauf ohne Eigentumserwerbsdatum → unzulässig', () => {
    const r = berechneGewaehrleistung(base({ vertragstyp: 'grundstueckkauf' }));
    expect(r.status).toBe('unzulaessig');
  });

  it('Arglist: Rügeobliegenheit entfällt; Verjährung 10 Jahre', () => {
    const r = berechneGewaehrleistung(base({ arglist: true }));
    expect(r.ruege.art).toBe('entfaellt');
    expect(r.verjaehrung.jahre).toBe(10);
    expect(r.verjaehrung.endeISO).toBe('2035-06-04'); // Mo
  });
});

describe('Gewährleistung – vereinbarte Fristen (Mindest-/Höchstdauern)', () => {
  it('Konsumentenkauf: Verkürzung unter 2 Jahre unwirksam (Neuware)', () => {
    const r = berechneGewaehrleistung(base({ konsumentenkauf: true, vereinbarteVerjaehrungJahre: 1 }));
    expect(r.verjaehrung.vereinbartUnwirksam).toBe(true);
    expect(r.verjaehrung.jahre).toBe(2);
  });

  it('Konsumentenkauf, gebrauchte Sache: 1 Jahr zulässig', () => {
    const r = berechneGewaehrleistung(base({ konsumentenkauf: true, gebraucht: true, vereinbarteVerjaehrungJahre: 1 }));
    expect(r.verjaehrung.vereinbartUnwirksam).toBeFalsy();
    expect(r.verjaehrung.jahre).toBe(1);
  });

  it('Werk unbeweglich (neu): Verkürzung unter 5 Jahre unwirksam (Art. 371 Abs. 3)', () => {
    const r = berechneGewaehrleistung(base({
      vertragstyp: 'werkvertrag', vertragsdatum: '2026-01-15', objekt: 'unbeweglich',
      uebergabe: '2026-04-01', vereinbarteVerjaehrungJahre: 2,
    }));
    expect(r.verjaehrung.vereinbartUnwirksam).toBe(true);
    expect(r.verjaehrung.jahre).toBe(5);
  });

  // Fachänderung F5-05 (RL-06, 24.9.2026): Die Altabrede wird nach altem Recht
  // beurteilt (Art. 1 Abs. 2 SchlT ZGB; BBl 2022 2743 Ziff. 4.2); Art. 371 Abs. 2
  // OR a.F. war dispositiv, Art. 371 Abs. 3 OR n.F. (AS 2025 270) wirkt nicht zurück.
  it('Übergangsrecht: Altvertrag mit kürzerer Frist, die am 1.1.2026 noch lief → Abrede bleibt wirksam (altes Recht)', () => {
    const r = berechneGewaehrleistung(base({
      vertragstyp: 'werkvertrag', vertragsdatum: '2025-06-01', objekt: 'unbeweglich',
      uebergabe: '2025-07-01', vereinbarteVerjaehrungJahre: 1,
    }));
    expect(r.verjaehrung.vereinbartUnwirksam).toBe(false);
    expect(r.verjaehrung.jahre).toBe(1);
    expect(r.verjaehrung.endeISO).toBe('2026-07-01'); // Mi
    expect(r.warnungen.some((w) => w.includes('Übergangsrecht'))).toBe(true);
  });

  it('Verlängerung über 10 Jahre wird gekappt', () => {
    const r = berechneGewaehrleistung(base({ vereinbarteVerjaehrungJahre: 12 }));
    expect(r.verjaehrung.jahre).toBe(10);
    expect(r.warnungen.some((w) => w.includes('Höchstdauer'))).toBe(true);
  });
});

describe('Gewährleistung – Rüge-Beurteilung und Hinweise', () => {
  it('erhobene Rüge wird gegen die Richtwerte beurteilt', () => {
    const sicher = berechneGewaehrleistung(base({ ruegeErhobenAm: '2025-06-04' }));
    expect(sicher.ruege.beurteilung).toContain('sicher rechtzeitig');
    const spaet = berechneGewaehrleistung(base({ ruegeErhobenAm: '2025-06-20' }));
    expect(spaet.ruege.beurteilung).toContain('verspätet');
  });

  it('60-Tage-Frist: Rüge am letzten Tag rechtzeitig, danach verspätet', () => {
    const cfg = {
      vertragsdatum: '2026-02-01', objekt: 'integriert' as const,
      uebergabe: '2026-03-02', mangelTyp: 'versteckt' as const, entdeckung: '2026-05-04',
    };
    expect(berechneGewaehrleistung(base({ ...cfg, ruegeErhobenAm: '2026-07-03' })).ruege.beurteilung).toContain('rechtzeitig');
    expect(berechneGewaehrleistung(base({ ...cfg, ruegeErhobenAm: '2026-07-06' })).ruege.beurteilung).toContain('verspätet');
  });

  it('Entdeckung nach Verjährungseintritt → Warnung (Art. 210 Abs. 1)', () => {
    const r = berechneGewaehrleistung(base({
      mangelTyp: 'versteckt', entdeckung: '2027-09-01', stichtag: '2027-09-02',
    }));
    expect(r.warnungen.some((w) => w.includes('erst später entdeckt') || w.includes('später entdeckt'))).toBe(true);
    expect(r.verjaehrung.verjaehrtAmStichtag).toBe(true);
  });

  it('SIA 118 (Werkvertrag, offener Mangel): Rüge während zweijähriger Garantiefrist', () => {
    const r = berechneGewaehrleistung(base({
      vertragstyp: 'werkvertrag', objekt: 'beweglich', sia118: true, uebergabe: '2025-06-02',
    }));
    expect(r.ruege.art).toBe('sia');
    expect(r.ruege.endeISO).toBe('2027-06-02');
    expect(r.verjaehrung.jahre).toBe(5); // Art. 180 SIA 118
  });
});

// RL-06 (W2·30-RL-W1): Übergangsrecht der Teilrevision «Baumängel» (AS 2025 270,
// in Kraft 1.1.2026, ohne eigene Übergangsbestimmung) und SIA 118.
// Normen geprüft 24.9.2026 gegen Fedlex SR 220 (Fassungen 1.1.2025 und 1.1.2026),
// SR 210 (Fassung 1.7.2026), AS 2025 270 und BBl 2022 2743 Ziff. 4.2.
describe('Gewährleistung – Übergangsrecht und SIA 118 (RL-06)', () => {
  it('F5-05: Altvertrag (2025), Abnahme nach dem 1.1.2026 – vereinbarte 2 Jahre bleiben wirksam (Art. 1 Abs. 2 SchlT ZGB)', () => {
    const r = berechneGewaehrleistung(base({
      vertragstyp: 'werkvertrag', vertragsdatum: '2025-06-01', objekt: 'unbeweglich',
      uebergabe: '2026-03-02', vereinbarteVerjaehrungJahre: 2,
    }));
    expect(r.rechtsstand).toBe('alt');
    expect(r.verjaehrung.teilzwingend).toBe(false);
    expect(r.verjaehrung.vereinbartUnwirksam).toBe(false);
    expect(r.verjaehrung.jahre).toBe(2);
    expect(r.verjaehrung.endeISO).toBe('2028-03-02'); // Do
    expect(r.warnungen.some((w) => w.includes('Art. 1 Abs. 2 SchlT ZGB'))).toBe(true);
  });

  it('F5-05: Grundstückkauf (alt) – vereinbarte Verkürzung auf 1 Jahr bleibt wirksam (Art. 219 Abs. 3 aOR dispositiv)', () => {
    const r = berechneGewaehrleistung(base({
      vertragstyp: 'grundstueckkauf', vertragsdatum: '2025-06-01',
      uebergabe: '2025-06-20', eigentumserwerb: '2025-06-20', vereinbarteVerjaehrungJahre: 1,
    }));
    expect(r.verjaehrung.vereinbartUnwirksam).toBe(false);
    expect(r.verjaehrung.jahre).toBe(1);
    expect(r.verjaehrung.endeISO).toBe('2026-06-22'); // 20.6.2026 = Sa → Mo
  });

  // F5-06 (Gegenprüfung 24.9.2026 widerlegt die Einschränkung auf Gebäude): Art. 219 Abs. 3 OR a.F.
  // gilt nach BGE 104 II 265 E. 3 für alle Grundstücksmängel, auch unüberbauter Grundstücke;
  // die Botschaft BBl 2022 2743 S. 35 Fn. 88 bestätigt das. Keine Unsicherheits-Warnung (§8).
  it('F5-06: Grundstückkauf (alt) – 5 Jahre für alle Grundstücksmängel, kein «nur Gebäude»-Vorbehalt (BGE 104 II 265 E. 3)', () => {
    const r = berechneGewaehrleistung(base({
      vertragstyp: 'grundstueckkauf', vertragsdatum: '2025-03-01',
      uebergabe: '2025-04-01', eigentumserwerb: '2025-04-15',
    }));
    expect(r.rechtsstand).toBe('alt');
    expect(r.verjaehrung.jahre).toBe(5);
    expect(r.verjaehrung.endeISO).toBe('2030-04-15'); // Mo
    expect(r.warnungen.some((w) => /Gebäude|Art\. 221\b|strittig/.test(w))).toBe(false);
    const schritt3 = r.rechenweg.find((s) => s.beschreibung.startsWith('Schritt 3'));
    expect(schritt3?.normen?.some((n) => n.artikel === 'Art. 219 Abs. 3 OR' && /BGE 104 II 265\b/.test(n.bemerkung ?? '') && !/Gebäude/.test(n.bemerkung ?? ''))).toBe(true);
  });

  it('S3-b: SIA 118 schaltet die teilzwingende 5-Jahres-Frist nicht aus (Werk unbeweglich, neues Recht)', () => {
    const r = berechneGewaehrleistung(base({
      vertragstyp: 'werkvertrag', vertragsdatum: '2026-02-01', objekt: 'unbeweglich',
      uebergabe: '2026-04-01', sia118: true, vereinbarteVerjaehrungJahre: 2,
    }));
    expect(r.verjaehrung.teilzwingend).toBe(true);
    expect(r.verjaehrung.vereinbartUnwirksam).toBe(true);
    expect(r.verjaehrung.jahre).toBe(5);
    expect(r.verjaehrung.endeISO).toBe('2031-04-01'); // Di
  });

  it('S3-b Gegenprobe: SIA 118 bei beweglichem Werk – 5 Jahre nur vertraglich, nicht teilzwingend', () => {
    const r = berechneGewaehrleistung(base({
      vertragstyp: 'werkvertrag', vertragsdatum: '2026-02-01', objekt: 'beweglich',
      uebergabe: '2026-04-01', sia118: true,
    }));
    expect(r.verjaehrung.jahre).toBe(5);
    expect(r.verjaehrung.teilzwingend).toBe(false);
  });

  it('F5-08: SIA 118 bei unbeweglichem Werk (neu) – 60-Tage-Rüge gerechnet, längere SIA-Rügefrist nur als Hinweis', () => {
    const r = berechneGewaehrleistung(base({
      vertragstyp: 'werkvertrag', vertragsdatum: '2026-02-01', objekt: 'unbeweglich',
      uebergabe: '2026-04-01', sia118: true,
    }));
    expect(r.ruege.art).toBe('tage60');
    expect(r.warnungen.some((w) => w.includes('SIA-Norm 118') && w.includes('längere Rügefrist'))).toBe(true);
  });
});

// RV-77 (25.12.2026): Entscheidtabelle Vertragstyp × Sache × Anspruchsgegner.
// Soll aus Fedlex SR 220 (Fassung 1.10.2026; altes Recht Fassung 1.1.2025),
// Beginn beim Plan nach BGE 130 III 362 E. 4.2 und BGE 115 II 456 E. 2.
describe('Gewährleistung – Entscheidtabelle Art. 201/210/219/219a/367/370/371 OR (RV-77)', () => {
  const plan = { vertragstyp: 'werkvertrag', objekt: 'plan', planAblieferung: '2026-02-16' } as const;
  // Vertrag 2026-02-02 (neu) bzw. 2025-02-03 (alt), Übergabe/Abnahme Mo 6.4.2026
  // [Fall, Eingabe, Rüge neu, Rüge alt, Jahre, Norm, teilzwingend (neu)]
  const TABELLE: [string, Partial<GewaehrleistungInput>, 'sofort' | 'tage60', number, string, boolean][] = [
    ['Kauf, bewegliche Sache → Verkäufer', { objekt: 'beweglich' }, 'sofort', 2, 'Art. 210 Abs. 1 OR', false],
    ['Kauf, integrierte Sache → Verkäufer', { objekt: 'integriert' }, 'tage60', 5, 'Art. 210 Abs. 2 OR', false],
    ['Werk beweglich → Unternehmer (auch Plan ohne Baumangel)', { vertragstyp: 'werkvertrag', objekt: 'beweglich' }, 'sofort', 2, 'Art. 371 Abs. 1 OR', false],
    ['Werk integriert → Unternehmer', { vertragstyp: 'werkvertrag', objekt: 'integriert' }, 'tage60', 5, 'Art. 371 Abs. 1 OR', true],
    ['Werk unbeweglich → Unternehmer/Bauleitung', { vertragstyp: 'werkvertrag', objekt: 'unbeweglich' }, 'tage60', 5, 'Art. 371 Abs. 2 OR', true],
    ['Plan mit Baumangel → Architekt/Ingenieur', plan, 'tage60', 5, 'Art. 371 Abs. 2 OR', true],
    ['Grundstück → Verkäufer', { vertragstyp: 'grundstueckkauf', eigentumserwerb: '2026-04-06' }, 'tage60', 5, 'Art. 219a Abs. 3 OR', true],
  ];
  it.each(TABELLE)('%s', (_fall, over, ruegeNeu, jahre, norm, zwingend) => {
    const neu = berechneGewaehrleistung(base({ vertragsdatum: '2026-02-02', uebergabe: '2026-04-06', ...over }));
    expect(neu.status).toBe('ok');
    expect(neu.ruege.art).toBe(ruegeNeu);
    expect(neu.verjaehrung).toMatchObject({ jahre, teilzwingend: zwingend, beginnISO: '2026-04-06' });
    expect(neu.rechenweg.find((s) => s.beschreibung.startsWith('Schritt 3'))!.normen![0].artikel).toBe(norm);
    // Altes Recht: gleiche Dauer, Rüge immer «sofort», nichts teilzwingend.
    const alt = berechneGewaehrleistung(base({ vertragsdatum: '2025-02-03', uebergabe: '2026-04-06', ...over }));
    expect(alt.ruege.art).toBe('sofort');
    expect(alt.verjaehrung).toMatchObject({ jahre, teilzwingend: false });
  });

  const planFall = (over: Partial<GewaehrleistungInput> = {}) =>
    berechneGewaehrleistung(base({ ...plan, vertragsdatum: '2026-02-02', uebergabe: '2027-09-01', ...over }));

  it('Plan: 5 Jahre ab Abnahme des Bauwerks, Rüge offener Mängel 60 Tage ab Ablieferung des Plans', () => {
    const r = planFall();
    expect(r.verjaehrung.endeISO).toBe('2032-09-01'); // Mi
    expect(r.ruege.basisISO).toBe('2026-02-16');
    expect(r.ruege.endeISO).toBe('2026-04-17'); // Fr
  });
  it('Plan, versteckter Mangel: 60 Tage ab Entdeckung (Art. 370 Abs. 4 lit. b OR)', () => {
    const r = planFall({ mangelTyp: 'versteckt', entdeckung: '2028-05-01' });
    expect(r.ruege.endeISO).toBe('2028-06-30'); // Fr
    expect(r.verjaehrung.endeISO).toBe('2032-09-01');
  });
  it('Plan: Verkürzung auf 2 Jahre unwirksam (neu), wirksam im Altvertrag; SIA 118 ohne Wirkung', () => {
    expect(planFall({ vereinbarteVerjaehrungJahre: 2 }).verjaehrung).toMatchObject({ jahre: 5, vereinbartUnwirksam: true });
    expect(planFall({ vertragsdatum: '2025-02-03', vereinbarteVerjaehrungJahre: 2 }).verjaehrung).toMatchObject({ jahre: 2, vereinbartUnwirksam: false });
    expect(planFall({ vertragsdatum: '2025-02-03', sia118: true }).ruege.art).toBe('sofort');
  });
  it('Plan, absichtliche Täuschung: 10 Jahre ab Ablieferung des Plans, nie vor 5 Jahren ab Abnahme; andere Lesart sichtbar', () => {
    const r = planFall({ arglist: true });
    expect(r.verjaehrung).toMatchObject({ jahre: 10, beginnISO: '2026-02-16', endeISO: '2036-02-18' }); // 16.2. Sa → Mo 18.2.
    expect(r.warnungen.some((w) => w.includes('01.09.2037'))).toBe(true);
    const spaet = planFall({ arglist: true, uebergabe: '2032-09-01' });
    expect(spaet.verjaehrung).toMatchObject({ jahre: 5, beginnISO: '2032-09-01', endeISO: '2037-09-01' });
    // Zwischen den beiden Enden kein hartes «VERJÄHRT»
    const dazwischen = planFall({ arglist: true, stichtag: '2036-06-02' });
    expect(dazwischen.ergebnis).toContain('nach der vorsichtigen Berechnung verjährt');
    expect(dazwischen.ergebnis).toContain('01.09.2037');
    expect(dazwischen.ergebnis).not.toContain('VERJÄHRT');
  });
  it('Plan, offener Mangel: ungeklärter Beginn der Rüge samt anderer Lesart sichtbar', () => {
    const r = planFall({ ruegeErhobenAm: '2027-09-02' });
    expect(r.warnungen.some((w) => w.includes('nicht geklärt') && w.includes('01.11.2027'))).toBe(true); // 31.10. So → Mo
    expect(r.ruege.beurteilung).toContain('Beginn nicht geklärt');
  });
  it('Bauleitung: keine Rügefrist, 10 Jahre ohne Baumangel (BGE 127 III 543 E. 2a, 102 II 413 E. 3)', () => {
    for (const objekt of ['plan', 'unbeweglich'] as const) {
      expect(planFall({ objekt }).annahmen.some((a) => a.includes('BGE 127 III 543') && a.includes('Art. 127 OR'))).toBe(true);
    }
  });
  it('Entdeckung vor Ablieferung und Ablieferung vor 2013 (einjährige Frist) werden abgewiesen', () => {
    expect(planFall({ mangelTyp: 'versteckt', entdeckung: '2025-01-01' }).status).toBe('unzulaessig');
    expect(berechneGewaehrleistung(base({ vertragsdatum: '2012-01-05', uebergabe: '2012-12-31' })).status).toBe('unzulaessig');
    expect(berechneGewaehrleistung(base({ vertragsdatum: '2012-01-05', uebergabe: '2013-01-01' })).status).toBe('ok');
  });
  it('Plan: fehlende oder widersprüchliche Ablieferung und Kauf werden abgewiesen', () => {
    expect(planFall({ planAblieferung: undefined }).status).toBe('unzulaessig');
    expect(planFall({ planAblieferung: '2027-10-01' }).status).toBe('unzulaessig');
    expect(planFall({ vertragstyp: 'fahrniskauf' }).status).toBe('unzulaessig');
  });
});
