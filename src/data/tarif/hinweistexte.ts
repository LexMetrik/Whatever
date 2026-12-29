// ─── Tarifhinweise SZ, SG, AI, AR, GR, BE (RV-22 Teil b), VS, Handelsgericht ─
//
// Nutzertexte der Basistarife und der eigenen Tarife je Verfahrensart, damit
// derselbe Satz nur einmal gepflegt wird (§5). Am amtlichen Wortlaut gelesen am
// 24.12.2026 (VS, ZH, AG: 25.12.2026); Erlass, Fassung und Link stehen beim jeweiligen Tarif.

import type { KantonCode } from './typen';

/** Betrag im Hinweistext: ab 10 000 mit Leerzeichen als Tausendertrenner. */
export const zahlText = (n: number): string => (n < 10000 ? String(n) : String(n).replace(/\B(?=(\d{3})+$)/g, ' '));

/** Erhöhung nach Streitwert, gerechnet mit `ERHOEHUNG_NACH_STREITWERT` (gerichtskosten.ts). Zählung der
 *  angefangenen Stufe: Entscheid 25.12.2026 (plan/ENTSCHEIDE.md); der Wortlaut lässt sie offen (§8). */
const EINGERECHNET = 'Im ausgewiesenen Rahmen ist die Obergrenze bei Streitwerten über 50 000 so erhöht. Eine angefangene Stufe von 250 000 zählt dabei als ganze; ob nur volle Stufen zählen, lässt der Wortlaut offen, dann läge die Obergrenze zwischen den Stufen um einen einfachen Höchstansatz tiefer.';
/** SG Art. 11 GKV, AI Art. 15 GGV: gleicher Wortlaut. `hoechst` = Höchstansatz ohne Erhöhung. */
const erhoehungNachStreitwert = (norm: string, hoechst: number): string =>
  `Nach Streitwert wird die Gebühr erhöht: über 50 000 auf höchstens 200 % (Obergrenze ${zahlText(2 * hoechst)}), über 100 000 auf höchstens 300 % (Obergrenze ${zahlText(3 * hoechst)}), für je weitere 250 000 um je weitere 100 % (${norm}). ${EINGERECHNET}`;
export const erhoehungSG = (hoechst: number): string =>
  `${erhoehungNachStreitwert('Art. 11', hoechst)} Sind die Umtriebe oder die Schwierigkeiten des Falls aussergewöhnlich, kann die Gebühr weiter erhöht werden (Art. 11 Abs. 2 mit Art. 6); das ist nicht eingerechnet.`;
const AI_HOECHSTRAHMEN = 'Höchstrahmen 90 000; bei Streitwerten über 1 000 000 oder in besonders aufwendigen Fällen 360 000, an den Landesindex gebunden (Art. 45 GOG, GS 173.000).';
/** AI: Deckel 360 000. Volle Stufen erreichen ihn bei 250 000 × (360 000 / Höchstansatz − 2), z. B. 60 × 6000 bei
 *  14 500 000; angefangene schon eine Stufe früher. Darüber ergeben beide Zählungen dasselbe. */
export const erhoehungAI = (hoechst: number): string =>
  `${erhoehungNachStreitwert('Art. 15', hoechst)} Über ${zahlText(250000 * (360000 / hoechst - 2))} ergeben beide Lesarten denselben Höchstbetrag von 360 000. Sind der Aufwand oder die Schwierigkeiten des Falls aussergewöhnlich gross, kann die Gebühr weiter erhöht werden (Art. 15 Abs. 2 mit Art. 2 Abs. 2); das ist nicht eingerechnet. ${AI_HOECHSTRAHMEN} Die Obergrenze ist deshalb auf 360 000 begrenzt, ohne Anpassung an den Index.`;
/** AR Art. 20 Gebührenordnung. */
export const erhoehungAR = (hoechst: number): string =>
  `Nach Streitwert kann die Gebühr erhöht werden: über 50 000 auf das Doppelte (Obergrenze ${zahlText(2 * hoechst)}), über 100 000 auf das Dreifache (Obergrenze ${zahlText(3 * hoechst)}), für je weitere 250 000 um 100 % des einfachen Ansatzes (Art. 20 Abs. 1); in anderen besonders aufwendigen Fällen auf das Vierfache (Art. 20 Abs. 2). ${EINGERECHNET} Die Erhöhung in anderen besonders aufwendigen Fällen ist nicht eingerechnet.`;

const SG_GERICHT = '500–6000 gilt vor dem Kreisgericht als Kollegialgericht (Art. 10 Ziff. 121); entscheidet die Einzelrichterin oder der Einzelrichter, gilt 500–5000 (Art. 10 Ziff. 111).';
const AI_GERICHT = '500–6000 gilt vor dem Bezirksgericht als Kollegialgericht (Art. 11 lit. a); entscheidet der Bezirksgerichtspräsident oder Einzelrichter, gilt 300–5000 (Art. 10 lit. a).';
const AR_GERICHT = '100–5000 gilt für Urteile und Vorentscheide des Kantonsgerichts (Art. 17 lit. b), 100–3000 für Beschlüsse (Art. 17 lit. a); entscheidet die Einzelrichterin oder der Einzelrichter, gilt 30–1500 (Art. 14 Abs. 1) und in Scheidungssachen 500–6000 (Art. 14 Abs. 2).';
export const GR_FAMILIE = 'Besondere eherechtliche Verfahren, Kinderbelange in familienrechtlichen Angelegenheiten und Verfahren bei eingetragener Partnerschaft, ausgenommen summarische: 1000–5000 vor der Einzelrichterin oder dem Einzelrichter, 3000–8000 vor dem Kollegialgericht (Art. 6 Abs. 1 und 2), in besonders aufwendigen Verfahren bis zum Zweifachen der Höchstgebühr (Art. 6 Abs. 3).';
const GR_GERICHT = `Rahmen ohne Streitwertstufen; in besonders aufwendigen Verfahren bis 100 000 (Art. 3 Abs. 2). ${GR_FAMILIE}`;
export const BE_SCHEIDUNG = 'Scheidungsverfahren und Verfahren, auf die deren Bestimmungen sinngemäss anwendbar sind: 600–12 000 (Art. 41).';
/** BE Art. 6 Abs. 1 VKD: gilt für jeden Rahmen des Dekrets. */
export const BE_ERHOEHUNG = 'In besonders umfangreichen und zeitraubenden Geschäften, bei querulatorischer Prozessführung, bei sehr hohem Streitwert und bei Verwendung der englischen Sprache in internationalen handelsrechtlichen Streitigkeiten (Art. 6 Abs. 4 lit. c ZPO) kann die Gebühr bis zum Doppelten des Höchstansatzes betragen (Art. 6 Abs. 1 VKD).';
/** SZ § 3 Abs. 3 GebO und § 16 GebT: gelten für jeden Rahmen des Erlasses. */
export const SZ_GEBUEHR_ZUSCHLAG = 'Erfordert eine Amtshandlung so grossen Aufwand, dass der Höchstansatz dazu in einem offensichtlichen Missverhältnis steht, darf er ausnahmsweise um bis zu 50 % überschritten werden (§ 3 Abs. 3).';
export const SZ_HONORAR_ZUSCHLAG = 'Beansprucht das Verfahren aussergewöhnlich viel Arbeit oder muss die Anwältin oder der Anwalt an besonders zeitraubenden Beweiserhebungen oder vor einer Instanz an mehreren Verhandlungen teilnehmen, dürfen die Höchstansätze um bis zu 100 % überschritten werden (§ 16 Abs. 1); bei einem offenbaren Missverhältnis dürfen die Mindestansätze unterschritten werden (§ 16 Abs. 2).';
/** SZ § 2 Abs. 2 GebT (SRSZ 280.411, Blatt 1.1.2015, gelesen am 25.12.2026): gilt für jedes Honorar des Erlasses (RV-112). */
export const SZ_HONORAR_MWST = 'Wird die Vergütung pauschal zugesprochen, gilt die Mehrwertsteuer als darin enthalten. Bemisst das Gericht das Honorar dagegen nach dem zeitlichen Aufwand, ist sie zusätzlich geschuldet (§ 2 Abs. 2).';
const SZ_GERICHT = `Rahmen ohne Streitwertstufen, bemessen nach Bedeutung der Sache und Zeitaufwand, höchstens 180 je Stunde (§ 3 Abs. 2). 100–100 000 gilt vor dem Bezirksgericht (§ 33 Ziff. 6). Entscheidet der Einzelrichter, gilt 100–50 000 (§ 33 Ziff. 4); er ist zuständig für Familien- und Partnerschaftssachen, für Miet-, Arbeits- und Konsumentensachen sowie für vereinfachte und summarische Verfahren (§ 31 Abs. 2 JG, SRSZ 231.110). ${SZ_GEBUEHR_ZUSCHLAG}`;

/** VS Art. 13 Abs. 3 LTar: gilt für jeden Rahmen der Gerichtsgebühr. */
export const VS_VERDOPPELUNG = 'Rechtfertigen es besondere Umstände, können die Grenzwerte bis zum Doppelten erhöht werden (Art. 13 Abs. 3).';
/** VS Art. 17 Abs. 3 (Gebühr) und Art. 34 Abs. 3 (Honorar) LTar. */
export const VS_GUETERRECHT = (norm: string): string => `Wird in einer Scheidung oder Trennung auch über das Güterrecht gestritten, kommt ein Ansatz nach Streitwert dazu (${norm}).`;
/** VS Art. 33 LTar, Honorar vor erster Instanz. */
export const VS_SCHKG_HONORAR = 'In Betreibungs- und Konkurssachen gilt 250–3300, unabhängig vom Streitwert (Art. 33); im ausgewiesenen Rahmen ist das nicht berücksichtigt.';
export const VS_RECHTSBEISTAND = 'Unentgeltlicher Rechtsbeistand: 70 % des Honorars, mindestens aber eine angemessene Entschädigung nach der Rechtsprechung des Bundesgerichts (Art. 30 Abs. 1).';

/** Gerichtskosten erster Instanz: v = nach Streitwert, nv = ohne Vermögensinteresse. */
export const GK_HINWEIS = {
  SZ: { v: SZ_GERICHT, nv: SZ_GERICHT },
  SG: { v: `${SG_GERICHT} ${erhoehungSG(6000)}`, nv: SG_GERICHT },
  AI: { v: `${AI_GERICHT} ${erhoehungAI(6000)}`, nv: AI_GERICHT },
  AR: { v: `${AR_GERICHT} ${erhoehungAR(5000)}`, nv: `${AR_GERICHT} In besonders aufwendigen Fällen kann die Gebühr vervierfacht werden (Art. 20 Abs. 2).` },
  GR: { v: GR_GERICHT, nv: GR_GERICHT },
  BE: {
    v: `Bis 30 000 Streitwert gilt der Tarif des vereinfachten Verfahrens (Art. 38), darüber der des ordentlichen (Art. 36); über 2 000 000 sind es 0,5–7 % des Streitwerts. Ab 100 000 nennt der Tarif den gemeinsamen Grenzbetrag bei beiden Stufen; ausgewiesen ist dort die tiefere. Ist der Streitwert nicht schätzbar, gilt 1000–40 000 (Art. 36 Abs. 1 lit. f). In miet- und arbeitsrechtlichen Streitigkeiten kann die Mindestgebühr unterschritten werden, wenn der Streitwert nach Art. 92 Abs. 2 ZPO ermittelt wurde (Art. 36 Abs. 2). ${BE_SCHEIDUNG} ${BE_ERHOEHUNG}`,
    nv: `200–10 000 gilt im ordentlichen Verfahren (Art. 37). ${BE_SCHEIDUNG} ${BE_ERHOEHUNG}`,
  },
} as const;

const SG_FAMILIE = 'In Familiensachen gilt eine Pauschale (Art. 20): 1500–10 000 für Ehescheidung, Ehetrennung und Auflösung der eingetragenen Partnerschaft; 1000–7500 für Vaterschaft, Kindesunterhalt, Verwandtenunterstützung, Kindes- und Erwachsenenschutz und Abänderung eines Entscheids sowie für Eheschutz und vorsorgliche Massnahmen; in aussergewöhnlich aufwendigen Fällen bis zu 50 % mehr. Dort kann die Rechtsvertretung auch nach Zeitaufwand abrechnen (Art. 23 Abs. 2).';
const AI_FAMILIE = 'In Familiensachen gilt eine Pauschale (Art. 16): 1500–10 000 für Ehescheidung, Ehetrennung und Auflösung der eingetragenen Partnerschaft; 1000–7500 für Vaterschaft, Kindesunterhalt, Abänderung eines Urteils, Eheschutz sowie Angelegenheiten des Kindes- und Erwachsenenschutzes; für vorsorgliche Massnahmen ist ein Zuschlag von 10–40 % möglich. Dort kann auch nach Zeitaufwand abgerechnet werden (Art. 19 Abs. 2).';
const AR_FAMILIE = 'In Ehe- und Verwandtschaftssachen und im Bereich des Kindes- und Erwachsenenschutzes gilt eine Pauschale von 1200–6500; für vorsorgliche Massnahmen ist ein Zuschlag von 10–40 % möglich (Art. 14). Dort kann auch nach Zeitaufwand abgerechnet werden (Art. 13 Abs. 2).';
const SZ_EHE = '1000–10 000 gilt für Ehe- und Vaterschaftssachen; sind in Ehesachen zugleich güterrechtliche Ansprüche über 100 000 streitig, gelten die Ansätze nach Streitwert (§ 9 Abs. 1).';
const GR_HONORAR = 'Das Gericht setzt die Parteientschädigung nach Ermessen fest. Es geht vom Betrag aus, den die Anwältin oder der Anwalt in Rechnung stellt, soweit der Ansatz üblich und der Aufwand angemessen und erforderlich ist und die Entschädigung die unterliegende Partei nicht ungerechtfertigt belastet (Art. 2). Als üblich gelten seit 1.1.2027 250–320 je Stunde, vorher 210–270 (Art. 3 Abs. 1), dazu ein einmaliger Zuschlag nach dem Interessenwert, über 1 000 000 höchstens 2 % (Art. 3 Abs. 2). Offen ist, welcher Ansatz für Verfahren gilt, die am 1.1.2027 bereits hängig waren: Die Änderung vom 7.4.2026 regelt den Übergang nicht, und ob die Übergangsbestimmung von 2009 (Art. 7 Abs. 1: bisheriges Recht bis zum Abschluss vor der Instanz) auch für diese Änderung gilt, sagt der Wortlaut nicht. Die Verordnung unterscheidet nicht nach Verfahrensart oder Instanz.';

/** Honorar erster Instanz: v = nach Streitwert, nv = ohne Vermögensinteresse. */
export const PE_HINWEIS = {
  SZ: {
    v: `Unter 2000 Streitwert in der Regel nach Zeitaufwand, 180–220 je Stunde, höchstens 1500 (§ 8 Abs. 1); über 1 000 000 sind es 1–3,5 % des Streitwerts. Unabhängig vom Streitwert: ${SZ_EHE} ${SZ_HONORAR_MWST} ${SZ_HONORAR_ZUSCHLAG}`,
    nv: `${SZ_EHE} Für die übrigen Streitigkeiten ohne bestimmten Streitwert nennt der Tarif keinen Ansatz; dort wird die Vergütung frei bestimmt (§ 9 Abs. 2). ${SZ_HONORAR_MWST} ${SZ_HONORAR_ZUSCHLAG}`,
  },
  SG: {
    v: `Mittleres Honorar aus einem festen Betrag und einem Prozentsatz des ganzen Streitwerts; je nach Umständen bis zu 50 % tiefer oder höher (Art. 17). Vor Handelsgericht und vor Kantonsgericht als erster Instanz 20 % mehr (Art. 15). ${SG_FAMILIE}`,
    nv: `Bemessen nach Zeitaufwand (Art. 23 Abs. 1 lit. a): im Mittel 250 je Stunde, je nach Umständen bis zu 25 % tiefer oder bis zu 50 % höher (Art. 24). ${SG_FAMILIE}`,
  },
  AI: {
    v: `Mittleres Honorar aus einem festen Betrag und einem Prozentsatz des ganzen Streitwerts (Art. 10); je nach Umständen bis zu einem Viertel tiefer oder höher (Art. 13). Vor Kantonsgericht als einziger Instanz ein Fünftel mehr (Art. 12). ${AI_FAMILIE}`,
    nv: `Bemessen nach Zeitaufwand (Art. 19 Abs. 1): im Mittel 250 je Stunde, je nach Umständen bis zu einem Viertel tiefer oder höher (Art. 20). ${AI_FAMILIE}`,
  },
  AR: {
    v: `Mittleres Honorar aus einem festen Betrag und einem Prozentsatz des ganzen Streitwerts, ohne Mehrwertsteuer und Barauslagen; je nach Umständen bis zu einem Viertel tiefer oder höher (Art. 11). ${AR_FAMILIE}`,
    nv: `Bemessen nach Zeitaufwand, wenn keine Pauschale gilt (Art. 18): im Mittel 200 je Stunde, je nach Umständen bis zu einem Viertel tiefer oder höher (Art. 19). ${AR_FAMILIE}`,
  },
  GR: { v: GR_HONORAR, nv: GR_HONORAR },
  BE: {
    v: 'Über 2 000 000 Streitwert bis zu 3,8 % des Streitwerts; eine Untergrenze nennt der Tarif dort nicht, darum beginnt der Rahmen bei 0. Lässt sich der Streitwert zahlenmässig nicht bestimmen, gilt 400–11 800 (Art. 5 Abs. 2).',
    nv: 'Gilt, wenn sich der Streitwert zahlenmässig nicht bestimmen lässt; sind bedeutende vermögensrechtliche Interessen zu wahren, kommt ein Zuschlag von bis zu 200 % dazu (Art. 5 Abs. 2).',
  },
} as const;

/** Tarif vor Handelsgericht (Art. 6 ZPO). ZH und AG: in GebV OG, AnwGebV, GebührD und AnwT am Wortlaut gelesen am
 *  25.12.2026, kein eigener Ansatz. BE und SG: gerechnet in verfahrensart-tarife.ts. */
export const HANDELSGERICHT_TARIF: Partial<Record<KantonCode, string>> = {
  ZH: 'Eigene Ansätze für das Handelsgericht nennt der Tarif nicht; es gelten die ordentlichen erstinstanzlichen (§§ 4 und 5 GebV OG, LS 211.11; §§ 4 und 5 AnwGebV, LS 215.3).',
  AG: 'Eigene Ansätze für das Handelsgericht nennt der Tarif nicht; es gelten die ordentlichen erstinstanzlichen (§ 7 GebührD, SAR 662.110; § 3 AnwT, SAR 291.150).',
  BE: 'Für die Gerichtskosten gilt ein eigener Tarif (Art. 42 VKD, BSG 161.12; nicht abschliessend verifiziert), für die Parteientschädigung der ordentliche (Art. 5 PKV, BSG 168.811).',
  SG: 'Für die Gerichtskosten gilt ein eigener Ansatz (Art. 10 Ziff. 321 GKV, sGS 941.12), und das mittlere Honorar ist um 20 % höher (Art. 15 HonO, sGS 963.75); nicht abschliessend verifiziert.',
};
