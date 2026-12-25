import { describe, it, expect } from 'vitest';
import { berechneVerjaehrung } from '../lib/verjaehrung';
import type { Unterbrechung, VerjaehrungErgebnis, VerjaehrungInput } from '../lib/verjaehrung';

// RL-08 (Prüfung Rechtslogik 23.9.2026, Befunde F5-01/F5-02/F5-09b):
// Übergangsrecht der Verjährungsrevision 2020 (Art. 49 SchlT ZGB).
//
// Normen (Soll hier SELBST aus dem Wortlaut hergeleitet, nicht aus dem Plan):
// - Art. 49 Abs. 1 SchlT ZGB (Fassung AS 2018 5343, in Kraft 1.1.2020; Fedlex
//   SR 210, Fassung 1.7.2026, https://www.fedlex.admin.ch/eli/cc/24/233_245_233/de):
//   «Bestimmt das neue Recht eine längere Frist als das bisherige Recht, so gilt
//   das neue Recht, sofern die Verjährung nach bisherigem Recht noch nicht
//   eingetreten ist.» Abs. 2: kürzere neue Frist → bisheriges Recht.
//   Abs. 3: Beginn einer laufenden Verjährung bleibt unberührt.
// - aArt. 60 Abs. 1 OR (Fassung 1.11.2019, Fedlex SR 220,
//   https://fedlex.data.admin.ch/filestore/fedlex.data.admin.ch/eli/cc/27/317_321_377/20191101/de/pdf-a/fedlex-data-admin-ch-eli-cc-27-317_321_377-20191101-de-pdf-a.pdf):
//   1 Jahr ab Kenntnis, «jedenfalls aber» 10 Jahre ab schädigender Handlung.
// - aArt. 67 Abs. 1 OR (gleiche Fassung): 1 Jahr ab Kenntnis, 10 Jahre ab Entstehung.
// - Art. 127/130 Abs. 1 OR (gleiche Fassung, unverändert): 10 Jahre ab Fälligkeit.
// - Art. 132 OR (Beginntag zählt nicht, Ende am zahlengleichen Tag) und
//   Art. 78 OR i.V.m. Art. 132 Abs. 2 OR (Sa/So/Feiertag → nächster Werktag)
//   gelten altes wie neues Recht gleich.

const base = (over: Partial<VerjaehrungInput>): VerjaehrungInput => ({
  regime: 'delikt',
  beginnRelativ: '2018-06-01',
  beginnAbsolut: '2018-05-01',
  stichtag: '2021-01-01',
  kanton: 'ZH',
  ...over,
});

describe('RL-08 — Altfall verjährt nach bisherigem Recht (Art. 49 Abs. 1 SchlT ZGB)', () => {
  it('F5-01 delikt_person: Verhalten 1.3.2005, Kenntnis 1.3.2021 → verjährt am 2.3.2015 (aArt. 60 Abs. 1 OR: 10 J)', () => {
    // aArt. 60 Abs. 1 OR: 10 Jahre ab 1.3.2005 → 1.3.2015 (Art. 132 OR) = Sonntag
    // → nächster Werktag Mo 2.3.2015 (Art. 78 OR i.V.m. Art. 132 Abs. 2 OR).
    // Eingetreten vor 1.1.2020 → die neue 20-J.-Frist (Art. 60 Abs. 1bis OR) gilt nicht.
    const r = berechneVerjaehrung(base({
      regime: 'delikt_person', beginnAbsolut: '2005-03-01', beginnRelativ: '2021-03-01', stichtag: '2023-01-01',
    }));
    expect(r.status).toBe('ok');
    expect(r.verjaehrtAmStichtag).toBe(true);
    expect(r.verjaehrungISO).toBe('2015-03-02');
    expect(r.uebergangsrecht?.art).toBe('bisheriges_recht');
    expect(r.uebergangsrecht?.altrechtEndeISO).toBe('2015-03-02');
    expect(r.ergebnis).toContain('Art. 49 Abs. 1 SchlT ZGB');
    expect(r.ergebnis).toMatch(/^Verjährt nach bisherigem Recht/);
  });

  it('F5-01 vertrag_person: Pflichtverletzung 1.3.2008 → verjährt am 1.3.2018 (Art. 127/130 OR: 10 J ab Fälligkeit)', () => {
    // Art. 127 OR (vor 2020 einzige Frist für vertragliche Personenschäden),
    // Fälligkeit = Pflichtverletzung (Annahme, BGE 137 III 16): 1.3.2008 + 10 J
    // = Do 1.3.2018 (Werktag). Eingetreten vor 1.1.2020 → Art. 128a OR gilt nicht.
    const r = berechneVerjaehrung(base({
      regime: 'vertrag_person', beginnAbsolut: '2008-03-01', beginnRelativ: '2021-03-01', stichtag: '2023-01-01',
    }));
    expect(r.verjaehrtAmStichtag).toBe(true);
    expect(r.verjaehrungISO).toBe('2018-03-01');
    expect(r.uebergangsrecht?.art).toBe('bisheriges_recht');
  });

  it('F5-02 delikt: Kenntnis 1.6.2018, Stichtag 1.1.2021 → verjährt am 3.6.2019 (aArt. 60 Abs. 1 OR: 1 J)', () => {
    // 1.6.2018 + 1 J = 1.6.2019 = Samstag → Mo 3.6.2019 (Art. 78 OR; Samstag
    // gleichgestellt nach BG über den Fristenlauf an Samstagen, SR 173.110.3).
    const r = berechneVerjaehrung(base({}));
    expect(r.verjaehrtAmStichtag).toBe(true);
    expect(r.verjaehrungISO).toBe('2019-06-03');
    expect(r.uebergangsrecht?.art).toBe('bisheriges_recht');
    // Die Kopfzeile widerspricht dem Befund nicht mehr (F5-02):
    expect(r.ergebnis).not.toMatch(/^Nicht verjährt/);
  });

  it('F5-02 bereicherung: Kenntnis 1.6.2018 → verjährt am 3.6.2019 (aArt. 67 Abs. 1 OR: 1 J)', () => {
    const r = berechneVerjaehrung(base({ regime: 'bereicherung' }));
    expect(r.verjaehrtAmStichtag).toBe(true);
    expect(r.verjaehrungISO).toBe('2019-06-03');
  });

  it('Grenze: Ende nach bisherigem Recht am Di 31.12.2019 → eingetreten vor dem 1.1.2020 → verjährt', () => {
    const r = berechneVerjaehrung(base({ beginnRelativ: '2018-12-31', beginnAbsolut: '2018-12-01' }));
    expect(r.verjaehrungISO).toBe('2019-12-31');
    expect(r.verjaehrtAmStichtag).toBe(true);
    expect(r.uebergangsrecht?.art).toBe('bisheriges_recht');
  });

  it('Stichtag vor dem Altrecht-Ende: nicht verjährt, Ende nach bisherigem Recht ausgewiesen', () => {
    const r = berechneVerjaehrung(base({ stichtag: '2019-05-01' }));
    expect(r.verjaehrtAmStichtag).toBe(false);
    expect(r.verjaehrungISO).toBe('2019-06-03');
  });

  it('Unterbrechung NACH dem Altrecht-Ende bleibt wirkungslos → weiterhin verjährt', () => {
    const r = berechneVerjaehrung(base({ unterbrechungen: [{ typ: 'anerkennung', datum: '2019-10-01' }] }));
    expect(r.uebergangsrecht?.art).toBe('bisheriges_recht');
    expect(r.verjaehrtAmStichtag).toBe(true);
    expect(r.verjaehrungISO).toBe('2019-06-03');
  });
});

describe('RL-08 — Gegenproben: neues Recht gilt (Art. 49 Abs. 1/3 SchlT ZGB)', () => {
  it('delikt: Kenntnis 1.3.2019 → Altrecht-Ende 2.3.2020 (nach 1.1.2020) → neue 3-J.-Frist bis 1.3.2022', () => {
    // bisher: 1.3.2019 + 1 J = So 1.3.2020 → Mo 2.3.2020 — nicht vor 1.1.2020
    // eingetreten → neues Recht, Beginn unberührt: 1.3.2019 + 3 J = Di 1.3.2022.
    const r = berechneVerjaehrung(base({ beginnRelativ: '2019-03-01', beginnAbsolut: '2019-02-01' }));
    expect(r.uebergangsrecht?.art).toBe('neues_recht');
    expect(r.uebergangsrecht?.altrechtEndeISO).toBe('2020-03-02');
    expect(r.verjaehrungISO).toBe('2022-03-01');
    expect(r.verjaehrtAmStichtag).toBe(false);
    expect(r.massgeblicheFrist).toBe('relativ');
  });

  it('delikt_person: Verhalten 10.5.2012 → Altrecht-Ende 10.5.2022 → neues Recht (3 J ab Kenntnis 1.3.2021 = 1.3.2024)', () => {
    const r = berechneVerjaehrung(base({
      regime: 'delikt_person', beginnAbsolut: '2012-05-10', beginnRelativ: '2021-03-01', stichtag: '2023-01-01',
    }));
    expect(r.uebergangsrecht?.art).toBe('neues_recht');
    expect(r.verjaehrungISO).toBe('2024-03-01'); // Fr
    expect(r.absolutEndeISO).toBe('2032-05-10'); // Mo, 20 J (Art. 60 Abs. 1bis OR)
    expect(r.verjaehrtAmStichtag).toBe(false);
  });

  it('Fälle mit Beginn ≥ 2020 bleiben unberührt (kein Übergangsrecht)', () => {
    const r = berechneVerjaehrung(base({ beginnRelativ: '2024-02-29', beginnAbsolut: '2024-02-29', stichtag: '2026-06-05' }));
    expect(r.uebergangsrecht).toBeUndefined();
    expect(r.warnungen.some((w) => w.includes('SchlT'))).toBe(false);
    expect(r.verjaehrungISO).toBe('2027-03-01'); // 28.2.2027 = So → Mo 1.3.2027
  });
});

describe('RL-08 — nicht eindeutig abbildbar → «unsicher» statt falscher Sicherheit (§8)', () => {
  it('strafbare Handlung (aArt. 60 Abs. 2 OR): Altrecht-Ende vor 2020 nicht gesichert → unsicher', () => {
    const r = berechneVerjaehrung(base({ strafbareHandlung: true }));
    expect(r.uebergangsrecht?.art).toBe('unsicher');
    expect(r.ergebnis).toMatch(/^Unsicher/);
    expect(r.warnungen.some((w) => w.includes('Art. 60 Abs. 2') && w.includes('SchlT'))).toBe(true);
  });
  it('strafbar, nach dem bisherigen Ende unterbrochen: kein unbedingtes «wirkungslos», das bisherige Ende rechnet frühere Unterbrechungen ein', () => {
    // 1.6.2018 → anerkannt 2.10.2018 → 2.10.2019 (aArt. 60 Abs. 1 OR: 1 Jahr); Handlung nach dem neuen Ende (2.10.2021 = Sa → 4.10.).
    const r = berechneVerjaehrung(base({ strafbareHandlung: true, unterbrechungen: [{ typ: 'anerkennung', datum: '2018-10-02' }, { typ: 'betreibungsakt', datum: '2022-03-01' }] }));
    expect(r.uebergangsrecht).toEqual({ art: 'unsicher', absatz: 1, altrechtEndeISO: '2019-10-02' });
    expect(r.ergebnis).toContain('02.10.2019; Ende nach neuem Recht 04.10.2021');
    const w = r.warnungen.find((x) => x.includes('01.03.2022'))!;
    expect(w).toContain('wirkungslos, ausser die längere strafrechtliche Frist lief noch (Art. 60 Abs. 2 OR');
    expect(r.warnungen.join(' ')).not.toContain('nicht wiederbelebt');
  });
});

// RV-182 (DEKLARIERTE FACHÄNDERUNG 25.12.2026, §6.3): Unterbrechung, Stillstand und vertraglicher Personenschaden
// lauteten bisher «unsicher»; sie sind jetzt gerechnet. Soll aus dem Wortlaut (OR Fassung 1.11.2019, SchlT Fassung
// 1.7.2026) und BBl 2014 235 S. 268 f.: vor 2020 läuft die bisherige Frist; läuft sie am 1.1.2020 noch, dauert sie ab
// demselben Beginn so lange wie nach neuem Recht (BGer 9C_429/2022 E. 5.1.2).
describe('RV-182 — Unterbrechung und Stillstand vor 2020 (Art. 49 SchlT ZGB)', () => {
  const u = (typ: Unterbrechung['typ'], datum: string, mehr: Partial<Unterbrechung> = {}): Unterbrechung => ({ typ, datum, ...mehr });
  type Fall = [string, Partial<VerjaehrungInput>, string | undefined, VerjaehrungErgebnis['uebergangsrecht']];
  const FAELLE: Fall[] = [
    // 15.1.2019 + 1 J = 15.1.2020 (läuft noch) → 15.1.2019 + 3 J = Sa 15.1.2022 → Mo 17.1.
    ['anerkannt 15.1.2019: neue Frist ab der Anerkennung', { unterbrechungen: [u('anerkennung', '2019-01-15')] },
      '2022-01-17', { art: 'neues_recht', absatz: 1, altrechtEndeISO: '2020-01-15' }],
    // 2.10.2018 + 1 J = Mi 2.10.2019 < 2020; die Betreibung vom 1.11.2019 kommt zu spät
    ['anerkannt 2.10.2018: neue Jahresfrist vor 2020 abgelaufen', { unterbrechungen: [u('anerkennung', '2018-10-02'), u('betreibungsakt', '2019-11-01')] },
      '2019-10-02', { art: 'bisheriges_recht', absatz: 1, altrechtEndeISO: '2019-10-02' }],
    // Abschluss Do 3.6.2021 + 3 J = Mo 3.6.2024 (Art. 138 Abs. 1 OR)
    ['Verfahren am 1.1.2020 hängig', { unterbrechungen: [u('klage_schlichtung', '2019-02-01', { prozessEnde: '2021-06-03' })] },
      '2024-06-03', { art: 'neues_recht', absatz: 1 }],
    ['Verfahren weiterhin hängig', { unterbrechungen: [u('klage_schlichtung', '2019-02-01')] }, undefined, { art: 'neues_recht', absatz: 1 }],
    // Art. 137 Abs. 2 OR galt schon: 10 Jahre
    ['Urkunde 10.5.2018: zehn Jahre nach beiden Rechten', { beginnRelativ: '2018-05-01', unterbrechungen: [u('urkunde_urteil', '2018-05-10')] },
      '2028-05-10', { art: 'neues_recht', absatz: 1, altrechtEndeISO: '2028-05-10' }],
    // Urkunde 2.3.2009 + 10 J = Sa 2.3.2019 → Mo 4.3.
    ['Urkunde 2009: zehn Jahre vor 2020 abgelaufen', { beginnRelativ: '2009-02-01', beginnAbsolut: '2009-01-05', unterbrechungen: [u('urkunde_urteil', '2009-03-02')] },
      '2019-03-04', { art: 'bisheriges_recht', absatz: 1, altrechtEndeISO: '2019-03-04' }],
    // 1.6.2019 + 365 Tage = 31.5.2020 (Pfingsten) → Di 2.6.2020: läuft noch → 1.6.2021 + 365 = Mi 1.6.2022
    ['Stillstand 2019 (Ziff. 3)', { stillstaende: [{ von: '2019-01-01', bis: '2019-12-31', grund: 'Ehegatten (Ziff. 3)' }] },
      '2022-06-01', { art: 'neues_recht', absatz: 1, altrechtEndeISO: '2020-06-02' }],
    // Ziff. 8 gilt erst seit 2020: kein Stillstand 2019 → 3.6.2019 wie ohne
    ['Stillstand 2019 nach Ziff. 8: zählt nicht', { stillstaende: [{ von: '2019-01-01', bis: '2020-06-30', grund: 'Streitbeilegung (Ziff. 8, schriftlich)' }] },
      '2019-06-03', { art: 'bisheriges_recht', absatz: 1, altrechtEndeISO: '2019-06-03' }],
    // Letzter Tag der bisherigen Frist (Sa 1.6. → Mo 3.6.2019): rechtzeitig → 3.6.2020 → 3 J = Fr 3.6.2022
    ['anerkannt am letzten Tag der bisherigen Frist', { unterbrechungen: [u('anerkennung', '2019-06-03')] },
      '2022-06-03', { art: 'neues_recht', absatz: 1, altrechtEndeISO: '2020-06-03' }],
    // Das Ende nach bisherigem Recht ist das der am 1.1.2020 laufenden Frist, nicht der späteren
    ['anerkannt 15.1.2019, Betreibung 3.5.2021', { unterbrechungen: [u('anerkennung', '2019-01-15'), u('betreibungsakt', '2021-05-03')] },
      '2024-05-03', { art: 'neues_recht', absatz: 1, altrechtEndeISO: '2020-01-15' }],
    // Ziff. 8 kannte das bisherige Recht nicht: 1.6.2020 (Pfingstmontag) → Di 2.6.2020; neu 1.6.2022 + 121 Tage = Fr 30.9.2022
    ['Ziff. 8 ab Februar 2020', { beginnRelativ: '2019-06-01', beginnAbsolut: '2019-06-01', stillstaende: [{ von: '2020-02-01', bis: '2020-05-31', grund: 'Streitbeilegung (Ziff. 8, schriftlich)' }] },
      '2022-09-30', { art: 'neues_recht', absatz: 1, altrechtEndeISO: '2020-06-02' }],
    // Personenschaden: Handlung 5.6.2008, Betreibung 1.3.2018 → absolute Frist neu; Kenntnis 1.3.2021 + 3 J = Fr 1.3.2024
    ['delikt_person: Betreibung setzt die zehnjährige Frist vor 2020 neu an', { regime: 'delikt_person', beginnAbsolut: '2008-06-05', beginnRelativ: '2021-03-01', unterbrechungen: [u('betreibungsakt', '2018-03-01')] },
      '2024-03-01', { art: 'neues_recht', absatz: 1, altrechtEndeISO: '2022-03-01' }],
  ];
  it.each(FAELLE)('%s', (_t, eingabe, ende, recht) => {
    const r = berechneVerjaehrung(base({ stichtag: '2026-12-25', ...eingabe }));
    expect(r.verjaehrungISO).toBe(ende);
    expect(r.uebergangsrecht).toEqual(recht);
    expect(r.verjaehrtAmStichtag).toBe(ende !== undefined && ende < '2026-12-25');
    expect(r.ergebnis).not.toMatch(/Unsicher|Nicht geklärt/);
  });

  it('zu späte Handlung: der Hinweis nennt das Ende nach bisherigem Recht, der Rechenweg die bisherige Dauer', () => {
    const r = berechneVerjaehrung(base({ unterbrechungen: [u('anerkennung', '2018-10-02'), u('betreibungsakt', '2019-11-01')] }));
    expect(r.warnungen).toContainEqual(expect.stringContaining('vom 01.11.2019 liegt nach dem Verjährungseintritt (02.10.2019) und bleibt wirkungslos'));
    const weg = r.rechenweg.map((x) => x.zwischenergebnis).join(' ');
    expect(weg).toContain('beginnt die Verjährung nach bisherigem Recht neu (aArt. 60 Abs. 1 OR: 1 Jahr ab Kenntnis');
    expect(weg).toContain('1 Jahr ab 02.10.2018 → 02.10.2019, also vor Inkrafttreten');
    expect(weg).not.toContain('3 Jahre ab');
  });

  it('Ziff. 8 bei Art. 127 OR: nur die Tage ab dem 1.1.2020 zählen (Art. 49 Abs. 4 SchlT ZGB)', () => {
    // 1.7.2015 + 10 J = 1.7.2025 + 182 Tage (1.1.–30.6.2020) = Di 30.12.2025
    const r = berechneVerjaehrung(base({ regime: 'ordentlich', beginnRelativ: '2015-07-01', beginnAbsolut: undefined, stillstaende: [{ von: '2019-07-01', bis: '2020-06-30', grund: 'Streitbeilegung (Ziff. 8, schriftlich)' }] }));
    expect(r.gehemmtTage).toBe(182);
    expect(r.verjaehrungISO).toBe('2025-12-30');
    expect(r.warnungen).toContainEqual(expect.stringContaining('gilt erst seit dem 01.01.2020'));
  });

  it('Verfahren vor 2011: Hinweis auf aArt. 138 Abs. 1 OR nur, wenn die Frist bis Ende 2010 hätte ablaufen können', () => {
    const mit = (datum: string) => berechneVerjaehrung(base({ beginnRelativ: '2008-03-03', beginnAbsolut: '2008-02-01', unterbrechungen: [u('klage_schlichtung', datum, { prozessEnde: '2012-05-02' })] })).warnungen
      .filter((w) => w.includes('aArt. 138 Abs. 1 OR'));
    expect(mit('2009-02-02')).toEqual([expect.stringContaining('nie mehr als 1 Jahr lagen')]);
    expect(berechneVerjaehrung(base({ beginnRelativ: '2010-02-01', beginnAbsolut: '2010-02-01', unterbrechungen: [u('klage_schlichtung', '2010-06-01')] })).warnungen).toEqual([]);
  });
});

describe('RV-182 — vertraglicher Personenschaden, zehnjährige Frist am 1.1.2020 noch offen (umstritten)', () => {
  // Auffassungen: 3 J ab Kenntnis, frühestens ab 1.1.2020 (OGer ZH LA220029 E. 4) → Sa 31.12.2022 → ZH Di 3.1.2023;
  // nie vor dem bisherigen Ende (Carron/Favre N 173); nur 20 J. Gerechnet: das früheste.
  const person = (over: Partial<VerjaehrungInput>) => berechneVerjaehrung(base({ regime: 'vertrag_person', beginnAbsolut: '2015-03-02', beginnRelativ: '2015-03-02', stichtag: '2026-12-25', ...over }));
  it.each<[string, Partial<VerjaehrungInput>, string, string[], string]>([
    ['Kenntnis 2015: Frist von 3 Jahren ab Inkrafttreten', {}, '2023-01-03', ['03.03.2025', '02.03.2035'], '2025-03-03'],
    ['Betreibung 1.2.2019 ist wirksam (vor 2020 galten 10 Jahre)', { unterbrechungen: [{ typ: 'betreibungsakt', datum: '2019-02-01' }] }, '2023-01-03', ['01.02.2029', '01.02.2039'], '2029-02-01'],
    ['Klage bis 3.6.2019', { unterbrechungen: [{ typ: 'klage_schlichtung', datum: '2016-02-01', prozessEnde: '2019-06-03' }] }, '2023-01-03', ['04.06.2029', '03.06.2039'], '2029-06-04'],
    // Unterbrechung ab 2020: 3 und 20 J neu; nach Carron/Favre aber nie vor dem Ende der am 1.1.2020 laufenden Frist
    ['anerkannt 1.2.2020', { unterbrechungen: [{ typ: 'anerkennung', datum: '2020-02-01' }] }, '2023-02-01', ['03.03.2025', '01.02.2040'], '2025-03-03'],
    // Der 1.1.2020 zählt mit: Sa 31.12.2022 + 10 Tage Stillstand = Di 10.1.2023; 2.3.2025 + 10 = Mi 12.3.; 2.3.2035 + 10 = Mo 12.3.
    ['Stillstand 2021', { stillstaende: [{ von: '2021-01-01', bis: '2021-01-10', grund: 'Ehegatten (Ziff. 3)' }] }, '2023-01-10', ['12.03.2025', '12.03.2035'], '2025-03-12'],
    // Beispiel Carron/Favre N 173: fällig 1.2.2011, Kenntnis 1.2.2019 → 1.2.2022
    ['Kenntnis 1.2.2019, fällig 1.2.2011', { beginnAbsolut: '2011-02-01', beginnRelativ: '2019-02-01' }, '2022-02-01', ['03.01.2023', '03.02.2031'], '2021-02-01'],
    ['Kenntnis nach 2020', { beginnAbsolut: '2019-05-06', beginnRelativ: '2021-02-01' }, '2024-02-01', ['07.05.2029', '06.05.2039'], '2029-05-07'],
  ])('%s', (_t, eingabe, ende, andere, alt) => {
    const r = person(eingabe);
    expect(r.verjaehrungISO).toBe(ende);
    expect(r.uebergangsrecht).toEqual({ art: 'neues_recht', absatz: 1, altrechtEndeISO: alt });
    expect(r.verdiktOffen).toBe(true);
    expect(r.ergebnis).toMatch(/^Verjährt nach der hier gerechneten Lesart, aber nicht geklärt:/);
    for (const d of andere) { expect(r.ergebnis).toContain(d); expect(r.warnungen[0]).toContain(d); }
    expect(r.warnungen.join(' ')).not.toMatch(/wirkungslos|allen Lesarten|beiden Lesarten/);
  });

  it('bisherige Frist endet zuerst und länger als die neue: sie bleibt (Art. 49 Abs. 2 SchlT ZGB)', () => {
    // fällig 1.2.2011 + 10 J = Mo 1.2.2021; Kenntnis 1.3.2012 + 3 J wäre 2015
    const r = person({ beginnAbsolut: '2011-02-01', beginnRelativ: '2012-03-01' });
    expect(r.verjaehrungISO).toBe('2021-02-01');
    expect(r.uebergangsrecht).toEqual({ art: 'bisheriges_recht', absatz: 2, altrechtEndeISO: '2021-02-01' });
    expect(r.ergebnis).toContain('Massgeblich ist die längere bisherige Frist');
    expect(r.ergebnis).toContain('endet die Frist erst am 03.01.2023 oder am 03.02.2031 (Art. 128a OR');
  });

  it('bisherige Frist bleibt, Ziff. 8 ab 2020 verlängert sie: der Rechenweg trennt beides (Art. 49 Abs. 2 und 4 SchlT ZGB)', () => {
    // fällig 1.2.2011 + 10 J = Mo 1.2.2021; + 121 Tage (1.2.–31.5.2020) = Mi 2.6.2021
    const r = person({ beginnAbsolut: '2011-02-01', beginnRelativ: '2017-02-01', stillstaende: [{ von: '2020-02-01', bis: '2020-05-31', grund: 'Streitbeilegung (Ziff. 8, schriftlich)' }] });
    expect(r.verjaehrungISO).toBe('2021-06-02');
    expect(r.uebergangsrecht).toEqual({ art: 'bisheriges_recht', absatz: 2, altrechtEndeISO: '2021-02-01' });
    const weg = r.rechenweg.map((x) => x.zwischenergebnis).join(' ');
    expect(weg).toContain('10 Jahre ab 01.02.2011 → 01.02.2021');
    expect(weg).toContain('Ziff. 8 OR endet sie am 02.06.2021');
  });

  it('Urkunde vor 2020, Ziff. 8 ab 2020: der Rechenweg nennt beide Enden', () => {
    // 1.6.2018 + 10 J = Do 1.6.2028; + 121 Tage = Sa 30.9.2028 → Mo 2.10.2028
    const r = berechneVerjaehrung(base({ beginnRelativ: '2018-03-01', beginnAbsolut: '2018-03-01', unterbrechungen: [{ typ: 'urkunde_urteil', datum: '2018-06-01' }], stillstaende: [{ von: '2020-02-01', bis: '2020-05-31', grund: 'Streitbeilegung (Ziff. 8, schriftlich)' }] }));
    expect(r.verjaehrungISO).toBe('2028-10-02');
    expect(r.uebergangsrecht?.altrechtEndeISO).toBe('2028-06-01');
    expect(r.rechenweg.map((x) => x.zwischenergebnis).join(' ')).toContain('Ziff. 8 OR endet sie am 02.10.2028');
  });

  it('zweite offene Frage (Stillstand nach dem Wochenende) rechnet auf derselben Auffassung weiter', () => {
    // fällig 6.2.2011 + 10 J = Sa 6.2.2021 → Mo 8.2.; Stillstand 8.2.–10.3.2021 → nach der anderen Lesart Do 11.3.2021
    const r = person({ beginnAbsolut: '2011-02-06', beginnRelativ: '2012-03-01', stillstaende: [{ von: '2021-02-08', bis: '2021-03-10', grund: 'Ehegatten (Ziff. 3)' }] });
    expect(r.verjaehrungISO).toBe('2021-02-08');
    expect(r.ergebnis).toContain('endet die Frist erst am 11.03.2021');
  });

  it('nicht strittig: Urkunde vor 2020 (10 Jahre), Pflichtverletzung ab 2020', () => {
    expect(person({ unterbrechungen: [{ typ: 'urkunde_urteil', datum: '2018-05-10' }] })).toMatchObject({ verjaehrungISO: '2028-05-10' });
    expect(person({ unterbrechungen: [{ typ: 'urkunde_urteil', datum: '2018-05-10' }] }).ergebnis).not.toContain('Nicht geklärt');
    const neu = person({ beginnAbsolut: '2020-01-06', beginnRelativ: '2020-02-03' });
    expect(neu.uebergangsrecht).toBeUndefined();
    expect(neu.verjaehrungISO).toBe('2023-02-03');
  });

  it('vor dem frühesten Ende: Handeln bis dahin; Handlung danach nur nach der gerechneten Lesart wirkungslos', () => {
    expect(person({ stichtag: '2022-06-01' }).warnungen[0]).toContain('handelt sicherheitshalber bis 03.01.2023');
    const spaet = person({ unterbrechungen: [{ typ: 'betreibungsakt', datum: '2024-02-01' }] });
    expect(spaet.warnungen).toContainEqual(expect.stringMatching(/vom 01\.02\.2024 .*Das gilt nur nach der hier gerechneten Lesart/));
  });
});
