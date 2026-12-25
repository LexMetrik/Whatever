// ─── Eigene Tarife je Verfahrensart und Rechtsmittel, übrige Deutschschweiz (RV-22) ───
//
// ZH, NW, GL, ZG, SO, BS, BL, SH, AG, TG. Aufbau, Bausteine und Regeln wie in
// verfahrensart-tarife.ts; zusammengeführt wird erst in lib/prozesskosten.ts.
//
// Am amtlichen Wortlaut gelesen am 25.12.2026 (Sammlungen der Kantone, geltende Fassung):
//  · ZH  GebV OG LS 211.11 und AnwGebV LS 215.3, je Nachtrag 087 (1.1.2015): §§ 4–8, 12; §§ 4–6, 9, 12, 13
//  · NW  PKoG NG 261.2, Fassung 1.1.2016 (die Fassung 1.1.2027 ändert diese Artikel nicht): Art. 3–5, 7, 8, 42–44
//  · GL  Kostenverordnung GS III A/5, Fassung 1.1.2026: Art. 3; EG ZPO GS III C/1, Fassung 1.7.2022: Art. 20
//        (den Tarif des Obergerichts nach Art. 20 Abs. 2 führt die Gesetzessammlung nicht, Abruf 25.12.2026)
//  · ZG  KoV OG BGS 161.7, Fassung 1.7.2026: §§ 4, 11–13, 15, 19; AnwT BGS 163.4, Fassung 1.1.2026: §§ 3, 4, 6, 8, 11
//  · SO  GT BGS 615.11, Fassung 1.3.2026 (die Fassung 1.1.2027 ändert diese Paragrafen nicht): §§ 3, 145, 160
//  · BS  GGR SG 154.810, Fassung 3.6.2021: §§ 5–10, 12, 13, 15, 16; Gesetz über die Gerichtsgebühren
//        SG 154.800, Fassung 5.7.2018: § 2a; HoR SG 291.400, Fassung 23.5.2024: §§ 5–8, 11, 12, 19
//  · BL  GebT SGS 170.31, Fassung 1.1.2021: §§ 3, 8, 9; Tarifordnung SGS 178.112, Fassung
//        1.1.2014: §§ 2, 3, 5, 7, 8, 10
//  · SH  JG SHR 173.200, Fassung 1.5.2026: Art. 81, 83, 86
//  · AG  GebührD SAR 662.110, Fassung 1.7.2024: §§ 5, 7, 8, 10; AnwT SAR 291.150, Fassung 1.1.2024: §§ 3, 8
//  · TG  VGG RB 638.1, Fassung 1.1.2022: §§ 3, 8, 11, 13; AnwT RB 176.31, Fassung 1.1.2025: §§ 2, 3, 5, 6,
//        8, 9, 11, 12; Zuständigkeit ZSRG RB 271.1: §§ 20, 26; ZSRV RB 271.11: § 40
// Prozent-Tarife werden aus dem Rahmen gerechnet, auf den die Norm verweist. Ansätze für
// Beschwerden gegen andere als Endentscheide stehen nur im Hinweis.
// Abnahme David offen (§7): nichts trägt 'geprüft'.

import type { KantonCode, KantonalerTarif } from './typen';
import { GERICHTSKOSTEN } from './gerichtskosten';
import { PARTEIENTSCHAEDIGUNG } from './parteientschaedigung';
import { GERICHTSKOSTEN_NV, PARTEIENTSCHAEDIGUNG_NV } from './nicht-vermoegensrechtlich';
import { zahlText } from './hinweistexte';
import { AG_ERHOEHUNG, BL_ERHOEHUNG, BS_ERHOEHUNG, NW_ERHOEHUNG, SH_OHNE_STREITWERT, TG_ERHOEHUNG, ZG_ERHOEHUNG } from './hinweistexte-deutschschweiz';
import { auswertenTarif, type TarifRegel } from '../../lib/tarif/staffel';
import {
  SCHKG_ERSTE, SCHKG_RECHTSMITTEL, alsStaffel, anteil, beideRechtsmittel, huelle, huelleVermerk, mitHinweis, rahmen, rahmenText, rahmenregel, satz, tarif,
  type BasisPaar, type EigenerTarif, type EigeneTarife, type Rahmenregel, type TarifPaar, type Verfahren, type Vermerk,
} from './verfahrensart-tarife';

const INF = Infinity;
type Staffel = Extract<Rahmenregel, { typ: 'staffel_rahmen' }>;
export const baender = (t: KantonalerTarif): Staffel['baender'] => (rahmenregel(t) as Staffel).baender;
const basisHinweis = (kanton: KantonCode, nv: boolean): string => (nv ? GERICHTSKOSTEN_NV : GERICHTSKOSTEN)[kanton].hinweis ?? '';

/** Basistarif unverändert, nur der Hinweis ergänzt (mit und ohne Vermögensinteresse). */
export const nurHinweis = (v: string, nv: string): BasisPaar => ({ vermoegensrechtlich: { hinweis: v }, nichtVermoegensrechtlich: { hinweis: nv } });
/** Anteil am Honorar des Basistarifs (Faktor in modifikatoren.ts), gleich mit und ohne Vermögensinteresse. */
const anteilHonorar = (hinweis: string, anteilNorm: string, anteilVon?: string): BasisPaar => ({ vermoegensrechtlich: { hinweis, anteilNorm, anteilVon }, nichtVermoegensrechtlich: { hinweis, anteilNorm, anteilVon } });
/** Gerichtsgebühr nach eigener Norm; Erlass und Kriterien aus dem Basistarif. */
export const gebuehr = (kanton: KantonCode, artikel: { v: string; nv: string }, regel: { v: TarifRegel; nv: TarifRegel }, hinweis: (nv: boolean) => string, vermerk?: Vermerk): TarifPaar => ({
  vermoegensrechtlich: tarif(GERICHTSKOSTEN[kanton], artikel.v, regel.v, hinweis(false)),
  nichtVermoegensrechtlich: tarif(GERICHTSKOSTEN_NV[kanton], artikel.nv, regel.nv, hinweis(true)),
  ...(vermerk ? { vermerk } : {}),
});
export const beide = <T>(x: T): { v: T; nv: T } => ({ v: x, nv: x });
export const jeVorinstanz = (f: (vf: Verfahren) => EigenerTarif): EigeneTarife['rechtsmittel'] =>
  ({ ordentlich: f('ordentlich'), vereinfacht: f('vereinfacht'), summarisch: f('summarisch') });
/** Betrag oder Rahmen zum Streitwert als Text. */
export const rahmenBei = (r: TarifRegel, sw: number): string => {
  const e = auswertenTarif(r, sw);
  return e.deterministisch ? zahlText(e.betragChf) : `${zahlText(e.vonChf!)}–${zahlText(e.bisChf!)}`;
};
/** Vermerk, wo für Berufung und Beschwerde verschiedene Ansätze gelten: mit den Beträgen zum Streitwert. */
export const beideVermerk = (kanton: KantonCode, posten: string, norm: string, berufung: TarifRegel, beschwerde: TarifRegel): ((streitwertCHF: number) => string) =>
  (sw) => satz(huelleVermerk(kanton, posten, norm), sw > 0 && `Bei diesem Streitwert: Berufung ${rahmenBei(berufung, sw)}, Beschwerde ${rahmenBei(beschwerde, sw)}.${sw < 10000 ? ' Die Berufung steht nur offen, wenn vor erster Instanz zuletzt mindestens 10 000 verlangt waren (Art. 308 Abs. 2 ZPO).' : ''}`);

// ─── Zürich: GebV OG (LS 211.11), AnwGebV (LS 215.3) ────────────────────────
// Gebühr und Honorar sind Formeln: Anteile daran als Faktor (modifikatoren.ts), hier Norm und Hinweis.
const ZH_GK_FAMILIE = 'Scheidung: in der Regel 300–13 000 (§ 6 Abs. 1 mit § 5), bei umfassender Einigung bis zur Hälfte weniger (§ 6 Abs. 2 lit. a).';
const ZH_GK_MIETE = 'Kündigungsanfechtung und Erstreckung bei Miete und Pacht von Wohn- und Geschäftsräumen sowie landwirtschaftliche Pacht: Ermässigung bis auf zwei Drittel möglich (§ 7).';
const ZH_GK_SUMMARISCH = 'Eheschutz: 300–13 000, bis zur Hälfte weniger möglich (§ 6 Abs. 2 lit. b mit § 5). Nicht streitige Erbschaftsangelegenheiten: in der Regel 100–7000 (§ 8 Abs. 3).';
const ZH_PE_FAMILIE = 'Scheidung: in der Regel 1400–16 000 (§ 6 Abs. 1 mit § 5).';
const ZH_PE_EHESCHUTZ = 'Eheschutz: in der Regel ein Drittel bis zwei Drittel von 1400–16 000 (§ 6 Abs. 3 mit § 5).';
const ZH_GK_RECHTSMITTEL = 'Im Berufungs- und Beschwerdeverfahren gelten grundsätzlich die Bestimmungen der Vorinstanz; massgebend ist, was noch im Streit liegt (§ 12 Abs. 1 und 2).';
const ZH_PE_RECHTSMITTEL = 'Im Berufungs- und Beschwerdeverfahren wird das Honorar bei endgültiger Streiterledigung auf einen Drittel bis zwei Drittel herabgesetzt; massgebend ist, was noch im Streit liegt (§ 13 Abs. 1 und 2). In besonderen Fällen, namentlich wenn viele neue Tatsachen und Beweise vorgebracht werden, kann das volle Honorar gelten (§ 13 Abs. 3), ebenso wenn die Vertretung erst vor der Rechtsmittelinstanz übernommen wird (§ 12 Abs. 3). In Beschwerdeverfahren ohne endgültige Streiterledigung ein Fünftel bis die Hälfte (§ 13 Abs. 4).';
const zhErste: EigenerTarif = {
  gerichtskostenBasis: nurHinweis(`${ZH_GK_FAMILIE} ${ZH_GK_MIETE}`, `${ZH_GK_FAMILIE} ${ZH_GK_MIETE}`),
  honorarBasis: nurHinweis(ZH_PE_FAMILIE, ZH_PE_FAMILIE),
};
const zhHonorar = (hinweis: string, anteilNorm: string, anteilVon: string): BasisPaar => ({ vermoegensrechtlich: { hinweis, anteilNorm, anteilVon: `${anteilVon} nach § 4` }, nichtVermoegensrechtlich: { hinweis, anteilNorm, anteilVon: `${anteilVon} nach § 5` } });
const zhGebuehr = (hinweis: string, anteilNorm: string): BasisPaar => ({ vermoegensrechtlich: { hinweis, anteilNorm, anteilVon: 'der ordentlichen Gebühr nach § 4' }, nichtVermoegensrechtlich: { hinweis, anteilNorm, anteilVon: 'der ordentlichen Gebühr nach § 5' } });
const zhRechtsmittel: EigenerTarif = {
  gerichtskosten: gebuehr('ZH', { v: '§ 12 (i.V.m. § 4)', nv: '§ 12 (i.V.m. § 5)' }, { v: GERICHTSKOSTEN.ZH.regel, nv: GERICHTSKOSTEN_NV.ZH.regel }, (nv) => satz(ZH_GK_RECHTSMITTEL, basisHinweis('ZH', nv), ZH_GK_FAMILIE, ZH_GK_MIETE)),
  honorarBasis: zhHonorar(`${ZH_PE_RECHTSMITTEL} ${ZH_PE_FAMILIE}`, '§ 13 Abs. 2', 'der vollen Gebühr'),
};
const ZH_TARIFE: EigeneTarife = {
  handelsgericht: {}, // Tarif wie im ordentlichen Verfahren, ohne die Hinweise zu Familien- und Mietsachen
  erstinstanz: {
    ordentlich: zhErste,
    vereinfacht: zhErste,
    summarisch: {
      gerichtskostenBasis: zhGebuehr(`Im summarischen Verfahren die Hälfte bis drei Viertel dieser Gebühr (§ 8 Abs. 1). ${ZH_GK_SUMMARISCH} ${SCHKG_ERSTE}`, '§ 8 Abs. 1'),
      honorarBasis: zhHonorar(`Im summarischen Verfahren in der Regel zwei Drittel bis ein Fünftel dieses Honorars (§ 9). ${ZH_PE_EHESCHUTZ}`, '§ 9', 'der vollen Gebühr'),
    },
  },
  rechtsmittel: {
    ordentlich: zhRechtsmittel,
    vereinfacht: zhRechtsmittel,
    summarisch: {
      gerichtskostenBasis: zhGebuehr(`${ZH_GK_RECHTSMITTEL} Nach einem summarischen Verfahren sind das die Hälfte bis drei Viertel dieser Gebühr (§ 8 Abs. 1). ${ZH_GK_SUMMARISCH} ${SCHKG_RECHTSMITTEL}`, '§ 12 mit § 8 Abs. 1'),
      honorarBasis: zhHonorar(`${ZH_PE_RECHTSMITTEL} Ausgegangen wird vom Honorar für das summarische Verfahren, zwei Drittel bis ein Fünftel (§ 9). Das ist eine Auslegung: § 13 verweist nicht ausdrücklich auf § 9. Ginge man auch hier vom vollen Honorar aus, wären es ein Drittel bis zwei Drittel davon. ${ZH_PE_EHESCHUTZ}`, '§ 13 Abs. 2 mit § 9', 'der vollen Gebühr'),
    },
  },
};

// ─── Nidwalden: PKoG (NG 261.2) ─────────────────────────────────────────────
// Art. 7 und 42 gelten für alle Verfahren erster Instanz. Art. 8 Abs. 1 Ziff. 2: Berufung = Tarif erster
// Instanz, «um einen Drittel reduziert», mindestens 500; Ziff. 3: Beschwerde 300–4000. Art. 43: Berufung
// 20–60 % des Honorars erster Instanz, mindestens 500; Art. 44: Beschwerde 400–4000, über 40 000
// Streitwert die Ansätze von Art. 42 Abs. 1.
const NW_FAMILIE_GK = 'Familienrechtliche Verfahren: Ehescheidung, Ehetrennung und Auflösung einer eingetragenen Partnerschaft 800–4000, bei güterrechtlichen Ansprüchen über 60 000 nach Streitwert; Abänderung solcher Entscheide, Eheschutz sowie Prozesse über Ehelichkeit, Vaterschaft, Unterhalt und Verwandtenunterstützung 400–3500; andere 400–2000 (Art. 7 Abs. 3).';
const NW_VOLLSTRECKUNG = 'Anordnung von Vollstreckungsmassnahmen: 100–1000 (Art. 7 Abs. 5).';
const NW_FAMILIE_PE = 'Eheungültigkeit, Ehescheidung, Ehetrennung und Auflösung einer eingetragenen Partnerschaft: 1500–8000, bei güterrechtlichen Ansprüchen über 60 000 nach Streitwert; Abänderung solcher Urteile sowie Prozesse über Ehelichkeit, Vaterschaft, Unterhalt und Verwandtenunterstützung: 1000–6000 (Art. 42 Abs. 3–5).';
const NW_MIETE_PE = 'Kündigungsanfechtung, Erstreckung und missbräuchliche Vertragsänderung bei Miete und Pacht: 30–70 % des ordentlichen Honorars (Art. 42 Abs. 6).';
const NW_BERUFUNG_GK = { v: anteil(rahmenregel(GERICHTSKOSTEN.NW), 200 / 3, 200 / 3, 500), nv: anteil(rahmenregel(GERICHTSKOSTEN_NV.NW), 200 / 3, 200 / 3, 500) };
const NW_BESCHWERDE_GK = rahmen(300, 4000);
const NW_BERUFUNG_PE = { v: anteil(rahmenregel(PARTEIENTSCHAEDIGUNG.NW), 20, 60, 500), nv: anteil(rahmenregel(PARTEIENTSCHAEDIGUNG_NV.NW), 20, 60, 500) };
const NW_BESCHWERDE_PE = rahmen(400, 4000);
/** Art. 44: über 40 000 Streitwert gelten die vollen Ansätze von Art. 42 Abs. 1. */
const NW_BESCHWERDE_PE_V: Rahmenregel = { typ: 'staffel_rahmen', baender: [{ grenzeChf: 40000, minChf: 400, maxChf: 4000 }, ...baender(PARTEIENTSCHAEDIGUNG.NW).filter((b) => b.grenzeChf > 40000)] };
/** Hülle von Berufung und Beschwerde: über 40 000 reicht sie von 20 % (Berufung) bis 100 % (Beschwerde) der Ansätze. */
const NW_PE_HUELLE: Rahmenregel = { typ: 'staffel_rahmen', baender: [
  ...baender(PARTEIENTSCHAEDIGUNG.NW).filter((b) => b.grenzeChf <= 40000).map((b) => ({ grenzeChf: b.grenzeChf, minChf: 400, maxChf: Math.max(4000, Math.round((b.maxChf as number) * 0.6)) })),
  ...(anteil({ typ: 'staffel_rahmen', baender: baender(PARTEIENTSCHAEDIGUNG.NW).filter((b) => b.grenzeChf > 40000) }, 20, 100) as Staffel).baender,
] };
const nwRechtsmittel = (vf: Verfahren): EigenerTarif => ({
  gerichtskosten: gebuehr('NW', { v: 'Art. 8 Abs. 1 (i.V.m. Art. 7 Abs. 1)', nv: 'Art. 8 Abs. 1 (i.V.m. Art. 7 Abs. 2)' }, { v: huelle(NW_BERUFUNG_GK.v, alsStaffel(NW_BESCHWERDE_GK)), nv: huelle(NW_BERUFUNG_GK.nv, NW_BESCHWERDE_GK) }, (nv) => beideRechtsmittel(nv,
    `der um einen Drittel reduzierte Tarif der ersten Instanz (Art. 7), mindestens 500 (Art. 8 Abs. 1 Ziff. 2), ${nv ? '' : 'je nach Streitwert '}${rahmenText(nv ? NW_BERUFUNG_GK.nv : NW_BERUFUNG_GK.v)}`,
    `${rahmenText(NW_BESCHWERDE_GK)} (Art. 8 Abs. 1 Ziff. 3)`,
    !nv && 'Als Streitwert gilt der noch strittige Betrag (Art. 5 Abs. 2).',
    'Auch die Ansätze für familienrechtliche Verfahren (Art. 7 Abs. 3) werden für die Berufung um einen Drittel reduziert.', NW_ERHOEHUNG, vf === 'summarisch' && SCHKG_RECHTSMITTEL),
  beideVermerk('NW', 'Gerichtskosten', 'Art. 8 PKoG', NW_BERUFUNG_GK.v, NW_BESCHWERDE_GK)),
  parteientschaedigung: {
    vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.NW, 'Art. 43 (Berufung), Art. 44 (Beschwerde) i.V.m. Art. 42 Abs. 1', NW_PE_HUELLE, beideRechtsmittel(false,
      `20–60 % des Honorars vor erster Instanz (Art. 42), mindestens 500, bemessen nach dem noch strittigen Betrag (Art. 43), je nach Streitwert ${rahmenText(NW_BERUFUNG_PE.v)}`,
      `bis 40 000 Streitwert ${rahmenText(NW_BESCHWERDE_PE)}, darüber die vollen Ansätze von Art. 42 Abs. 1 (Art. 44)`, NW_FAMILIE_PE, NW_MIETE_PE)),
    nichtVermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG_NV.NW, 'Art. 43 (Berufung), Art. 44 (Beschwerde) i.V.m. Art. 42 Abs. 2', huelle(NW_BERUFUNG_PE.nv, NW_BESCHWERDE_PE), beideRechtsmittel(true,
      `20–60 % des Honorars vor erster Instanz (Art. 42), mindestens 500 (Art. 43): ${rahmenText(NW_BERUFUNG_PE.nv)}`,
      `${rahmenText(NW_BESCHWERDE_PE)} (Art. 44)`, NW_FAMILIE_PE)),
    vermerk: beideVermerk('NW', 'Parteientschädigung', 'Art. 43 und 44 PKoG', NW_BERUFUNG_PE.v, NW_BESCHWERDE_PE_V),
  },
});
const nwErste = (summarisch: boolean): EigenerTarif => {
  const gk = satz(NW_FAMILIE_GK, summarisch && NW_VOLLSTRECKUNG, summarisch && SCHKG_ERSTE);
  return { gerichtskostenBasis: nurHinweis(gk, gk), honorarBasis: nurHinweis(`${NW_FAMILIE_PE} ${NW_MIETE_PE}`, NW_FAMILIE_PE) };
};
const NW_TARIFE: EigeneTarife = {
  erstinstanz: { ordentlich: nwErste(false), vereinfacht: nwErste(false), summarisch: nwErste(true) },
  rechtsmittel: jeVorinstanz(nwRechtsmittel),
};

// ─── Glarus: Zivil- und Strafprozesskostenverordnung (GS III A/5) ───────────
// Art. 3 gilt «vor jeder Instanz». Abs. 3 halbiert nur «den Betrag, der sich in Anwendung von Absatz 1
// ergibt», also nicht den Rahmen ohne Vermögensinteresse (Abs. 2). Honorar: Ermessen (Art. 20 EG ZPO).
const GL_SUMMARISCH = anteil(rahmenregel(GERICHTSKOSTEN.GL), 0, 50);
const glGebuehr = (summarisch: boolean, rechtsmittel: boolean) => gebuehr('GL', { v: summarisch ? 'Art. 3 Abs. 3 (i.V.m. Abs. 1)' : 'Art. 3 Abs. 1', nv: 'Art. 3 Abs. 2' },
  { v: summarisch ? GL_SUMMARISCH : GERICHTSKOSTEN.GL.regel, nv: GERICHTSKOSTEN_NV.GL.regel }, (nv) => satz(
    rechtsmittel && 'Der Tarif gilt vor jeder Instanz gleich, also auch für Berufung und Beschwerde (Art. 3 Abs. 1).',
    summarisch && !nv && 'Im summarischen Verfahren höchstens die Hälfte des Betrags, der sich nach Streitwert ergibt; eine Untergrenze nennt der Tarif dafür nicht (Art. 3 Abs. 3).',
    nv && 'Höchstens 20 000; eine Untergrenze nennt der Tarif nicht.',
    nv && summarisch && 'Die Herabsetzung auf die Hälfte im summarischen Verfahren (Art. 3 Abs. 3) bezieht sich nur auf den Tarif nach Streitwert.',
    summarisch && (rechtsmittel ? SCHKG_RECHTSMITTEL : SCHKG_ERSTE)),
  (sw) => (summarisch || sw === 0 ? `GL, Gerichtskosten${summarisch ? ' im summarischen Verfahren' : ''}: Der Tarif nennt nur eine Obergrenze (Art. 3 Abs. 2 und 3 der Kostenverordnung), darum beginnt der Rahmen bei 0.` : undefined));
const GL_TARIFE: EigeneTarife = {
  erstinstanz: { ordentlich: {}, vereinfacht: {}, summarisch: { gerichtskosten: glGebuehr(true, false) } },
  rechtsmittel: jeVorinstanz((vf) => ({ gerichtskosten: glGebuehr(vf === 'summarisch', true) })),
};

// ─── Zug: KoV OG (BGS 161.7), AnwT (BGS 163.4) ──────────────────────────────
// Gebühr aus dem Rahmen gerechnet; das Honorar ist eine Formel: Anteile als Faktor (modifikatoren.ts).
const ZG_FAMILIE_GK = 'Familienrechtliche Verfahren (Art. 271–307a ZPO): 1600–12 000 (§ 13 Abs. 1); mit güterrechtlichen Ansprüchen im Scheidungsverfahren kann die Gebühr nach Streitwert angemessen erhöht werden (§ 13 Abs. 3).';
const ZG_FAMILIE_GK_SUMMARISCH = 'Familienrechtliche Verfahren (Art. 271–307a ZPO): 1600–12 000, in summarischen Verfahren bis zur Hälfte weniger (§ 13 Abs. 1 und 2). Verfahren ohne beklagte Partei: 100–6000 (§ 19).';
const ZG_FAMILIE_PE = 'Familienrechtliche Verfahren (Art. 271–307a ZPO): in der Regel 1000–18 000 (§ 4 Abs. 1).';
const ZG_PE_EHE_SUMMARISCH = 'in besonderen eherechtlichen Verfahren und bei Kinderbelangen drei Viertel bis ein Viertel';
const ZG_SUMMARISCH = { v: anteil(rahmenregel(GERICHTSKOSTEN.ZG), 100 / 3, 75), nv: anteil(rahmenregel(GERICHTSKOSTEN_NV.ZG), 100 / 3, 75) }; // § 12 Abs. 1
const zgSummarischText = (nv: boolean) => `Ein Drittel bis drei Viertel des Betrags für das ordentliche und vereinfachte Verfahren (§ 12 Abs. 1 mit § 11)${nv ? '' : '; die dortige Obergrenze in Prozent des Streitwerts ist eingerechnet'}.`;
const ZG_GK_RECHTSMITTEL = 'Im Rechtsmittelverfahren gelten die Ansätze der Vorinstanz; massgebend ist der noch in Betracht kommende Streitwert (§ 15 Abs. 1).';
const ZG_PE_RECHTSMITTEL = 'Im Rechtsmittelverfahren ein bis zwei Drittel des Grundhonorars nach den Ansätzen der Vorinstanz, bemessen nach dem noch in Betracht kommenden Streitwert; in besonderen Fällen ausnahmsweise das volle Grundhonorar (§ 8 Abs. 1). Wird die Vertretung erst in der höheren Instanz beigezogen, kann ebenfalls das unverkürzte Honorar gelten (§ 11 Abs. 2).';
const zgErste: EigenerTarif = { gerichtskostenBasis: nurHinweis(ZG_FAMILIE_GK, ZG_FAMILIE_GK), honorarBasis: nurHinweis(ZG_FAMILIE_PE, '') };
const zgRechtsmittel: EigenerTarif = {
  gerichtskosten: gebuehr('ZG', { v: '§ 15 (i.V.m. § 11 Abs. 1)', nv: '§ 15 (i.V.m. § 11 Abs. 2)' }, { v: GERICHTSKOSTEN.ZG.regel, nv: GERICHTSKOSTEN_NV.ZG.regel }, () => satz(ZG_GK_RECHTSMITTEL, ZG_FAMILIE_GK, ZG_ERHOEHUNG)),
  honorarBasis: anteilHonorar(`${ZG_PE_RECHTSMITTEL} ${ZG_FAMILIE_PE}`, '§ 8 Abs. 1'),
};
const ZG_TARIFE: EigeneTarife = {
  erstinstanz: {
    ordentlich: zgErste,
    vereinfacht: zgErste,
    summarisch: {
      gerichtskosten: gebuehr('ZG', { v: '§ 12 (i.V.m. § 11 Abs. 1)', nv: '§ 12 (i.V.m. § 11 Abs. 2)' }, ZG_SUMMARISCH, (nv) => satz(zgSummarischText(nv), ZG_FAMILIE_GK_SUMMARISCH, ZG_ERHOEHUNG, SCHKG_ERSTE)),
      honorarBasis: anteilHonorar(`Im summarischen Verfahren in der Regel die Hälfte bis ein Fünftel dieses Honorars, ${ZG_PE_EHE_SUMMARISCH} (§ 6 Abs. 1).`, '§ 6 Abs. 1', 'des Grundhonorars'),
    },
  },
  rechtsmittel: {
    ordentlich: zgRechtsmittel,
    vereinfacht: zgRechtsmittel,
    summarisch: {
      gerichtskosten: gebuehr('ZG', { v: '§ 15 (i.V.m. §§ 11 und 12)', nv: '§ 15 (i.V.m. §§ 11 und 12)' }, ZG_SUMMARISCH, (nv) => satz(ZG_GK_RECHTSMITTEL, zgSummarischText(nv), ZG_FAMILIE_GK_SUMMARISCH, ZG_ERHOEHUNG, SCHKG_RECHTSMITTEL)),
      honorarBasis: anteilHonorar(`${ZG_PE_RECHTSMITTEL} Vor der Vorinstanz galt im summarischen Verfahren in der Regel die Hälfte bis ein Fünftel des Grundhonorars, ${ZG_PE_EHE_SUMMARISCH} (§ 6 Abs. 1); davon ist hier ausgegangen.`, '§ 8 Abs. 1 mit § 6 Abs. 1', 'des Grundhonorars'),
    },
  },
};

// ─── Solothurn: GT (BGS 615.11) ─────────────────────────────────────────────
// § 145 und § 160 unterscheiden weder nach Verfahrensart noch nach Instanz: überall Basistarif.
const SO_TARIFE: EigeneTarife = { erstinstanz: {}, rechtsmittel: {} };

// ─── Basel-Stadt: GGR (SG 154.810), HoR (SG 291.400) ────────────────────────
// Berufung: Ansätze der §§ 5–10 GGR (§ 12); Beschwerde nach Art. 319 lit. a ZPO: das Ein- bis
// Anderthalbfache (§ 13 Abs. 1). Honorar vor beiden: ½–⅔ der Ansätze erster Instanz (§ 12 Abs. 1 HoR).
const BS_FAMILIE_GK = 'Scheidung und Auflösung einer eingetragenen Partnerschaft: in der Regel zwei Fünftel des monatlichen Nettolohns bei nur einem Einkommen oder ein Drittel beider Nettolöhne, falls das mehr ergibt als zwei Fünftel des höheren Lohns, mit Zuschlag bei einem Vermögen über 120 000; mindestens 500 (§ 7). Unterhalt: nach Streitwert, höchstens die Gebühr einer vergleichbaren Scheidung (§ 8). Statusklagen: 500–5000 (§ 9).';
// Verweise auf einen ANDEREN Erlass stehen als «Paragraf»: Die Karte verlinkt jedes «§» auf den Erlass des Tarifs (KantonNormText).
const BS_MIETE_GK = 'Mietrecht: Hat das Verfahren bei der Staatlichen Schlichtungsstelle für Mietstreitigkeiten begonnen, beträgt die Gebühr 200–500, wenn die monatliche Nettomiete höchstens 2500 (Wohnung) oder 3500 (Geschäftsräume) beträgt (§ 6 Abs. 1 mit Paragraf 2a Abs. 2 des Gesetzes über die Gerichtsgebühren, SG 154.800). Sonst gilt bei Kündigung, Erstreckung und missbräuchlichen Mietzinsen eine Gebühr ab 750 (Wohnräume) oder 1500 (Geschäftsräume) bis höchstens 30 % der Grundgebühr (§ 6 Abs. 2).';
const BS_MIETE_PE = 'Mietrecht: In Verfahren, die bei der Staatlichen Schlichtungsstelle für Mietstreitigkeiten begonnen haben, wird keine Parteientschädigung gesprochen (Paragraf 2a Abs. 1 des Gesetzes über die Gerichtsgebühren, SG 154.800).';
const BS_TEILKLAGE = 'Teilklagen im vereinfachten Verfahren: bis 6000, wenn die Gesamtforderung 30 000 übersteigt (§ 5 Abs. 2).';
const BS_GEBUEHR_SUMMARISCH = rahmen(200, 20000); // § 10 Abs. 1
const BS_ANDERE_SUMMARISCHE = 'Eigene Ansätze gelten unter anderem für Rechtsschutz in klaren Fällen (200–5000), Ausweisung (600), Eheschutz (300–2000, in aufwendigen Fällen bis 10 000), Schuldneranweisung sowie Annäherungs- und Kontaktverbote (200–1000), gerichtliche Verbote (1000) und die provisorische Eintragung eines Bauhandwerkerpfandrechts (600–5000, je nach Betrag) (§ 10 Abs. 2).';
const BS_ANDERE_BESCHWERDEN = 'Beschwerden gegen andere als Endentscheide: 200–10 000, in aussergewöhnlichen Fällen bis 30 000 (§ 13 Abs. 2).';
/** § 6 Abs. 1 HoR: betreibungsrechtliche Summarverfahren. */
const BS_SCHKG_PE: Rahmenregel = { typ: 'staffel_rahmen', baender: [
  { grenzeChf: 1000, minChf: 100, maxChf: 250 },
  { grenzeChf: 10000, minChf: 250, maxChf: 750 },
  { grenzeChf: 100000, minChf: 750, maxChf: 2000 },
  { grenzeChf: 1000000, minChf: 2000, maxChf: 3000 },
  { grenzeChf: INF, minChf: 3000, maxChf: 5000 },
] };
/** Grundhonorar erster Instanz je Verfahrensart (§ 5, § 7 Abs. 1), mal `von`/`bis` für das Rechtsmittel. */
const bsHonorar = (vf: Verfahren, von = 1, bis = 1): Rahmenregel => ({ typ: 'staffel_rahmen', baender: baender(PARTEIENTSCHAEDIGUNG.BS).flatMap((b) => {
  const [unten, oben] = vf === 'summarisch' ? [1 / 5, 2 / 3] : vf === 'vereinfacht' && b.grenzeChf > 30000 ? [2 / 3, 2 / 3] : [1, 1];
  return (anteil({ typ: 'staffel_rahmen', baender: [b] }, 100 * unten * von, 100 * oben * bis) as Staffel).baender;
}) });
const BS_PE_ANDERE_SUMMARISCHE = `In betreibungsrechtlichen Sachen gilt stattdessen (§ 6 Abs. 1): ${rahmenText(BS_SCHKG_PE)}. Provisorische Eintragung eines Bauhandwerkerpfandrechts: bis 10 000: 750–1500; bis 100 000: 1000–6000; bis 1 000 000: 3000–20 000; darüber: 5000–30 000 (§ 7 Abs. 2). Ausweisung im Verfahren um Rechtsschutz in klaren Fällen: bis 10 000: 250–1000; darüber: 500–3000 (§ 7 Abs. 3).`;
const BS_PE_ZUSCHLAG = 'Bei überdurchschnittlichem Aufwand sind Zuschläge, in einfachen Fällen Abzüge möglich (§ 8).';
const BS_PE_NV_SUMMARISCH = 'Im Regelfall 500–5000 bei Rechtsschutz in klaren Fällen und 500–1000 bei vorsorglichen Annäherungs- und Kontaktverboten sowie bei der Berichtigung von Zivilstandseinträgen (§ 11 Abs. 3).';
const bsRechtsmittel = (vf: Verfahren): EigenerTarif => {
  const summ = vf === 'summarisch';
  const berufung = { v: summ ? alsStaffel(BS_GEBUEHR_SUMMARISCH) : rahmenregel(GERICHTSKOSTEN.BS), nv: summ ? BS_GEBUEHR_SUMMARISCH : rahmenregel(GERICHTSKOSTEN_NV.BS) };
  const zusammen = { v: anteil(berufung.v, 100, 150), nv: anteil(berufung.nv, 100, 150) }; // ein- bis anderthalbfach: enthält die Berufung
  const norm = summ ? '§ 10' : '§ 5';
  return {
    gerichtskosten: gebuehr('BS', beide(`§ 12 (Berufung), § 13 (Beschwerde) i.V.m. ${norm}`), zusammen, (nv) => beideRechtsmittel(nv,
      `Ansätze der ersten Instanz (§ 12 mit ${norm}), ${summ ? rahmenText(BS_GEBUEHR_SUMMARISCH) : nv ? rahmenText(berufung.nv) : `je nach Streitwert ${rahmenText(berufung.v)}, mindestens 60 000`}`,
      'das Ein- bis Anderthalbfache dieser Ansätze (§ 13 Abs. 1)', BS_ANDERE_BESCHWERDEN,
      !nv && !summ && 'Verringert sich der Streitwert vor zweiter Instanz, zählt für die Berufung der noch strittige Betrag (§ 12 Abs. 2).',
      summ ? BS_ANDERE_SUMMARISCHE : `${BS_FAMILIE_GK} ${BS_MIETE_GK}`, BS_ERHOEHUNG, summ && SCHKG_RECHTSMITTEL),
    beideVermerk('BS', 'Gerichtskosten', '§§ 12 und 13 GGR', berufung.v, zusammen.v)),
    parteientschaedigung: {
      vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.BS, `§ 12 (i.V.m. ${summ ? '§ 7' : '§ 5'})`, bsHonorar(vf, 1 / 2, 2 / 3), satz(
        `Für Berufung und Beschwerde gegen Endentscheide in der Regel die Hälfte bis zwei Drittel der Ansätze für das erstinstanzliche Verfahren (§ 12 Abs. 1)${vf === 'vereinfacht' ? ', hier des vereinfachten Verfahrens: über 30 000 Streitwert um einen Drittel reduziert (§ 5 Abs. 2)' : summ ? ', hier des summarischen Verfahrens: ein Fünftel bis zwei Drittel von § 5 (§ 7 Abs. 1)' : ''}. Bei anderen Beschwerden gilt Zeitaufwand, 200–400 je Stunde (§ 12 Abs. 2 und § 19).`,
        summ && `Vor erster Instanz gilt für einzelne Verfahren ein eigenes Honorar; auch davon sind es die Hälfte bis zwei Drittel. ${BS_PE_ANDERE_SUMMARISCHE}`, !summ && BS_MIETE_PE, BS_PE_ZUSCHLAG)),
      nichtVermoegensrechtlich: mitHinweis(PARTEIENTSCHAEDIGUNG_NV.BS, 'Im Rechtsmittelverfahren gelten dieselben Grundsätze (§ 12).'),
      vermerk: (sw) => (summ && sw > 0 ? `BS, Parteientschädigung im Rechtsmittelverfahren: In betreibungsrechtlichen Sachen gilt stattdessen die Hälfte bis zwei Drittel von ${rahmenBei(BS_SCHKG_PE, sw)} (§§ 6 und 12 HoR).` : undefined),
    },
  };
};
const BS_ERSTE_GK = `${BS_FAMILIE_GK} ${BS_MIETE_GK}`;
const BS_TARIFE: EigeneTarife = {
  erstinstanz: {
    ordentlich: { gerichtskostenBasis: nurHinweis(BS_ERSTE_GK, BS_ERSTE_GK), honorarBasis: nurHinweis(BS_MIETE_PE, BS_MIETE_PE) },
    vereinfacht: {
      gerichtskostenBasis: nurHinweis(`${BS_TEILKLAGE} ${BS_ERSTE_GK}`, BS_ERSTE_GK),
      parteientschaedigung: {
        vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.BS, '§ 5 Abs. 1 und 2', bsHonorar('vereinfacht'), satz('Im vereinfachten Verfahren nach Art. 243 Abs. 2 ZPO ist das Grundhonorar bei einem Streitwert über 30 000 um einen Drittel reduziert (§ 5 Abs. 2); das ist eingerechnet. Bis 30 000 gilt es voll.', BS_MIETE_PE, BS_PE_ZUSCHLAG)),
        nichtVermoegensrechtlich: mitHinweis(PARTEIENTSCHAEDIGUNG_NV.BS, BS_MIETE_PE),
      },
    },
    summarisch: {
      gerichtskosten: gebuehr('BS', beide('§ 10 Abs. 1'), beide(BS_GEBUEHR_SUMMARISCH), () => satz('Ein Rahmen für alle summarischen Verfahren ohne eigenen Ansatz, unabhängig vom Streitwert.', BS_ANDERE_SUMMARISCHE, BS_ERHOEHUNG, SCHKG_ERSTE)),
      parteientschaedigung: {
        vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.BS, '§ 7 Abs. 1 (i.V.m. § 5)', bsHonorar('summarisch'), satz('Grundhonorar nach § 5, um einen Drittel bis vier Fünftel reduziert (§ 7 Abs. 1).', BS_PE_ANDERE_SUMMARISCHE, BS_PE_ZUSCHLAG)),
        nichtVermoegensrechtlich: mitHinweis(PARTEIENTSCHAEDIGUNG_NV.BS, BS_PE_NV_SUMMARISCH),
        vermerk: (sw) => (sw > 0 ? `BS, Parteientschädigung im summarischen Verfahren: In betreibungsrechtlichen Sachen gilt bei diesem Streitwert stattdessen ${rahmenBei(BS_SCHKG_PE, sw)} (§ 6 HoR).` : undefined),
      },
    },
  },
  rechtsmittel: jeVorinstanz(bsRechtsmittel),
};

// ─── Basel-Landschaft: GebT (SGS 170.31), Tarifordnung (SGS 178.112) ────────
const BL_FAMILIE = 'Ehescheidung, Ehetrennung, Eheungültigkeit und Auflösung eingetragener Partnerschaften: 200–15 000 (§ 8 Abs. 1 lit. i).';
const BL_SUMMARISCH = rahmen(100, 5000); // § 8 Abs. 1 lit. a und b
const BL_ANDERE_SUMMARISCHE = 'Eheschutz: 200–3000 (§ 8 Abs. 1 lit. h). Gerichtliches Verbot: 100–1000 (lit. d). Vollstreckung von Entscheiden und öffentlichen Urkunden: 100–1000 (§ 8 Abs. 2 lit. i). Kraftloserklärung: 100–3000 (§ 8 Abs. 2 lit. e). Andere summarische Endentscheide mit Streitwert können unter die Ansätze nach Streitwert fallen (§ 8 Abs. 1 lit. f) und dann höher liegen.';
const BL_ZEIT_SUMMARISCH = 'Bei vorsorglichen Massnahmen, provisorischen Handwerkerpfandrechten und vorsorglichen Gutachten gilt stattdessen Zeitaufwand, 200–350 je Stunde (§ 2 Abs. 1 und § 3 Abs. 1). Zeitaufwand gilt auch in betreibungsrechtlichen Verfahren wie Rechtsöffnung und Konkurseröffnung; dort ist ein Zuschlag von bis zu 2,5 % des Streitwerts möglich (§ 5).';
const BL_BESCHWERDE = rahmen(200, 10000); // § 9 Abs. 2 lit. a
const BL_PE_BERUFUNG = anteil(rahmenregel(PARTEIENTSCHAEDIGUNG.BL), 50, 100); // § 10
const BL_BESCHWERDE_ZEIT = 'Beschwerde: Honorar nach Zeitaufwand, 200–350 je Stunde (§ 2 Abs. 1 und § 3 Abs. 1).';
/** Unter 10 000 Streitwert steht nur die Beschwerde offen (Art. 308 Abs. 2 ZPO); sie wird nach Zeitaufwand entschädigt, nicht nach Streitwert. */
export const BL_PE_BESCHWERDE = tarif(PARTEIENTSCHAEDIGUNG.BL, '§ 2 Abs. 1 und § 3 Abs. 1', { typ: 'formel_extern', hinweis: BL_BESCHWERDE_ZEIT }, BL_BESCHWERDE_ZEIT);
const blRechtsmittel = (vf: Verfahren): EigenerTarif => {
  const summ = vf === 'summarisch';
  const v = summ ? alsStaffel(BL_SUMMARISCH) : rahmenregel(GERICHTSKOSTEN.BL);
  const nv = summ ? BL_SUMMARISCH : rahmenregel(GERICHTSKOSTEN_NV.BL);
  const zusammen = beideVermerk('BL', 'Gerichtskosten', '§ 9 GebT', v, alsStaffel(BL_BESCHWERDE));
  return {
    gerichtskosten: gebuehr('BL', beide('§ 9 (i.V.m. § 8)'), { v: { typ: 'staffel_rahmen', baender: [{ grenzeChf: 9999.99, minChf: 200, maxChf: 10000 }, ...(huelle(v, alsStaffel(BL_BESCHWERDE)) as Staffel).baender.filter((b) => b.grenzeChf >= 10000)] }, nv: huelle(nv, BL_BESCHWERDE) }, (ohne) => beideRechtsmittel(ohne,
      `Ansätze der ersten Instanz (§ 9 Abs. 1), ${summ ? `für vorsorgliche Massnahmen und Rechtsschutz in klaren Fällen ${rahmenText(BL_SUMMARISCH)}` : ohne ? rahmenText(nv) : `je nach Streitwert ${rahmenText(v)}`}`,
      `${rahmenText(BL_BESCHWERDE)} (§ 9 Abs. 2 lit. a)`,
      summ ? BL_ANDERE_SUMMARISCHE : BL_FAMILIE, BL_ERHOEHUNG, summ && SCHKG_RECHTSMITTEL),
    (sw) => (sw > 0 && sw < 10000
      ? `BL, Gerichtskosten im Rechtsmittelverfahren: Ausgewiesen ist die Beschwerde (§ 9 Abs. 2 lit. a GebT); unter 10 000 Streitwert steht die Berufung nicht offen (Art. 308 Abs. 2 ZPO). Waren vor erster Instanz zuletzt mindestens 10 000 verlangt und ist jetzt weniger strittig, kostet die Berufung bei diesem Betrag ${rahmenBei(v, sw)} (§ 9 Abs. 1 GebT).`
      : zusammen(sw))),
    parteientschaedigung: {
      vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.BL, '§ 10 (i.V.m. § 7)', BL_PE_BERUFUNG, satz(
        'Ausgewiesen ist der Rahmen der Berufung: ohne schriftliche Berufungsbegründung 50 %, mit einer solchen bis zu 100 % des Honorars nach § 7. Massgebend ist der Streitwert vor zweiter Instanz (§ 10). Bei Beschwerden gilt Zeitaufwand, 200–350 je Stunde (§ 2 Abs. 1 und § 3 Abs. 1).',
        summ && BL_ZEIT_SUMMARISCH)),
      nichtVermoegensrechtlich: PARTEIENTSCHAEDIGUNG_NV.BL,
      vermerk: (sw) => (sw >= 10000 ? 'BL, Parteientschädigung im Rechtsmittelverfahren: Ausgewiesen ist der Rahmen der Berufung (§ 10 Tarifordnung). Bei Beschwerden gilt Zeitaufwand, 200–350 je Stunde.'
        : sw > 0 ? `BL, Parteientschädigung im Rechtsmittelverfahren: Unter 10 000 Streitwert steht nur die Beschwerde offen (Art. 308 Abs. 2 ZPO); sie wird nach Zeitaufwand entschädigt, 200–350 je Stunde. Waren vor erster Instanz zuletzt mindestens 10 000 verlangt und ist jetzt weniger strittig, gilt für die Berufung bei diesem Betrag ${rahmenBei(BL_PE_BERUFUNG, sw)} (§ 10 Tarifordnung)${summ ? '; bei vorsorglichen Massnahmen und in betreibungsrechtlichen Verfahren gilt auch dort Zeitaufwand (§§ 2, 3 und 5)' : ''}.` : undefined),
    },
  };
};
const blErste: EigenerTarif = { gerichtskostenBasis: nurHinweis(BL_FAMILIE, '') };
const BL_TARIFE: EigeneTarife = {
  erstinstanz: {
    ordentlich: blErste,
    vereinfacht: blErste,
    summarisch: {
      gerichtskosten: gebuehr('BL', beide('§ 8 Abs. 1 lit. a und b'), beide(BL_SUMMARISCH), () => satz(
        'Ausgewiesen ist der Rahmen für vorsorgliche Massnahmen und Rechtsschutz in klaren Fällen; einen gemeinsamen Ansatz für alle summarischen Verfahren nennt der Tarif nicht.', BL_ANDERE_SUMMARISCHE, BL_ERHOEHUNG, SCHKG_ERSTE)),
      honorarBasis: nurHinweis(`Ausgewiesen ist auch im summarischen Verfahren das Honorar nach Streitwert. ${BL_ZEIT_SUMMARISCH}`, ''),
      vermerkParteientschaedigung: (sw) => (sw > 0 ? 'BL, Parteientschädigung im summarischen Verfahren: Bei vorsorglichen Massnahmen und in betreibungsrechtlichen Verfahren gilt statt dieses Rahmens Zeitaufwand, 200–350 je Stunde (§§ 2, 3 und 5 Tarifordnung).' : undefined),
    },
  },
  rechtsmittel: jeVorinstanz(blRechtsmittel),
};

// ─── Schaffhausen: JG (SHR 173.200) ─────────────────────────────────────────
// Art. 83 gilt «in jeder Instanz», summarisch höchstens die Hälfte (Abs. 2). Ohne Vermögensinteresse
// bestimmt das Gericht das Streitinteresse nach Ermessen (Art. 81 Abs. 2): kein Rahmen, den der
// Rechner nennen könnte. Honorar: Ermessen (Art. 86).
const SH_SUMMARISCH = anteil(rahmenregel(GERICHTSKOSTEN.SH), 0, 50);
const shGebuehr = (summarisch: boolean, rechtsmittel: boolean) => gebuehr('SH', { v: summarisch ? 'Art. 83 Abs. 2 (i.V.m. Abs. 1)' : 'Art. 83 Abs. 1', nv: `Art. 81 Abs. 2 (i.V.m. Art. 83${summarisch ? ' Abs. 2' : ''})` },
  { v: summarisch ? SH_SUMMARISCH : GERICHTSKOSTEN.SH.regel, nv: GERICHTSKOSTEN_NV.SH.regel }, (nv) => satz(
    rechtsmittel && 'Der Tarif gilt in jeder Instanz gleich, also auch für Berufung und Beschwerde (Art. 83 Abs. 1).',
    nv && SH_OHNE_STREITWERT,
    summarisch && `Im summarischen Verfahren höchstens die Hälfte des Betrags, der sich nach Art. 83 Abs. 1 ergibt${nv ? '' : '; eine Untergrenze nennt der Tarif dafür nicht'} (Art. 83 Abs. 2).`,
    !nv && !summarisch && 'Über 2 000 000 Streitwert 10 000 bis 5 % des Streitwerts.',
    summarisch && (rechtsmittel ? SCHKG_RECHTSMITTEL : SCHKG_ERSTE)),
  (sw) => (summarisch && sw > 0 ? 'SH, Gerichtskosten im summarischen Verfahren: Der Tarif nennt nur eine Obergrenze (Art. 83 Abs. 2 JG), darum beginnt der Rahmen bei 0.' : undefined));
const SH_TARIFE: EigeneTarife = {
  erstinstanz: { ordentlich: {}, vereinfacht: {}, summarisch: { gerichtskosten: shGebuehr(true, false) } },
  rechtsmittel: jeVorinstanz((vf) => ({ gerichtskosten: shGebuehr(vf === 'summarisch', true) })),
};

// ─── Aargau: GebührD (SAR 662.110), AnwT (SAR 291.150) ──────────────────────
// Gebühr und Honorar sind Formeln; Anteile am Honorar als Faktor (modifikatoren.ts).
const AG_FAMILIE_GK = 'Unterhalt und Vorsorgeausgleich gelten auch in der Scheidung als nicht vermögensrechtlich: 500–10 000; für das Güterrecht gilt der Streitwert (§ 7 Abs. 2–4).';
const AG_FAMILIE_PE = 'Unterhalt und Vorsorgeausgleich gelten auch in der Scheidung als nicht vermögensrechtlich: 1210–14 740; für das Güterrecht gilt der Streitwert (§ 3 Abs. 1 lit. b–d).';
const AG_BESCHWERDE = 'Beschwerde gegen einen prozessleitenden Entscheid oder ein Urteil der Schlichtungsbehörde: 200–1800 (§ 10 Abs. 2).';
const AG_GEBUEHR_SUMMARISCH = rahmen(500, 12000); // § 8
const AG_RECHTSMITTEL_GK = 'Für Berufung und Beschwerde gelten die Vorschriften des erstinstanzlichen Verfahrens (§ 10 Abs. 1).';
const AG_RECHTSMITTEL_PE = 'Im Rechtsmittelverfahren je nach Aufwand 50–100 % des Betrags, der sich nach den Regeln für das erstinstanzliche Verfahren ergibt (§ 8).';
const agErste: EigenerTarif = { gerichtskostenBasis: nurHinweis(AG_FAMILIE_GK, AG_FAMILIE_GK), honorarBasis: nurHinweis(AG_FAMILIE_PE, AG_FAMILIE_PE) };
const agRechtsmittel: EigenerTarif = {
  gerichtskosten: gebuehr('AG', { v: '§ 10 Abs. 1 (i.V.m. § 7 Abs. 1)', nv: '§ 10 Abs. 1 (i.V.m. § 7 Abs. 2)' }, { v: GERICHTSKOSTEN.AG.regel, nv: GERICHTSKOSTEN_NV.AG.regel }, () => satz(AG_RECHTSMITTEL_GK, AG_BESCHWERDE, AG_FAMILIE_GK, AG_ERHOEHUNG)),
  honorarBasis: anteilHonorar(`${AG_RECHTSMITTEL_PE} ${AG_FAMILIE_PE}`, '§ 8'),
};
const AG_TARIFE: EigeneTarife = {
  handelsgericht: {}, // wie ZH
  erstinstanz: {
    ordentlich: agErste,
    vereinfacht: agErste,
    summarisch: {
      gerichtskosten: gebuehr('AG', beide('§ 8'), beide(AG_GEBUEHR_SUMMARISCH), () => satz('Ein Rahmen für alle summarischen Verfahren, unabhängig vom Streitwert.', AG_ERHOEHUNG, SCHKG_ERSTE)),
      honorarBasis: anteilHonorar('Im summarischen Verfahren 25–100 % dieser Entschädigung; im Vollstreckungsverfahren 10–50 % (§ 3 Abs. 2).', '§ 3 Abs. 2', 'der Grundentschädigung'),
    },
  },
  rechtsmittel: {
    ordentlich: agRechtsmittel,
    vereinfacht: agRechtsmittel,
    summarisch: {
      gerichtskosten: gebuehr('AG', beide('§ 10 Abs. 1 (i.V.m. § 8)'), beide(AG_GEBUEHR_SUMMARISCH), () => satz(AG_RECHTSMITTEL_GK, AG_BESCHWERDE, AG_ERHOEHUNG, SCHKG_RECHTSMITTEL)),
      honorarBasis: anteilHonorar(`${AG_RECHTSMITTEL_PE} Vor erster Instanz galt im summarischen Verfahren 25–100 % der Grundentschädigung (§ 3 Abs. 2); davon ist hier ausgegangen. Nach einem Vollstreckungsverfahren (10–50 %) sind es zusammen 5–50 %.`, '§ 8 mit § 3 Abs. 2', 'der Grundentschädigung'),
    },
  },
};

// ─── Thurgau: VGG (RB 638.1), AnwT (RB 176.31) ──────────────────────────────
// ZSRG (RB 271.1) § 20 Abs. 2 und 3: Die Einzelrichterin oder der Einzelrichter beurteilt alle vereinfachten
// und summarischen Verfahren → § 8 VGG. § 26 Abs. 2: Das Obergericht entscheidet zu dritt; allein ein Mitglied
// nur über bestimmte Beschwerden im summarischen Verfahren (§ 40 Abs. 5 ZSRV, RB 271.11) → § 13 Abs. 1.
const TG_ZUSTAENDIG = 'Die Einzelrichterin oder der Einzelrichter des Bezirksgerichts beurteilt alle vereinfachten und summarischen Verfahren (Paragraf 20 Abs. 2 und 3 ZSRG, RB 271.1).';
const TG_SCHEIDUNG = 'Scheidung und Trennung auf gemeinsames Begehren mit umfassender Einigung: Ansätze des Bezirksgerichts (§ 8 Abs. 1 Ziff. 5 mit § 11), ohne Streitwert 300–20 000.';
const TG_LUECKE = 'Unter 2000 Streitwert nennt der Tarif des Obergerichts keinen Ansatz (§ 13 Abs. 1 Ziff. 1 VGG); die unterste Stufe beginnt bei 2000 und beträgt 500–1500. Der Rechner zeigt darunter deshalb keinen Betrag.';
/** § 13 Abs. 1 Ziff. 1 VGG; unter 2000 kein Ansatz. */
const TG_OBERGERICHT: Rahmenregel = { typ: 'staffel_rahmen', baender: [
  { grenzeChf: 1999.99, hinweis: TG_LUECKE },
  { grenzeChf: 8000, minChf: 500, maxChf: 1500 },
  { grenzeChf: 30000, minChf: 1000, maxChf: 3000 },
  { grenzeChf: 100000, minChf: 1500, maxChf: 4500 },
  { grenzeChf: 500000, minChf: 3000, maxChf: 12000 },
  { grenzeChf: 1000000, minChf: 10000, maxChf: 20000 },
  { grenzeChf: INF, minProzent: 1.5, maxProzent: 4.5 },
] };
const TG_PE_BASIS = rahmenregel(PARTEIENTSCHAEDIGUNG.TG);
/** Anteil des interpolierten Grundhonorars (§ 5 Abs. 2) in Franken; über 2 000 000 nennt der Tarif keine Interpolation. */
const tgInterpoliert = (sw: number): number | undefined => {
  const e = auswertenTarif(TG_PE_BASIS, sw);
  return e.deterministisch ? undefined : e.richtpunktChf;
};
const chfTeil = (chf: number, teil: number): string => zahlText(Math.round(chf * teil));
const TG_INTERPOLATION = 'vom Grundhonorar, das nach dem Streitwert interpoliert wird (§ 5 Abs. 2 AnwT)';
/** § 5 Abs. 1 beginnt mit «bis Fr. 2'000», ohne untere Grenze: dieselbe Annahme wie beim Richtpunkt (§8). */
const tgVorbehalt = (sw: number): string => `Bedeutung und Schwierigkeit der Sache werden zusätzlich berücksichtigt (§ 2 Abs. 2 AnwT).${sw <= 2000 ? ' Dabei ist angenommen, dass die unterste Stufe bei 0 beginnt; der Tarif nennt dafür keine Grenze.' : ''}`;
const tgSummarischVermerk = (verfahren: string): Vermerk => (sw) => {
  const basis = sw > 0 ? tgInterpoliert(sw) : undefined;
  return basis === undefined ? undefined : `TG, Parteientschädigung ${verfahren}: 10–60 % ${TG_INTERPOLATION}, sind bei diesem Streitwert ${chfTeil(basis, 0.1)}–${chfTeil(basis, 0.6)}. ${tgVorbehalt(sw)}`;
};
const tgRechtsmittelVermerk: Vermerk = (sw) => {
  const basis = sw > 0 ? tgInterpoliert(sw) : undefined;
  return basis === undefined ? undefined : `TG, Parteientschädigung im Rechtsmittelverfahren: Gerechnet ${TG_INTERPOLATION}, sind es bei diesem Streitwert ${chfTeil(basis, 1 / 2)} (Berufung mit einfachem Schriftenwechsel), ${chfTeil(basis, 2 / 3)} (Berufung mit doppeltem Schriftenwechsel oder Verhandlung) oder ${chfTeil(basis, 1 / 3)}–${chfTeil(basis, 1 / 2)} (Beschwerde). ${tgVorbehalt(sw)}`;
};
const TG_PE_SUMMARISCH = anteil(TG_PE_BASIS, 10, 60);
const TG_PE_NEUE_VERTRETUNG = 'Wird die Anwältin oder der Anwalt erst vor zweiter Instanz beigezogen, entfällt die Reduktion (§ 11 Abs. 3).';
const tgRechtsmittel = (vf: Verfahren): EigenerTarif => {
  const summ = vf === 'summarisch';
  return {
    gerichtskosten: {
      ...(summ
        ? gebuehr('TG', beide('§ 13 Abs. 1 Ziff. 4 (Obergericht)'), beide(rahmen(100, 20000)), () => satz('Gleicher Rahmen für Berufung und Beschwerde, unabhängig vom Streitwert. Entscheidet ein Mitglied des Obergerichts allein, gilt 200–20 000 (§ 13 Abs. 2); das kommt nur bei bestimmten Beschwerden vor, etwa gegen definitive Rechtsöffnungen und bei Rechtsschutz in klaren Fällen (Paragraf 40 Abs. 5 ZSRV, RB 271.11).', TG_ERHOEHUNG, SCHKG_RECHTSMITTEL))
        : gebuehr('TG', { v: '§ 13 Abs. 1 Ziff. 1 (Obergericht)', nv: '§ 13 Abs. 1 Ziff. 2 (Obergericht)' }, { v: TG_OBERGERICHT, nv: rahmen(500, 20000) }, (nv) => satz(
          'Eigener Tarif des Obergerichts; er gilt für Berufung und Beschwerde gleich.', !nv && 'Über 1 000 000 Streitwert 1,5–4,5 % des Streitwerts.', !nv && TG_LUECKE,
          'Beschwerde gegen einen prozessleitenden Entscheid: 100–5000 (§ 13 Abs. 1 Ziff. 5).', TG_ERHOEHUNG))),
      vermerk: (sw) => (!summ && sw > 0 && sw < 2000 ? `TG, Gerichtskosten im Rechtsmittelverfahren: ${TG_LUECKE}` : undefined),
    },
    parteientschaedigung: {
      vermoegensrechtlich: summ
        ? tarif(PARTEIENTSCHAEDIGUNG.TG, '§ 11 Abs. 4 (i.V.m. §§ 5 und 6)', TG_PE_SUMMARISCH, 'Nach einem summarischen Verfahren gelten vor zweiter Instanz dieselben Ansätze wie vor der ersten (§ 11 Abs. 4): 10–60 % des Grundhonorars nach § 5 (§ 6 Abs. 1).')
        : tarif(PARTEIENTSCHAEDIGUNG.TG, '§ 11 Abs. 2 (i.V.m. § 5)', anteil(TG_PE_BASIS, 100 / 3, 200 / 3), satz(
          'In der Regel ein Anteil am Grundhonorar nach § 5, bemessen nach dem, was noch im Streit liegt (§ 11 Abs. 1 und 2): Berufung mit einfachem Schriftenwechsel die Hälfte, mit doppeltem Schriftenwechsel oder Verhandlung zwei Drittel; Beschwerde ein Drittel bis die Hälfte. Ausgewiesen ist der Rahmen beider zusammen.', TG_PE_NEUE_VERTRETUNG)),
      nichtVermoegensrechtlich: mitHinweis(PARTEIENTSCHAEDIGUNG_NV.TG, 'Das gilt auch im Rechtsmittelverfahren (§ 12).'),
      vermerk: summ ? tgSummarischVermerk('nach einem summarischen Verfahren') : tgRechtsmittelVermerk,
    },
    vermerkAufKarte: true,
  };
};
const TG_TARIFE: EigeneTarife = {
  erstinstanz: {
    ordentlich: {},
    vereinfacht: { gerichtskosten: gebuehr('TG', beide('§ 8 Abs. 1 Ziff. 2 (Einzelrichter)'), beide(rahmen(200, 3000)), () => satz(TG_ZUSTAENDIG, 'Ein Rahmen, unabhängig vom Streitwert.', TG_SCHEIDUNG, TG_ERHOEHUNG)) },
    summarisch: {
      gerichtskosten: gebuehr('TG', beide('§ 8 Abs. 1 Ziff. 1 (Einzelrichter)'), beide(rahmen(100, 5000)), () => satz(TG_ZUSTAENDIG, 'Ein Rahmen, unabhängig vom Streitwert.', TG_ERHOEHUNG, SCHKG_ERSTE)),
      parteientschaedigung: {
        vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.TG, '§ 6 Abs. 1 (i.V.m. § 5)', TG_PE_SUMMARISCH, 'Im summarischen Verfahren 10–60 % des Grundhonorars nach § 5 (§ 6 Abs. 1).'),
        nichtVermoegensrechtlich: PARTEIENTSCHAEDIGUNG_NV.TG,
        vermerk: tgSummarischVermerk('im summarischen Verfahren'),
      },
      vermerkAufKarte: true,
    },
  },
  rechtsmittel: jeVorinstanz(tgRechtsmittel),
};

export const EIGENE_TARIFE_DEUTSCHSCHWEIZ: Partial<Record<KantonCode, EigeneTarife>> = {
  ZH: ZH_TARIFE,
  NW: NW_TARIFE,
  GL: GL_TARIFE,
  ZG: ZG_TARIFE,
  SO: SO_TARIFE,
  BS: BS_TARIFE,
  BL: BL_TARIFE,
  SH: SH_TARIFE,
  AG: AG_TARIFE,
  TG: TG_TARIFE,
};
