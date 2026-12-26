// ─── Kantonale Parteientschädigung / Anwaltshonorar (Art. 95 III / 96 ZPO) ──
//
// Grundhonorar/Parteientschädigung im erstinstanzlichen ordentlichen
// vermögensrechtlichen Zivilverfahren nach Streitwert. Amtlich doppelt
// verifiziert (bibliothek/register/parteientschaedigung-tarife-kantone.md;
// Re-Verifikation AG/SZ/GL/SH/GR + %-Modellierung AG/SG/AI 14.6.2026).
// Querschnitt Art. 113 Abs. 1 ZPO: in der Schlichtung wird KEINE
// Parteientschädigung gesprochen (Engine-Vorschalter). Abnahme David offen (§7).

import type { KantonCode, KantonalerTarif } from './typen';
import { PE_HINWEIS, VS_RECHTSBEISTAND, VS_SCHKG_HONORAR } from './hinweistexte';
import { FR_HONORAR, GE_MWST, JU_HONORAR_ZUSCHLAG, TI_MWST, VD_HONORAR } from './hinweistexte-romandie';
import type { SockelProzentBand } from '../../lib/tarif/staffel';

const INF = Infinity;

/** Grundlage des interpolierten Richtpunkts je Kanton (RV-21): Norm und
 *  Tarifhinweis (nur gezeigt, wo ein Richtpunkt steht) und, wo der Tarif eine Bandgrenze offen lässt, die Annahme im
 *  betroffenen Band (§8: keine Norm, als Annahme ausgewiesen).
 *  TG: § 5 Abs. 1 beginnt mit «bis Fr. 2'000», ohne untere Streitwertgrenze. */
export const RICHTPUNKT_GRUNDLAGE: Partial<Record<KantonCode, { norm: string; hinweis: string; annahme?: { bisStreitwertChf: number; text: string } }>> = {
  TG: {
    norm: '§ 5 Abs. 2 AnwT (RB 176.31)',
    hinweis: 'Grundhonorar innerhalb des Rahmens nach dem Streitwert interpoliert (§ 5 Abs. 2, vorbehältlich § 2 Abs. 2).',
    annahme: {
      bisStreitwertChf: 2000,
      text: 'Annahme: Im Band bis CHF 2’000 wird ab Streitwert 0 interpoliert; § 5 Abs. 1 AnwT (RB 176.31) nennt für dieses Band keine untere Streitwertgrenze.',
    },
  },
};

// ZH-Skala der Anwaltsgebühr (AnwGebV § 4) — von ZG übernommen (autonome Zuger
// Tabelle, § 3 V. über die Anwaltskosten, betragsgleich). GE führt eine EIGENE,
// rechtlich autonome Staffel (GE_STAFFEL, RTFMC Art. 85) — §4: verschiedene
// Regimes nie zu einer gemeinsamen Konstante kollabieren, auch wenn die Beträge
// derzeit übereinstimmen (sonst verschiebt eine künftige ZH-Revision still GE).
const ZH_SKALA: SockelProzentBand[] = [
  { bisChf: 5000, sockelChf: 0, abChf: 0, prozent: 25, minChf: 100 },
  { bisChf: 10000, sockelChf: 1250, abChf: 5000, prozent: 23 },
  { bisChf: 20000, sockelChf: 2400, abChf: 10000, prozent: 15 },
  { bisChf: 40000, sockelChf: 3900, abChf: 20000, prozent: 11 },
  { bisChf: 80000, sockelChf: 6100, abChf: 40000, prozent: 9 },
  { bisChf: 160000, sockelChf: 9700, abChf: 80000, prozent: 6 },
  { bisChf: 300000, sockelChf: 14500, abChf: 160000, prozent: 3.5 },
  { bisChf: 600000, sockelChf: 19400, abChf: 300000, prozent: 2 },
  { bisChf: 1000000, sockelChf: 25400, abChf: 600000, prozent: 1.5 },
  { bisChf: 4000000, sockelChf: 31400, abChf: 1000000, prozent: 1 },
  { bisChf: 10000000, sockelChf: 61400, abChf: 4000000, prozent: 0.75 },
  { bisChf: INF, sockelChf: 106400, abChf: 10000000, prozent: 0.5 },
];

// GE défraiement (RTFMC Art. 85, rsGE E 1 05.10) — AUTONOME Genfer Prozentstaffel.
// Wortlaut Art. 85 (Stand 1.7.2025) Tranche für Tranche verifiziert (lokaler
// Snapshot + amtlich silgeneve.ch, 21.6.2026); derzeit betragsgleich mit der
// ZH-Skala, aber eigenständige Rechtsgrundlage (§4, s. ZH_SKALA-Kommentar).
// Art. 85 Abs. 1: Abweichung ±10 % nach den Kriterien des Art. 84.
const GE_STAFFEL: SockelProzentBand[] = [
  { bisChf: 5000, sockelChf: 0, abChf: 0, prozent: 25, minChf: 100 },
  { bisChf: 10000, sockelChf: 1250, abChf: 5000, prozent: 23 },
  { bisChf: 20000, sockelChf: 2400, abChf: 10000, prozent: 15 },
  { bisChf: 40000, sockelChf: 3900, abChf: 20000, prozent: 11 },
  { bisChf: 80000, sockelChf: 6100, abChf: 40000, prozent: 9 },
  { bisChf: 160000, sockelChf: 9700, abChf: 80000, prozent: 6 },
  { bisChf: 300000, sockelChf: 14500, abChf: 160000, prozent: 3.5 },
  { bisChf: 600000, sockelChf: 19400, abChf: 300000, prozent: 2 },
  { bisChf: 1000000, sockelChf: 25400, abChf: 600000, prozent: 1.5 },
  { bisChf: 4000000, sockelChf: 31400, abChf: 1000000, prozent: 1 },
  { bisChf: 10000000, sockelChf: 61400, abChf: 4000000, prozent: 0.75 },
  { bisChf: INF, sockelChf: 106400, abChf: 10000000, prozent: 0.5 },
];

export const PARTEIENTSCHAEDIGUNG: Record<KantonCode, KantonalerTarif> = {
  ZH: {
    kanton: 'ZH', erlassName: 'Verordnung über die Anwaltsgebühren (AnwGebV)', erlassNr: 'LS 215.3',
    artikel: '§ 4 Abs. 1', stand: '1.1.2015', kriterien: ['Streitwert bzw. tatsächliches Streitinteresse', 'Verantwortung des Anwalts', 'notwendiger Zeitaufwand', 'Schwierigkeit des Falls'],
    kriterienNorm: '§ 2 AnwGebV (Modulation § 4 Abs. 2)',
    verifiziert: 'doppelt',
    quelleUrl: 'https://www.zh.ch/de/politik-staat/gesetze-beschluesse/gesetzessammlung/zhlex-ls/erlass-215_3-2010_09_08-2011_01_01-087.html',
    hinweis: 'Grundgebühr; bei besonders hoher oder tiefer Verantwortung, Schwierigkeit oder besonders hohem oder tiefem Zeitaufwand bis zu einem Drittel mehr oder weniger (§ 4 Abs. 2). Für weitere Verhandlungen und Rechtsschriften gibt es Zuschläge (§ 11).',
    regel: { typ: 'staffel_sockel_prozent', baender: ZH_SKALA },
  },
  BE: {
    kanton: 'BE', erlassName: 'Parteikostenverordnung (PKV)', erlassNr: 'BSG 168.811',
    artikel: 'Art. 5', stand: '1.1.2012', kriterien: ['besonderer Zeit- und Arbeitsaufwand', 'Schwierigkeit', 'Umfang (Akten/Briefwechsel)', 'bedeutende vermögensrechtliche Interessen'],
    kriterienNorm: 'Art. 9 PKV (Zuschlag; Grundhonorar Art. 5 nach Streitwert)',
    verifiziert: 'doppelt',
    quelleUrl: 'https://www.belex.sites.be.ch/app/de/texts_of_law/168.811',
    hinweis: PE_HINWEIS.BE.v,
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 7999.99, minChf: 100, maxChf: 3000 }, // «unter 8 000» (RV-22)
      { grenzeChf: 20000, minChf: 1500, maxChf: 7900 },
      { grenzeChf: 50000, minChf: 3200, maxChf: 15700 },
      { grenzeChf: 100000, minChf: 3900, maxChf: 23700 },
      { grenzeChf: 300000, minChf: 7900, maxChf: 35400 },
      { grenzeChf: 600000, minChf: 11800, maxChf: 49200 },
      { grenzeChf: 1000000, minChf: 19700, maxChf: 59000 },
      { grenzeChf: 2000000, minChf: 38500, maxChf: 78700 },
      { grenzeChf: INF, minChf: 0, maxProzent: 3.8 }, // «bis zu 3,8%», ohne Untergrenze (RV-22)
    ] },
  },
  LU: {
    kanton: 'LU', erlassName: 'Justiz-Kostenverordnung (JusKV)', erlassNr: 'SRL Nr. 265',
    artikel: '§ 31 Abs. 1 (i.V.m. § 5)', stand: '1.1.2026', kriterien: ['Umfang, Bedeutung und Schwierigkeit der Streitsache', 'Art der Vertretung', 'sachlich gebotener Zeitaufwand'],
    kriterienNorm: '§ 2 Abs. 1 JusKV',
    verifiziert: 'doppelt',
    quelleUrl: 'https://srl.lu.ch/app/de/texts_of_law/265',
    hinweis: 'Honorar = 75–150 % der Gerichtsgebühr. >10 Mio: ca. 0,75–3,75 % des Streitwerts.',
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 50000, minChf: 1125, maxChf: 7500 },
      { grenzeChf: 100000, minChf: 1875, maxChf: 12000 },
      { grenzeChf: 200000, minChf: 3750, maxChf: 18000 },
      { grenzeChf: 500000, minChf: 5625, maxChf: 37500 },
      { grenzeChf: 1000000, minChf: 7500, maxChf: 60000 },
      { grenzeChf: 5000000, minChf: 22500, maxChf: 187500 },
      { grenzeChf: 10000000, minChf: 37500, maxChf: 375000 },
      { grenzeChf: INF, minProzent: 0.75, maxProzent: 3.75 },
    ] },
  },
  UR: {
    kanton: 'UR', erlassName: 'Gerichtsgebührenreglement (GGebR)', erlassNr: 'RB 2.3232',
    // Kriterien-Anker korrigiert (QS-GP 2.7.2026): die Bemessung der ANWALTS-
    // entschädigung richtet sich nach Art. 19 Abs. 1 GGebV (RB 2.3231), nicht nach
    // Art. 3 GGebV (das die GERICHTsgebühr betrifft = Aufwand der Gerichtsbehörde).
    // Artikel-Anker korrigiert (Re-Verifikation 21.6.2026): die Zivilstaffel steht in
    // Art. 28 Abs. 1 lit. a–f GGebR, nicht in Art. 30 (Strafverfahren).
    artikel: 'Art. 28 Abs. 1 (i.V.m. Art. 29, Art. 34)', stand: '1.10.2023', kriterien: ['Zeitaufwand', 'Bedeutung der Sache für die Partei (persönlich/wirtschaftlich)', 'Schwierigkeit der Sache', 'Umfang und Art der Bemühungen'],
    kriterienNorm: 'Art. 19 Abs. 1 GGebV (RB 2.3231) i.V.m. Art. 2 GGebR',
    verifiziert: 'recherche',
    quelleUrl: 'https://rechtsbuch.ur.ch/app/de/texts_of_law/2.3232',
    hinweis: 'Rahmen je Band; über 500 000: 1,5–4 % des Streitwerts (Art. 28 Abs. 1 lit. f). Im Rechtsmittelverfahren mit der bisherigen Anwältin oder dem bisherigen Anwalt bis zu 60 % (Art. 29 Abs. 1); Stundenansatz bei Bemessung nach Zeitaufwand: in der Regel CHF 260 (Art. 34).',
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 5000, minChf: 500, maxChf: 2500 },
      { grenzeChf: 20000, minChf: 1000, maxChf: 6000 },
      { grenzeChf: 50000, minChf: 3000, maxChf: 10000 },
      { grenzeChf: 100000, minChf: 3500, maxChf: 15000 },
      { grenzeChf: 500000, minChf: 5000, maxChf: 30000 },
      { grenzeChf: INF, minProzent: 1.5, maxProzent: 4, mindestChf: 7500 },
    ] },
  },
  SZ: {
    kanton: 'SZ', erlassName: 'Gebührentarif für Rechtsanwälte', erlassNr: 'SRSZ 280.411',
    artikel: '§ 8', stand: '1.1.2015', kriterien: ['Wichtigkeit der Streitsache', 'Schwierigkeit', 'Umfang und Art der Arbeitsleistung', 'notwendiger Zeitaufwand'],
    kriterienNorm: '§ 2 Abs. 1 GebT Rechtsanwälte',
    verifiziert: 'doppelt', mwstInbegriffen: true, mwstNorm: '§ 2 Abs. 2 GebT', mwstBedingung: 'sofern das Gericht sie pauschal zuspricht', // Pauschale (RV-112); unter 2000 Zeitaufwand: siehe prozesskosten.ts
    quelleUrl: 'https://www.sz.ch/public/upload/assets/5862/280_411.pdf',
    hinweis: PE_HINWEIS.SZ.v,
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 1999.99, minChf: null, maxChf: 1500, hinweis: 'Streitwert unter CHF 2000: in der Regel nach Zeitaufwand (180–220 je Stunde), höchstens CHF 1500.' }, // § 8 Abs. 1 «weniger als» (RV-22)
      { grenzeChf: 4000, minChf: 440, maxChf: 1650 },
      { grenzeChf: 10000, minChf: 500, maxChf: 2000 },
      { grenzeChf: 20000, minChf: 1100, maxChf: 3300 },
      { grenzeChf: 50000, minChf: 1650, maxChf: 6600 },
      { grenzeChf: 100000, minChf: 3300, maxChf: 9250 },
      { grenzeChf: 1000000, minChf: 5500, maxChf: 39600 },
      { grenzeChf: INF, minProzent: 1, maxProzent: 3.5 },
    ] },
  },
  OW: {
    kanton: 'OW', erlassName: 'Gebührenordnung (GebOR)', erlassNr: 'GDB 134.15',
    artikel: 'Art. 35 Abs. 1', stand: '1.3.2015', kriterien: ['persönliche und wirtschaftliche Bedeutung', 'Schwierigkeit der Sache', 'Umfang und Art der Arbeit', 'Zeitaufwand'],
    kriterienNorm: 'Art. 32 GebOR (Zuschläge Art. 41)',
    verifiziert: 'doppelt',
    quelleUrl: 'https://gdb.ow.ch/app/de/texts_of_law/134.15',
    hinweis: 'Rahmen je Band; über 500 000: 10 000 bis 3,5 % des Streitwerts (Art. 35 Abs. 1 Ziff. 6).',
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 30000, minChf: 500, maxChf: 7000 },
      { grenzeChf: 50000, minChf: 1000, maxChf: 9000 },
      { grenzeChf: 100000, minChf: 3000, maxChf: 11000 },
      { grenzeChf: 200000, minChf: 5000, maxChf: 13500 },
      { grenzeChf: 500000, minChf: 6000, maxChf: 17500 },
      { grenzeChf: INF, minChf: 10000, maxProzent: 3.5 }, // Art. 35 Abs. 1 Ziff. 6 (RV-22)
    ] },
  },
  NW: {
    kanton: 'NW', erlassName: 'Prozesskostengesetz (PKoG)', erlassNr: 'NG 261.2',
    artikel: 'Art. 42', stand: '1.1.2016', kriterien: ['Bedeutung der Sache (persönlich und wirtschaftlich)', 'Schwierigkeit', 'Umfang und Art der Arbeit', 'Zeitaufwand'],
    kriterienNorm: 'Art. 33 Abs. 1 PKoG',
    verifiziert: 'doppelt',
    quelleUrl: 'https://gesetze.nw.ch/app/de/texts_of_law/261.2',
    hinweis: 'Honorar nach Streitwert, über 1 500 000 sind es 2–4 % des Streitwerts. Es gilt vor erster Instanz für alle Verfahrensarten. Besteht zwischen Aufwand und Rahmen ein Missverhältnis, gilt Zeitaufwand, 220–250 je Stunde (Art. 34).',
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 2000, minChf: 200, maxChf: 1300 },
      { grenzeChf: 5000, minChf: 800, maxChf: 2600 },
      { grenzeChf: 10000, minChf: 1300, maxChf: 4000 },
      { grenzeChf: 40000, minChf: 2000, maxChf: 8000 },
      { grenzeChf: 100000, minChf: 4000, maxChf: 13000 },
      { grenzeChf: 200000, minChf: 6500, maxChf: 21000 },
      { grenzeChf: 500000, minChf: 10000, maxChf: 40000 },
      { grenzeChf: 1500000, minChf: 15000, maxChf: 60000 },
      { grenzeChf: INF, minProzent: 2, maxProzent: 4 },
    ] },
  },
  GL: {
    kanton: 'GL', erlassName: 'EG ZPO', erlassNr: 'GS III C/1',
    artikel: 'Art. 20', stand: '1.7.2022', kriterien: ['notwendiger Zeitaufwand', 'Streit- oder Interessenwert', 'Schwierigkeit des Falles'],
    kriterienNorm: 'Art. 20 Abs. 1 EG ZPO',
    verifiziert: 'doppelt',
    quelleUrl: 'https://gesetze.gl.ch/app/de/texts_of_law/III-C.1',
    hinweis: 'Einen Tarif nach Streitwert gibt es nicht; das Gericht bemisst die Parteientschädigung in jeder Instanz nach Zeitaufwand, Streit- oder Interessenwert und Schwierigkeit (Art. 20 Abs. 1). Den Tarif des Obergerichts, den Art. 20 Abs. 2 vorsieht, enthält die Gesetzessammlung des Kantons nicht. In arbeitsrechtlichen Streitigkeiten bis 30 000 trägt jede Partei ihre Parteikosten selbst, ausser bei mutwilliger Prozessführung (Art. 20 Abs. 3).',
    regel: { typ: 'formel_extern', hinweis: 'Parteientschädigung nach richterlichem Ermessen (Art. 20 Abs. 1 EG ZPO); kein streitwertabhängiger Tarif.' },
  },
  ZG: {
    kanton: 'ZG', erlassName: 'Verordnung über den Anwaltstarif (AnwT)', erlassNr: 'BGS 163.4',
    artikel: '§ 3', stand: '1.1.2026', kriterien: ['Schwierigkeit des Falls', 'Umfang und Art der Bemühungen', 'Verantwortung', 'notwendiger Zeitaufwand'],
    kriterienNorm: '§ 2 AnwT (Modulation § 3 Abs. 3)',
    verifiziert: 'doppelt',
    quelleUrl: 'https://bgs.zg.ch/app/de/texts_of_law/163.4',
    hinweis: 'Grundhonorar; nach den Umständen des Falls bis zu einem Drittel mehr oder weniger (§ 3 Abs. 3). Für weitere Verhandlungen und Rechtsschriften gibt es Zuschläge (§ 5).',
    regel: { typ: 'staffel_sockel_prozent', baender: ZH_SKALA.map((b, i) => i === 0 ? { ...b, minChf: 200 } : b) },
  },
  FR: {
    kanton: 'FR', erlassName: 'Justizreglement (JR)', erlassNr: 'SGF 130.11',
    artikel: 'Art. 65 und 66', stand: '1.12.2025', kriterien: ['Art des Verfahrens', 'Schwierigkeit', 'Umfang', 'notwendiger Arbeitsaufwand', 'wirtschaftliches Interesse und Lage der Parteien'],
    kriterienNorm: 'Art. 63 JR',
    verifiziert: 'doppelt',
    quelleUrl: 'https://bdlf.fr.ch/app/de/texts_of_law/130.11',
    hinweis: FR_HONORAR,
    regel: { typ: 'formel_extern', hinweis: 'Honorar nach Zeitaufwand zu 250 je Stunde, dazu ein Zuschlag nach Streitwert (Art. 65 und 66).' },
  },
  SO: {
    kanton: 'SO', erlassName: 'Gebührentarif (GT)', erlassNr: 'BGS 615.11',
    artikel: '§ 160', stand: '1.3.2026', kriterien: ['erforderlicher Aufwand für sorgfältige Vertretung', 'Bedeutung des Geschäfts', 'Interesse', 'wirtschaftliche Leistungsfähigkeit'],
    kriterienNorm: '§ 160 GT (i.V.m. § 3 analog)',
    verifiziert: 'doppelt',
    quelleUrl: 'https://bgs.so.ch/app/de/texts_of_law/615.11',
    hinweis: 'Bemessen nach dem Aufwand, den eine sorgfältige Vertretung erfordert, 230–330 je Stunde, dazu die Mehrwertsteuer (§ 160 Abs. 1 und 2). Gilt für jede Instanz und jede Verfahrensart; einen Tarif nach Streitwert gibt es nicht.',
    regel: { typ: 'formel_extern', hinweis: 'Honorar = Zeitaufwand × Stundenansatz CHF 230–330 (§ 160 GT); Streitwert nur mittelbar (§ 3).' },
  },
  BS: {
    kanton: 'BS', erlassName: 'Honorarordnung (HoR)', erlassNr: 'SG 291.400',
    artikel: '§ 5', stand: '23.5.2024', kriterien: ['Umfang der Bemühungen', 'Bedeutung der Sache für die Parteien', 'Schwierigkeit (tatsächlich/rechtlich)', 'finanzielle Verhältnisse (in besonderen Fällen)'],
    kriterienNorm: '§ 2 HoR',
    verifiziert: 'doppelt',
    quelleUrl: 'https://www.gesetzessammlung.bs.ch/app/de/texts_of_law/291.400',
    hinweis: 'Grundhonorar nach Streitwert, über 5 000 000 sind es 1–3 % des Streitwerts. Bei überdurchschnittlichem Aufwand sind Zuschläge, in einfachen Fällen Abzüge möglich (§ 8). Für ein Schlichtungsverfahren ohne anschliessende Klage höchstens ein Drittel (§ 4). Familienrechtliche Verfahren: nach Zeitaufwand, 200–400 je Stunde (§§ 10 und 19).',
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 1000, minChf: 100, maxChf: 500 },
      { grenzeChf: 5000, minChf: 500, maxChf: 1000 },
      { grenzeChf: 10000, minChf: 1000, maxChf: 2000 },
      { grenzeChf: 30000, minChf: 2000, maxChf: 3000 },
      { grenzeChf: 100000, minChf: 4500, maxChf: 10000 },
      { grenzeChf: 500000, minChf: 10000, maxChf: 30000 },
      { grenzeChf: 1000000, minChf: 30000, maxChf: 50000 },
      { grenzeChf: 5000000, minChf: 50000, maxChf: 100000 },
      { grenzeChf: INF, minProzent: 1, maxProzent: 3, mindestChf: 50000 },
    ] },
  },
  BL: {
    kanton: 'BL', erlassName: 'Tarifordnung für die Anwältinnen und Anwälte', erlassNr: 'SGS 178.112',
    artikel: '§ 7', stand: '1.1.2014', kriterien: ['Verhältnis Streitwert/Bemühung/Bedeutung', 'Schwierigkeit', 'Bedeutung', 'Verantwortung', 'persönliche und finanzielle Verhältnisse'],
    kriterienNorm: '§ 9 i.V.m. § 3 Abs. 1 Tarifordnung Anwälte',
    verifiziert: 'doppelt',
    quelleUrl: 'https://bl.clex.ch/app/de/texts_of_law/178.112',
    hinweis: 'Honorar nach Streitwert; über 2 000 000 sind es 75 000 und ein Zuschlag von höchstens 2 % des Streitwerts. Je nach Schwierigkeit und Umfang gilt der untere, mittlere oder obere Ansatz (§ 7 Abs. 1). Bei aussergewöhnlichem Aufwand sind Zuschläge möglich (§ 8). Familienrechtliche Streitigkeiten: nach Zeitaufwand, 200–350 je Stunde (§ 2 Abs. 1 und § 3).',
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 2000, minChf: 350, maxChf: 750 },
      { grenzeChf: 5000, minChf: 675, maxChf: 1500 },
      { grenzeChf: 10000, minChf: 1500, maxChf: 2400 },
      { grenzeChf: 20000, minChf: 2250, maxChf: 3600 },
      { grenzeChf: 50000, minChf: 3300, maxChf: 6450 },
      { grenzeChf: 100000, minChf: 6000, maxChf: 10500 },
      { grenzeChf: 200000, minChf: 9750, maxChf: 17250 },
      { grenzeChf: 500000, minChf: 16500, maxChf: 34500 },
      { grenzeChf: 1000000, minChf: 33000, maxChf: 55500 },
      { grenzeChf: 2000000, minChf: 52500, maxChf: 82500 },
      { grenzeChf: INF, minChf: 75000, maxChf: 75000, maxZuschlagProzent: 2 },
    ] },
  },
  SH: {
    kanton: 'SH', erlassName: 'Justizgesetz (JG)', erlassNr: 'SHR 173.200',
    artikel: 'Art. 86', stand: '1.5.2026', kriterien: ['angemessener und erforderlicher Aufwand', 'üblicher Ansatz (ohne Erfolgszuschlag)', 'Verhältnis zur Bedeutung der Sache'],
    kriterienNorm: 'Art. 86 JG',
    verifiziert: 'doppelt',
    quelleUrl: 'https://rechtsbuch.sh.ch/app/de/texts_of_law/173.200',
    hinweis: 'Einen Tarif nach Streitwert gibt es nicht. Das Gericht setzt die Parteientschädigung in jeder Instanz nach Ermessen fest und geht dabei von der Anwaltsrechnung aus, soweit der Ansatz üblich und der Aufwand angemessen ist (Art. 86 Abs. 1 und 2).',
    regel: { typ: 'formel_extern', hinweis: 'Parteientschädigung nach Ermessen (Art. 86 JG), ausgehend von der eingereichten Anwaltsrechnung; kein streitwertabhängiger Tarif.' },
  },
  AR: {
    kanton: 'AR', erlassName: 'Verordnung über den Anwaltstarif', erlassNr: 'bGS 145.53',
    artikel: 'Art. 9', stand: '1.1.2019', kriterien: ['Bedeutung und Schwierigkeit des Falles', 'wirtschaftliche Verhältnisse', 'notwendiger Zeitaufwand', 'Vertretung mehrerer Parteien', 'ausserordentliche vorprozessuale Bemühungen'],
    kriterienNorm: 'Art. 11 V. über den Anwaltstarif',
    verifiziert: 'doppelt',
    quelleUrl: 'https://ar.clex.ch/app/de/texts_of_law/145.53',
    hinweis: PE_HINWEIS.AR.v,
    regel: { typ: 'staffel_voll_prozent', baender: [
      { bisChf: 5000, fixChf: 500, prozent: 30 },
      { bisChf: 20000, fixChf: 1230, prozent: 15.4 },
      { bisChf: 50000, fixChf: 1850, prozent: 12.3 },
      { bisChf: 100000, fixChf: 3600, prozent: 8.8 },
      { bisChf: 500000, fixChf: 9100, prozent: 3.3 },
      { bisChf: 1000000, fixChf: 12600, prozent: 2.6 },
      { bisChf: 2000000, fixChf: 15600, prozent: 2.3 },
      { bisChf: INF, fixChf: 37600, prozent: 1.2 },
    ] },
  },
  AI: {
    kanton: 'AI', erlassName: 'Anwaltshonorarverordnung (AnwHV)', erlassNr: 'GS 177.410',
    artikel: 'Art. 9/10', stand: '1.1.2024', kriterien: ['Bedeutung und Schwierigkeit des Falles', 'wirtschaftliche Verhältnisse', 'notwendiger Zeitaufwand', 'Vertretung mehrerer Parteien', 'ausserordentliche vorprozessuale Bemühungen'],
    kriterienNorm: 'Art. 13 Abs. 1 AnwHV',
    verifiziert: 'doppelt',
    quelleUrl: 'https://ai.clex.ch/app/de/texts_of_law/177.410',
    hinweis: PE_HINWEIS.AI.v,
    regel: { typ: 'staffel_voll_prozent', baender: [
      { bisChf: 5000, fixChf: 500, prozent: 30 },
      { bisChf: 20000, fixChf: 1230, prozent: 15.4 },
      { bisChf: 50000, fixChf: 1850, prozent: 12.3 },
      { bisChf: 100000, fixChf: 3600, prozent: 8.8 },
      { bisChf: 500000, fixChf: 9100, prozent: 3.3 },
      { bisChf: 1000000, fixChf: 12600, prozent: 2.6 },
      { bisChf: 2000000, fixChf: 15600, prozent: 2.3 },
      { bisChf: INF, fixChf: 37600, prozent: 1.2 },
    ] },
  },
  SG: {
    kanton: 'SG', erlassName: 'Honorarordnung (HonO)', erlassNr: 'sGS 963.75',
    artikel: 'Art. 14', stand: '1.1.2019', kriterien: ['grundsätzliche Bedeutung des Falles', 'Schwierigkeit', 'wirtschaftliche Verhältnisse', 'Art und Umfang der Bemühungen', 'Vertretung mehrerer Parteien', 'ausserordentliche vorprozessuale Bemühungen'],
    kriterienNorm: 'Art. 17 Abs. 1 HonO',
    verifiziert: 'doppelt',
    quelleUrl: 'https://www.gesetzessammlung.sg.ch/app/de/texts_of_law/963.75',
    hinweis: PE_HINWEIS.SG.v,
    regel: { typ: 'staffel_voll_prozent', baender: [
      { bisChf: 10000, fixChf: 800, prozent: 26 },
      { bisChf: 30000, fixChf: 2000, prozent: 14 },
      { bisChf: 100000, fixChf: 3500, prozent: 9 },
      { bisChf: 500000, fixChf: 9200, prozent: 3.3 },
      { bisChf: 1000000, fixChf: 12700, prozent: 2.6 },
      { bisChf: 2000000, fixChf: 15700, prozent: 2.3 },
      { bisChf: INF, fixChf: 41700, prozent: 1 },
    ] },
  },
  GR: {
    kanton: 'GR', erlassName: 'Honorarverordnung (HV)', erlassNr: 'BR 310.250',
    artikel: 'Art. 2/3', stand: '1.1.2027', kriterien: ['Ermessen der urteilenden Instanz', 'üblicher Stundenansatz (250–320 Fr., vor dem 1.1.2027 210–270 Fr.)', 'Angemessenheit und Erforderlichkeit des Aufwands', 'Interessenwertzuschlag nach Streitwert'],
    kriterienNorm: 'Art. 2 i.V.m. Art. 3 HV',
    verifiziert: 'doppelt',
    quelleUrl: 'https://www.gr-lex.gr.ch/app/de/texts_of_law/310.250',
    hinweis: PE_HINWEIS.GR.v,
    regel: { typ: 'formel_extern', hinweis: 'Nach Ermessen, ausgehend von der Honorarrechnung (Art. 2): üblich CHF 250–320 je Stunde, vor dem 1.1.2027 CHF 210–270 (Art. 3 Abs. 1; welcher Ansatz für am 1.1.2027 bereits hängige Verfahren gilt, ist offen), und Interessenwertzuschlag (Art. 3 Abs. 2); kein streitwertabhängiger Grundtarif.' },
  },
  AG: {
    kanton: 'AG', erlassName: 'Anwaltstarif (AnwT)', erlassNr: 'SAR 291.150',
    artikel: '§ 3 Abs. 1', stand: '1.1.2024', kriterien: ['Zahl der Rechtsschriften und Verhandlungen', 'Umfang des Aktenmaterials', 'besondere Schwierigkeit', 'Mehrvertretung', 'Umfang der Beweiserhebung'],
    kriterienNorm: '§§ 6/7 AnwT (Zu-/Abschläge; Grundentschädigung § 3)',
    verifiziert: 'doppelt',
    quelleUrl: 'https://gesetzessammlungen.ag.ch/app/de/texts_of_law/291.150',
    hinweis: 'Grundentschädigung aus einem festen Betrag und einem Prozentsatz des ganzen Streitwerts. Zusätzliche Rechtsschriften und Verhandlungen erhöhen sie um je 5–30 % (§ 6 Abs. 3); bei ausserordentlichem oder geringem Aufwand bis zu 50 % mehr oder weniger (§ 7).',
    regel: { typ: 'staffel_voll_prozent', baender: [
      { bisChf: 6160, fixChf: 1110, prozent: 22 },
      { bisChf: 12300, fixChf: 1230, prozent: 20 },
      { bisChf: 24600, fixChf: 1850, prozent: 15 },
      { bisChf: 49300, fixChf: 2590, prozent: 12 },
      { bisChf: 98600, fixChf: 4070, prozent: 9 },
      { bisChf: 184800, fixChf: 6530, prozent: 6.4 },
      { bisChf: 369600, fixChf: 10230, prozent: 4.4 },
      { bisChf: 739200, fixChf: 14300, prozent: 3.3 },
      { bisChf: 1478400, fixChf: 20240, prozent: 2.5 },
      { bisChf: 3080000, fixChf: 29040, prozent: 1.9 },
      { bisChf: 6160000, fixChf: 44440, prozent: 1.4 },
      { bisChf: INF, fixChf: 69080, prozent: 1 },
    ] },
  },
  TG: {
    // RV-21: § 5 Abs. 2 «Das Grundhonorar wird vorbehältlich § 2 Abs. 2 innerhalb des
    // Honorarrahmens nach dem Streitwert interpoliert» → Richtpunkt je Band. Das offene
    // oberste Band («60'000 bis 3 % des Streitwerts») hat keine obere Streitwertgrenze,
    // eine Interpolation ist dort nicht bestimmbar (kein Richtpunkt, §8).
    // Verifiziert am Volltext (LexWork rechtsbuch.tg.ch/api, Fassung 1.1.2025, Abruf 24.12.2026).
    kanton: 'TG', erlassName: 'Anwaltstarif in Zivil- und Strafsachen (AnwT)', erlassNr: 'RB 176.31',
    artikel: '§ 5', stand: '1.1.2025', kriterien: ['Streitwert', 'notwendiger Zeitaufwand (nicht vermögensrechtlich)', 'Bedeutung der Sache für die Parteien', 'Schwierigkeit (tatsächlich/rechtlich)'],
    kriterienNorm: '§ 2 AnwT',
    verifiziert: 'doppelt',
    quelleUrl: 'https://www.rechtsbuch.tg.ch/app/de/texts_of_law/176.31',
    hinweis: 'Rahmen je Band; >2 Mio: CHF 60 000 bis 3 % des Streitwerts (§ 5 Abs. 1). Schlichtung im Grundhonorar inbegriffen (§ 5 Abs. 4), vorbehältlich Zuschlag für die Teilnahme an der Schlichtungsverhandlung (§ 7 Abs. 1 Ziff. 1). Wird nach der Schlichtung keine Klage eingereicht, höchstens 50 % des Grundhonorars (§ 5 Abs. 4). Familienrechtliche Verfahren: nach Zeitaufwand, 250 je Stunde (§§ 3 und 8).',
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 2000, minChf: 200, maxChf: 1000, vonGrenzeChf: 0, interpoliert: true },
      { grenzeChf: 5000, minChf: 1000, maxChf: 2000, interpoliert: true },
      { grenzeChf: 10000, minChf: 2000, maxChf: 3000, interpoliert: true },
      { grenzeChf: 30000, minChf: 3000, maxChf: 5000, interpoliert: true },
      { grenzeChf: 100000, minChf: 5000, maxChf: 10000, interpoliert: true },
      { grenzeChf: 500000, minChf: 10000, maxChf: 30000, interpoliert: true },
      { grenzeChf: 2000000, minChf: 30000, maxChf: 60000, interpoliert: true },
      { grenzeChf: INF, minChf: 60000, maxProzent: 3 },
    ] },
  },
  TI: {
    kanton: 'TI', erlassName: 'Regolamento sulla tariffa per i casi di patrocinio d’ufficio e di assistenza giudiziaria e per la fissazione delle ripetibili', erlassNr: 'RL 178.310',
    artikel: 'Art. 11 Abs. 1', stand: '1.1.2015', kriterien: ['Bedeutung des Streits', 'Schwierigkeit', 'Umfang der Arbeit', 'aufgewendete Zeit', 'Verlauf des Mandats'],
    kriterienNorm: 'Art. 11 Abs. 5',
    verifiziert: 'doppelt',
    quelleUrl: 'https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/pdfatto/atto/141',
    hinweis: `Je Streitwertstufe ein Prozentsatz des ganzen Streitwerts, über 5 000 000 genau 2 %. ${TI_MWST} Lässt sich der Streitwert nicht bestimmen, gilt Zeitaufwand zu 280 je Stunde (Art. 12). Bei einem offensichtlichen Missverhältnis zu Streitwert oder Arbeit darf das Gericht abweichen (Art. 13 Abs. 1).`,
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 20000, minProzent: 15, maxProzent: 25 },
      { grenzeChf: 50000, minProzent: 10, maxProzent: 20 },
      { grenzeChf: 100000, minProzent: 8, maxProzent: 15 },
      { grenzeChf: 500000, minProzent: 6, maxProzent: 9 },
      { grenzeChf: 1000000, minProzent: 4, maxProzent: 6 },
      { grenzeChf: 2000000, minProzent: 3, maxProzent: 5 },
      { grenzeChf: 5000000, minProzent: 2, maxProzent: 4 },
      { grenzeChf: INF, minProzent: 2, maxProzent: 2 },
    ] },
  },
  VD: {
    kanton: 'VD', erlassName: 'Tarif des dépens en matière civile (TDC)', erlassNr: 'BLV 270.11.6',
    artikel: 'Art. 4', stand: '1.5.2019', kriterien: ['Bedeutung der Sache', 'Schwierigkeit', 'Umfang der Arbeit', 'aufgewendete Zeit'],
    kriterienNorm: 'Art. 3 Abs. 2 TDC',
    verifiziert: 'recherche',
    quelleUrl: 'https://www.lexfind.ch/tolv/135783/fr',
    hinweis: `Über 5 000 000 Streitwert: 40 000 bis 2 % des Streitwerts. ${VD_HONORAR}`,
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 30000, minChf: 1000, maxChf: 9000 },
      { grenzeChf: 100000, minChf: 3000, maxChf: 15000 },
      { grenzeChf: 250000, minChf: 6000, maxChf: 25000 },
      { grenzeChf: 500000, minChf: 9000, maxChf: 40000 },
      { grenzeChf: 1000000, minChf: 12000, maxChf: 60000 },
      { grenzeChf: 2000000, minChf: 16000, maxChf: 80000 },
      { grenzeChf: 5000000, minChf: 20000, maxChf: 100000 },
      { grenzeChf: INF, minChf: 40000, maxProzent: 2 },
    ] },
  },
  VS: {
    kanton: 'VS', erlassName: 'Gebührentarif (LTar)', erlassNr: 'RS 173.8',
    artikel: 'Art. 32 (i.V.m. Art. 27/28)', stand: '1.1.2025', kriterien: ['Natur und Bedeutung der Sache', 'Schwierigkeit', 'Umfang der Arbeit', 'sinnvoll aufgewendete Zeit', 'finanzielle Lage der Partei'],
    kriterienNorm: 'Art. 27 Abs. 1 LTar',
    verifiziert: 'doppelt', mwstInbegriffen: true,
    hinweis: `Rahmen je Streitwertstufe (Art. 32 Abs. 1), MwSt. inbegriffen. Über 1 000 000 nennt das Gesetz 3,3 % des Streitwerts, höchstens 140 000. Das Kantonsgericht geht dort von einem Rahmen von 33 000 bis 140 000 aus (Urteile C1 22 116 vom 31.7.2024 und C1 23 80 vom 23.10.2025); so rechnet auch dieser Rechner. Der Rahmen beginnt darum knapp tiefer als in der Stufe davor. Im Urteil C1 22 116 hielt das Kantonsgericht ein Honorar von 52 000 für angemessen, etwas mehr als 3,3 % des Streitwerts von rund 1,5 Millionen. Die deutsche und die französische Fassung weichen in zwei Stufen voneinander ab: Über 300 000 bis 350 000 endet der Rahmen bei 24 000 (deutsch) oder 24 900 (französisch), über 900 000 bis 1 000 000 beginnt er bei 33 100 (deutsch) oder 33 300 (französisch); ausgewiesen ist jeweils der weitere Rahmen. ${VS_SCHKG_HONORAR} ${VS_RECHTSBEISTAND}`,
    quelleUrl: 'https://lex.vs.ch/app/fr/texts_of_law/173.8',
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 2000, minChf: 550, maxChf: 1400 },
      { grenzeChf: 10000, minChf: 1500, maxChf: 2500 },
      { grenzeChf: 15000, minChf: 2300, maxChf: 3300 },
      { grenzeChf: 20000, minChf: 2900, maxChf: 4000 },
      { grenzeChf: 30000, minChf: 3600, maxChf: 5400 },
      { grenzeChf: 40000, minChf: 4700, maxChf: 6800 },
      { grenzeChf: 50000, minChf: 5800, maxChf: 8200 },
      { grenzeChf: 60000, minChf: 6800, maxChf: 9200 },
      { grenzeChf: 70000, minChf: 7600, maxChf: 10200 },
      { grenzeChf: 80000, minChf: 8400, maxChf: 11300 },
      { grenzeChf: 90000, minChf: 9100, maxChf: 12300 },
      { grenzeChf: 100000, minChf: 9900, maxChf: 13300 },
      { grenzeChf: 150000, minChf: 11100, maxChf: 15400 },
      { grenzeChf: 200000, minChf: 12800, maxChf: 17600 },
      { grenzeChf: 250000, minChf: 14400, maxChf: 19700 },
      { grenzeChf: 300000, minChf: 16100, maxChf: 21900 },
      // DE/FR-Divergenz der amtlichen Fassung 3360 (1.1.2025): DE «bis 24'000», FR «à 24'900».
      // W-15 (24.9.2026): beide Werte als Spanne, also der weitere Rahmen.
      { grenzeChf: 350000, minChf: 17700, maxChf: 24900 },
      { grenzeChf: 400000, minChf: 19400, maxChf: 26200 },
      { grenzeChf: 450000, minChf: 21000, maxChf: 28300 },
      { grenzeChf: 500000, minChf: 22700, maxChf: 30500 },
      { grenzeChf: 600000, minChf: 24500, maxChf: 30800 },
      { grenzeChf: 700000, minChf: 26700, maxChf: 33400 },
      { grenzeChf: 800000, minChf: 28900, maxChf: 36100 },
      { grenzeChf: 900000, minChf: 31100, maxChf: 38500 },
      // DE/FR-Divergenz: DE «von 33'100», FR «de 33'300»; W-15: der weitere Rahmen.
      { grenzeChf: 1000000, minChf: 33100, maxChf: 41200 },
      // Über 1 Mio (RV-23): «3.3 pour cent sans dépasser 140'000». Rahmen 33'000–140'000 nach Kantonsgericht
      // C1 22 116 (31.7.2024) E. 7.1.3 und C1 23 80 (23.10.2025) E. 20.1.3, 20.2.3; Entscheid 25.12.2026
      // (plan/ENTSCHEIDE.md). Die Untergrenze liegt 100 unter der Stufe davor: so steht es im Tarif.
      { grenzeChf: INF, minChf: 33000, maxChf: 140000 },
    ] },
  },
  NE: {
    kanton: 'NE', erlassName: 'Loi fixant le tarif des frais (LTFrais)', erlassNr: 'RSN 164.1',
    artikel: 'Art. 58/59', stand: '1.4.2023', kriterien: ['Streitwert', 'erforderliche Zeit', 'Natur und Bedeutung', 'Schwierigkeit', 'erzieltes Ergebnis', 'übernommene Verantwortung'],
    kriterienNorm: 'Art. 58 LTFrais',
    verifiziert: 'doppelt',
    quelleUrl: 'https://rsn.ne.ch/DATA/program/books/RSN2024/20245/htm/164.1.htm',
    hinweis: 'Das Gesetz nennt nur Höchstbeträge; sie gelten für jede Verfahrensart und jede Instanz. Über 2 000 000 Streitwert höchstens 3 % des Streitwerts. Familienrecht: höchstens 15 000, ausser bei bedeutenden Vermögensinteressen (Art. 60). Bei besonders viel Arbeit darf es mehr sein (Art. 61 Abs. 1). Die MwSt. kommt dazu (Art. 59 Abs. 1).',
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 8000, minChf: null, maxChf: 2500 },
      { grenzeChf: 20000, minChf: null, maxChf: 5000 },
      { grenzeChf: 50000, minChf: null, maxChf: 10000 },
      { grenzeChf: 100000, minChf: null, maxChf: 15000 },
      { grenzeChf: 200000, minChf: null, maxChf: 25000 },
      { grenzeChf: 500000, minChf: null, maxChf: 35000 },
      { grenzeChf: 1000000, minChf: null, maxChf: 45000 },
      { grenzeChf: 2000000, minChf: null, maxChf: 55000 },
      { grenzeChf: INF, maxProzent: 3 },
    ] },
  },
  GE: {
    kanton: 'GE', erlassName: 'Règlement fixant le tarif des frais en matière civile (RTFMC)', erlassNr: 'rsGE E 1 05.10',
    artikel: 'Art. 85', stand: '1.7.2025', kriterien: ['Streitwert', 'Bedeutung der Sache', 'Schwierigkeiten', 'Umfang der Arbeit', 'aufgewendete Zeit'],
    kriterienNorm: 'Art. 84 RTFMC',
    verifiziert: 'recherche',
    quelleUrl: 'https://silgeneve.ch/legis/data/rsg_e1_05p10.htm',
    hinweis: `Das Gericht darf um 10 % nach oben oder unten abweichen (Art. 85 Abs. 1). ${GE_MWST} Lässt sich der Streitwert nicht beziffern, setzt es die Entschädigung frei fest (Art. 85 Abs. 2).`,
    regel: { typ: 'staffel_sockel_prozent', baender: GE_STAFFEL },
  },
  JU: {
    kanton: 'JU', erlassName: "Ordonnance fixant le tarif des honoraires d'avocat", erlassNr: 'RSJU 188.61',
    artikel: 'Art. 13 Abs. 1 lit. a', stand: '1.9.2015', kriterien: ['Art der Sache', 'Bedeutung (Streitwert)', 'Schwierigkeit (tatsächlich/rechtlich)', 'übernommene Verantwortung', 'Arbeit des Anwalts'],
    kriterienNorm: 'Art. 8 Abs. 1 und Art. 13',
    verifiziert: 'doppelt',
    quelleUrl: 'https://rsju.jura.ch/fr/viewdocument.html?idn=20028&id=27021&download=1',
    hinweis: `Über 2 000 000 Streitwert höchstens 3,8 % des Streitwerts; eine Untergrenze nennt der Tarif dort nicht, darum beginnt der Rahmen bei 0. Endet der Streit ohne Urteil, sind es 25–100 % (Art. 13 Abs. 1 lit. d). ${JU_HONORAR_ZUSCHLAG}`,
    regel: { typ: 'staffel_rahmen', baender: [
      { grenzeChf: 2000, minChf: 100, maxChf: 1530 },
      { grenzeChf: 5000, minChf: 800, maxChf: 2900 },
      { grenzeChf: 10000, minChf: 1200, maxChf: 4800 },
      { grenzeChf: 20000, minChf: 1900, maxChf: 7700 },
      { grenzeChf: 50000, minChf: 2900, maxChf: 15300 },
      { grenzeChf: 100000, minChf: 3800, maxChf: 22900 },
      { grenzeChf: 300000, minChf: 7700, maxChf: 34300 },
      { grenzeChf: 600000, minChf: 11500, maxChf: 48000 },
      { grenzeChf: 1000000, minChf: 19000, maxChf: 57000 },
      { grenzeChf: 2000000, minChf: 29000, maxChf: 76000 },
      { grenzeChf: INF, minChf: 0, maxProzent: 3.8 }, // «jusqu'à 3,8 %», ohne Untergrenze (RV-22)
    ] },
  },
};
