// ─── Notariats-, Grundbuch-, Grundpfand- & Handänderungssteuer-Tarife ───────
//
// Grundstückkauf-Nebenkosten je Kanton (FAHRPLAN-NOTARIAT-GRUNDBUCH). Quelle/
// Verifikation je Wert: bibliothek/kosten/notariat-grundbuch-kantone.md
// (ERSTRECHERCHE 15.6.2026, je Wert amtlicher Erlass + Artikel + Link + Stand).
// Verifikationsstand durchgehend 'recherche' bis zum Doppelcheck-Pass; nichts
// trägt 'geprüft' (§7). Determinismus §2: Promille/Staffel wo klare Bänder;
// ehrlich `rahmen`/`formel_extern` wo aufwand-/bandbreitenbasiert oder die
// Staffel-Bänder noch nicht abschliessend erhoben sind (Stützstelle im Hinweis).
// Promille-Staffeln sind MARGINAL kodiert (staffel_sockel_prozent, prozent=‰/10).

import type { KantonCode, KantonalerTarif } from './typen';
import type { TarifRegel } from '../../lib/tarif/staffel';

const INF = Infinity;
const R = 'recherche' as const;

// ─── Uri: kein amtlicher Notariatstarif ──────────────────────────────────────
// RB 9.2311 Art. 38 Abs. 3 verweist auf einen «beigefügten Tarif», der in der
// amtlichen Fassung (Version 812, in Kraft seit 1.1.2001) nicht enthalten ist.
// Der Konventionaltarif des Urner Anwalts- und Notarenverbands ist kein Erlass
// und wird nicht gerechnet (W-14, 23.9.2026; RL-26). Eine Quelle für alle UR-
// Einträge hier und in beurkundung.ts (§5).
const UR_OHNE_TARIF_HINWEIS =
  'Uri hat keinen amtlichen Notariatstarif (RB 9.2311 Art. 38 Abs. 3 verweist auf einen Tarif, der amtlich nicht publiziert ist); Gebühr beim Notariat erfragen. ' +
  'Der Urner Anwalts- und Notarenverband führt einen privaten Konventionaltarif (Stand 17.3.2015); er ist kein amtlicher Erlass und wird hier nicht gerechnet.';

export const urOhneAmtlichenTarif = (): KantonalerTarif => ({
  kanton: 'UR',
  erlassName: 'Verordnung über das Notariat (NotV)',
  erlassNr: 'RB 9.2311',
  artikel: 'Art. 38 Abs. 3',
  stand: '1.1.2001',
  verifiziert: R,
  quelleUrl: 'https://rechtsbuch.ur.ch/app/de/texts_of_law/9.2311',
  hinweis: UR_OHNE_TARIF_HINWEIS,
  regel: { typ: 'formel_extern', hinweis: UR_OHNE_TARIF_HINWEIS },
});

/** SZ SRSZ 213.512 § 5 Abs. 1 Nr. 2: EINE Gebühr für Beurkundung und Eintragung eines
 *  Grundpfandrechts. Eine Quelle für beurkundung.ts und grundbuch.ts (§5). */
export const SZ_GRUNDPFAND_REGEL: TarifRegel = { typ: 'staffel_sockel_prozent', basisRundung: { schrittChf: 50000, richtung: 'auf' }, baender: [
  { bisChf: 8000000, sockelChf: 0, abChf: 0, prozent: 0.09, maxChf: 10350 },
  { bisChf: INF, sockelChf: 7200, abChf: 8000000, prozent: 0.045, maxChf: 10350 },
] };

/** JU RSJU 176.331 Art. 6 und 7: Lesart des Promillesatzes, gleich für Eigentum, Erbgang und Grundpfand (RV-99). */
export const JU_LESART =
  'Nach der gewählten Lesart ist der Promillesatz auf Franken gerechnet; nur Mindest- und Höchstbetrag stehen in Punkten (40 und 10’000 Punkte zu CHF 1.05, Punktwert nach RSJU 176.210.12, in Kraft seit 1.1.2025, laut LexFind am 25.12.2026 geltend). ' +
  'Würde auch der Satz als Punkte gelesen, wäre die Gebühr 5 % höher.';

// ─── 1. Notariat / Beurkundung Kaufvertrag (über Kaufpreis) ─────────────────
export const NOTARIAT: Record<KantonCode, KantonalerTarif> = {
  ZH: { kanton: 'ZH', erlassName: 'Notariatsgebührenverordnung (NotGebV)', erlassNr: 'LS 243', artikel: 'Anhang Ziff. 1.1.1', stand: '1.1.2024', verifiziert: R, quelleUrl: 'https://www.zh.ch/de/politik-staat/gesetze-beschluesse/gesetzessammlung/zhlex-ls/erlass-243-2009_03_09-2009_07_01-123.html', hinweis: 'Amtsnotariat (staatlicher Fixtarif).', regel: { typ: 'promille', promille: 1, minChf: 100 } },
  BE: { kanton: 'BE', erlassName: 'Verordnung über die Gebühren der Notare (GebVN)', erlassNr: 'BSG 169.81', artikel: 'Art. 13 + Anhang 1', stand: '1.3.2022', verifiziert: R, quelleUrl: 'https://www.belex.sites.be.ch/app/de/texts_of_law/169.81', hinweis: 'Freies Notariat, Rahmentarif Anhang 1 (Stand 1.7.2006) nach Vertragswert mit Minimum und Maximum je Zeile, exkl. Mehrwertsteuer; die obere Grenze jeder Zeile gehört noch dazu.', regel: { typ: 'staffel_rahmen', baender: [
    { grenzeChf: 100000, minChf: 715, maxChf: 925 }, { grenzeChf: 200000, minChf: 1015, maxChf: 1425 }, { grenzeChf: 300000, minChf: 1305, maxChf: 1905 },
    { grenzeChf: 400000, minChf: 1585, maxChf: 2365 }, { grenzeChf: 500000, minChf: 1865, maxChf: 2825 }, { grenzeChf: 600000, minChf: 2075, maxChf: 3175 },
    { grenzeChf: 700000, minChf: 2285, maxChf: 3525 }, { grenzeChf: 800000, minChf: 2495, maxChf: 3875 }, { grenzeChf: 900000, minChf: 2705, maxChf: 4225 },
    { grenzeChf: 1000000, minChf: 2915, maxChf: 4575 }, { grenzeChf: 1100000, minChf: 3065, maxChf: 4845 }, { grenzeChf: 1200000, minChf: 3215, maxChf: 5115 },
    { grenzeChf: 1300000, minChf: 3365, maxChf: 5385 }, { grenzeChf: 1400000, minChf: 3515, maxChf: 5655 }, { grenzeChf: 1500000, minChf: 3665, maxChf: 5925 },
    { grenzeChf: 1600000, minChf: 3855, maxChf: 6215 }, { grenzeChf: 1700000, minChf: 4045, maxChf: 6505 }, { grenzeChf: 1800000, minChf: 4235, maxChf: 6795 },
    { grenzeChf: 1900000, minChf: 4425, maxChf: 7085 }, { grenzeChf: 2000000, minChf: 4615, maxChf: 7375 }, { grenzeChf: 3000000, minChf: 5865, maxChf: 9525 },
    { grenzeChf: 4000000, minChf: 7115, maxChf: 11675 }, { grenzeChf: 5000000, minChf: 8365, maxChf: 13825 }, { grenzeChf: 6000000, minChf: 9265, maxChf: 15225 },
    { grenzeChf: 7000000, minChf: 10165, maxChf: 16625 }, { grenzeChf: 8000000, minChf: 11065, maxChf: 18025 }, { grenzeChf: 9000000, minChf: 11965, maxChf: 19425 },
    { grenzeChf: 10000000, minChf: 12865, maxChf: 20825 }, { grenzeChf: 11000000, minChf: 13465, maxChf: 21825 }, { grenzeChf: 12000000, minChf: 14065, maxChf: 22825 },
    { grenzeChf: 13000000, minChf: 14665, maxChf: 23825 }, { grenzeChf: 14000000, minChf: 15265, maxChf: 24825 }, { grenzeChf: 15000000, minChf: 15865, maxChf: 25825 },
    { grenzeChf: 16000000, minChf: 16465, maxChf: 26825 }, { grenzeChf: 17000000, minChf: 17065, maxChf: 27825 }, { grenzeChf: 18000000, minChf: 17665, maxChf: 28825 },
    { grenzeChf: 19000000, minChf: 18265, maxChf: 29825 }, { grenzeChf: 20000000, minChf: 18865, maxChf: 30825 }, { grenzeChf: INF, minChf: 18865, maxChf: 30825, hinweis: 'Anhang 1 endet bei CHF 20 Mio.; darüber wird hier die Zeile von CHF 20 Mio. angesetzt, die Festsetzung liegt im Ermessen des Notars.' },
  ] } },
  LU: { kanton: 'LU', erlassName: 'Beurkundungsgebührenverordnung (BeurkGebV)', erlassNr: 'SRL Nr. 258', artikel: '§ 21 Abs. 1', stand: '1.1.2022', verifiziert: R, quelleUrl: 'https://srl.lu.ch/app/de/texts_of_law/258', hinweis: 'Tarif fix (§ 10: kein Über-/Unterschreiten). >10 Mio gebührenfrei.', regel: { typ: 'staffel_sockel_prozent', baender: [
    { bisChf: 500000, sockelChf: 0, abChf: 0, prozent: 0.3, minChf: 500 },
    { bisChf: 1000000, sockelChf: 1500, abChf: 500000, prozent: 0.25 },
    { bisChf: 5000000, sockelChf: 2750, abChf: 1000000, prozent: 0.2 },
    { bisChf: 10000000, sockelChf: 10750, abChf: 5000000, prozent: 0.1, maxChf: 15750 },
    { bisChf: INF, sockelChf: 15750, abChf: 10000000, prozent: 0, maxChf: 15750 },
  ] } },
  UR: urOhneAmtlichenTarif(),
  SZ: { kanton: 'SZ', erlassName: 'Gebührentarif Notare/Grundbuchverwalter', erlassNr: 'SRSZ 213.512', artikel: '§ 5 Abs. 1 Nr. 1', stand: '1.7.2026', verifiziert: R, quelleUrl: 'https://www.sz.ch/public/upload/assets/7361/213_512.pdf', hinweis: 'CHF 45 je CHF 50’000 bzw. Bruchteile davon: der Wert wird auf volle CHF 50’000 aufgerundet (30’000 = 45; 1’000’001 = 945), danach 0,09 %; bei Werten über 10 Mio. wird die Gebühr auf dem Mehrbetrag um 50 % reduziert (gerechnet: Rundung zuerst, Degression auf dem gerundeten Mehrbetrag), höchstens 13’500. Fassung vom 27.5.2026 (in Kraft 1.7.2026).', regel: { typ: 'staffel_sockel_prozent', basisRundung: { schrittChf: 50000, richtung: 'auf' }, baender: [
    { bisChf: 10000000, sockelChf: 0, abChf: 0, prozent: 0.09, maxChf: 13500 },
    { bisChf: INF, sockelChf: 9000, abChf: 10000000, prozent: 0.045, maxChf: 13500 },
  ] } },
  OW: { kanton: 'OW', erlassName: 'Verordnung über die Beurkundungsgebühren', erlassNr: 'GDB 210.32', artikel: 'Art. 10 Ziff. 12', stand: '1.1.2013', verifiziert: R, quelleUrl: 'https://gdb.ow.ch/app/de/texts_of_law/210.32', hinweis: 'Freies Notariat; Erhöhung max. +50 % (Art. 4).', regel: { typ: 'staffel_sockel_prozent', baender: [
    { bisChf: 300000, sockelChf: 0, abChf: 0, prozent: 0.3, minChf: 600 },
    { bisChf: 600000, sockelChf: 900, abChf: 300000, prozent: 0.2 },
    { bisChf: INF, sockelChf: 1500, abChf: 600000, prozent: 0.1 },
  ] } },
  NW: { kanton: 'NW', erlassName: 'Beurkundungsgebührenverordnung', erlassNr: 'NG 268.12', artikel: '§ 20', stand: '1.1.2016', verifiziert: R, quelleUrl: 'https://gesetze.nw.ch/app/de/texts_of_law/268.12', hinweis: 'Amtsnotariat.', regel: { typ: 'staffel_sockel_prozent', baender: [
    { bisChf: 200000, sockelChf: 0, abChf: 0, prozent: 0.25, minChf: 300 },
    { bisChf: 500000, sockelChf: 500, abChf: 200000, prozent: 0.2 },
    { bisChf: 1000000, sockelChf: 1100, abChf: 500000, prozent: 0.15 },
    { bisChf: 5000000, sockelChf: 1850, abChf: 1000000, prozent: 0.1 },
    { bisChf: INF, sockelChf: 5850, abChf: 5000000, prozent: 0.05 },
  ] } },
  GL: { kanton: 'GL', erlassName: 'Verordnung über Beurkundung und Beglaubigung (Gebührentarif)', erlassNr: 'GS III B/3/2', artikel: 'Anhang Art. A1-1 Ziff. 1', stand: '1.1.2009', verifiziert: R, quelleUrl: 'https://gesetze.gl.ch/app/de/texts_of_law/III%20B%2F3%2F2', regel: { typ: 'staffel_sockel_prozent', baender: [
    { bisChf: 200000, sockelChf: 0, abChf: 0, prozent: 0.3, minChf: 400 },
    { bisChf: 500000, sockelChf: 600, abChf: 200000, prozent: 0.2 },
    { bisChf: 5000000, sockelChf: 1200, abChf: 500000, prozent: 0.1 },
    { bisChf: INF, sockelChf: 5700, abChf: 5000000, prozent: 0.05 },
  ] } },
  ZG: { kanton: 'ZG', erlassName: 'Verwaltungsgebührentarif', erlassNr: 'BGS 641.1', artikel: '§ 9 Abschn. J Ziff. 89', stand: '22.8.2025', verifiziert: R, quelleUrl: 'https://bgs.zg.ch/app/de/texts_of_law/641.1', hinweis: 'Aufwandbasiert (kein Promille seit 2019); +10–50 % bei Mehraufwand.', regel: { typ: 'rahmen', vonChf: 300, bisChf: 4000 } },
  FR: { kanton: 'FR', erlassName: 'Tarif des émoluments des notaires', erlassNr: 'RSF 261.16', artikel: 'Art. 4 al. 1 ch. 1bis', stand: '1.7.2016', verifiziert: R, quelleUrl: 'https://bdlf.fr.ch/app/fr/texts_of_law/261.16', hinweis: 'Pflichttarif des freien Notariats für Verkauf, Tausch und Schenkung von Grundstücken: kumulative Staffel mit Minimum CHF 150 und Höchstbetrag CHF 10’000 (Fassung vom 1.7.2016).', regel: { typ: 'staffel_sockel_prozent', baender: [
    { bisChf: 5000, sockelChf: 150, abChf: 0, prozent: 0 },
    { bisChf: 20000, sockelChf: 150, abChf: 5000, prozent: 0.7 },
    { bisChf: 50000, sockelChf: 255, abChf: 20000, prozent: 0.5 },
    { bisChf: 200000, sockelChf: 405, abChf: 50000, prozent: 0.3 },
    { bisChf: 2000000, sockelChf: 855, abChf: 200000, prozent: 0.2 },
    { bisChf: 5000000, sockelChf: 4455, abChf: 2000000, prozent: 0.1 },
    { bisChf: INF, sockelChf: 7455, abChf: 5000000, prozent: 0.05, maxChf: 10000 },
  ] } },
  SO: { kanton: 'SO', erlassName: 'Gebührentarif (GT)', erlassNr: 'BGS 615.11', artikel: '§ 25 Abs. 1 lit. a', stand: '1.3.2026', verifiziert: R, quelleUrl: 'https://bgs.so.ch/app/de/texts_of_law/615.11', hinweis: 'Gebührenrahmen CHF 100 bis 10’000 für Kauf-, Tausch- und Schenkungsvertrag einschliesslich Grundbucheintrag (kein gesetzliches Promille). Bei umfangreichen Fällen oder sehr hohem Wert kann die Gebühr nach § 3 Abs. 4 GT bis zum 1,5-fachen des Maximalansatzes (CHF 15’000) steigen.', regel: { typ: 'rahmen', vonChf: 100, bisChf: 10000 } },
  BS: { kanton: 'BS', erlassName: 'Notariatstarif', erlassNr: 'SG 292.400', artikel: '§ 11 Abs. 1 Ziff. 17', stand: '1.7.2016', verifiziert: R, quelleUrl: 'https://www.gesetzessammlung.bs.ch/app/de/texts_of_law/292.400', hinweis: 'Freies Notariat; bis ½ reduzierbar bei eigenem Vorvertrag. 0,25% bis 2 Mio. (min. 500), Mehrbetrag über 2 Mio. 0,2%, über 5 Mio. 0,1%, über 10 Mio. 0,075%, höchstens 50’000. QS-GP 2.7.2026: Degressionsbänder >5/>10 Mio. am amtlichen Tarif-PDF (Version 3875) verifiziert — vorher fehlten sie.', regel: { typ: 'staffel_sockel_prozent', baender: [
    { bisChf: 2000000, sockelChf: 0, abChf: 0, prozent: 0.25, minChf: 500, maxChf: 50000 },
    { bisChf: 5000000, sockelChf: 5000, abChf: 2000000, prozent: 0.2, minChf: 500, maxChf: 50000 },
    { bisChf: 10000000, sockelChf: 11000, abChf: 5000000, prozent: 0.1, minChf: 500, maxChf: 50000 },
    { bisChf: INF, sockelChf: 16000, abChf: 10000000, prozent: 0.075, minChf: 500, maxChf: 50000 },
  ] } },
  BL: { kanton: 'BL', erlassName: 'Verordnung über die Notariatsgebühren (NotGebV)', erlassNr: 'SGS 217.13', artikel: '§ 9 Abs. 1 lit. d', stand: '1.11.2012', verifiziert: R, quelleUrl: 'https://bl.clex.ch/app/de/texts_of_law/217.13', hinweis: 'Freies Notariat; aufwandbasierte Rahmengebühr (kein Promille), kaufpreis-unabhängig (+MwSt).', regel: { typ: 'rahmen', vonChf: 800, bisChf: 2500 } },
  SH: { kanton: 'SH', erlassName: 'Grundbuchgebührenverordnung', erlassNr: 'SHR 211.433', artikel: '§ 13 Abs. 1 Ziff. 1', stand: '1.1.2011', verifiziert: R, quelleUrl: 'https://rechtsbuch.sh.ch/app/de/texts_of_law/211.433', hinweis: 'Amtsnotariat (Beurkundung durch Grundbuchamt).', regel: { typ: 'promille', promille: 1, minChf: 50 } },
  AR: { kanton: 'AR', erlassName: 'Gebührentarif für die Gemeinden', erlassNr: 'bGS 153.2', artikel: 'Anhang Ziff. 8.1 lit. a', stand: '1.1.2018', verifiziert: R, quelleUrl: 'https://ar.clex.ch/api/de/versions/1203/pdf_file', hinweis: 'Amtsnotariat; Beurkundung INKL. Grundbucheintrag kombiniert (½‰ bei Erbgang).', regel: { typ: 'promille', promille: 1, minChf: 200, maxChf: 4000 } },
  AI: { kanton: 'AI', erlassName: 'Gebührentarif (GebT)', erlassNr: 'GS 172.513', artikel: 'Art. 14 Abs. 2 Ziff. 1', stand: '1.1.2026', verifiziert: R, quelleUrl: 'https://ai.clex.ch/app/de/texts_of_law/172.513', hinweis: 'Amtsnotariat; Bemessung Handänderungswert.', regel: { typ: 'promille', promille: 1, minChf: 60 } },
  SG: { kanton: 'SG', erlassName: 'Verordnung über die Gebühren für Amtshandlungen der Grundbuchämter (GB-GebV)', erlassNr: 'sGS 914.5', artikel: 'Art. 8 Nr. 20.01 i.V.m. Art. 5 Abs. 1 (Verdoppelung des Eintragungsansatzes bei Beurkundung durch den Grundbuchverwalter)', stand: '1.6.2020', verifiziert: R, quelleUrl: 'https://www.gesetzessammlung.sg.ch/app/de/texts_of_law/914.5', hinweis: 'Amtsnotariat: Beurkundung durch die/den Grundbuchverwalter/in. Nach Art. 5 Abs. 1 GB-GebV wird der Eintragungsansatz (Nr. 20.01: 2‰ bis 2 Mio., 0,5‰ darüber, Rahmen 200–10’000) verdoppelt; hier trägt der Beurkundungs-Posten den einfachen Eintragungsansatz, der zusammen mit dem Grundbuch-Posten die Verdoppelung ergibt. QS-GP 2.7.2026: früher fälschlich nach aufgehobenem Tarif (Nr. 60.01.01/0.2) berechnet — Art. 8 Nr. 20.01 + Art. 5 am amtlichen GB-GebV-PDF (Version 2935, Stand 1.6.2020) verifiziert.', regel: { typ: 'staffel_sockel_prozent', baender: [
    { bisChf: 2000000, sockelChf: 0, abChf: 0, prozent: 0.2, minChf: 200, maxChf: 10000 },
    { bisChf: INF, sockelChf: 4000, abChf: 2000000, prozent: 0.05, minChf: 200, maxChf: 10000 },
  ] } },
  GR: { kanton: 'GR', erlassName: 'Verordnung über die Notariatsgebühren (NotGebV)', erlassNr: 'BR 210.370', artikel: 'Art. 16 Abs. 1 lit. a', stand: '1.1.2024', verifiziert: R, quelleUrl: 'https://www.gr-lex.gr.ch/app/de/texts_of_law/210.370', hinweis: 'Gemischt; zzgl. MwSt./Auslagen.', regel: { typ: 'promille', promille: 1, minChf: 100, maxChf: 15000 } },
  AG: { kanton: 'AG', erlassName: 'Dekret über den Notariatstarif', erlassNr: 'SAR 295.250', artikel: '§ 2 Abs. 1', stand: '1.1.2025', verifiziert: R, quelleUrl: 'https://gesetzessammlungen.ag.ch/app/de/texts_of_law/295.250', hinweis: 'Freiberufliches Notariat (+MwSt § 9).', regel: { typ: 'staffel_sockel_prozent', baender: [
    { bisChf: 600000, sockelChf: 0, abChf: 0, prozent: 0.4, minChf: 300 },
    { bisChf: 3000000, sockelChf: 2400, abChf: 600000, prozent: 0.2 },
    { bisChf: INF, sockelChf: 7200, abChf: 3000000, prozent: 0.1, maxChf: 20000 },
  ] } },
  TG: { kanton: 'TG', erlassName: 'Gesetz über Gebühren der Grundbuchämter und Notariate (GGG)', erlassNr: 'RB 632.1', artikel: '§ 14 Abs. 1', stand: '1.1.2016', verifiziert: R, quelleUrl: 'https://www.rechtsbuch.tg.ch/app/de/texts_of_law/632.1', hinweis: 'Amtsnotariat/Mischform (+MwSt).', regel: { typ: 'promille', promille: 1, minChf: 100, maxChf: 5000 } },
  TI: { kanton: 'TI', erlassName: 'Legge sulla tariffa notarile', erlassNr: 'RL 952.300', artikel: 'Art. 5 cpv. 1', stand: '1.7.2015', verifiziert: R, quelleUrl: 'https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/pdfatto/atto/148', hinweis: 'Höchsttarif (Notar darf unterschreiten, Art. 1 cpv. 5).', regel: { typ: 'staffel_sockel_prozent', baender: [
    { bisChf: 250000, sockelChf: 0, abChf: 0, prozent: 0.5, minChf: 500 },
    { bisChf: 500000, sockelChf: 1250, abChf: 250000, prozent: 0.4 },
    { bisChf: 750000, sockelChf: 2250, abChf: 500000, prozent: 0.35 },
    { bisChf: 1000000, sockelChf: 3125, abChf: 750000, prozent: 0.3 },
    { bisChf: 2000000, sockelChf: 3875, abChf: 1000000, prozent: 0.25 },
    { bisChf: 5000000, sockelChf: 6375, abChf: 2000000, prozent: 0.2 },
    { bisChf: 10000000, sockelChf: 12375, abChf: 5000000, prozent: 0.1 },
    { bisChf: 50000000, sockelChf: 17375, abChf: 10000000, prozent: 0.05 },
    { bisChf: INF, sockelChf: 37375, abChf: 50000000, prozent: 0 },
  ] } },
  VD: { kanton: 'VD', erlassName: 'Tarif des honoraires dus aux notaires pour des opérations ministérielles (TNo)', erlassNr: 'BLV 178.11.2', artikel: 'Art. 14 al. 1', stand: '1.3.2016', verifiziert: R, quelleUrl: 'https://www.lexfind.ch/tolv/210344/fr', hinweis: 'Freies Notariat, Basistarif für Handänderungen mit sofortiger Ausführung (Art. 14 al. 1) mit Minimum CHF 300; Fassung vom 1.3.2016, laut LexFind am 25.12.2026 geltend.', regel: { typ: 'staffel_sockel_prozent', baender: [
    { bisChf: 100000, sockelChf: 0, abChf: 0, prozent: 0.7, minChf: 300 },
    { bisChf: 300000, sockelChf: 700, abChf: 100000, prozent: 0.4 },
    { bisChf: 500000, sockelChf: 1500, abChf: 300000, prozent: 0.25 },
    { bisChf: 750000, sockelChf: 2000, abChf: 500000, prozent: 0.2 },
    { bisChf: 1000000, sockelChf: 2500, abChf: 750000, prozent: 0.15 },
    { bisChf: 2500000, sockelChf: 2875, abChf: 1000000, prozent: 0.15 },
    { bisChf: 10000000, sockelChf: 5125, abChf: 2500000, prozent: 0.1 },
    { bisChf: 20000000, sockelChf: 12625, abChf: 10000000, prozent: 0.05 },
    { bisChf: INF, sockelChf: 17625, abChf: 20000000, prozent: 0.025 },
  ] } },
  VS: { kanton: 'VS', erlassName: 'Règlement fixant le tarif des émoluments et des débours des notaires', erlassNr: 'RS 178.104', artikel: 'Art. 13 al. 1', stand: '1.1.2011', verifiziert: R, quelleUrl: 'https://lex.vs.ch/app/fr/texts_of_law/178.104', hinweis: 'Freies Notariat, kumulative Staffel für den Grundstückkauf (Art. 11 al. 1 let. d ch. 1) mit Minimum CHF 200 und höchstens CHF 100’000 (Art. 50 LN, RS 178.1), zuzüglich Mehrwertsteuer.', regel: { typ: 'staffel_sockel_prozent', baender: [
    { bisChf: 5000, sockelChf: 200, abChf: 0, prozent: 0, minChf: 200 },
    { bisChf: 200000, sockelChf: 200, abChf: 5000, prozent: 0.5 },
    { bisChf: 500000, sockelChf: 1175, abChf: 200000, prozent: 0.4 },
    { bisChf: 1000000, sockelChf: 2375, abChf: 500000, prozent: 0.3 },
    { bisChf: 10000000, sockelChf: 3875, abChf: 1000000, prozent: 0.2 },
    { bisChf: INF, sockelChf: 21875, abChf: 10000000, prozent: 0.1, maxChf: 100000 }, // LN Art. 50 al. 1 (RS 178.1, Fassung 1.1.2024)
  ] } },
  NE: { kanton: 'NE', erlassName: 'Arrêté fixant le tarif des émoluments des notaires', erlassNr: 'RSN 166.31', artikel: 'Art. 14 ch. 54', stand: '13.5.2015', verifiziert: R, quelleUrl: 'https://rsn.ne.ch/DATA/program/books/RSN2015/20154/htm/16631.htm', hinweis: 'Freies Notariat, feste Pauschale je Preistranche für die Vente immobilière (Art. 14 ch. 54, Stand 13.5.2015), exkl. Mehrwertsteuer; die obere Grenze jeder Tranche gehört noch dazu, ab CHF 8’000’001 gilt CHF 10’000.', regel: { typ: 'staffel_inklusiv', baender: [
    { bisChf: 100000, chf: 800 }, { bisChf: 200000, chf: 1100 }, { bisChf: 300000, chf: 1400 }, { bisChf: 400000, chf: 1650 }, { bisChf: 500000, chf: 1900 },
    { bisChf: 600000, chf: 2150 }, { bisChf: 700000, chf: 2350 }, { bisChf: 800000, chf: 2550 }, { bisChf: 900000, chf: 2750 }, { bisChf: 1000000, chf: 2950 },
    { bisChf: 1100000, chf: 3100 }, { bisChf: 1200000, chf: 3250 }, { bisChf: 1300000, chf: 3400 }, { bisChf: 1400000, chf: 3550 }, { bisChf: 1500000, chf: 3700 },
    { bisChf: 1600000, chf: 3850 }, { bisChf: 1700000, chf: 4000 }, { bisChf: 1800000, chf: 4150 }, { bisChf: 1900000, chf: 4300 }, { bisChf: 2000000, chf: 4450 },
    { bisChf: 2100000, chf: 4600 }, { bisChf: 2200000, chf: 4750 }, { bisChf: 2300000, chf: 4900 }, { bisChf: 2400000, chf: 5000 }, { bisChf: 2500000, chf: 5100 },
    { bisChf: 2600000, chf: 5200 }, { bisChf: 2700000, chf: 5300 }, { bisChf: 2800000, chf: 5400 }, { bisChf: 2900000, chf: 5500 }, { bisChf: 3000000, chf: 5600 },
    { bisChf: 3500000, chf: 6000 }, { bisChf: 4000000, chf: 6400 }, { bisChf: 4500000, chf: 6800 }, { bisChf: 5000000, chf: 7200 }, { bisChf: 5500000, chf: 7600 },
    { bisChf: 6000000, chf: 8000 }, { bisChf: 6500000, chf: 8400 }, { bisChf: 7000000, chf: 8800 }, { bisChf: 7500000, chf: 9200 }, { bisChf: 8000000, chf: 9600 },
    { bisChf: INF, chf: 10000 },
  ] } },
  GE: { kanton: 'GE', erlassName: 'Règlement sur les émoluments des notaires (REmNot)', erlassNr: 'RSG E 6 05.03', artikel: 'Art. 10 al. 1 i.V.m. Art. 2 al. 2', stand: '30.4.2015', verifiziert: R, quelleUrl: 'https://silgeneve.ch/legis/program/books/rsg/htm/rsg_e6_05p03.htm', hinweis: 'Freies Notariat, tranchenweise Staffel von 7‰ bis 0,5‰ mit Minimum CHF 200 und ohne Höchstbetrag (Art. 10 al. 1, Stand 30.4.2015); bei Verkäufen an die öffentliche Hand gilt nach Art. 11 die Hälfte, was hier nicht abgebildet ist.', regel: { typ: 'staffel_sockel_prozent', baender: [
    { bisChf: 200000, sockelChf: 0, abChf: 0, prozent: 0.7, minChf: 200 },
    { bisChf: 400000, sockelChf: 1400, abChf: 200000, prozent: 0.6 },
    { bisChf: 800000, sockelChf: 2600, abChf: 400000, prozent: 0.45 },
    { bisChf: 1000000, sockelChf: 4400, abChf: 800000, prozent: 0.4 },
    { bisChf: 1500000, sockelChf: 5200, abChf: 1000000, prozent: 0.35 },
    { bisChf: 2000000, sockelChf: 6950, abChf: 1500000, prozent: 0.3 },
    { bisChf: 3500000, sockelChf: 8450, abChf: 2000000, prozent: 0.25 },
    { bisChf: 5000000, sockelChf: 12200, abChf: 3500000, prozent: 0.2 },
    { bisChf: 7500000, sockelChf: 15200, abChf: 5000000, prozent: 0.15 },
    { bisChf: 10000000, sockelChf: 18950, abChf: 7500000, prozent: 0.1 },
    { bisChf: 20000000, sockelChf: 21450, abChf: 10000000, prozent: 0.075 },
    { bisChf: INF, sockelChf: 28950, abChf: 20000000, prozent: 0.05 },
  ] } },
  JU: { kanton: 'JU', erlassName: 'Décret concernant les émoluments des notaires', erlassNr: 'RSJU 189.61', artikel: 'Art. 9 al. 1', stand: '1.1.2007', verifiziert: R, quelleUrl: 'https://rsju.jura.ch/fr/viewdocument.html?idn=20029&id=37829&download=1', hinweis: 'Freies Notariat, degressive Staffel von 7‰ bis 0,5‰ mit Minimum CHF 200 und Höchstbetrag CHF 15’000 in Franken (Art. 9 al. 1).', regel: { typ: 'staffel_sockel_prozent', baender: [
    { bisChf: 100000, sockelChf: 0, abChf: 0, prozent: 0.7, minChf: 200, maxChf: 15000 },
    { bisChf: 300000, sockelChf: 700, abChf: 100000, prozent: 0.5, maxChf: 15000 },
    { bisChf: 500000, sockelChf: 1700, abChf: 300000, prozent: 0.35, maxChf: 15000 },
    { bisChf: 750000, sockelChf: 2400, abChf: 500000, prozent: 0.25, maxChf: 15000 },
    { bisChf: 1000000, sockelChf: 3025, abChf: 750000, prozent: 0.2, maxChf: 15000 },
    { bisChf: 2500000, sockelChf: 3525, abChf: 1000000, prozent: 0.15, maxChf: 15000 },
    { bisChf: 10000000, sockelChf: 5775, abChf: 2500000, prozent: 0.1, maxChf: 15000 },
    { bisChf: INF, sockelChf: 13275, abChf: 10000000, prozent: 0.05, maxChf: 15000 },
  ] } },
};

// ─── 2. Grundbuchgebühr Eigentumsübertragung (über Kaufpreis) ───────────────
export const GRUNDBUCH: Record<KantonCode, KantonalerTarif> = {
  ZH: { kanton: 'ZH', erlassName: 'Notariatsgebührenverordnung (NotGebV)', erlassNr: 'LS 243', artikel: 'Anhang Ziff. 2.2.1', stand: '1.1.2024', verifiziert: R, quelleUrl: 'https://www.zh.ch/de/politik-staat/gesetze-beschluesse/gesetzessammlung/zhlex-ls/erlass-243-2009_03_09-2009_07_01-123.html', regel: { typ: 'promille', promille: 1, minChf: 100 } },
  BE: { kanton: 'BE', erlassName: 'Gebührenverordnung (GebV)', erlassNr: 'BSG 154.21', artikel: 'Anhang 4B Ziff. 3.1.1', stand: '1.9.2026', verifiziert: R, quelleUrl: 'https://www.belex.sites.be.ch/app/de/texts_of_law/154.21', hinweis: 'Fix 200 Taxpunkte (1 TP = CHF 1; −20 % elektronisch), KEIN Promille.', regel: { typ: 'fix', chf: 200 } },
  LU: { kanton: 'LU', erlassName: 'Grundbuchgebührentarif (GBGT)', erlassNr: 'SRL Nr. 228', artikel: '§ 2 Abs. 1 Ziff. 1', stand: '1.1.2026', verifiziert: R, quelleUrl: 'https://srl.lu.ch/app/de/texts_of_law/228', hinweis: 'Halber Ansatz bei Ehegatten/Verwandten (§ 2 I Ziff. 2).', regel: { typ: 'promille', promille: 2, minChf: 100 } },
  UR: { kanton: 'UR', erlassName: 'Grundbuchgebührentarif (Justizdirektion)', erlassNr: 'RB 3.2521 / 9.3408', artikel: 'Art. 2 Abs. 1+3', stand: '1.1.2025', verifiziert: R, quelleUrl: 'https://www.ur.ch/online-schalter/2127/download', regel: { typ: 'promille', promille: 2, minChf: 50, maxChf: 10000 } },
  SZ: { kanton: 'SZ', erlassName: 'Gebührentarif Notare/Grundbuchverwalter', erlassNr: 'SRSZ 213.512', artikel: '§ 5 Abs. 1 Nr. 5/6/15', stand: '1.7.2026', verifiziert: R, quelleUrl: 'https://www.sz.ch/public/upload/assets/7361/213_512.pdf', hinweis: 'Eintragung pauschal CHF 8 + Blatt-Anlage 35 + Publikation 20; Wertbasis liegt im Notariatsposten.', regel: { typ: 'fix', chf: 63 } },
  OW: { kanton: 'OW', erlassName: 'Grundbuchgebührentarif', erlassNr: 'GDB 213.61', artikel: 'Art. 6 Abs. 1', stand: '1.1.2022', verifiziert: R, quelleUrl: 'https://gdb.ow.ch/app/de/texts_of_law/213.61', regel: { typ: 'staffel_sockel_prozent', baender: [
    { bisChf: 1000000, sockelChf: 0, abChf: 0, prozent: 0.15, minChf: 100 },
    { bisChf: INF, sockelChf: 1500, abChf: 1000000, prozent: 0.1, maxChf: 15000 },
  ] } },
  NW: { kanton: 'NW', erlassName: 'Gebührenverordnung', erlassNr: 'NG 265.51', artikel: 'Tarif-Nr. 2.6.1.1', stand: '1.1.2025', verifiziert: R, quelleUrl: 'https://gesetze.nw.ch/app/de/texts_of_law/265.51', regel: { typ: 'staffel_sockel_prozent', baender: [
    { bisChf: 3000000, sockelChf: 0, abChf: 0, prozent: 0.1, minChf: 200, maxChf: 8000 },
    { bisChf: INF, sockelChf: 3000, abChf: 3000000, prozent: 0.05, maxChf: 8000 },
  ] } },
  GL: { kanton: 'GL', erlassName: 'Gebührentarif zum ZGB (GebT ZGB)', erlassNr: 'GS III B/7/1', artikel: 'Art. 13 Abs. 1 Bst. a', stand: '1.1.2026', verifiziert: R, quelleUrl: 'https://gesetze.gl.ch/app/de/texts_of_law/III%20B%2F7%2F1', hinweis: 'Faktischer Ersatz für fehlende Handänderungssteuer.', regel: { typ: 'promille', promille: 3.5, minChf: 100 } },
  ZG: { kanton: 'ZG', erlassName: 'Grundbuchgebührentarif', erlassNr: 'BGS 215.35', artikel: '§ 13 / § 14 Abs. 1 Bst. a', stand: '1.1.2019', verifiziert: R, quelleUrl: 'https://bgs.zg.ch/app/de/texts_of_law/215.35', hinweis: 'Zeitaufwand × CHF 180/h × Faktor 4, bis ~CHF 6’000 (kein kaufpreisproportionaler Betrag).', regel: { typ: 'rahmen', vonChf: 200, bisChf: 6000 } },
  FR: { kanton: 'FR', erlassName: 'Tarif des émoluments fixes du registre foncier', erlassNr: 'RSF 214.5.16', artikel: 'Art. 2 ch. 6', stand: '1.12.2018', verifiziert: R, quelleUrl: 'https://bdlf.fr.ch/app/fr/texts_of_law/214.5.16', hinweis: 'Fix CHF 120 (1–10 Grundstücke); proportionale Last liegt in der Handänderungssteuer.', regel: { typ: 'fix', chf: 120 } },
  SO: { kanton: 'SO', erlassName: 'Gebührentarif (GT)', erlassNr: 'BGS 615.11', artikel: '§ 25 Abs. 1 lit. a', stand: '1.3.2026', verifiziert: R, quelleUrl: 'https://bgs.so.ch/app/de/texts_of_law/615.11', hinweis: 'Beurkundung und Eintrag sind eine Gebühr nach § 25 Abs. 1 lit. a GT und im Notariatsposten enthalten.', regel: { typ: 'fix', chf: 0 } },
  BS: { kanton: 'BS', erlassName: 'Verordnung zum EG ZGB', erlassNr: 'SG 211.110', artikel: '§ 51 Abs. 1 lit. a/b, Abs. 2 lit. a', stand: '1.5.2025', verifiziert: R, quelleUrl: 'https://www.gesetzessammlung.bs.ch/app/de/texts_of_law/211.110', hinweis: 'Handänderung 1 ‰ des Wertes bzw. Preises (§ 51 Abs. 2 lit. a), mindestens CHF 200, höchstens CHF 50’000 je Eintragung (Abs. 1 lit. a); der Wert bzw. Preis wird für die Gebührenberechnung auf volle Tausend aufgerundet (Abs. 1 lit. b).', regel: { typ: 'promille', promille: 1, minChf: 200, maxChf: 50000, basisRundung: { schrittChf: 1000, richtung: 'auf' } } }, // V EG ZGB § 51 Abs. 1 lit. b: «auf volle Tausend aufgerundet»
  BL: { kanton: 'BL', erlassName: 'Verordnung über die Gebühren zum Zivilrecht (GebV)', erlassNr: 'SGS 211.71', artikel: '§ 16 Ziff. 1 lit. d', stand: '1.1.2013', verifiziert: R, quelleUrl: 'https://bl.clex.ch/app/de/texts_of_law/211.71', hinweis: 'Fix CHF 300 (+80 Handänderungsanzeige), kaufpreis-unabhängig.', regel: { typ: 'fix', chf: 300 } },
  SH: { kanton: 'SH', erlassName: 'Grundbuchgebührenverordnung', erlassNr: 'SHR 211.433', artikel: '§ 14 Abs. 1 Ziff. 1', stand: '1.1.2011', verifiziert: R, quelleUrl: 'https://rechtsbuch.sh.ch/app/de/texts_of_law/211.433', hinweis: 'Ermässigt 3‰ Verwandte / 1‰ Ehe/Erbgang.', regel: { typ: 'promille', promille: 6, minChf: 50 } },
  AR: { kanton: 'AR', erlassName: 'Gebührentarif für die Gemeinden', erlassNr: 'bGS 153.2', artikel: 'Anhang Ziff. 8.1 lit. a', stand: '1.1.2018', verifiziert: R, quelleUrl: 'https://ar.clex.ch/api/de/versions/1203/pdf_file', hinweis: 'AR trennt Beurkundung und Eintrag nicht — der Grundbuchposten ist im Notariatsposten (kombiniert 1‰) bereits enthalten.', regel: { typ: 'fix', chf: 0 } },
  AI: { kanton: 'AI', erlassName: 'Gebührentarif (GebT)', erlassNr: 'GS 172.513', artikel: 'Art. 11 Abs. 1 Ziff. 1.1', stand: '1.1.2026', verifiziert: R, quelleUrl: 'https://ai.clex.ch/app/de/texts_of_law/172.513', regel: { typ: 'promille', promille: 1, minChf: 100 } },
  SG: { kanton: 'SG', erlassName: 'Verordnung über die Gebühren für Amtshandlungen der Grundbuchämter (GB-GebV)', erlassNr: 'sGS 914.5', artikel: 'Art. 8 Nr. 20.01', stand: '1.6.2020', verifiziert: R, quelleUrl: 'https://www.gesetzessammlung.sg.ch/app/de/texts_of_law/914.5', hinweis: 'Eintragung Eigentum (Nr. 20.01): 2‰ des Erwerbspreises bis 2 Mio., zuzüglich 0,5‰ darüber, Rahmen 200–10’000. QS-GP 2.7.2026: früher fälschlich nach aufgehobenem Tarif (Nr. 10.01, Knick bei 3 Mio., max 12’500) — Art. 8 Nr. 20.01 am amtlichen GB-GebV-PDF (Version 2935, Stand 1.6.2020) verifiziert.', regel: { typ: 'staffel_sockel_prozent', baender: [
    { bisChf: 2000000, sockelChf: 0, abChf: 0, prozent: 0.2, minChf: 200, maxChf: 10000 },
    { bisChf: INF, sockelChf: 4000, abChf: 2000000, prozent: 0.05, minChf: 200, maxChf: 10000 },
  ] } },
  GR: { kanton: 'GR', erlassName: 'Verordnung über die Gebühren der Grundbuchämter', erlassNr: 'BR 217.200', artikel: 'Art. 13 Abs. 1 lit. a', stand: '1.1.2025', verifiziert: R, quelleUrl: 'https://www.gr-lex.gr.ch/app/de/texts_of_law/217.200', regel: { typ: 'promille', promille: 1, minChf: 50, maxChf: 15000 } },
  AG: { kanton: 'AG', erlassName: 'Gesetz über die Grundbuchabgaben (GBAG)', erlassNr: 'SAR 725.100', artikel: '§ 4 Abs. 1, § 8 Abs. 1', stand: '1.1.2020', verifiziert: R, quelleUrl: 'https://gesetzessammlungen.ag.ch/app/de/texts_of_law/725.100', hinweis: 'Grundbuchabgabe (Gemengsteuer); ersetzt eine separate Handänderungssteuer. Solidarisch (§ 5). Die Summe, von der die Abgabe berechnet wird, ist auf jeweils Fr. 1’000 auf- oder abzurunden (§ 4 Abs. 1); bei genau Fr. x’500 ist die Rundungsrichtung nicht ausdrücklich geregelt, gerechnet wird aufwärts.', regel: { typ: 'promille', promille: 4, minChf: 100, basisRundung: { schrittChf: 1000, richtung: 'naechste' } } }, // GBAG § 4 Abs. 1: «auf jeweils Fr. 1'000 auf- oder abzurunden» (Gleichstand x'500: Annahme aufwärts)
  TG: { kanton: 'TG', erlassName: 'Gesetz über Gebühren der Grundbuchämter und Notariate (GGG)', erlassNr: 'RB 632.1', artikel: '§ 14 Abs. 2 Ziff. 1', stand: '1.1.2016', verifiziert: R, quelleUrl: 'https://www.rechtsbuch.tg.ch/app/de/texts_of_law/632.1', hinweis: 'Sonderfälle 1‰ (Erbgang/Ehegatten, max. 2’000).', regel: { typ: 'promille', promille: 4, minChf: 100, maxChf: 20000 } },
  TI: { kanton: 'TI', erlassName: 'Legge sulle tariffe per le operazioni nel Registro fondiario (LTORF)', erlassNr: 'RL 216.200', artikel: 'Art. 11 cpv. 1', stand: '1.1.2027', verifiziert: R, quelleUrl: 'https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/legge/num/181', hinweis: 'Seit 1.1.2027 12 ‰ bis CHF 2 Mio. und 15 ‰ darüber (Änderung vom 9.6.2026, BU 2026, 281), bis 31.12.2026 11 ‰ und 13 ‰. Gerechnet ist der höhere Satz auf dem ganzen Wert: Art. 11 ordnet dem Geschäft nach seinem Wert einen Satz zu und nennt keine Aufteilung in Stufen, ebenso die Botschaft (Messaggio 8673, Ziff. 2.2). Ausdrücklich «ganzer Wert» steht in keinem der beiden Texte; ein amtliches Rechenbeispiel wurde nicht gefunden. Ob für den Übergang die Anmeldung beim Grundbuch oder die Beurkundung massgebend ist, regelt das Gesetz nicht. Die Gebühr erfüllt zugleich die Handänderungs-Funktion. In den Fällen von Art. 12 sinkt sie auf ein Achtel: beim Übergang auf einen einzigen Erben und bei der Erbteilung (je Schätzungswert über CHF 20’000), beim Übergang auf den Vermächtnisnehmer, bei der Auflösung von Miteigentum, wenn jede beteiligte Person Grundstücke im Wert ihrer Quote erhält, und zugunsten juristischer Personen mit öffentlichem, gemeinnützigem oder kultischem Zweck (unter den dort genannten Voraussetzungen); unter Ehegatten nur für güter- und scheidungsrechtliche Ansprüche sowie für Entschädigungsansprüche wegen ausserordentlicher Beiträge eines Ehegatten an den Unterhalt der Familie.', regel: { typ: 'staffel_voll_prozent', baender: [
    { bisChf: 2000000, fixChf: 0, prozent: 1.2 },
    { bisChf: INF, fixChf: 0, prozent: 1.5 },
  ] } },
  VD: { kanton: 'VD', erlassName: 'Loi sur le registre foncier (LRF)', erlassNr: 'BLV 211.61', artikel: 'Art. 26', stand: '1.1.2018', verifiziert: R, quelleUrl: 'https://www.lexfind.ch/tolv/200292/fr', regel: { typ: 'promille', promille: 1.5, minChf: 100, maxChf: 20000 } },
  VS: { kanton: 'VS', erlassName: 'Ordonnance cantonale sur le registre foncier (OcRF)', erlassNr: 'RS 211.611', artikel: 'Art. 32 al. 2 let. a, al. 3 OcRF', stand: '1.10.2025', verifiziert: R, quelleUrl: 'https://lex.vs.ch/app/fr/texts_of_law/211.611', hinweis: 'Eintragungsgebühr Grundeigentum: 2‰, mindestens 100 / höchstens 5’000 CHF (Deckel greift ab 2,5 Mio.); Bemessungsbasis auf den nächsten Tausender aufgerundet (al. 3). QS-GP 2.7.2026: min/max am amtlichen OcRF-PDF (lex.vs.ch/api/fr/versions/3515) verifiziert — vorher fälschlich 50/3000.', regel: { typ: 'promille', promille: 2, minChf: 100, maxChf: 5000, basisRundung: { schrittChf: 1000, richtung: 'auf' } } }, // OcRF Art. 32 al. 3: «arrondie au millier de francs supérieurs»
  NE: { kanton: 'NE', erlassName: 'Loi sur l’émolument du registre foncier (LERF)', erlassNr: 'RSN 215.411.6', artikel: 'Art. 9 al. 2, Art. 3', stand: '1.1.2026', verifiziert: R, quelleUrl: 'https://rsn.ne.ch/DATA/program/books/rsne/pdf/2154116.pdf', hinweis: '1,5 ‰ bis CHF 800’000 und 0,8 ‰ auf dem Mehrbetrag, mindestens CHF 50 und höchstens CHF 40’000 (erreicht bei CHF 49,3 Mio.). Der Wert wird auf die nächsten CHF 1’000 aufgerundet, die Gebühr auf den nächsten ganzen Franken (Art. 3 al. 1 und 2). Je Grundstück kommen CHF 10 hinzu (Arrêté RSN 215.411.60 Art. 12 al. 1 let. b); sie sind nicht eingerechnet.', regel: { typ: 'staffel_sockel_prozent', basisRundung: { schrittChf: 1000, richtung: 'auf' }, ergebnisRundung: { schrittChf: 1, richtung: 'auf' }, baender: [
    { bisChf: 800000, sockelChf: 0, abChf: 0, prozent: 0.15, minChf: 50, maxChf: 40000 },
    { bisChf: INF, sockelChf: 1200, abChf: 800000, prozent: 0.08, minChf: 50, maxChf: 40000 }, // Höchstbetrag seit 1.1.2022 (FO 2021 Nr. 46)
  ] } },
  GE: { kanton: 'GE', erlassName: 'Règlement émoluments registre foncier (REmORFDIT)', erlassNr: 'RSG E 1 50.06', artikel: 'Art. 3 let. a, Art. 1 al. 5', stand: '24.4.2024', verifiziert: R, quelleUrl: 'https://silgeneve.ch/legis/data/rsg_e1_50p06.htm', hinweis: '0,21 % des Preises, höchstens CHF 40’000 je Vorgang. Der Betrag wird vor der Berechnung auf volle CHF 1’000 aufgerundet (Art. 1 al. 5).', regel: { typ: 'promille', promille: 2.1, maxChf: 40000, basisRundung: { schrittChf: 1000, richtung: 'auf' } } },
  JU: { kanton: 'JU', erlassName: 'Décret fixant les émoluments du registre foncier', erlassNr: 'RSJU 176.331', artikel: 'Art. 6', stand: '1.1.2017 (Punktwert 1.1.2025)', verifiziert: R, quelleUrl: 'https://rsju.jura.ch/fr/viewdocument.html?idn=20021&id=37773&download=1', hinweis: `1,5 ‰, mindestens CHF 42 und höchstens CHF 10’500. ${JU_LESART}`, regel: { typ: 'promille', promille: 1.5, minChf: 42, maxChf: 10500 } },
};

// ─── 3. Grundpfand / Schuldbrief: Tabelle entfernt (RL-28, §5) ─────────────────
// Der Posten «Grundpfand» steht einzig in grundpfand.ts (Zirkularimport: beurkundung.ts
// und grundbuch.ts lesen aus dieser Datei).

// ─── 4. Handänderungssteuer (über Kaufpreis) — kantonale/kommunale STEUER ────
// Kantone ohne Steuer: fest CHF 0 (Marker: Erlass-Nr. und Artikel «—»).
const keineSteuer = (kanton: KantonCode, erlassName: string, hinweis: string, quelleUrl = ''): KantonalerTarif =>
  ({ kanton, erlassName, erlassNr: '—', artikel: '—', stand: '2026', verifiziert: R, quelleUrl, hinweis, regel: { typ: 'fix', chf: 0 } });

export const HANDAENDERUNGSSTEUER: Record<KantonCode, KantonalerTarif> = {
  ZH: keineSteuer('ZH', 'Keine Handänderungssteuer', 'ZH erhebt keine Handänderungssteuer (abgeschafft per 1.1.2005).'),
  BE: { kanton: 'BE', erlassName: 'Gesetz über die Handänderungssteuer (HStG)', erlassNr: 'BSG 215.326.2', artikel: 'Art. 11 Abs. 1 und 3', stand: '1.4.2023', verifiziert: R, quelleUrl: 'https://www.belex.sites.be.ch/app/de/texts_of_law/215.326.2', hinweis: '1,8 % der Gegenleistung; eine Steuer unter CHF 100 wird nicht erhoben (Art. 11 Abs. 3). Hauptwohnsitz-Befreiung erste CHF 800’000 (Art. 11a/11b).', regel: { typ: 'staffel_voll_prozent', baender: [
    { bisChf: 5555.55, fixChf: 0, prozent: 0 }, // 5’555.55 × 1,8 % = 99.9999
    { bisChf: INF, fixChf: 0, prozent: 1.8 },
  ] } },
  LU: { kanton: 'LU', erlassName: 'Handänderungssteuergesetz (HStG)', erlassNr: 'SRL Nr. 645', artikel: '§ 6, § 3 Ziff. 6', stand: '1.1.2025', verifiziert: R, quelleUrl: 'https://srl.lu.ch/app/de/texts_of_law/645', hinweis: '1,5 % des ganzen Handänderungswerts; unter CHF 20’000 ist das Geschäft steuerfrei (§ 3 Ziff. 6). Befreit sind auch Geschäfte zwischen Ehegatten, eingetragenen Partnern, Lebenspartnern nach mindestens zwei Jahren eheähnlicher Beziehung und Verwandten in auf- und absteigender Linie einschliesslich deren Partner (§ 3 Ziff. 2) sowie der Erbgang (§ 3 Ziff. 3).', regel: { typ: 'staffel_voll_prozent', baender: [
    { bisChf: 19999.99, fixChf: 0, prozent: 0 }, // «weniger als Fr. 20 000»
    { bisChf: INF, fixChf: 0, prozent: 1.5 },
  ] } },
  UR: keineSteuer('UR', 'Keine Handänderungssteuer', 'UR erhebt keine Handänderungssteuer (stattdessen die Grundbuchgebühr 2‰).'),
  // SRSZ 172.500 ist per 1.1.2009 aufgehoben (LexFind 25.12.2026); ESTV, Geltende Steuern (Stand 1.1.2026), Ziff. 3.1.12: SZ kennt keine.
  SZ: keineSteuer('SZ', 'Keine Handänderungssteuer', 'SZ erhebt seit dem 1.1.2009 keine Handänderungssteuer mehr; das Gesetz SRSZ 172.500 ist aufgehoben.', 'https://www.estv2.admin.ch/stp/ds/c-geltende-steuern-de.pdf'),
  OW: { kanton: 'OW', erlassName: 'Steuergesetz', erlassNr: 'GDB 641.4', artikel: 'Art. 162, Art. 159 Abs. 1 lit. a', stand: '1.1.2026', verifiziert: R, quelleUrl: 'https://gdb.ow.ch/app/de/texts_of_law/641.4', hinweis: '1,5 % des ganzen Kaufpreises, von beiden Parteien solidarisch geschuldet, je zur Hälfte, wenn nichts anderes vereinbart ist (Art. 158 Abs. 1); unter CHF 5’000 ist die Veräusserung steuerfrei (Art. 159 Abs. 1 lit. a). Befreit sind auch Erbgang, Erbvorbezug und Schenkung sowie Geschäfte unter Ehegatten, Geschwistern und Verwandten in gerader Linie (Art. 159 Abs. 1 lit. b und c).', regel: { typ: 'staffel_voll_prozent', baender: [
    { bisChf: 4999.99, fixChf: 0, prozent: 0 }, // «Kaufpreis unter Fr. 5 000.–»
    { bisChf: INF, fixChf: 0, prozent: 1.5 },
  ] } },
  NW: { kanton: 'NW', erlassName: 'Steuergesetz', erlassNr: 'NG 521.1', artikel: 'Art. 140', stand: '1.1.2026', verifiziert: R, quelleUrl: 'https://gesetze.nw.ch/app/de/texts_of_law/521.1', hinweis: '1 % des Handänderungswerts; Befreiung Eltern/Kinder/Ehegatten/Erbgang (Art. 139).', regel: { typ: 'promille', promille: 10 } },
  GL: keineSteuer('GL', 'Keine Handänderungssteuer', 'GL erhebt keine Handänderungssteuer (die 3,5‰-Grundbuchgebühr wirkt faktisch ersatzweise).'),
  ZG: keineSteuer('ZG', 'Keine Handänderungssteuer', 'ZG erhebt keine Handänderungssteuer (per Revision 2019 gestrichen).'),
  FR: { kanton: 'FR', erlassName: 'Loi sur les droits de mutation et les droits sur les gages immobiliers', erlassNr: 'RSF 635.1.1', artikel: 'Art. 21', stand: '1.3.2024', verifiziert: R, quelleUrl: 'https://bdlf.fr.ch/app/fr/texts_of_law/635.1.1', hinweis: '1,5 % kantonal + Gemeindezuschlag bis 100 % → effektiv bis 3,0 %; Erstwohnungs-Abzug Art. 19a.', regel: { typ: 'promille', promille: 15 } },
  SO: { kanton: 'SO', erlassName: 'Steuergesetz (StG)', erlassNr: 'BGS 614.11', artikel: '§ 212, § 207', stand: '1.1.2025', verifiziert: R, quelleUrl: 'https://bgs.so.ch/app/de/texts_of_law/614.11', hinweis: '2,2 %; beim Erwerb unter Ehegatten, eingetragenen Partnern und durch Nachkommen die Hälfte, also 1,1 % (§ 212). Steuerfrei sind der Erwerb als dauernd und ausschliesslich selbst genutztes Wohneigentum und der Erbgang (§ 207 Abs. 1 lit. a und g).', regel: { typ: 'promille', promille: 22 } },
  BS: { kanton: 'BS', erlassName: 'Handänderungssteuergesetz', erlassNr: 'SG 650.100', artikel: '§ 1 Abs. 2', stand: '1.7.2014', verifiziert: R, quelleUrl: 'https://www.gesetzessammlung.bs.ch/app/de/texts_of_law/650.100', hinweis: '3 %; ermässigt 1,5 % bei ≥6 J selbstbewohnt / Ersatzbeschaffung (§ 4); Befreiung Nachkommen/Ehegatten/Erbteilung.', regel: { typ: 'promille', promille: 30 } },
  BL: { kanton: 'BL', erlassName: 'Steuergesetz (StG)', erlassNr: 'SGS 331', artikel: '§ 84 Abs. 1', stand: '1.1.2023', verifiziert: R, quelleUrl: 'https://bl.clex.ch/app/de/texts_of_law/331', hinweis: 'Je 1,25 % Veräusserer UND Erwerber = 2,5 % total; Erwerber CHF 0 bei selbstgenutztem Wohneigentum (§ 82 II).', regel: { typ: 'promille', promille: 25 } },
  SH: keineSteuer('SH', 'Keine Handänderungssteuer', 'SH erhebt keine Handänderungssteuer (nur Grundstückgewinnsteuer).', 'https://rechtsbuch.sh.ch/app/de/texts_of_law/641.100'),
  AR: { kanton: 'AR', erlassName: 'Steuergesetz', erlassNr: 'bGS 621.11', artikel: 'Art. 238', stand: '1.1.2025', verifiziert: R, quelleUrl: 'https://ar.clex.ch/app/de/texts_of_law/621.11', hinweis: '2 % (Gemeindesteuer; Gemeinden dürfen tiefer ansetzen); halber Satz 1 % Eltern→Nachkommen.', regel: { typ: 'promille', promille: 20 } },
  AI: { kanton: 'AI', erlassName: 'Steuergesetz', erlassNr: 'GS 640.000', artikel: 'Art. 119 Abs. 1', stand: '1.1.2024', verifiziert: R, quelleUrl: 'https://ai.clex.ch/app/de/texts_of_law/640.000', hinweis: '1 %; Befreiung u. a. unter Ehegatten (Art. 118).', regel: { typ: 'promille', promille: 10 } },
  SG: { kanton: 'SG', erlassName: 'Steuergesetz', erlassNr: 'sGS 811.1', artikel: 'Art. 245', stand: '1.1.2026', verifiziert: R, quelleUrl: 'https://www.gesetzessammlung.sg.ch/app/de/texts_of_law/811.1', hinweis: '1 % (Gemeindesteuer, kantonal einheitlich); reduziert 0,5 % (Eltern–Kinder/Geschwister Nachlassteilung); Befreiung Ehegatten (Art. 244).', regel: { typ: 'promille', promille: 10 } },
  GR: { kanton: 'GR', erlassName: 'Gesetz über die Gemeinde- und Kirchensteuern (GKStG)', erlassNr: 'BR 720.200', artikel: 'Art. 12 Abs. 1', stand: '1.1.2025', verifiziert: R, quelleUrl: 'https://www.gr-lex.gr.ch/app/de/texts_of_law/720.200', hinweis: 'Reine Gemeindesteuer: Jede Gemeinde legt den Satz in ihrem Gesetz fest, höchstens 2 % des Verkehrswerts. Befreit sind unter anderem Erbgang, Schenkung und Geschäfte unter Ehegatten (Art. 9).', regel: { typ: 'staffel_rahmen', baender: [
    { grenzeChf: INF, minChf: 0, maxProzent: 2, hinweis: 'Gemeindesteuer von 0 bis 2 % des Werts; den Satz bestimmt das Gesetz der Gemeinde.' },
  ] } },
  AG: keineSteuer('AG', 'Keine separate Handänderungssteuer', 'AG erhebt keine separate Handänderungssteuer; abgedeckt durch die Grundbuchabgabe 4‰ (§ 8 GBAG, = Grundbuch-Posten).', 'https://gesetzessammlungen.ag.ch/app/de/texts_of_law/725.100'),
  TG: { kanton: 'TG', erlassName: 'Steuergesetz', erlassNr: 'RB 640.1', artikel: '§ 140 Abs. 1', stand: '1.1.2025', verifiziert: R, quelleUrl: 'https://www.rechtsbuch.tg.ch/app/de/texts_of_law/640.1', hinweis: '1 %; Befreiung Eltern–Nachkommen/Geschwister (§ 138).', regel: { typ: 'promille', promille: 10 } },
  TI: keineSteuer('TI', 'Keine separate Handänderungssteuer', 'TI erhebt keine separate Handänderungssteuer; die Grundbuchgebühr (12‰/15‰, bis 31.12.2026 11‰/13‰, LTORF Art. 11) erfüllt die Funktion (= Grundbuch-Posten).', 'https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/legge/num/181'),
  VD: { kanton: 'VD', erlassName: 'Loi sur les droits de mutation (LMSD)', erlassNr: 'BLV 648.11', artikel: 'Art. 10', stand: '1.1.2025', verifiziert: R, quelleUrl: 'https://www.lexfind.ch/tol/20265/fr', hinweis: '2,2 % Kanton + Gemeindezuschlag bis 50 % → max. 3,3 %; kein Eigenheim-Rabatt; Befr. Ehegatten (Art. 3).', regel: { typ: 'promille', promille: 22 } },
  VS: { kanton: 'VS', erlassName: 'Loi sur les droits de mutations (LDM)', erlassNr: 'RS 643.1', artikel: 'Art. 14 al. 1 et 2, Art. 18 al. 1 let. a', stand: '1.1.2013', verifiziert: R, quelleUrl: 'https://lex.vs.ch/app/fr/texts_of_law/643.1', hinweis: 'CHF 20 für Werte bis CHF 50’000, darüber auf dem ganzen Wert 1 % (bis CHF 500’000), 1,3 % (bis CHF 1 Mio.) oder 1,5 %. Jeder Wert wird auf die nächsten CHF 100 aufgerundet (Art. 14 al. 2). Der Gemeindezuschlag von bis zu 50 % ist nicht gerechnet. Befreit sind Werte bis CHF 1’000 sowie Übertragungen in gerader Linie, unter Ehegatten und unter eingetragenen Partnern (Art. 18).', regel: { typ: 'staffel_voll_prozent', basisRundung: { schrittChf: 100, richtung: 'auf' }, baender: [
    { bisChf: 1000, fixChf: 0, prozent: 0 },
    { bisChf: 50000, fixChf: 20, prozent: 0 },
    { bisChf: 500000, fixChf: 0, prozent: 1 },
    { bisChf: 1000000, fixChf: 0, prozent: 1.3 },
    { bisChf: INF, fixChf: 0, prozent: 1.5 },
  ] } },
  NE: { kanton: 'NE', erlassName: 'Loi sur les lods et droits de mutation immobilière (LDMI)', erlassNr: 'RSN 635.0', artikel: 'Art. 6', stand: '1.1.2026', verifiziert: R, quelleUrl: 'https://rsn.ne.ch/DATA/program/books/rsne/pdf/6350.pdf', hinweis: '3,3 %; 2,2 % für einen dauerhaft selbst bewohnten Hauptwohnsitz (Art. 11) und beim Tausch auf dem Wert der getauschten Grundstücke (Art. 10). Befreit sind Erbgang sowie Geschäfte unter Ehegatten und in gerader Linie (Art. 8).', regel: { typ: 'promille', promille: 33 } },
  GE: { kanton: 'GE', erlassName: 'Loi sur les droits d’enregistrement (LDE)', erlassNr: 'RSG D 3 30', artikel: 'Art. 33 und Art. 8', stand: '21.3.2026', verifiziert: R, quelleUrl: 'https://silgeneve.ch/legis/data/rsg_d3_30.htm', hinweis: '3 % (Käufer), mindestens CHF 2; der Wert zählt in Schritten von CHF 10, ein angefangener Schritt ganz (Art. 8). Bei eigenem Hauptwohnsitz sinkt die Steuer um CHF 15’000, wenn der Preis CHF 1 Mio. nicht übersteigt; beide Beträge werden jährlich der Teuerung angepasst (Art. 8A).', regel: { typ: 'promille', promille: 30, minChf: 2, basisRundung: { schrittChf: 10, richtung: 'auf' } } },
  JU: { kanton: 'JU', erlassName: 'Loi sur les droits de mutation et les gages (LDMG)', erlassNr: 'RSJU 215.326.2', artikel: 'Art. 6', stand: '1.3.2024', verifiziert: R, quelleUrl: 'https://rsju.jura.ch/fr/viewdocument.html?idn=20037&id=33943&download=1', hinweis: '2,5 % (≤ 1 Mio), mindestens CHF 30; für den Teil über 1 Mio 3,2 % (marginal, «pour la part»); reduziert 1,5 % Nachkommen/Vorfahren (Art. 9); Befr. Ehegatten/Konkubinat (Art. 10).', regel: { typ: 'staffel_sockel_prozent', baender: [
    { bisChf: 1000000, sockelChf: 0, abChf: 0, prozent: 2.5, minChf: 30 },
    { bisChf: INF, sockelChf: 25000, abChf: 1000000, prozent: 3.2 },
  ] } },
};
