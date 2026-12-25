// ─── Kantonale Gerichtskosten-Tarife (Entscheidgebühr Zivil, Art. 96 ZPO) ───
//
// Geltungsbereich: Entscheidgebühr/Grundgebühr im erstinstanzlichen ordentlichen
// vermögensrechtlichen Zivilverfahren, nach Streitwert. Amtlich doppelt
// verifiziert (bibliothek/register/gerichtskosten-tarife-kantone.md;
// Re-Verifikation AG/VD/NE 14.6.2026). Abnahme David ausstehend (§7) — nichts
// trägt 'geprüft'. ZH/AG/VD/NE deterministisch, übrige Ermessensrahmen bzw.
// reiner Rahmen. %-Tails als minProzent/maxProzent des Streitwerts.

import type { KantonCode, KantonalerTarif } from './typen';
import { GK_HINWEIS, VS_VERDOPPELUNG } from './hinweistexte';
import { AG_ERHOEHUNG, BL_ERHOEHUNG, BS_ERHOEHUNG, NW_ERHOEHUNG, TG_ERHOEHUNG, ZG_ERHOEHUNG } from './hinweistexte-deutschschweiz';
import {
  FR_ERHOEHUNG, FR_GRENZBETRAG, FR_MIETE, GE_ERHOEHUNG, GE_FAMILIE, GE_KOSTENLOS, JU_ERHOEHUNG, JU_PUNKTWERT, NE_ERHOEHUNG, NE_FAMILIE, NE_MIETE,
  TI_ABWEICHUNG, TI_EINZIGE_INSTANZ, TI_SCHEIDUNG, VD_ARBEIT, VD_ERHOEHUNG, VD_FAMILIE,
} from './hinweistexte-romandie';
import type { StreitwertFaktor } from '../../lib/tarif/staffel';

const INF = Infinity;

/** RV-21: Erhöhung der Obergrenze nach Streitwert, in drei Erlassen gleich gestuft: SG Art. 11 Abs. 1 GKV (sGS 941.12,
 *  Fassung 1.7.2026), AI Art. 15 Abs. 1 GGV (GS 173.810, 1.1.2024), AR Art. 20 Abs. 1 Gebührenordnung (bGS 233.3,
 *  1.12.2017); am Wortlaut gelesen 25.12.2026. Über 50'000 ×2, über 100'000 bis 250'000 ×3, je weitere 250'000 +1.
 *  Gilt auch vereinfacht, im Rechtsmittelverfahren, vor Handelsgericht (SG) und in AR summarisch (verfahrensart-tarife.ts).
 *  Angefangene Stufe zählt ganz: Entscheid 25.12.2026 (plan/ENTSCHEIDE.md), Wortlaut offen, im Hinweis genannt. */
export const ERHOEHUNG_NACH_STREITWERT: StreitwertFaktor = {
  stufen: [{ ueberChf: 50000, faktor: 2 }, { ueberChf: 100000, faktor: 3 }, { ueberChf: 250000, faktor: 3 }],
  jeWeitereChf: 250000, plusFaktor: 1, stufenZaehlung: 'angefangen', seite: 'bis',
};

/** AI: dazu der Höchstrahmen von Art. 45 GOG (GS 173.000, Fassung 1.1.2024): 90'000 (Abs. 1), bei Streitwert über 1 Mio
 *  das Vierfache (Abs. 2). Bis 1 Mio sind höchstens 6 × 8000 = 48'000 möglich, darum genügt der Deckel 360'000. */
export const ERHOEHUNG_AI: StreitwertFaktor = { ...ERHOEHUNG_NACH_STREITWERT, hoechstChf: 360000 };

export const GERICHTSKOSTEN: Record<KantonCode, KantonalerTarif> = {
  ZH: {
    kanton: 'ZH', erlassName: 'Gebührenverordnung des Obergerichts (GebV OG)', erlassNr: 'LS 211.11',
    artikel: '§ 4 Abs. 1', stand: '1.1.2015 (Nachtrag 087)', kriterien: ['Streitwert bzw. tatsächliches Streitinteresse', 'Zeitaufwand des Gerichts', 'Schwierigkeit des Falls'],
    kriterienNorm: '§ 2 GebV OG (Erhöhung § 4 Abs. 2)',
    verifiziert: 'doppelt',
    quelleUrl: 'https://www.zh.ch/de/politik-staat/gesetze-beschluesse/gesetzessammlung/zhlex-ls/erlass-211_11-2010_09_08-2011_01_01-087.html',
    hinweis: 'Grundgebühr. Das Gericht kann sie nach Zeitaufwand und Schwierigkeit ermässigen, ohne dass der Tarif eine Grenze nennt, oder um bis zu einem Drittel, in Ausnahmefällen bis auf das Doppelte erhöhen (§ 4 Abs. 2). Bei wiederkehrenden Leistungen wird sie in der Regel ermässigt (§ 4 Abs. 3).',
    regel: { typ: 'staffel_sockel_prozent', baender: [
      { bisChf: 1000, sockelChf: 0, abChf: 0, prozent: 25, minChf: 150 },
      { bisChf: 5000, sockelChf: 250, abChf: 1000, prozent: 20 },
      { bisChf: 20000, sockelChf: 1050, abChf: 5000, prozent: 14 },
      { bisChf: 80000, sockelChf: 3150, abChf: 20000, prozent: 8 },
      { bisChf: 300000, sockelChf: 7950, abChf: 80000, prozent: 4 },
      { bisChf: 1000000, sockelChf: 16750, abChf: 300000, prozent: 2 },
      { bisChf: 10000000, sockelChf: 30750, abChf: 1000000, prozent: 1 },
      { bisChf: INF, sockelChf: 120750, abChf: 10000000, prozent: 0.5 },
    ] },
  },
  BE: {
    kanton: 'BE', erlassName: 'Verfahrenskostendekret (VKD)', erlassNr: 'BSG 161.12',
    artikel: 'Art. 36 (Art. 38 vereinfacht)', stand: '1.5.2026', kriterien: ['Zeit- und Arbeitsaufwand', 'Bedeutung des Geschäfts', 'wirtschaftliche Leistungsfähigkeit'],
    kriterienNorm: 'Art. 5 VKD',
    verifiziert: 'doppelt',
    quelleUrl: 'https://www.belex.sites.be.ch/app/de/texts_of_law/161.12',
    hinweis: GK_HINWEIS.BE.v,
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 9999.99, minChf: 300, maxChf: 2500 }, // Art. 38 lit. a «weniger als 10'000» (RV-22)
      { grenzeChf: 30000, minChf: 900, maxChf: 7500 },
      { grenzeChf: 100000, minChf: 1000, maxChf: 20000 },
      { grenzeChf: 500000, minChf: 4000, maxChf: 36000 },
      { grenzeChf: 1000000, minChf: 8000, maxChf: 60000 },
      { grenzeChf: 2000000, minChf: 12000, maxChf: 120000 },
      { grenzeChf: INF, minProzent: 0.5, maxProzent: 7 },
    ] },
  },
  LU: {
    kanton: 'LU', erlassName: 'Justiz-Kostenverordnung (JusKV)', erlassNr: 'SRL Nr. 265',
    artikel: '§ 5', stand: '1.1.2026', kriterien: ['Umfang, Bedeutung und Schwierigkeit der Streitsache', 'Umfang der Prozesshandlungen', 'Zeitaufwand', 'Interessen an der Beurteilung'],
    kriterienNorm: '§ 1 Abs. 1 JusKV',
    verifiziert: 'doppelt',
    quelleUrl: 'https://srl.lu.ch/app/de/texts_of_law/265',
    hinweis: 'Rahmen je Band; >10 Mio: 1–2,5 % des Streitwerts.',
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 50000, minChf: 1500, maxChf: 5000 },
      { grenzeChf: 100000, minChf: 2500, maxChf: 8000 },
      { grenzeChf: 200000, minChf: 5000, maxChf: 12000 },
      { grenzeChf: 500000, minChf: 7500, maxChf: 25000 },
      { grenzeChf: 1000000, minChf: 10000, maxChf: 40000 },
      { grenzeChf: 5000000, minChf: 30000, maxChf: 125000 },
      { grenzeChf: 10000000, minChf: 50000, maxChf: 250000 },
      { grenzeChf: INF, minProzent: 1, maxProzent: 2.5 },
    ] },
  },
  UR: {
    kanton: 'UR', erlassName: 'Gerichtsgebührenreglement (GGebR)', erlassNr: 'RB 2.3232',
    artikel: 'Art. 5/6', stand: '1.10.2023', kriterien: ['Aufwand der Gerichtsbehörde', 'Anzahl der Verhandlungen', 'Umfang der Beweisführung', 'Schwierigkeit von Sachverhalt und Rechtsfragen'],
    kriterienNorm: 'Art. 3 GGebV i.V.m. Art. 2 GGebR',
    verifiziert: 'doppelt',
    quelleUrl: 'https://rechtsbuch.ur.ch/app/de/texts_of_law/2.3232',
    hinweis: 'Bis 30 000 vereinfachtes Verfahren (Art. 6). >1 Mio: 1–4 %, mind. CHF 20 000.',
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 10000, minChf: 300, maxChf: 2500 },
      { grenzeChf: 30000, minChf: 1000, maxChf: 5000 },
      { grenzeChf: 100000, minChf: 2000, maxChf: 12000 },
      { grenzeChf: 500000, minChf: 4000, maxChf: 30000 },
      { grenzeChf: 1000000, minChf: 10000, maxChf: 40000 },
      { grenzeChf: INF, minProzent: 1, maxProzent: 4, mindestChf: 20000 },
    ] },
  },
  SZ: {
    kanton: 'SZ', erlassName: 'Gebührenordnung (GebO)', erlassNr: 'SRSZ 173.111',
    artikel: '§ 33 Ziff. 4/6', stand: '1.1.2026', kriterien: ['Bedeutung der Sache', 'Zeitaufwand (max. Fr. 180/Std.)'],
    kriterienNorm: '§ 3 Abs. 2 GebO',
    verifiziert: 'doppelt',
    quelleUrl: 'https://www.sz.ch/public/upload/assets/32452/173_111.pdf',
    hinweis: GK_HINWEIS.SZ.v,
    regel: { typ: 'rahmen', vonChf: 100, bisChf: 100000 },
  },
  OW: {
    // §7: Art. 7 GebOR ist in der geltenden Fassung (in Kraft seit 1.3.2015,
    // version_uid 4ad430f1…) aufgehoben. Erstinstanzliche Entscheidgebühr im
    // ordentlichen vermögensrechtlichen Zivilverfahren: Art. 12 (Kantonsgericht
    // als Kollegialgericht, Art. 35 GOG — erste Instanz für Zivilstreitigkeiten,
    // die nicht dem Präsidium/Obergericht zugewiesen sind). Das ordentliche
    // Verfahren greift erst ab Streitwert >30'000 (bis 30'000 vereinfachtes
    // Verfahren, Art. 243 ZPO → Einzelrichter = Kantonsgerichtspräsidium, Art. 34
    // GOG → Gebühr Art. 9 Ziff. 2 lit. a: 100–3'000). Art. 12 Abs. 1 kennt darum
    // KEIN Band unter 30'000; das erste Band hier ist daher materiell Art. 9.
    // Verifiziert am Volltext (LexWork gdb.ow.ch/api/de/texts_of_law/134.15,
    // Abruf 16.6.2026): Art. 12 Abs. 1: über 30'000–50'000 → 1'500–5'000; über
    // 50'000–100'000 → 2'000–6'000; über 100'000–350'000 → 2'500–10'500; über
    // 350'000 → 3'000 bis 3 % des Streitwerts.
    kanton: 'OW', erlassName: 'Gebührenordnung für die Rechtspflege (GebOR)', erlassNr: 'GDB 134.15',
    artikel: 'Art. 12 (Kantonsgericht; bis 30 000 Art. 9 Kantonsgerichtspräsidium)', stand: '1.3.2015', kriterien: ['persönliche und wirtschaftliche Bedeutung', 'Schwierigkeit der Sache', 'Umfang', 'Zeitaufwand'],
    kriterienNorm: 'Art. 4a GebOR',
    verifiziert: 'doppelt',
    quelleUrl: 'https://gdb.ow.ch/app/de/texts_of_law/134.15',
    hinweis: 'Rahmen je Band. Bis Streitwert 30 000 vereinfachtes Verfahren vor dem Kantonsgerichtspräsidium (Art. 9 Ziff. 2 lit. a); ab über 30 000 ordentliches Verfahren vor dem Kantonsgericht (Art. 12). Über 350 000: 3 000 bis 3 % des Streitwerts (Art. 12 Abs. 1 Ziff. 4).',
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 30000, minChf: 100, maxChf: 3000 },   // Art. 9 Ziff. 2 lit. a (Präsidium / vereinfachtes Verfahren)
      { grenzeChf: 50000, minChf: 1500, maxChf: 5000 },  // Art. 12 Abs. 1 Ziff. 1
      { grenzeChf: 100000, minChf: 2000, maxChf: 6000 }, // Art. 12 Abs. 1 Ziff. 2
      { grenzeChf: 350000, minChf: 2500, maxChf: 10500 },// Art. 12 Abs. 1 Ziff. 3
      { grenzeChf: INF, minChf: 3000, maxProzent: 3 }, // Art. 12 Abs. 1 Ziff. 4: 3'000 bis 3 % SW
    ] },
  },
  NW: {
    kanton: 'NW', erlassName: 'Prozesskostengesetz (PKoG)', erlassNr: 'NG 261.2',
    artikel: 'Art. 7', stand: '1.1.2016', kriterien: ['persönliche und wirtschaftliche Bedeutung', 'Schwierigkeit der Sache', 'Umfang der Prozesshandlungen', 'Zeitaufwand'],
    kriterienNorm: 'Art. 7 Abs. 1 PKoG',
    verifiziert: 'doppelt',
    quelleUrl: 'https://gesetze.nw.ch/app/de/texts_of_law/261.2',
    hinweis: `Rahmen nach Streitwert, über 300 000 sind es 2–3,5 % des Streitwerts. Er gilt vor erster Instanz für alle Verfahrensarten. ${NW_ERHOEHUNG}`,
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 5000, minChf: 200, maxChf: 1500 },
      { grenzeChf: 10000, minChf: 600, maxChf: 2400 },
      { grenzeChf: 30000, minChf: 1000, maxChf: 3200 },
      { grenzeChf: 60000, minChf: 1500, maxChf: 4000 },
      { grenzeChf: 150000, minChf: 2500, maxChf: 6000 },
      { grenzeChf: 300000, minChf: 3000, maxChf: 9000 },
      { grenzeChf: INF, minProzent: 2, maxProzent: 3.5 },
    ] },
  },
  GL: {
    kanton: 'GL', erlassName: 'Zivil- und Strafprozesskostenverordnung', erlassNr: 'GS III A/5',
    artikel: 'Art. 3', stand: '1.1.2026', kriterien: ['Streitwert bzw. Interesse an der Beurteilung', 'Zeit- und Verwaltungsaufwand'],
    kriterienNorm: 'Art. 1 Abs. 1 Zivil-/Strafprozesskostenverordnung',
    verifiziert: 'doppelt',
    quelleUrl: 'https://gesetze.gl.ch/app/de/texts_of_law/III-A.5',
    hinweis: 'Rahmen nach Streitwert, über 1 000 000 sind es 4000 bis 4 % des Streitwerts. Er gilt vor jeder Instanz (Art. 3 Abs. 1).',
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 30000, minChf: 200, maxChf: 5000 },
      { grenzeChf: 100000, minChf: 500, maxChf: 10000 },
      { grenzeChf: 500000, minChf: 1000, maxChf: 25000 },
      { grenzeChf: 1000000, minChf: 2000, maxChf: 40000 },
      { grenzeChf: INF, minChf: 4000, maxProzent: 4 },
    ] },
  },
  ZG: {
    // RV-21: § 11 Abs. 1 kennt je Band einen Frankenrahmen UND «jedoch höchstens % des
    // Streitwerts»; massgebend ist der tiefere Wert. Darum maxProzent + hoechstChf statt
    // maxChf (maxChf ginge im Primitiv vor). Das Band bis 1000 trägt keinen Prozentsatz.
    // Verifiziert am Volltext (LexWork bgs.zg.ch/api, Fassung 1.7.2026, Abruf 24.12.2026).
    kanton: 'ZG', erlassName: 'Kostenverordnung Obergericht (KoV OG)', erlassNr: 'BGS 161.7',
    artikel: '§ 11 Abs. 1', stand: '1.7.2026', kriterien: ['Streitwert bzw. tatsächliches Streitinteresse', 'Bedeutung des Falls', 'Zeitaufwand', 'Schwierigkeit des Falls'],
    kriterienNorm: '§ 3 Abs. 1 KoV OG',
    verifiziert: 'doppelt',
    quelleUrl: 'https://bgs.zg.ch/app/de/texts_of_law/161.7',
    hinweis: `Rahmen nach Streitwert. Über 1000 Streitwert gilt zusätzlich eine Obergrenze in Prozent des Streitwerts, die von 22 % auf 2,5 % sinkt; sie ist eingerechnet. Über 5 000 000 sind es 60 000 bis 1,2 % des Streitwerts. ${ZG_ERHOEHUNG}`,
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 1000, minChf: 100, maxChf: 200 },
      { grenzeChf: 3000, minChf: 220, maxProzent: 22, hoechstChf: 540 },
      { grenzeChf: 5000, minChf: 540, maxProzent: 18, hoechstChf: 800 },
      { grenzeChf: 10000, minChf: 800, maxProzent: 16, hoechstChf: 1400 },
      { grenzeChf: 20000, minChf: 1400, maxProzent: 14, hoechstChf: 2400 },
      { grenzeChf: 50000, minChf: 2400, maxProzent: 12, hoechstChf: 4000 },
      { grenzeChf: 100000, minChf: 4000, maxProzent: 8, hoechstChf: 6000 },
      { grenzeChf: 200000, minChf: 6000, maxProzent: 6, hoechstChf: 10000 },
      { grenzeChf: 500000, minChf: 10000, maxProzent: 5, hoechstChf: 17500 },
      { grenzeChf: 1000000, minChf: 17500, maxProzent: 3.5, hoechstChf: 25000 },
      { grenzeChf: 5000000, minChf: 25000, maxProzent: 2.5, hoechstChf: 60000 },
      { grenzeChf: INF, minChf: 60000, maxProzent: 1.2 },
    ] },
  },
  // Am Wortlaut gelesen 25.12.2026 (RV-22): Art. 21 JR überlässt die Stufen dem Kantonsgericht; dessen Tarif steht
  // als SGF 130.16 in der Gesetzessammlung. Vorher ein Rahmen 100–500 000 für jeden Streitwert (Art. 20 JR).
  FR: {
    kanton: 'FR', erlassName: 'Tarif des Kantonsgerichts der Gerichtsgebühren für vermögensrechtliche Streitigkeiten', erlassNr: 'SGF 130.16',
    artikel: 'Art. 2', stand: '1.2.2016', kriterien: ['Streitwert', 'Komplexität des Verfahrens', 'wirtschaftliche Lage der kostenpflichtigen Partei'],
    kriterienNorm: 'Art. 11 Abs. 2 Justizreglement, SGF 130.11',
    verifiziert: 'recherche',
    quelleUrl: 'https://bdlf.fr.ch/app/de/texts_of_law/130.16',
    hinweis: `Gilt vor dem Zivilgericht und vor dessen Präsidentin oder Präsident (Art. 20, 21 und 23 des Justizreglements, SGF 130.11). ${FR_GRENZBETRAG} ${FR_ERHOEHUNG} ${FR_MIETE}`,
    regel: { typ: 'staffel_rahmen', baender: [ // Art. 2 Abs. 1 lit. a–k
      { grenzeChf: 1000, minChf: 100, maxChf: 500 },
      { grenzeChf: 5000, minChf: 100, maxChf: 1000 },
      { grenzeChf: 10000, minChf: 500, maxChf: 2500 },
      { grenzeChf: 30000, minChf: 1000, maxChf: 5000 },
      { grenzeChf: 100000, minChf: 2500, maxChf: 20000 },
      { grenzeChf: 200000, minChf: 5000, maxChf: 30000 },
      { grenzeChf: 500000, minChf: 10000, maxChf: 40000 },
      { grenzeChf: 1000000, minChf: 20000, maxChf: 50000 },
      { grenzeChf: 5000000, minChf: 30000, maxChf: 250000 },
      { grenzeChf: 10000000, minChf: 50000, maxChf: 400000 },
      { grenzeChf: INF, minChf: 100000, maxChf: 500000 },
    ] },
  },
  SO: {
    kanton: 'SO', erlassName: 'Gebührentarif (GT)', erlassNr: 'BGS 615.11',
    artikel: '§ 145', stand: '1.3.2026', kriterien: ['Zeit- und Arbeitsaufwand', 'Bedeutung des Geschäftes', 'Interesse an der Verrichtung', 'wirtschaftliche Leistungsfähigkeit'],
    kriterienNorm: '§ 3 Abs. 1 GT',
    verifiziert: 'doppelt',
    quelleUrl: 'https://bgs.so.ch/app/de/texts_of_law/615.11',
    hinweis: 'Gilt für jede Instanz und jede Verfahrensart. Über 1 000 000 Streitwert kann die Höchstgebühr von 50 000 um bis zu 1 % des Streitwerts erhöht werden (§ 145 Abs. 2); das ist eingerechnet. In besonders umfangreichen und zeitraubenden Fällen und bei sehr hohem Streitwert kann die Gebühr bis zum Anderthalbfachen des Maximalansatzes erhöht werden (§ 3 Abs. 4); das ist nicht eingerechnet.',
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 30000, minChf: 200, maxChf: 4000 },
      { grenzeChf: 50000, minChf: 600, maxChf: 5500 },
      { grenzeChf: 100000, minChf: 800, maxChf: 8000 },
      { grenzeChf: 200000, minChf: 1200, maxChf: 13000 },
      { grenzeChf: 500000, minChf: 1800, maxChf: 25000 },
      { grenzeChf: 1000000, minChf: 2500, maxChf: 50000 },
      { grenzeChf: INF, minChf: 2500, maxChf: 50000, maxZuschlagProzent: 1 }, // § 145 Abs. 2
    ] },
  },
  BS: {
    kanton: 'BS', erlassName: 'Reglement über die Gerichtsgebühren (GGR)', erlassNr: 'SG 154.810',
    artikel: '§ 5', stand: '3.6.2021', kriterien: ['Bedeutung des Falles', 'Zeitaufwand des Gerichts', 'tatsächliche und rechtliche Komplexität', 'Streitwert bzw. tatsächliches Streitinteresse'],
    kriterienNorm: '§ 2 Abs. 1 GGR',
    verifiziert: 'doppelt',
    quelleUrl: 'https://www.gesetzessammlung.bs.ch/app/de/texts_of_law/154.810',
    hinweis: `Grundgebühr nach Streitwert, über 5 000 000 sind es 0,5–1,5 % des Streitwerts, mindestens 60 000. ${BS_ERHOEHUNG}`,
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 10000, minChf: 200, maxChf: 1000 },
      { grenzeChf: 30000, minChf: 1000, maxChf: 3000 },
      { grenzeChf: 100000, minChf: 3000, maxChf: 6000 },
      { grenzeChf: 500000, minChf: 6000, maxChf: 20000 },
      { grenzeChf: 1000000, minChf: 20000, maxChf: 30000 },
      { grenzeChf: 5000000, minChf: 30000, maxChf: 60000 },
      { grenzeChf: INF, minProzent: 0.5, maxProzent: 1.5, mindestChf: 60000 },
    ] },
  },
  BL: {
    kanton: 'BL', erlassName: 'Gebührentarif (GebT)', erlassNr: 'SGS 170.31',
    artikel: '§ 8 Abs. 1 lit. f', stand: '1.1.2021', kriterien: ['Streitwert', 'Bedeutung der Streitsache', 'Schwierigkeit des Falles', 'Arbeits- und Zeitaufwand'],
    kriterienNorm: '§ 3 GebT',
    verifiziert: 'doppelt',
    quelleUrl: 'https://bl.clex.ch/app/de/texts_of_law/170.31',
    hinweis: `Gilt für Endentscheide nach Streitwert. ${BL_ERHOEHUNG}`,
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 10000, minChf: 200, maxChf: 1500 },
      { grenzeChf: 30000, minChf: 500, maxChf: 3000 },
      { grenzeChf: 100000, minChf: 1500, maxChf: 10000 },
      { grenzeChf: INF, minChf: 2000, maxChf: 30000 },
    ] },
  },
  SH: {
    kanton: 'SH', erlassName: 'Justizgesetz (JG)', erlassNr: 'SHR 173.200',
    artikel: 'Art. 83 (i.V.m. Art. 81)', stand: '1.5.2026', kriterien: ['Streitwert', 'Aufwand der Justizbehörden', 'Schwierigkeit des Falls'],
    kriterienNorm: 'Art. 81 Abs. 1 JG',
    verifiziert: 'doppelt',
    quelleUrl: 'https://rechtsbuch.sh.ch/app/de/texts_of_law/173.200',
    hinweis: 'Rahmen nach Streitwert, über 2 000 000 sind es 10 000 bis 5 % des Streitwerts (Art. 83 Abs. 1 lit. f). Er gilt in jeder Instanz.',
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 2000, minChf: 100, maxChf: 1000 },
      { grenzeChf: 30000, minChf: 200, maxChf: 10000 },
      { grenzeChf: 100000, minChf: 500, maxChf: 25000 },
      { grenzeChf: 500000, minChf: 1000, maxChf: 50000 },
      { grenzeChf: 2000000, minChf: 2000, maxChf: 100000 },
      { grenzeChf: INF, minChf: 10000, maxProzent: 5 }, // Art. 83 Abs. 1 lit. f
    ] },
  },
  AR: {
    kanton: 'AR', erlassName: 'Verordnung über Rechtskosten (Gebührenordnung)', erlassNr: 'bGS 233.3',
    artikel: 'Art. 17 (i.V.m. Art. 20)', stand: '1.12.2017', kriterien: ['Bedeutung des Geschäfts', 'Grösse des Zeitaufwands', 'Einkommens- und Vermögensverhältnisse', 'Art der Prozessführung'],
    kriterienNorm: 'Art. 4 Abs. 1 Gebührenordnung',
    verifiziert: 'doppelt',
    quelleUrl: 'https://ar.clex.ch/app/de/texts_of_law/233.3',
    hinweis: GK_HINWEIS.AR.v,
    regel: { typ: 'rahmen', vonChf: 100, bisChf: 5000, streitwertFaktor: ERHOEHUNG_NACH_STREITWERT }, // Art. 17 Abs. 1 lit. b, Art. 20 Abs. 1
  },
  AI: {
    kanton: 'AI', erlassName: 'Gerichtsgebührenverordnung (GGV)', erlassNr: 'GS 173.810',
    artikel: 'Art. 11 (i.V.m. Art. 15)', stand: '1.1.2024', kriterien: ['Art der Sache', 'finanzielle Interessen', 'Umtriebe (Aufwand)', 'Vermögensverhältnisse', 'Art der Prozessführung'],
    kriterienNorm: 'Art. 2 Abs. 1 GGV',
    verifiziert: 'doppelt',
    quelleUrl: 'https://ai.clex.ch/app/de/texts_of_law/173.810',
    hinweis: GK_HINWEIS.AI.v,
    regel: { typ: 'rahmen', vonChf: 500, bisChf: 6000, streitwertFaktor: ERHOEHUNG_AI }, // Art. 11 lit. a, Art. 15 Abs. 1
  },
  SG: {
    kanton: 'SG', erlassName: 'Gerichtskostenverordnung (GKV)', erlassNr: 'sGS 941.12',
    artikel: 'Art. 10 (i.V.m. Art. 11)', stand: '1.7.2026', kriterien: ['Art des Falls', 'finanzielle Interessen der Beteiligten', 'Umtriebe', 'finanzielle Verhältnisse des Kostenpflichtigen', 'Art der Prozessführung'],
    kriterienNorm: 'Art. 4 Abs. 2 GKV',
    verifiziert: 'doppelt',
    quelleUrl: 'https://www.gesetzessammlung.sg.ch/app/de/texts_of_law/941.12',
    hinweis: GK_HINWEIS.SG.v,
    regel: { typ: 'rahmen', vonChf: 500, bisChf: 6000, streitwertFaktor: ERHOEHUNG_NACH_STREITWERT }, // Art. 10 Ziff. 121, Art. 11 Abs. 1
  },
  GR: {
    kanton: 'GR', erlassName: 'V. über die Gerichtsgebühren in Zivilverfahren (VGZ)', erlassNr: 'BR 320.210',
    artikel: 'Art. 3', stand: '1.1.2025', verifiziert: 'doppelt',
    quelleUrl: 'https://www.gr-lex.gr.ch/app/de/texts_of_law/320.210',
    hinweis: GK_HINWEIS.GR.v,
    regel: { typ: 'rahmen', vonChf: 3000, bisChf: 30000 },
  },
  AG: {
    kanton: 'AG', erlassName: 'Gebührendekret (GebührD)', erlassNr: 'SAR 662.110',
    artikel: '§ 7 Abs. 1', stand: '1.7.2024', kriterien: ['angefallene Kosten (Aufwand)', 'Bedeutung der Sache'],
    kriterienNorm: '§ 5 Abs. 1 GebührD',
    verifiziert: 'doppelt',
    quelleUrl: 'https://gesetzessammlungen.ag.ch/app/de/texts_of_law/662.110',
    hinweis: `Grundansatz aus einem festen Betrag und einem Prozentsatz des ganzen Streitwerts. ${AG_ERHOEHUNG}`,
    regel: { typ: 'staffel_voll_prozent', baender: [
      { bisChf: 6500, fixChf: 900, prozent: 11 },
      { bisChf: 13000, fixChf: 1160, prozent: 7 },
      { bisChf: 52000, fixChf: 1290, prozent: 6 },
      { bisChf: 100000, fixChf: 770, prozent: 7 },
      { bisChf: 200000, fixChf: 4270, prozent: 3.5 },
      { bisChf: 400000, fixChf: 6870, prozent: 2.2 },
      { bisChf: 800000, fixChf: 9670, prozent: 1.5 },
      { bisChf: 1600000, fixChf: 13670, prozent: 1 },
      { bisChf: 3300000, fixChf: 21670, prozent: 0.5 },
      { bisChf: INF, fixChf: 28270, prozent: 0.3 },
    ] },
  },
  TG: {
    kanton: 'TG', erlassName: 'Verordnung über die Gerichtsgebühren (VGG)', erlassNr: 'RB 638.1',
    artikel: '§ 11 Abs. 1 (§ 8 Einzelrichter)', stand: '1.1.2022', kriterien: ['Aufwand der Behörde', 'Bedeutung des Falles', 'Vermögensverhältnisse der kostenpflichtigen Partei', 'Streitwert'],
    kriterienNorm: '§ 3 Abs. 1 VGG',
    verifiziert: 'doppelt',
    quelleUrl: 'https://www.rechtsbuch.tg.ch/app/de/texts_of_law/638.1',
    hinweis: `Tarif des Bezirksgerichts ab 30 000 Streitwert (§ 11), über 1 000 000 sind es 1–3 % des Streitwerts. Bis 30 000 ist der Ansatz der Einzelrichterin oder des Einzelrichters ausgewiesen (§ 8); entscheidet das Bezirksgericht, gilt bei genau 30 000 bereits 1000–4000. ${TG_ERHOEHUNG}`,
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 30000, minChf: 200, maxChf: 3000 },
      { grenzeChf: 100000, minChf: 1000, maxChf: 4000 },
      { grenzeChf: 500000, minChf: 2000, maxChf: 8000 },
      { grenzeChf: 1000000, minChf: 7000, maxChf: 15000 },
      { grenzeChf: INF, minProzent: 1, maxProzent: 3 },
    ] },
  },
  TI: {
    kanton: 'TI', erlassName: 'Legge sulla tariffa giudiziaria (LTG)', erlassNr: 'RL 178.200',
    artikel: 'Art. 7 (bis 5000 Art. 6)', stand: '10.2.2015', kriterien: ['Streitwert', 'Natur der Sache', 'Komplexität'],
    kriterienNorm: 'Art. 2 LTG',
    verifiziert: 'doppelt',
    quelleUrl: 'https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/pdfatto/atto/137',
    hinweis: `Bis 5000 Streitwert entscheidet der Friedensrichter (Art. 31 Abs. 1 LOG, RL 177.100): 50–300 (Art. 6). Über Dienstbarkeiten und gesetzliche Pfandrechte entscheidet auch dort der Pretore; dann gilt 500–4000. Über 10 000 000 Streitwert: 75 000 bis 1 % des Streitwerts. ${TI_SCHEIDUNG} ${TI_EINZIGE_INSTANZ} ${TI_ABWEICHUNG}`,
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 5000, minChf: 50, maxChf: 300 }, // Art. 6: Friedensrichter (Art. 31, 37 LOG)
      { grenzeChf: 30000, minChf: 500, maxChf: 4000 },
      { grenzeChf: 50000, minChf: 2500, maxChf: 5000 },
      { grenzeChf: 100000, minChf: 3000, maxChf: 8000 },
      { grenzeChf: 200000, minChf: 5000, maxChf: 12000 },
      { grenzeChf: 500000, minChf: 8000, maxChf: 20000 },
      { grenzeChf: 1000000, minChf: 15000, maxChf: 40000 },
      { grenzeChf: 2000000, minChf: 25000, maxChf: 60000 },
      { grenzeChf: 5000000, minChf: 35000, maxChf: 80000 },
      { grenzeChf: 10000000, minChf: 55000, maxChf: 100000 },
      { grenzeChf: INF, minChf: 75000, maxProzent: 1 }, // Art. 7 cpv. 1: «75'000 a 1% del valore»
    ] },
  },
  VD: {
    kanton: 'VD', erlassName: 'Tarif des frais judiciaires civils (TFJC)', erlassNr: 'BLV 270.11.5',
    // Stand-/Link-Korrektur (QS-GP 2.7.2026): lexfind tolv/105539 zeigt die «version
    // passée» 1.9.2019; geltend ist die BLV-Konsolidierung «en vigueur dès le
    // 01.01.2025». Art.-18-Werte sind in dieser Fassung UNVERÄNDERT (kein Rechenfehler).
    artikel: 'Art. 18', stand: '1.1.2025', kriterien: ['Streitwert', 'Natur der Sache', 'Umfang', 'Schwierigkeit'],
    kriterienNorm: 'Art. 4 TFJC',
    verifiziert: 'doppelt',
    quelleUrl: 'https://prestations.vd.ch/pub/blv-publication/actes/consolide/270.11.5',
    hinweis: `Feste Beträge je Streitwertstufe; über 500 000: 15 500 plus 1,5 % des Betrags über 500 000, höchstens 300 000. Ist kein begründetes Urteil nötig, wird die Gebühr herabgesetzt (Art. 22). ${VD_ARBEIT} ${VD_FAMILIE} ${VD_ERHOEHUNG}`,
    regel: { typ: 'staffel_sockel_prozent', baender: [
      { bisChf: 30000, sockelChf: 3750, abChf: 0, prozent: 0 },
      { bisChf: 100000, sockelChf: 7000, abChf: 30000, prozent: 0 },
      { bisChf: 250000, sockelChf: 9500, abChf: 100000, prozent: 0 },
      { bisChf: 500000, sockelChf: 11500, abChf: 250000, prozent: 0 },
      { bisChf: INF, sockelChf: 15500, abChf: 500000, prozent: 1.5, maxChf: 300000 },
    ] },
  },
  VS: {
    kanton: 'VS', erlassName: 'Gebührentarif (GTar/LTar)', erlassNr: 'RS 173.8',
    artikel: 'Art. 16', stand: '1.1.2025', kriterien: ['Streitwert', 'Umfang der Sache', 'Schwierigkeit', 'Prozessverhalten der Parteien', 'finanzielle Lage der Parteien'],
    kriterienNorm: 'Art. 13 LTar',
    verifiziert: 'doppelt',
    quelleUrl: 'https://lex.vs.ch/app/de/texts_of_law/173.8',
    hinweis: `Rahmen je Streitwertstufe (Art. 16 Abs. 1). Er gilt auch im summarischen Verfahren, wenn es um eine geldwerte Streitigkeit geht und mit einem Endurteil endet (Art. 16 Abs. 3); sonst gilt dort 90–4800 (Art. 18). ${VS_VERDOPPELUNG}`,
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 2000, minChf: 180, maxChf: 1200 },
      { grenzeChf: 8000, minChf: 650, maxChf: 1800 },
      { grenzeChf: 20000, minChf: 900, maxChf: 3600 },
      { grenzeChf: 50000, minChf: 1800, maxChf: 6000 },
      { grenzeChf: 100000, minChf: 2700, maxChf: 9600 },
      { grenzeChf: 200000, minChf: 4500, maxChf: 18000 },
      { grenzeChf: 500000, minChf: 9000, maxChf: 42000 },
      { grenzeChf: 1000000, minChf: 18000, maxChf: 60000 },
      { grenzeChf: INF, minChf: 27000, maxChf: 120000 },
    ] },
  },
  NE: {
    kanton: 'NE', erlassName: 'Loi fixant le tarif des frais (LTFrais)', erlassNr: 'RSN 164.1',
    artikel: 'Art. 12', stand: '1.4.2023', kriterien: ['Beanspruchung der Behörde', 'Bedeutung der Sache', 'Schwierigkeiten', 'schriftliche Begründung', 'Streitwert'],
    kriterienNorm: 'Art. 6 LTFrais (i.V.m. Art. 12)',
    verifiziert: 'doppelt',
    quelleUrl: 'https://rsn.ne.ch/DATA/program/books/RSN2024/20245/htm/164.1.htm',
    hinweis: `Bis 10 000 feste Beträge; bis 30 000: 13 % des Streitwerts; bis 100 000: 4000 plus 3 % des Betrags über 30 000; bis 1 000 000: 6500 plus 3 % des Betrags über 100 000; darüber 4 %, höchstens 300 000. Auf den nächsttieferen Zehner abgerundet (Art. 12 Abs. 1). ${NE_MIETE} ${NE_FAMILIE} ${NE_ERHOEHUNG}`,
    // RV-21: Art. 12 al. 1 Schlusssatz «L'émolument est arrondi à la dizaine inférieure».
    regel: { typ: 'staffel_sockel_prozent', ergebnisRundung: { schrittChf: 10, richtung: 'ab' }, baender: [
      { bisChf: 2000, sockelChf: 500, abChf: 0, prozent: 0 },
      { bisChf: 5000, sockelChf: 900, abChf: 0, prozent: 0 },
      { bisChf: 8000, sockelChf: 1000, abChf: 0, prozent: 0 },
      { bisChf: 10000, sockelChf: 1200, abChf: 0, prozent: 0 },
      { bisChf: 30000, sockelChf: 0, abChf: 0, prozent: 13 },
      { bisChf: 100000, sockelChf: 4000, abChf: 30000, prozent: 3 },
      { bisChf: 1000000, sockelChf: 6500, abChf: 100000, prozent: 3 },
      { bisChf: INF, sockelChf: 0, abChf: 0, prozent: 4, maxChf: 300000 },
    ] },
  },
  GE: {
    kanton: 'GE', erlassName: 'Règlement fixant le tarif des frais en matière civile (RTFMC)', erlassNr: 'rsGE E 1 05.10',
    artikel: 'Art. 17', stand: '1.7.2025', kriterien: ['auf dem Spiel stehende Interessen', 'Komplexität der Sache', 'Umfang des Verfahrens', 'Umfang der Arbeit', 'Streitwert'],
    kriterienNorm: 'Art. 5 RTFMC',
    verifiziert: 'doppelt',
    quelleUrl: 'https://silgeneve.ch/legis/data/rsg_e1_05p10.htm',
    hinweis: `${GE_KOSTENLOS} ${GE_FAMILIE} ${GE_ERHOEHUNG}`,
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 10000, minChf: 200, maxChf: 2000 },
      { grenzeChf: 30000, minChf: 1000, maxChf: 3000 },
      { grenzeChf: 100000, minChf: 2000, maxChf: 8000 },
      { grenzeChf: 1000000, minChf: 5000, maxChf: 30000 },
      { grenzeChf: 10000000, minChf: 20000, maxChf: 100000 },
      { grenzeChf: INF, minChf: 100000, maxChf: 200000 },
    ] },
  },
  JU: {
    kanton: 'JU', erlassName: 'Décret fixant les émoluments judiciaires', erlassNr: 'RSJU 176.511',
    artikel: 'Art. 19', stand: '1.1.2025', kriterien: ['erforderliche Zeit und Arbeit', 'Bedeutung der Sache (Streitwert)', 'Interesse für den Pflichtigen', 'Vorgehensweise', 'finanzielle Leistungsfähigkeit'],
    kriterienNorm: 'Art. 4 Abs. 2 Décret (RSJU 176.511)',
    verifiziert: 'doppelt',
    quelleUrl: 'https://rsju.jura.ch/fr/viewdocument.html?idn=20021&id=34172&download=1',
    hinweis: `${JU_PUNKTWERT} Entscheidet die Zivilkammer des Kantonsgerichts als einzige Instanz, gelten 150 % (Art. 19 Abs. 4). ${JU_ERHOEHUNG}`,
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 3000, minChf: 168, maxChf: 1050 },
      { grenzeChf: 10000, minChf: 630, maxChf: 5250 },
      { grenzeChf: 30000, minChf: 1470, maxChf: 14700 },
      { grenzeChf: 50000, minChf: 3150, maxChf: 21000 },
      { grenzeChf: 100000, minChf: 4200, maxChf: 31500 },
      { grenzeChf: 500000, minChf: 5250, maxChf: 52500 },
      { grenzeChf: 1000000, minChf: 10500, maxChf: 84000 },
      { grenzeChf: INF, minChf: 15750, maxChf: 157500 },
    ] },
  },
};
