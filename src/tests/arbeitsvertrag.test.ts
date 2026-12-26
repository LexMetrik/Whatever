import { describe, it, expect } from 'vitest';
import {
  AV_DEFAULTS, AV_MINDESTLOEHNE, AV_OFFENE_VERIFIKATIONEN, avZusammenstellen, pruefeAvGates,
  type AvAntworten,
} from '../lib/vorlagen/arbeitsvertrag';

// Akzeptanztests Einzelarbeitsvertrag – prüfen die Gutachtens-Matrix
// (zwingendes Recht, Schriftform-Klauseln, Disclosure) deterministisch.

const basis = (patch: Partial<AvAntworten> = {}): AvAntworten => ({
  ...AV_DEFAULTS,
  arbeitgeberName: 'Muster AG', arbeitgeberAdresse: 'Musterweg 1, 4051 Basel',
  arbeitnehmerVorname: 'Anna', arbeitnehmerName: 'Beispiel',
  arbeitnehmerAdresse: 'Beispielgasse 2, 4052 Basel',
  funktion: 'Sachbearbeiterin', arbeitsort: 'Basel',
  beginn: '2026-08-01', lohnBetrag: '6500',
  ort: 'Basel', datum: '2026-06-15',
  ...patch,
});

const texte = (a: AvAntworten) => avZusammenstellen(a).dokument.absaetze.map((x) => x.text).join('\n');
const ids = (a: AvAntworten) => avZusammenstellen(a).dokument.absaetze.map((x) => x.bausteinId);

describe('Arbeitsvertrag – Gates (zwingendes Recht)', () => {
  it('AT-1 Probezeit über drei Monaten blockiert (Art. 335b Abs. 2 OR)', () => {
    expect(pruefeAvGates(basis({ probezeit: 'verlaengert', probezeitMonate: 4 })).blocker.join()).toMatch(/drei Monate/);
    expect(pruefeAvGates(basis({ probezeit: 'verlaengert', probezeitMonate: 3 })).blocker).toEqual([]);
  });

  it('AT-2 Kündigungsfrist unter einem Monat blockiert; unter der Staffel nur Hinweis (Art. 335c Abs. 2 OR)', () => {
    expect(pruefeAvGates(basis({ kuendigungsfrist: 'abweichend', kuendigungsfristMonate: 0 })).blocker.join()).toMatch(/einen Monat/);
    const g = pruefeAvGates(basis({ kuendigungsfrist: 'abweichend', kuendigungsfristMonate: 2 }));
    expect(g.blocker).toEqual([]);
    expect(g.hinweise.join()).toMatch(/Staffel/);
  });

  it('AT-3 Ferienminimum: 4 Wochen, 5 Wochen bis zum vollendeten 20. Altersjahr (Art. 329a OR)', () => {
    expect(pruefeAvGates(basis({ ferienWochen: 3 })).blocker.join()).toMatch(/vier Wochen/);
    // 18-jährig bei Stellenantritt → 5 Wochen zwingend
    const jung = basis({ arbeitnehmerGeburtsdatum: '2008-01-01', ferienWochen: 4 });
    expect(pruefeAvGates(jung).blocker.join()).toMatch(/fünf Wochen/);
    expect(pruefeAvGates({ ...jung, ferienWochen: 5 }).blocker).toEqual([]);
  });

  it('AT-4 Ferienabgeltung im Stundenlohn: bei Vollzeit blockiert (BGE 149 III 202), bei Teilzeit Warnung', () => {
    const voll = basis({ lohnModell: 'stundenlohn', lohnBetrag: '35', ferienzuschlagSeparat: true, pensumProzent: 100 });
    expect(pruefeAvGates(voll).blocker.join()).toMatch(/BGE 149 III 202/);
    const teil = basis({ lohnModell: 'stundenlohn', lohnBetrag: '35', ferienzuschlagSeparat: true, pensumProzent: 60 });
    expect(pruefeAvGates(teil).blocker).toEqual([]);
    expect(pruefeAvGates(teil).warnungen.join()).toMatch(/unregelmässiger Teilzeitarbeit/);
  });

  it('AT-5 Konkurrenzverbot: ohne Einblick-Bestätigung und ohne Ort/Zeit/Gegenstand blockiert (Art. 340/340a OR)', () => {
    const ohne = basis({ konkurrenzverbot: true });
    const g = pruefeAvGates(ohne);
    expect(g.blocker.join()).toMatch(/Art\. 340 Abs\. 2 OR/);
    expect(g.blocker.join()).toMatch(/Ort, Zeit und Gegenstand|örtlicher/);
    const ok = basis({
      konkurrenzverbot: true, kvEinblickBestaetigt: true,
      kvGegenstand: 'Treuhanddienstleistungen', kvOrt: 'Kanton BS', kvDauerMonate: 12,
    });
    expect(pruefeAvGates(ok).blocker).toEqual([]);
    // über 3 Jahre → Warnung, kein Blocker
    expect(pruefeAvGates({ ...ok, kvDauerMonate: 48 }).warnungen.join()).toMatch(/drei Jahre/);
  });

  it('AT-6 Mindestlohn-Warnung: Stundenlohn unter dem kantonalen Wert (datierter Parameter)', () => {
    const ge = AV_MINDESTLOEHNE.find((m) => m.kanton === 'GE')!;
    const tief = basis({ lohnModell: 'stundenlohn', lohnBetrag: '20', arbeitsortKanton: 'GE' });
    expect(pruefeAvGates(tief).warnungen.join()).toContain(String(ge.chfProStunde.toFixed(2)));
    const hoch = basis({ lohnModell: 'stundenlohn', lohnBetrag: '30', arbeitsortKanton: 'GE' });
    expect(pruefeAvGates(hoch).warnungen.join()).not.toMatch(/Mindestlohn/);
  });

  it('AT-7 Befristung: ohne Enddatum blockiert; Vertragstext nutzt Befristungs- statt Kündigungs-Baustein', () => {
    expect(pruefeAvGates(basis({ befristet: true })).blocker.join()).toMatch(/Enddatum/);
    const b = basis({ befristet: true, befristetBis: '2027-07-31' });
    expect(ids(b)).toContain('A12_befristet_ende');
    expect(ids(b)).not.toContain('A12_kuendigung_gesetzlich');
    expect(ids(b)).not.toContain('A12_kuendigung_abweichend');
  });
});

describe('Arbeitsvertrag – Bausteine (Schriftform & Disclosure)', () => {
  it('AT-8 Standardvertrag enthält Pflicht-Bausteine in fester Reihenfolge', () => {
    const liste = ids(basis());
    for (const id of ['A01_parteien', 'A02_funktion', 'A03_arbeitsort', 'A04_probezeit_gesetzlich',
      'A05_lohn_monat', 'A07_ferien', 'A08_lohnfortzahlung_gesetzlich', 'A09_spesen_effektiv',
      'A10_treuepflicht', 'A11_datenschutz', 'A12_kuendigung_gesetzlich', 'A15_schluss', 'A16_unterschriften']) {
      expect(liste, id).toContain(id);
    }
  });

  it('AT-9 Überstunden-Wegbedingung nennt Schriftform und behält ArG-Überzeit ausdrücklich vor', () => {
    const t = texte(basis({ ueberstunden: 'inbegriffen' }));
    expect(t).toMatch(/Art\. 321c Abs\. 3 OR/);
    expect(t).toMatch(/Überzeit im Sinne des Arbeitsgesetzes/);
    expect(t).toMatch(/Art\. 13 ArG/);
  });

  it('AT-10 Gratifikation erzeugt den Freiwilligkeitsvorbehalt; 13. Monatslohn bleibt Lohnbestandteil', () => {
    const t = texte(basis({ gratifikation: true, dreizehnter: true }));
    expect(t).toMatch(/freiwillige Leistung/);
    expect(t).toMatch(/freiem Ermessen/);
    expect(t).toMatch(/13\. Monatslohn.*anteilsmässig/);
  });

  it('AT-11 Konkurrenzverbot-Baustein enthält Ort/Zeit/Gegenstand, Konventionalstrafe und Art.-340c-Wegfall', () => {
    const t = texte(basis({
      konkurrenzverbot: true, kvEinblickBestaetigt: true,
      kvGegenstand: 'Treuhand', kvOrt: 'Kantone BS und BL', kvDauerMonate: 24,
      kvKonventionalstrafeCHF: '20000', kvRealerfuellung: true,
    }));
    expect(t).toMatch(/während 2 Jahren/);
    expect(t).toMatch(/Kantone BS und BL/);
    expect(t).toMatch(/Konventionalstrafe von CHF 20'000/);
    expect(t).toMatch(/Art\. 340b Abs\. 3 OR/);
    expect(t).toMatch(/Art\. 340c Abs\. 2 OR/);
  });

  it('AT-12 deterministisch: gleiche Eingaben → identisches Dokument', () => {
    const a = basis({ konkurrenzverbot: true, kvEinblickBestaetigt: true, kvGegenstand: 'X', kvOrt: 'Y', kvDauerMonate: 6 });
    expect(avZusammenstellen(a)).toEqual(avZusammenstellen(a));
  });
});

describe('Arbeitsvertrag – Review-Befunde (Regression)', () => {
  it('AT-13 Ferienzuschlag im Monatslohn blockiert (Abwehr-Gate; UI setzt das Feld zurück)', () => {
    expect(pruefeAvGates(basis({ lohnModell: 'monatslohn', ferienzuschlagSeparat: true })).blocker.join())
      .toMatch(/Monatslohn/);
  });

  it('AT-14 KTG-Gleichwertigkeit: 70 % warnt, 80 %/730 Tage nicht (Art. 324a Abs. 4 OR)', () => {
    expect(pruefeAvGates(basis({ lohnfortzahlung: 'ktg', ktgProzent: 70, ktgTage: 730 })).warnungen.join())
      .toMatch(/[Gg]leichwertig/);
    expect(pruefeAvGates(basis({ lohnfortzahlung: 'ktg', ktgProzent: 80, ktgTage: 730 })).warnungen)
      .toEqual([]);
  });

  it('AT-15 kein Deadlock: Befristung neutralisiert das Kündigungsfrist-Gate (B1)', () => {
    const g = pruefeAvGates(basis({ befristet: true, befristetBis: '2027-01-31', kuendigungsfrist: 'abweichend', kuendigungsfristMonate: 0 }));
    expect(g.blocker).toEqual([]);
  });

  it('AT-16 kvDauerText: Singular/Jahres-Formen korrekt (B3)', () => {
    const kv = (m: number) => texte(basis({
      konkurrenzverbot: true, kvEinblickBestaetigt: true,
      kvGegenstand: 'X', kvOrt: 'Y', kvDauerMonate: m,
    }));
    expect(kv(1)).toMatch(/während einem Monat /);
    expect(kv(12)).toMatch(/während einem Jahr /);
    expect(kv(24)).toMatch(/während 2 Jahren /);
    expect(kv(6)).toMatch(/während 6 Monaten /);
  });
});

describe('Arbeitsvertrag – Vertiefungs-Gutachten 5.6.2026', () => {
  it('AT-17 Befristung: Probezeit als VEREINBART deklariert, nie als gesetzliche Vermutung (Art. 335b OR)', () => {
    const r = avZusammenstellen(basis({ befristet: true, befristetBis: '2027-07-31', probezeit: 'gesetzlich' }));
    const ids = r.dokument.absaetze.map((x) => x.bausteinId);
    expect(ids).toContain('A04_probezeit_befristet_vereinbart');
    expect(ids).not.toContain('A04_probezeit_gesetzlich');
    expect(r.dokument.absaetze.map((x) => x.text).join()).toMatch(/VEREINBAREN eine Probezeit von 1 Monat/);
    // Hinweis offengelegt
    expect(pruefeAvGates(basis({ befristet: true, befristetBis: '2027-07-31' })).hinweise.join())
      .toMatch(/KEINE Probezeit.*ausdrücklich VEREINBART/s);
    // unbefristet unverändert gesetzlich
    expect(avZusammenstellen(basis()).dokument.absaetze.map((x) => x.bausteinId)).toContain('A04_probezeit_gesetzlich');
  });

  it('AT-18 KTG-Vollparametrisierung: Wartefrist/Prämienanteil im Text; Gleichwertigkeits-Mängel einzeln benannt', () => {
    const a = basis({ lohnfortzahlung: 'ktg', ktgWartefristTage: 30, ktgWartefristLohnProzent: 80, ktgPraemieAnProzent: 50 });
    const text = avZusammenstellen(a).dokument.absaetze.map((x) => x.text).join('\n');
    expect(text).toMatch(/Wartefrist von 30 Tagen.*80 % des Lohnes/);
    expect(text).toMatch(/innert 900 Tagen/);
    expect(pruefeAvGates(a).warnungen).toEqual([]);
    const schlecht = pruefeAvGates(basis({ lohnfortzahlung: 'ktg', ktgWartefristTage: 60, ktgWartefristLohnProzent: 0, ktgPraemieAnProzent: 60 }));
    expect(schlecht.warnungen.join()).toMatch(/Wartefrist 60 Tage.*0 %/);
    expect(schlecht.warnungen.join()).toMatch(/Prämienanteil 60 %/);
  });

  it('AT-19 GAV-Typen: AVE/Mitgliedschaft mit Normwirkung, Verweis nur Vertragsinhalt; Typ-Pflicht', () => {
    expect(pruefeAvGates(basis({ gav: 'ja', gavName: 'L-GAV Gastgewerbe' })).blocker.join()).toMatch(/Art der Geltung/);
    const ave = avZusammenstellen(basis({ gav: 'ja', gavTyp: 'ave', gavName: 'L-GAV Gastgewerbe' }));
    expect(ave.dokument.absaetze.map((x) => x.bausteinId)).toContain('A14_gav_ave');
    const verweis = basis({ gav: 'ja', gavTyp: 'verweis', gavName: 'L-GAV Gastgewerbe' });
    expect(avZusammenstellen(verweis).dokument.absaetze.map((x) => x.text).join()).toMatch(/keine zwingende Normwirkung/);
    expect(pruefeAvGates(verweis).hinweise.join()).toMatch(/KEINE Normwirkung/);
  });

  it('AT-20 Karenzentschädigung: Betrag Pflicht; ohne Verzichtsrecht/Anrechnungsabrede → BGer-4A_5/2025-Hinweise', () => {
    const kv = (patch: Partial<AvAntworten>) => basis({
      konkurrenzverbot: true, kvEinblickBestaetigt: true,
      kvGegenstand: 'Treuhand', kvOrt: 'BS', kvDauerMonate: 12, ...patch,
    });
    expect(pruefeAvGates(kv({ kvKarenz: true })).blocker.join()).toMatch(/Betrag pro Monat/);
    const g = pruefeAvGates(kv({ kvKarenz: true, kvKarenzCHFProMonat: '2000' }));
    expect(g.hinweise.join()).toMatch(/4A_5\/2025/);
    expect(g.hinweise.join()).toMatch(/NICHT.*anrechenbar/s);
    const text = avZusammenstellen(kv({ kvKarenz: true, kvKarenzCHFProMonat: '2000', kvKarenzVerzichtsrecht: true, kvKarenzErsatzAnrechenbar: true, kvStrafeBefreitNicht: true, kvKonventionalstrafeCHF: '20000' }))
      .dokument.absaetze.map((x) => x.text).join('\n');
    expect(text).toMatch(/Karenzentschädigung von CHF 2'000\.00 pro Monat/);
    expect(text).toMatch(/verzichten/);
    expect(text).toMatch(/angerechnet/);
    expect(text).toMatch(/befreit NICHT/);
  });

  it('AT-21 Mindestlöhne 1.1.2027 datiert; Städte nur als Hinweis (kein kantonales Flag)', () => {
    expect(AV_MINDESTLOEHNE.map((m) => [m.kanton, m.chfProStunde, m.stand])).toEqual([
      ['GE', 24.73, '1.1.2027'], ['BS', 22.50, '1.1.2027'], ['NE', 21.52, '1.1.2027'],
      ['JU', 21.40, '1.1.2027'], ['TI', 20.50, '1.1.2027'],
    ]);
    const r = pruefeAvGates(basis({ lohnModell: 'stundenlohn', lohnBetrag: '22', arbeitsortKanton: 'LU' }));
    expect(r.warnungen.join()).not.toMatch(/Mindestlohn/);
    const lu = r.hinweise.filter((h) => h.includes('KOMMUNALEN'));
    expect(lu).toEqual(['Stadt Luzern kennt einen KOMMUNALEN Mindestlohn von CHF 23.00/Std. (Stand 1.1.2027) – zu prüfen, falls der Arbeitsort in der Stadt Luzern liegt.']);
  });

  it('AT-21a Grenzwert: genau der Mindestlohn warnt nicht, ein Rappen darunter schon', () => {
    const w = (kanton: string, lohn: string) =>
      pruefeAvGates(basis({ lohnModell: 'stundenlohn', lohnBetrag: lohn, arbeitsortKanton: kanton })).warnungen.join();
    for (const [kanton, genau, darunter] of [['GE', '24.73', '24.72'], ['BS', '22.50', '22.49'], ['NE', '21.52', '21.51'], ['JU', '21.40', '21.39'], ['TI', '20.50', '20.49']]) {
      expect(w(kanton, genau), kanton).not.toMatch(/Mindestlohn/);
      expect(w(kanton, darunter), kanton).toContain(`CHF ${genau}/Std. (Stand 1.1.2027`);
    }
  });

  it('AT-21b Kanton ZH: Zürich und Winterthur als Hinweis mit Umsetzungsfrist, nie als Warnung', () => {
    const zh = (lohn: string) => {
      const r = pruefeAvGates(basis({ lohnModell: 'stundenlohn', lohnBetrag: lohn, arbeitsortKanton: 'ZH' }));
      expect(r.warnungen.join()).not.toMatch(/Mindestlohn/);
      return r.hinweise.filter((h) => h.includes('KOMMUNALEN'));
    };
    expect(zh('23.89')).toEqual([
      'Stadt Zürich kennt einen KOMMUNALEN Mindestlohn von CHF 23.90/Std. (Stand 1.1.2027; Verordnung in Kraft seit 1.1.2027, Übergangsfrist für die Umsetzung bis 31.12.2027) – zu prüfen, falls der Arbeitsort in der Stadt Zürich liegt.',
      'Stadt Winterthur kennt einen KOMMUNALEN Mindestlohn von CHF 24.70/Std. (Stand 1.1.2027; Verordnung in Kraft seit 1.1.2027, zwingend auszuzahlen ab 1.1.2028) – zu prüfen, falls der Arbeitsort in der Stadt Winterthur liegt.',
    ]);
    expect(zh('23.90')).toHaveLength(1); // nur noch Winterthur
    expect(zh('24.70')).toEqual([]);
  });

  it('AT-21c Offene Verifikationen: überholte Aussagen zu Luzern, Zürich/Winterthur und AVEG sind weg', () => {
    const offen = AV_OFFENE_VERIFIKATIONEN.join('\n');
    expect(offen).not.toMatch(/angefochten|aufgehoben|Schlussabstimmung/);
    expect(offen).toMatch(/Volksabstimmung am 28\.2\.2027 – am 1\.1\.2027 NICHT in Kraft/);
  });

  it('AT-21d Hinweistexte je Kanton und Offenlegungen zu GE, Zürich und Luzern', () => {
    expect(AV_MINDESTLOEHNE.map((m) => m.hinweis)).toEqual([
      '22.83 Basis bei Anspruch auf 13. ML', undefined, '19.86 Basis bei 13. ML; Landwirtschaft tiefer',
      'unverändert seit 1.7.2024', 'branchengestaffelt bis 21.00 (NOGA)',
    ]);
    const offen = AV_OFFENE_VERIFIKATIONEN.join('\n');
    expect(offen).toContain('der Beschluss für 2027 war beim Abruf noch nicht in der Gesetzessammlung.');
    expect(offen).toContain('ob er für 2027 an die Teuerung angepasst wurde, ist nicht bestätigt.');
    expect(offen).toContain('die kommunale Mindestlöhne untersagt (Motion 419); Stand offen.');
    for (const s of ['Mitteilung des Staatsrats vom 7.10.2026', 'Zürich: Betrag gemäss Verordnung vom 1.3.2023;', 'Der Kantonsrat hat am 15.9.2025', 'AVEG-Änderung vom 19.6.2026, BBl 2026 1770)', 'zustande gekommen (BBl 2026 2877), Volksabstimmung am 28.2.2027']) expect(offen).toContain(s);
  });
});

  it('AT-22 Review-Regressionen: Max-3-Schranke auch im befristeten Probezeit-Pfad; kein Karenz-Leak ohne KV', () => {
    expect(pruefeAvGates(basis({ befristet: true, befristetBis: '2027-07-31', probezeit: 'verlaengert', probezeitMonate: 4 })).blocker.join())
      .toMatch(/drei Monate/i);
    const r = avZusammenstellen(basis({ konkurrenzverbot: false, kvKarenz: true, kvKarenzCHFProMonat: '2000' }));
    expect(r.dokument.absaetze.map((x) => x.text).join()).not.toMatch(/Karenzentschädigung/);
    expect(pruefeAvGates(basis({ konkurrenzverbot: false, kvKarenz: true })).blocker).toEqual([]);
  });

describe('Bug-Check-Fix 10.6.2026: Ferienzuschlag folgt w/(52−w)', () => {
  it('6 Ferienwochen → 13.04 % (vorher fälschlich 10.64 %); 5 → 10.64; 4 → 8.33', () => {
    const text = (wochen: number) => {
      const e = avZusammenstellen({ ...AV_DEFAULTS, arbeitgeberName: 'AG', arbeitgeberAdresse: 'X 1', arbeitnehmerVorname: 'A', arbeitnehmerName: 'B', arbeitnehmerAdresse: 'Y 2', funktion: 'F', arbeitsort: 'Basel', arbeitsortKanton: 'BS', beginn: '2026-08-01', lohnBetrag: '40', ort: 'Basel', datum: '2026-06-15', lohnModell: 'stundenlohn', ferienzuschlagSeparat: true, pensumProzent: 50, ferienWochen: wochen });
      return e.dokument.absaetze.map((a) => a.text).join('\n');
    };
    expect(text(6)).toContain('13.04 %');
    expect(text(5)).toContain('10.64 %');
    expect(text(4)).toContain('8.33 %');
  });
});

describe('Arbeitsvertrag – Detailgrad (P1a Vertrags-Varianten)', () => {
  it('AT-23 standard = Bestand: deklaratorische Klauseln enthalten, keine Experte-Module', () => {
    const l = ids(basis());
    expect(l).toContain('A10_treuepflicht');
    expect(l).toContain('A11_datenschutz');
    expect(l).not.toContain('A10b_nebenbeschaeftigung');
    expect(l).not.toContain('A11b_arbeitsergebnisse');
    expect(l).not.toContain('A14b_recht_gerichtsstand');
  });

  it('AT-24 einfach blendet die rein deklaratorischen Klauseln aus, Kernpflichten bleiben', () => {
    const l = ids(basis({ detailgrad: 'einfach' }));
    expect(l).not.toContain('A10_treuepflicht');
    expect(l).not.toContain('A11_datenschutz');
    for (const id of ['A01_parteien', 'A05_lohn_monat', 'A07_ferien', 'A08_lohnfortzahlung_gesetzlich',
      'A12_kuendigung_gesetzlich', 'A15_schluss', 'A16_unterschriften']) {
      expect(l, id).toContain(id);
    }
  });

  it('AT-25 experte ergänzt Nebenbeschäftigung (321a III), Arbeitsergebnisse (332 OR/17 URG), Recht & Gerichtsstand (34 ZPO)', () => {
    const l = ids(basis({ detailgrad: 'experte' }));
    expect(l).toContain('A10b_nebenbeschaeftigung');
    expect(l).toContain('A11b_arbeitsergebnisse');
    expect(l).toContain('A14b_recht_gerichtsstand');
    const t = texte(basis({ detailgrad: 'experte' }));
    expect(t).toMatch(/keine Arbeit gegen Entgelt für einen Dritten/);
    expect(t).toMatch(/Art\. 332 Abs\. 3 und 4 OR/);
    expect(t).toMatch(/Art\. 17 URG/);
    expect(t).toMatch(/Art\. 34 f\. ZPO/);
    expect(t).toMatch(/nicht zum Voraus oder durch Einlassung verzichten/);
  });

  it('AT-26 experte ist additiv (Superset von standard): keine Kernklausel geht verloren', () => {
    const std = ids(basis());
    const exp = ids(basis({ detailgrad: 'experte' }));
    for (const id of std) expect(exp, id).toContain(id);
  });

  it('AT-27 Detailgrad ändert die zwingenden Gates nicht (Ferienminimum bleibt in jeder Stufe)', () => {
    for (const detailgrad of ['einfach', 'standard', 'experte'] as const) {
      expect(pruefeAvGates(basis({ detailgrad, ferienWochen: 3 })).blocker.join()).toMatch(/vier Wochen/);
    }
  });
});

describe('Arbeitsvertrag – Untertyp Kader (P1b Vertrags-Varianten)', () => {
  it('AT-28 einzel (Default) enthält keine Kader-Module (golden-neutral)', () => {
    const l = ids(basis());
    expect(l).not.toContain('A03b_leitende_stellung');
    expect(l).not.toContain('A05c_bonus_kader');
    expect(l).not.toContain('A12c_freistellung_kader');
  });

  it('AT-29 kader ergänzt leitende Stellung (3 lit. d ArG) und Bonus (322d); OR-Schutz offengelegt', () => {
    const l = ids(basis({ untertyp: 'kader' }));
    expect(l).toContain('A03b_leitende_stellung');
    expect(l).toContain('A05c_bonus_kader');
    const t = texte(basis({ untertyp: 'kader' }));
    expect(t).toMatch(/Art\. 3 lit\. d ArG/);
    expect(t).toMatch(/zwingenden Bestimmungen des Obligationenrechts/);
    expect(t).toMatch(/Art\. 322d OR/);
  });

  it('AT-30 Freistellung nur bei kader UND experte (Art. 324 Abs. 2 OR)', () => {
    expect(ids(basis({ untertyp: 'kader' }))).not.toContain('A12c_freistellung_kader');
    expect(ids(basis({ untertyp: 'einzel', detailgrad: 'experte' }))).not.toContain('A12c_freistellung_kader');
    expect(ids(basis({ untertyp: 'kader', detailgrad: 'experte' }))).toContain('A12c_freistellung_kader');
    expect(texte(basis({ untertyp: 'kader', detailgrad: 'experte' }))).toMatch(/Art\. 324 Abs\. 2 OR/);
  });

  it('AT-31 kader ist additiv: alle einzel-Bausteine bleiben enthalten', () => {
    const einzel = ids(basis());
    const kader = ids(basis({ untertyp: 'kader' }));
    for (const id of einzel) expect(kader, id).toContain(id);
  });
});

// Bug-Audit 19.6.2026 (MITTEL): GAV gewählt + Typ, aber Name leer → das Gate liess
// das durch, gavVariante blieb leer → der Vertrag erklärte einen normwirksamen GAV,
// enthielt aber KEINE GAV-Klausel (stiller Wegfall). Gate muss den Namen verlangen.
describe('GAV: Name erforderlich (kein stiller Klausel-Wegfall)', () => {
  it('Typ gewählt aber Name leer → Blocker', () => {
    expect(pruefeAvGates(basis({ gav: 'ja', gavTyp: 'ave', gavName: '' })).blocker.join()).toMatch(/benennen/);
  });
  it('Typ + Name gesetzt → kein GAV-Blocker', () => {
    const g = pruefeAvGates(basis({ gav: 'ja', gavTyp: 'ave', gavName: 'L-GAV Gastgewerbe' }));
    expect(g.blocker.join()).not.toMatch(/benennen/);
  });
});
