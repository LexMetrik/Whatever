// ─── Eigene Tarife je Verfahrensart und Rechtsmittel (RV-22) ────────────────
//
// Manche Kantone setzen für das vereinfachte und das summarische Verfahren sowie
// für Rechtsmittel EIGENE Frankenrahmen. Ein Faktor auf den ordentlichen Tarif
// (modifikatoren.ts) bildet das falsch ab. Ein Eintrag hier ERSETZT den Faktor;
// wo keiner steht, gilt weiter Tarif × Faktor. Stand 24.12.2026: LU, UR, OW
// (Teil a), SZ, SG, AI, AR, GR, BE (Teil b). 25.12.2026: VS; Handelsgericht BE und SG.
//
// Am amtlichen Wortlaut gelesen am 24.12.2026 (LexWork-API, je geltende Fassung,
// keine künftige Fassung angekündigt):
//  · LU  JusKV SRL 265, Fassung 1.1.2026: §§ 5–10, 31
//  · UR  GGebR RB 2.3232, Fassung 1.10.2023: Art. 5–9, 28, 29
//  · OW  GebOR GDB 134.15, Fassung 1.3.2015: Art. 9, 12, 14, 32, 35, 35a, 36;
//        Zuständigkeit GOG GDB 134.1, Fassung 1.4.2022: Art. 34 Abs. 1
//  · SZ  GebO SRSZ 173.111 (Blatt 1.2.2026): §§ 3, 33, 34; GebT SRSZ 280.411
//        (Blatt 1.1.2015): §§ 8–12; Zuständigkeit JG SRSZ 231.110: § 31 Abs. 2
//  · GR  VGZ BR 320.210, Fassung 1.1.2025: Art. 3–6, 11, 12; Zuständigkeit EGzZPO
//        BR 320.100, Fassung 1.1.2026: Art. 5, 7; GOG BR 173.000: Art. 38, 70
//  · BE  VKD BSG 161.12, Fassung 1.5.2026: Art. 36–42, 44–46; PKV BSG 168.811,
//        Fassung 1.1.2012: Art. 5, 7
//  · SG  GKV sGS 941.12, Fassung 1.7.2026: Art. 10, 11; HonO sGS 963.75, Fassung
//        1.1.2019: Art. 13–26; Zuständigkeit EG-ZPO sGS 961.2: Art. 6, 7, 11, 15, 16
//  · AI  GGV GS 173.810, Fassung 1.1.2024: Art. 10–13, 15; AnwHV GS 177.410, Fassung
//        1.1.2024: Art. 9–26; Zuständigkeit EG ZPO GS 270.000: Art. 4, 6, 7, 9
//  · AR  Gebührenordnung bGS 233.3, Fassung 1.12.2017: Art. 14–20; Anwaltstarif bGS
//        145.53, Fassung 1.1.2019: Art. 9–20; Zuständigkeit JG bGS 145.31: Art. 14, 24, 25
//  · VS  LTar/GTar RS 173.8, Fassung 1.1.2025, deutsch und französisch (gelesen 25.12.2026):
//        Art. 13, 16–19, 27, 29, 32–35
// Honorar GR: HV BR 310.250, Fassung 1.1.2027 (AGS 2026-004, gelesen 26.12.2026): Art. 3, 7; Übergang offen, im Hinweis genannt.
// Erlass, Quelle, Stand und Bemessungskriterien kommen aus dem Basistarif (§5);
// Prozent-Tarife werden aus dem Rahmen gerechnet, auf den die Norm verweist.
// Abnahme David offen (§7): nichts trägt 'geprüft'.

import { auswertenTarif, type TarifRegel } from '../../lib/tarif/staffel';
import type { KantonCode, KantonalerTarif } from './typen';
import { ERHOEHUNG_AI, ERHOEHUNG_NACH_STREITWERT, GERICHTSKOSTEN } from './gerichtskosten';
import { PARTEIENTSCHAEDIGUNG } from './parteientschaedigung';
import { GERICHTSKOSTEN_NV, PARTEIENTSCHAEDIGUNG_NV } from './nicht-vermoegensrechtlich';
import { BE_ERHOEHUNG, BE_SCHEIDUNG, GR_FAMILIE, SZ_GEBUEHR_ZUSCHLAG, SZ_HONORAR_MWST, SZ_HONORAR_ZUSCHLAG, VS_GUETERRECHT, VS_RECHTSBEISTAND, VS_VERDOPPELUNG, erhoehungAI, erhoehungAR, erhoehungSG, zahlText } from './hinweistexte';

const INF = Infinity;

/** Ein Tarif je Streitgegenstand: mit und ohne Vermögensinteresse. */
export interface TarifPaar {
  vermoegensrechtlich: KantonalerTarif;
  nichtVermoegensrechtlich: KantonalerTarif;
  /** Kurztext für Übersichten ohne Tarifhinweis (Kantonsvergleich, Instanzenzug),
   *  wo der Rahmen allein missverstanden würde (§8). Als Funktion, wenn er vom
   *  Streitwert abhängt (ohne Vermögensinteresse: 0). */
  vermerk?: Vermerk;
}
export type Vermerk = string | ((streitwertCHF: number) => string | undefined);
export const vermerkText = (v: Vermerk | undefined, streitwertCHF: number): string | undefined =>
  (typeof v === 'function' ? v(streitwertCHF) : v);
/** Zusatz zum Hinweis des Basistarifs, wo die Norm nur einen Prozentsatz darauf nennt
 *  (Faktor aus modifikatoren.ts). `anteilNorm`: Artikel, der den Prozentsatz trägt; fehlt er, gilt hier keiner.
 *  `anteilVon`: wovon die Norm den Prozentsatz rechnet, im Genitiv; fehlt es, vom Honorar erster Instanz. */
export interface BasisZusatz { hinweis: string; anteilNorm?: string; anteilVon?: string }
export interface BasisPaar { vermoegensrechtlich: BasisZusatz; nichtVermoegensrechtlich: BasisZusatz }
/** Fehlt ein Posten, gilt dafür der Basistarif (× Faktor aus modifikatoren.ts). */
export interface EigenerTarif {
  gerichtskosten?: TarifPaar;
  parteientschaedigung?: TarifPaar;
  gerichtskostenBasis?: BasisPaar;
  honorarBasis?: BasisPaar;
  /** Vermerke zu Posten, die beim Basistarif bleiben. */
  vermerkGerichtskosten?: Vermerk;
  vermerkParteientschaedigung?: Vermerk;
  /** Der Kanton verzichtet auf Gerichtskosten (Art. 116 ZPO) oder spricht keine Parteientschädigung: Norm und Grund. */
  kostenlos?: { gerichtskosten?: Vermerk; parteientschaedigung?: string };
  /** Vermerke auch in der Hinweisliste der Karte: Sie nennen Beträge, die neben dem ausgewiesenen Rahmen gelten können. */
  vermerkAufKarte?: true;
}
type JeVerfahren = Partial<Record<'ordentlich' | 'vereinfacht' | 'summarisch', EigenerTarif>>;
export interface EigeneTarife {
  erstinstanz: JeVerfahren;
  /** Schlüssel = Verfahrensart der VORINSTANZ (die Normen verweisen auf deren Rahmen). */
  rechtsmittel: JeVerfahren;
  /** Eigene Ansätze in Arbeits- und Mietsachen. Ein Posten, der hier fehlt, kommt aus den Einträgen oben. */
  jeMaterie?: Partial<Record<'arbeit' | 'miete_pacht', { erstinstanz: JeVerfahren; rechtsmittel: JeVerfahren }>>;
  /** Handelsgericht (Art. 6 ZPO); fehlt er, gilt dort der ordentliche Tarif erster Instanz. */
  handelsgericht?: EigenerTarif;
  /** Summarisches Verfahren vor der einzigen kantonalen Instanz (Art. 5 und 6 ZPO), wo der Kanton dafür eigene Gebühren kennt (RV-271). */
  einzigeInstanzSummarisch?: EinzigeInstanz;
}
/** Ob eine einzige Instanz entscheidet und worüber, fragt der Rechner nicht: Der Instanzenzug rechnet je Fall der Norm eine Summe,
 *  Kantonsvergleich und Instanzenzug nennen die Rahmen als Vermerk; auf der Karte stehen sie im Tarifhinweis. */
export interface EinzigeInstanz {
  faelle: { titel: string; gerichtskosten: TarifPaar }[];
  /** Fälle ohne eigene Summe (§8). */
  ohneSumme?: string;
  vermerkGerichtskosten: (nv: boolean) => string;
  /** Nur mit Vermögensinteresse. */
  vermerkParteientschaedigung?: string;
}

export type Rahmenregel = Extract<TarifRegel, { typ: 'rahmen' | 'staffel_rahmen' }>;

export const rahmenregel = (t: KantonalerTarif): Rahmenregel => {
  if (t.regel.typ !== 'rahmen' && t.regel.typ !== 'staffel_rahmen') throw new Error(`${t.kanton}: Rahmenregel erwartet, nicht ${t.regel.typ}.`);
  return t.regel;
};

/** Rahmen «von % bis % der Ansätze»: Untergrenze × von, Obergrenze × bis.
 *  `vonProzent` 0 = die Norm nennt keine Untergrenze. `mindestChf` hebt die
 *  Untergrenze an («jedenfalls nicht weniger als»). */
export function anteil(regel: Rahmenregel, vonProzent: number, bisProzent: number, mindestChf = 0): Rahmenregel {
  const unten = (chf: number) => Math.max(Math.round((chf * vonProzent) / 100), mindestChf);
  const oben = (prozent: number) => (prozent * bisProzent) / 100;
  const obenChf = (chf: number) => Math.round(oben(chf));
  if (regel.typ === 'rahmen') return { typ: 'rahmen', vonChf: unten(regel.vonChf), bisChf: obenChf(regel.bisChf) };
  return {
    typ: 'staffel_rahmen',
    baender: regel.baender.map((b) => ({
      grenzeChf: b.grenzeChf,
      ...(vonProzent === 0 ? { minChf: 0 }
        : b.minProzent != null ? { minProzent: (b.minProzent * vonProzent) / 100 }
        : { minChf: unten(b.minChf as number) }),
      ...(b.maxProzent != null ? { maxProzent: oben(b.maxProzent) } : { maxChf: obenChf(b.maxChf as number) }),
      ...(b.maxZuschlagProzent !== undefined ? { maxZuschlagProzent: oben(b.maxZuschlagProzent) } : {}),
      ...(b.mindestChf !== undefined ? { mindestChf: unten(b.mindestChf) } : {}),
      ...(b.hoechstChf !== undefined ? { hoechstChf: obenChf(b.hoechstChf) } : {}),
      ...(b.hinweis ? { hinweis: b.hinweis } : {}),
    })),
  };
}

/** Hülle zweier Rahmen: tiefste Unter- bis höchste Obergrenze, je Band beider Staffeln.
 *  Für Fälle, in denen zwei Normen in Frage kommen und der Rechner nicht weiss, welche gilt (§8). */
export function huelle(a: Rahmenregel, b: Rahmenregel): Rahmenregel {
  if (a.typ === 'rahmen' && b.typ === 'rahmen') return rahmen(Math.min(a.vonChf, b.vonChf), Math.max(a.bisChf, b.bisChf));
  if (a.typ !== 'staffel_rahmen' || b.typ !== 'staffel_rahmen') throw new Error('Hülle: zwei Rahmen oder zwei Staffeln erwartet.');
  const grenzen = [...new Set([...a.baender, ...b.baender].map((x) => x.grenzeChf))].sort((x, y) => x - y);
  return {
    typ: 'staffel_rahmen',
    baender: grenzen.map((grenzeChf, i) => {
      const beide = [a, b].map((s) => s.baender.find((x) => grenzeChf <= x.grenzeChf)!);
      const prozent = Math.max(...beide.map((x) => x.maxProzent ?? 0));
      const fest = Math.max(...beide.map((x) => x.maxChf ?? 0));
      const bandUnten = grenzen[i - 1] ?? 0;
      // Treffen Franken und Prozent zusammen, muss im ganzen Band dieselbe Seite die äussere sein.
      const prozentVorn = prozent > 0 && fest <= (prozent * bandUnten) / 100;
      if (fest > 0 && prozent > 0 && !prozentVorn && fest < (prozent * grenzeChf) / 100) throw new Error(`Hülle: Obergrenze im Band bis ${grenzeChf} nicht eindeutig.`);
      const minFest = beide.flatMap((x) => (x.minChf != null ? [x.minChf] : []));
      const minProzent = beide.flatMap((x) => (x.minProzent != null ? [x.minProzent] : []));
      if (minFest.length === 0 || minProzent.some((p) => (p * bandUnten) / 100 < Math.min(...minFest))) throw new Error(`Hülle: Untergrenze im Band bis ${grenzeChf} nicht eindeutig.`);
      const hinweis = beide.find((x) => x.hinweis)?.hinweis;
      return {
        grenzeChf,
        minChf: Math.min(...minFest),
        ...(prozentVorn || fest === 0 ? { maxProzent: prozent } : { maxChf: fest }),
        ...(hinweis ? { hinweis } : {}),
      };
    }),
  };
}

const komma = (p: number): string => String(Math.round(p * 100) / 100).replace('.', ',');
/** Rahmen als Hinweistext, aus denselben Daten wie die Rechnung (§5). */
export const rahmenText = (r: Rahmenregel): string => r.typ === 'rahmen'
  ? `${zahlText(r.vonChf)}–${zahlText(r.bisChf)}`
  : r.baender.map((b, i) => {
    const vor = r.baender[i - 1]?.grenzeChf;
    const wo = b.grenzeChf === INF ? (vor !== undefined && vor % 1 !== 0 ? `ab ${zahlText(Math.ceil(vor))}` : 'darüber')
      : b.grenzeChf % 1 !== 0 ? `unter ${zahlText(Math.ceil(b.grenzeChf))}`
      : vor !== undefined && vor % 1 !== 0 && Math.ceil(vor) === b.grenzeChf ? `genau ${zahlText(b.grenzeChf)}` : `bis ${zahlText(b.grenzeChf)}`;
    if (b.minProzent != null) return `${wo}: ${komma(b.minProzent)} bis ${komma(b.maxProzent as number)} % des Streitwerts`;
    return `${wo}: ${zahlText(b.minChf as number)}${b.maxProzent != null ? ` bis ${komma(b.maxProzent)} % des Streitwerts` : `–${zahlText(b.maxChf as number)}${b.maxZuschlagProzent !== undefined ? ` plus ${komma(b.maxZuschlagProzent)} % des Streitwerts` : ''}`}`;
  }).join('; ');

export const tarif = (basis: KantonalerTarif, artikel: string, regel: TarifRegel, hinweis?: string): KantonalerTarif =>
  ({ ...basis, artikel, regel, hinweis, verifiziert: 'recherche' });

export const rahmen = (vonChf: number, bisChf: number): Extract<TarifRegel, { typ: 'rahmen' }> => ({ typ: 'rahmen', vonChf, bisChf });

/** Basistarif unverändert, nur mit ergänztem Hinweis. */
export const mitHinweis = (basis: KantonalerTarif, zusatz: string): KantonalerTarif =>
  ({ ...basis, hinweis: [basis.hinweis, zusatz].filter(Boolean).join(' ') });

// Welches Rechtsmittel offensteht, weiss der Rechner nicht (Art. 308, 309, 319 ZPO).
const RM_NUR_BESCHWERDE = 'Nur die Beschwerde steht offen gegen Entscheide des Vollstreckungsgerichts und in den SchKG-Sachen nach Art. 309 ZPO, namentlich Rechtsöffnung und Arrest. Gegen prozessleitende Verfügungen ist sie nur in den vom Gesetz bestimmten Fällen zulässig oder wenn ein nicht leicht wiedergutzumachender Nachteil droht (Art. 319 lit. b ZPO).';
const RM_BERUFUNG_AB = 'Die Berufung setzt voraus, dass die zuletzt aufrechterhaltenen Rechtsbegehren vor erster Instanz mindestens 10 000 betrugen (Art. 308 Abs. 2 ZPO); der noch streitige Betrag ist dafür nicht massgebend. Sonst bleibt die Beschwerde.';

// ─── Luzern: JusKV (SRL 265) ────────────────────────────────────────────────
const LU_GK = {
  ordentlich: { v: rahmenregel(GERICHTSKOSTEN.LU), nv: rahmenregel(GERICHTSKOSTEN_NV.LU), norm: '§ 5' },
  vereinfacht: {
    norm: '§ 6',
    nv: rahmen(500, 5000), // § 6 Abs. 1
    v: { typ: 'staffel_rahmen', baender: [ // § 6 Abs. 2 lit. a–e
      { grenzeChf: 30000, minChf: 500, maxChf: 3000 },
      { grenzeChf: 50000, minChf: 1000, maxChf: 3500 },
      { grenzeChf: 100000, minChf: 2000, maxChf: 5000 },
      { grenzeChf: 200000, minChf: 2500, maxChf: 8000 },
      { grenzeChf: INF, minChf: 3000, maxChf: 10000 },
    ] } as Rahmenregel,
  },
  summarisch: {
    norm: '§ 7',
    nv: rahmen(300, 4000), // § 7 Abs. 1
    v: { typ: 'staffel_rahmen', baender: [ // § 7 Abs. 2 lit. a/b
      { grenzeChf: 100000, minChf: 300, maxChf: 5000 },
      { grenzeChf: INF, minChf: 2000, maxChf: 10000 },
    ] } as Rahmenregel,
  },
};

/** § 8 Abs. 1–3 (Verfahren nach Art. 271–307 ZPO); Abs. 4: im summarischen Verfahren gilt § 7.
 *  `prozent`: Honorar als Anteil dieser Gebühr (§ 31). */
const luFamilie = (prozent?: [number, number]): string => {
  const ansatz = (vonChf: number, bisChf: number, abs: number) => prozent
    ? `${rahmenText(anteil(rahmen(vonChf, bisChf), ...prozent))} (${prozent[0]}–${prozent[1]} % der Gebühr nach § 8 Abs. ${abs})`
    : `${rahmenText(rahmen(vonChf, bisChf))} (§ 8 Abs. ${abs})`;
  return `Familienrechtliche Klagen, unabhängig vom Streitwert: Scheidungsverfahren sowie Auflösung und Ungültigkeit der eingetragenen Partnerschaft ${ansatz(1000, 10000, 1)}; selbständige Klagen über Unterhalt und andere Kinderbelange ${ansatz(500, 5000, 3)}. Werden bei der Scheidung güterrechtliche oder bei der eingetragenen Partnerschaft vermögensrechtliche Ansprüche über 100 000 geltend gemacht, ${prozent ? 'gilt dieser Anteil an den Ansätzen' : 'gelten die Ansätze'} von § 5 Abs. 2 lit. c–h (§ 8 Abs. 2).`;
};
const luOrdentlich: EigenerTarif = {
  gerichtskosten: { vermoegensrechtlich: mitHinweis(GERICHTSKOSTEN.LU, luFamilie()), nichtVermoegensrechtlich: mitHinweis(GERICHTSKOSTEN_NV.LU, luFamilie()) },
  parteientschaedigung: { vermoegensrechtlich: mitHinweis(PARTEIENTSCHAEDIGUNG.LU, luFamilie([75, 150])), nichtVermoegensrechtlich: mitHinweis(PARTEIENTSCHAEDIGUNG_NV.LU, luFamilie([75, 150])) },
};

/** § 31 Abs. 1: 75–150 % der Gebühr nach den §§ 4–8. */
const luErste = (vf: 'vereinfacht' | 'summarisch'): EigenerTarif => {
  const g = LU_GK[vf];
  const familie = vf === 'vereinfacht';
  const pe = (basis: KantonalerTarif, regel: Rahmenregel, abs: string) =>
    tarif(basis, `§ 31 Abs. 1 (i.V.m. ${g.norm} ${abs})`, anteil(regel, 75, 150), `Honorar = 75–150 % der Gerichtsgebühr nach ${g.norm}.${familie ? ` ${luFamilie([75, 150])}` : ''}`);
  return {
    gerichtskosten: {
      vermoegensrechtlich: tarif(GERICHTSKOSTEN.LU, `${g.norm} Abs. 2`, g.v, familie ? luFamilie() : undefined),
      nichtVermoegensrechtlich: tarif(GERICHTSKOSTEN_NV.LU, `${g.norm} Abs. 1`, g.nv, familie ? luFamilie() : undefined),
    },
    parteientschaedigung: {
      vermoegensrechtlich: pe(PARTEIENTSCHAEDIGUNG.LU, g.v, 'Abs. 2'),
      nichtVermoegensrechtlich: pe(PARTEIENTSCHAEDIGUNG_NV.LU, g.nv, 'Abs. 1'),
    },
  };
};

/** §§ 9/10: gleicher Rahmen wie Vorinstanz; § 31 Abs. 2: 50–120 % dieser Gebühr. */
const luRechtsmittel = (vf: keyof typeof LU_GK): EigenerTarif => {
  const g = LU_GK[vf];
  const familie = (prozent?: [number, number]) => (vf === 'summarisch' ? '' : ` ${luFamilie(prozent)}`);
  const gk = (basis: KantonalerTarif, regel: Rahmenregel, abs: string, zusatz = '') =>
    tarif(basis, `§ 9 (Berufung), § 10 (Beschwerde) i.V.m. ${g.norm} ${abs}`, regel, `Gleicher Gebührenrahmen wie vor der Vorinstanz.${zusatz}${familie()}`);
  const pe = (basis: KantonalerTarif, regel: Rahmenregel, abs: string, zusatz = '') =>
    tarif(basis, `§ 31 Abs. 2 (i.V.m. §§ 9/10 und ${g.norm} ${abs})`, anteil(regel, 50, 120), `Honorar = 50–120 % der Gerichtsgebühr im Rechtsmittelverfahren.${zusatz}${familie([50, 120])}`);
  const streitwert = ' Als Streitwert gilt der in zweiter Instanz noch streitige Betrag (§ 3 Abs. 3).';
  return {
    gerichtskosten: {
      vermoegensrechtlich: gk(GERICHTSKOSTEN.LU, g.v, 'Abs. 2', streitwert),
      nichtVermoegensrechtlich: gk(GERICHTSKOSTEN_NV.LU, g.nv, 'Abs. 1'),
    },
    parteientschaedigung: {
      vermoegensrechtlich: pe(PARTEIENTSCHAEDIGUNG.LU, g.v, 'Abs. 2', streitwert),
      nichtVermoegensrechtlich: pe(PARTEIENTSCHAEDIGUNG_NV.LU, g.nv, 'Abs. 1'),
    },
  };
};

// ─── Uri: GGebR (RB 2.3232) ─────────────────────────────────────────────────
const UR_LUECKE = 'Für einen Streitwert von genau 10 000 nennt Art. 6 Abs. 2 keinen Ansatz (lit. a «weniger als», lit. b «über»); ausgewiesen ist dort der Rahmen beider Stufen.';
const UR_FAMILIE_GK = 'Familienrechtliche Verfahren, auch summarische: 500–10 000 (Art. 8).';
const UR_FAMILIE_PE = 'Familienrechtliche Verfahren, auch summarische: 1000–10 000 (Art. 28 Abs. 3).';
const UR_FAMILIE_PE_RM = 'Familienrechtliche Verfahren, auch summarische: bis zu 60 % von 1000–10 000 (Art. 28 Abs. 3).';
const UR_GK = {
  // Art. 5; das Basisband bis 30 000 ist materiell Art. 6 (siehe gerichtskosten.ts).
  ordentlich: { v: rahmenregel(GERICHTSKOSTEN.UR), nv: rahmenregel(GERICHTSKOSTEN_NV.UR), normV: 'Art. 5 Abs. 2 (bis 30 000 Art. 6)', normNv: 'Art. 5 Abs. 1', hinweisV: '' },
  vereinfacht: {
    normV: 'Art. 6 Abs. 2', normNv: 'Art. 6 Abs. 1', hinweisV: UR_LUECKE,
    nv: rahmen(200, 5000), // Art. 6 Abs. 1
    v: { typ: 'staffel_rahmen', baender: [ // Art. 6 Abs. 2 lit. a–c
      { grenzeChf: 9999.99, minChf: 300, maxChf: 2500, hinweis: 'Streitwert unter CHF 10’000; Festsetzung im Ermessen der Behörde.' },
      { grenzeChf: 10000, minChf: 300, maxChf: 5000, hinweis: UR_LUECKE },
      { grenzeChf: 30000, minChf: 1000, maxChf: 5000 },
      { grenzeChf: INF, minChf: 3000, maxChf: 10000 },
    ] } as Rahmenregel,
  },
  // Art. 7: ein Rahmen, ohne Unterscheidung nach Streitwert oder Streitgegenstand
  summarisch: { normV: 'Art. 7', normNv: 'Art. 7', hinweisV: '', v: rahmen(200, 20000), nv: rahmen(200, 20000) },
};

/** Art. 28 Abs. 4: maximal 50 % des Maximalansatzes nach Abs. 1 und 2. */
const urSummarischPe = (t: KantonalerTarif): Rahmenregel => anteil(rahmenregel(t), 0, 50);
const urPe = {
  ordentlich: { v: rahmenregel(PARTEIENTSCHAEDIGUNG.UR), nv: rahmenregel(PARTEIENTSCHAEDIGUNG_NV.UR), normV: 'Art. 28 Abs. 1', normNv: 'Art. 28 Abs. 2' },
  // Art. 28 Abs. 1/2 gilt für alle erstinstanzlichen Verfahren ausser Abs. 3/4, also auch für das vereinfachte.
  vereinfacht: { v: rahmenregel(PARTEIENTSCHAEDIGUNG.UR), nv: rahmenregel(PARTEIENTSCHAEDIGUNG_NV.UR), normV: 'Art. 28 Abs. 1', normNv: 'Art. 28 Abs. 2' },
  summarisch: { v: urSummarischPe(PARTEIENTSCHAEDIGUNG.UR), nv: urSummarischPe(PARTEIENTSCHAEDIGUNG_NV.UR), normV: 'Art. 28 Abs. 4', normNv: 'Art. 28 Abs. 4' },
};

const urGkErste = (vf: 'vereinfacht' | 'summarisch'): TarifPaar => ({
  vermoegensrechtlich: tarif(GERICHTSKOSTEN.UR, UR_GK[vf].normV, UR_GK[vf].v, [UR_GK[vf].hinweisV, UR_FAMILIE_GK].filter(Boolean).join(' ')),
  nichtVermoegensrechtlich: tarif(GERICHTSKOSTEN_NV.UR, UR_GK[vf].normNv, UR_GK[vf].nv, UR_FAMILIE_GK),
});

/** Art. 28 Abs. 1/2, ordentliches und vereinfachtes Verfahren (Abs. 3 nennt der Basishinweis ohne Streitwert schon). */
const urPeErste: TarifPaar = {
  vermoegensrechtlich: mitHinweis(PARTEIENTSCHAEDIGUNG.UR, UR_FAMILIE_PE),
  nichtVermoegensrechtlich: PARTEIENTSCHAEDIGUNG_NV.UR,
};

/** Art. 9: gleicher Rahmen wie Vorinstanz; Art. 29 Abs. 1: bis zu 60 % der Ansätze von Art. 28. */
const urRechtsmittel = (vf: keyof typeof UR_GK): EigenerTarif => {
  const g = UR_GK[vf];
  const p = urPe[vf];
  const gleich = 'Gleicher Gebührenrahmen wie vor der Vorinstanz.';
  const peHinweis = 'Bis zu 60 % der Ansätze von Art. 28, wenn die bisherige Anwältin oder der bisherige Anwalt das Verfahren führt; nur diesen Fall regelt Art. 29. Keine Untergrenze im Tarif.';
  const text = (...teile: string[]) => teile.filter(Boolean).join(' ');
  return {
    gerichtskosten: {
      vermoegensrechtlich: tarif(GERICHTSKOSTEN.UR, `Art. 9 i.V.m. ${g.normV}`, g.v, text(gleich, 'Verringert sich der Streitwert, zählt der noch strittige Betrag (Art. 9 Abs. 2).', g.hinweisV, UR_FAMILIE_GK)),
      nichtVermoegensrechtlich: tarif(GERICHTSKOSTEN_NV.UR, `Art. 9 i.V.m. ${g.normNv}`, g.nv, text(gleich, UR_FAMILIE_GK)),
    },
    parteientschaedigung: {
      vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.UR, `Art. 29 i.V.m. ${p.normV}`, anteil(p.v, 0, 60), text(peHinweis, 'Verringert sich der Streitwert, zählt der noch strittige Betrag (Art. 29 Abs. 2).', UR_FAMILIE_PE_RM)),
      nichtVermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG_NV.UR, `Art. 29 i.V.m. ${p.normNv}`, anteil(p.nv, 0, 60), text(peHinweis, UR_FAMILIE_PE_RM)),
      vermerk: 'UR, Parteientschädigung im Rechtsmittelverfahren: Der Tarif nennt nur eine Obergrenze (Art. 29 GGebR), darum beginnt der Rahmen bei 0.',
    },
  };
};

// ─── Obwalden: GebOR (GDB 134.15) ───────────────────────────────────────────
// GOG (GDB 134.1) Art. 34 Abs. 1 lit. a/b: das Kantonsgerichtspräsidium trifft alle
// erstinstanzlichen Entscheide im vereinfachten UND im summarischen Verfahren →
// Gebühr nach Art. 9 GebOR. Ordentliches Verfahren: Kantonsgericht, Art. 12.
// Lit. c–f weisen dem Präsidium auch Scheidungssachen ausserhalb dieser Verfahren zu;
// das kann der Rechner nicht erkennen, der Hinweis legt es offen.
const OW_UEBERLAPPUNG = 'Streitwert genau 100 000: Art. 9 Abs. 1 Ziff. 2 lit. c und d nennen beide diesen Betrag; ausgewiesen ist dort der Rahmen beider Stufen.';
const OW_PRAESIDIUM = {
  nv: rahmen(100, 5000), // Art. 9 Abs. 1 Ziff. 1
  v: { typ: 'staffel_rahmen', baender: [ // Art. 9 Abs. 1 Ziff. 2 lit. a–e
    { grenzeChf: 30000, minChf: 100, maxChf: 3000 },
    { grenzeChf: 50000, minChf: 200, maxChf: 3500 },
    { grenzeChf: 99999.99, minChf: 300, maxChf: 4000, hinweis: 'Streitwert über CHF 50’000 und unter CHF 100’000; Festsetzung im Ermessen der Behörde.' },
    { grenzeChf: 100000, minChf: 300, maxChf: 7500, hinweis: OW_UEBERLAPPUNG },
    { grenzeChf: 300000, minChf: 500, maxChf: 7500 },
    { grenzeChf: INF, minChf: 1000, maxProzent: 2.5 },
  ] } as Rahmenregel,
};
const OW_ZUSTAENDIG = 'Das Kantonsgerichtspräsidium entscheidet alle vereinfachten und summarischen Verfahren (Art. 34 Abs. 1 lit. a und b GOG, GDB 134.1).';
const OW_FAMILIE_PRAESIDIUM = 'namentlich bei Scheidungen mit vollständiger Einigung und bei der Abänderung rechtskräftig entschiedener Scheidungsfolgen (Art. 34 Abs. 1 lit. c, d und f GOG, GDB 134.1)';
const OW_GUETERRECHT = 'Sind güterrechtliche Ansprüche über 50 000 strittig, können zum Tarif des Kantonsgerichts die Ansätze nach Streitwert hinzugerechnet werden (Art. 12 Abs. 2).';
const OW_FAMILIE = `Familienrechtliche Streitigkeiten, unabhängig vom Streitwert: ${rahmenText(OW_PRAESIDIUM.nv)} (Art. 9 Abs. 1 Ziff. 1).`;
// Ohne Vermögensinteresse zeigt «ordentlich» den Tarif des Kantonsgerichts; für Präsidiums-Entscheide stimmt er nicht (§8).
const owPraesidiumSatz = (nv: boolean) => (nv ? `${OW_FAMILIE_PRAESIDIUM}; der ausgewiesene Rahmen gilt dann nicht` : OW_FAMILIE_PRAESIDIUM);
const owFamilieOrdentlich = (nv: boolean) => `Familienrechtliche Streitigkeiten, unabhängig vom Streitwert: ${rahmenText(rahmenregel(GERICHTSKOSTEN_NV.OW))} vor dem Kantonsgericht (Art. 12 Abs. 2); ${rahmenText(OW_PRAESIDIUM.nv)}, wenn das Kantonsgerichtspräsidium entscheidet (Art. 9 Abs. 1 Ziff. 1), ${owPraesidiumSatz(nv)}. ${OW_GUETERRECHT}`;
const owOrdentlich: TarifPaar = {
  vermoegensrechtlich: mitHinweis(GERICHTSKOSTEN.OW, owFamilieOrdentlich(false)),
  nichtVermoegensrechtlich: mitHinweis(GERICHTSKOSTEN_NV.OW, owFamilieOrdentlich(true)),
};
const owGkErste: TarifPaar = {
  vermoegensrechtlich: tarif(GERICHTSKOSTEN.OW, 'Art. 9 Abs. 1 Ziff. 2 (Kantonsgerichtspräsidium)', OW_PRAESIDIUM.v, `${OW_ZUSTAENDIG} Über 300 000: 1000 bis 2,5 % des Streitwerts. ${OW_UEBERLAPPUNG} ${OW_FAMILIE}`),
  nichtVermoegensrechtlich: tarif(GERICHTSKOSTEN_NV.OW, 'Art. 9 Abs. 1 Ziff. 1 (Kantonsgerichtspräsidium)', OW_PRAESIDIUM.nv, OW_ZUSTAENDIG),
};
const OW_EHE = 'In Ehe- und Vaterschaftsprozessen sowie in Prozessen über die Änderung von Scheidungs- und Trennungsurteilen beträgt die Gebühr vor erster Instanz 1200–10 000; werden güterrechtliche Ansprüche über 50 000 geltend gemacht, gelten die höheren Ansätze nach Streitwert (Art. 35 Abs. 2).';
/** Art. 35, ordentliches und vereinfachtes Verfahren (Abs. 2 nennt der Basishinweis ohne Streitwert schon). */
const owPeErste: TarifPaar = {
  vermoegensrechtlich: mitHinweis(PARTEIENTSCHAEDIGUNG.OW, OW_EHE),
  nichtVermoegensrechtlich: PARTEIENTSCHAEDIGUNG_NV.OW,
};
const OW_SEHR_HOCH = 'Bei einem sehr hohen Streit- oder Interessenwert kann die Gebühr bis auf höchstens 15 000 erhöht werden; ab welchem Wert das gilt, sagt der Tarif nicht.';
const owPeSummarisch: TarifPaar = {
  vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.OW, 'Art. 35a', rahmen(400, 5000), OW_SEHR_HOCH),
  nichtVermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG_NV.OW, 'Art. 35a', rahmen(400, 5000), OW_SEHR_HOCH),
};

/** Art. 14 Abs. 1 Ziff. 1: Beschwerde ans Obergericht, eigene Staffel. */
const OW_BESCHWERDE = {
  nv: rahmen(200, 5000), // lit. a
  v: { typ: 'staffel_rahmen', baender: [ // lit. b–f
    { grenzeChf: 30000, minChf: 300, maxChf: 3000 },
    { grenzeChf: 50000, minChf: 1000, maxChf: 4000 },
    { grenzeChf: 100000, minChf: 1500, maxChf: 5000 },
    { grenzeChf: 300000, minChf: 2000, maxChf: 7500 },
    { grenzeChf: INF, minChf: 2500, maxProzent: 2.5 },
  ] } as Rahmenregel,
};
const OW_STREITWERT = 'Ob für die Gerichtsgebühr der ursprüngliche oder der noch streitige Betrag zählt, sagt Art. 14 nicht (beim Honorar zählt der noch streitige, Art. 36).';

/** Art. 14 Abs. 1: Berufung 70–100 % des Tarifs der Vorinstanz (Ziff. 2), Beschwerde
 *  eigene Staffel (Ziff. 1). Welches Rechtsmittel offensteht, weiss der Rechner nicht:
 *  Art. 308 Abs. 2 ZPO stellt auf die vor erster Instanz zuletzt aufrechterhaltenen
 *  Rechtsbegehren ab, Art. 309 ZPO auf die Sache. Darum die Hülle beider Rahmen; der
 *  Hinweis nennt beide einzeln und wann sie gelten.
 *  Art. 36: Anwaltsgebühr 20–100 % der erstinstanzlichen, mindestens CHF 500, ohne
 *  Unterscheidung nach Rechtsmittel. */
const owRechtsmittel = (vf: 'ordentlich' | 'vereinfacht' | 'summarisch'): EigenerTarif => {
  const berufungV = anteil(vf === 'ordentlich' ? rahmenregel(GERICHTSKOSTEN.OW) : OW_PRAESIDIUM.v, 70, 100);
  const berufungNv = anteil(vf === 'ordentlich' ? rahmenregel(GERICHTSKOSTEN_NV.OW) : OW_PRAESIDIUM.nv, 70, 100);
  const vorinstanz = vf === 'ordentlich' ? 'Art. 12' : 'Art. 9';
  const gkHinweis = (berufung: Rahmenregel, beschwerde: Rahmenregel, ...weitere: string[]) => [
    'Ausgewiesen ist der Rahmen von Berufung und Beschwerde zusammen, denn der Tarif unterscheidet sie.',
    `Berufung, 70–100 % des Tarifs der Vorinstanz (Ziff. 2): ${rahmenText(berufung)}.`,
    `Beschwerde (Ziff. 1): ${rahmenText(beschwerde)}.`,
    ...weitere, RM_NUR_BESCHWERDE,
  ].join(' ');
  const peV = vf === 'summarisch' ? owPeSummarisch.vermoegensrechtlich : PARTEIENTSCHAEDIGUNG.OW;
  const peNv = vf === 'summarisch' ? owPeSummarisch.nichtVermoegensrechtlich : PARTEIENTSCHAEDIGUNG_NV.OW;
  const peNorm = vf === 'summarisch' ? 'Art. 35a' : 'Art. 35';
  const peHinweis = (zusatz: string) => ['20–100 % der für das Verfahren vor erster Instanz zulässigen Gebühr, jedenfalls nicht weniger als 500.', zusatz, vf === 'summarisch' ? OW_SEHR_HOCH : ''].filter(Boolean).join(' ');
  const ehesachen = vf === 'summarisch' ? '' : `Ausgegangen wird von Art. 35 Abs. 2: ${OW_EHE} Für andere Streitigkeiten ohne Streitwert nennt der Tarif keinen Ansatz, dort gilt Ermessen (Art. 32 Abs. 2).`;
  // Familienrecht: Berufung nach dem Tarif der Behörde, die entschieden hat (Art. 9 Abs. 1 Ziff. 1 bzw. Art. 12 Abs. 2).
  const praesidium = rahmenText(anteil(OW_PRAESIDIUM.nv, 70, 100));
  const beschwerdeFamilie = `Beschwerde ${rahmenText(OW_BESCHWERDE.nv)} (Ziff. 1 lit. a)`;
  const familie = (nv: boolean) => vf === 'ordentlich'
    ? `Familienrechtliche Streitigkeiten, unabhängig vom Streitwert: ${beschwerdeFamilie}; Berufung ${rahmenText(berufungNv)} gegen Entscheide des Kantonsgerichts (70–100 % von Art. 12 Abs. 2) und ${praesidium}, wenn das Kantonsgerichtspräsidium entschieden hat (70–100 % von Art. 9 Abs. 1 Ziff. 1), ${owPraesidiumSatz(nv)}. ${OW_GUETERRECHT}`
    : `Familienrechtliche Streitigkeiten, unabhängig vom Streitwert: ${beschwerdeFamilie}; Berufung ${praesidium} (70–100 % von Art. 9 Abs. 1 Ziff. 1).`;
  return {
    gerichtskosten: {
      vermoegensrechtlich: tarif(GERICHTSKOSTEN.OW, `Art. 14 Abs. 1 (i.V.m. ${vf === 'ordentlich' ? 'Art. 12, bis 30 000 Art. 9' : vorinstanz})`, huelle(berufungV, OW_BESCHWERDE.v),
        gkHinweis(berufungV, OW_BESCHWERDE.v, familie(false), OW_STREITWERT, RM_BERUFUNG_AB)),
      nichtVermoegensrechtlich: tarif(GERICHTSKOSTEN_NV.OW, `Art. 14 Abs. 1 (i.V.m. ${vorinstanz})`, huelle(berufungNv, OW_BESCHWERDE.nv), gkHinweis(berufungNv, OW_BESCHWERDE.nv, ...(vf === 'ordentlich' ? [familie(true)] : []))),
      vermerk: 'OW, Gerichtskosten im Rechtsmittelverfahren: Ausgewiesen ist der Rahmen von Berufung und Beschwerde zusammen (Art. 14 GebOR).',
    },
    parteientschaedigung: {
      vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.OW, `Art. 36 (i.V.m. ${peNorm})`, anteil(rahmenregel(peV), 20, 100, 500), peHinweis(`Bemessen nach dem in zweiter Instanz noch streitigen Betrag.${vf === 'summarisch' ? '' : ` ${OW_EHE}`}`)),
      nichtVermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG_NV.OW, `Art. 36 (i.V.m. ${peNorm})`, anteil(rahmenregel(peNv), 20, 100, 500), peHinweis(ehesachen)),
    },
  };
};

// ═══ Teil b: SZ, GR, BE, SG, AI, AR ═════════════════════════════════════════
export type Verfahren = 'ordentlich' | 'vereinfacht' | 'summarisch';

/** Gleicher Rahmen mit und ohne Vermögensinteresse; der Hinweis darf sich unterscheiden. */
export const paar = (v: KantonalerTarif, nv: KantonalerTarif, artikel: string, regel: Rahmenregel, hinweis: (nv: boolean) => string, vermerk?: Vermerk): TarifPaar => ({
  vermoegensrechtlich: tarif(v, artikel, regel, hinweis(false)),
  nichtVermoegensrechtlich: tarif(nv, artikel, regel, hinweis(true)),
  ...(vermerk ? { vermerk } : {}),
});
export const satz = (...teile: (string | false)[]): string => teile.filter(Boolean).join(' ');

export const SCHKG_ERSTE = 'In betreibungsrechtlichen Summarsachen (Art. 251 ZPO) gilt statt dieses Rahmens der Bundestarif (Art. 48 ff. GebV SchKG).';
export const SCHKG_RECHTSMITTEL = 'Wird eine betreibungsrechtliche Summarsache (Art. 251 ZPO) weitergezogen, gilt statt dieses Rahmens der Bundestarif: höchstens das Anderthalbfache der für die Vorinstanz zulässigen Gebühr (Art. 61 Abs. 1 GebV SchKG).';
/** Hinweis, wo für Berufung und Beschwerde verschiedene Ansätze gelten: beide einzeln und wann sie gelten. */
export const beideRechtsmittel = (nv: boolean, berufung: string, beschwerde: string, ...weitere: (string | false)[]): string => satz(
  'Ausgewiesen ist der Rahmen von Berufung und Beschwerde zusammen, denn für sie gelten verschiedene Ansätze.',
  `Berufung: ${berufung}.`, `Beschwerde: ${beschwerde}.`, ...weitere, RM_NUR_BESCHWERDE, !nv && RM_BERUFUNG_AB,
);
export const huelleVermerk = (kanton: KantonCode, posten: string, norm: string): string =>
  `${kanton}, ${posten} im Rechtsmittelverfahren: Ausgewiesen ist der Rahmen von Berufung und Beschwerde zusammen (${norm}).`;

// ─── Schwyz: GebO (SRSZ 173.111), GebT (SRSZ 280.411) ───────────────────────
const SZ_BEMESSUNG = `Bemessen nach Bedeutung der Sache und Zeitaufwand, höchstens 180 je Stunde (§ 3 Abs. 2). ${SZ_GEBUEHR_ZUSCHLAG}`;
const SZ_EINZELRICHTER = 'Vor dem Bezirksgericht entscheidet der Einzelrichter alle vereinfachten und summarischen Verfahren (§ 31 Abs. 2 lit. c und d JG, SRSZ 231.110).';
const SZ_EINZEL_RAHMEN = rahmen(100, 50000); // § 33 Ziff. 4
const szGkErste = (vf: 'vereinfacht' | 'summarisch') => paar(GERICHTSKOSTEN.SZ, GERICHTSKOSTEN_NV.SZ, '§ 33 Ziff. 4 (Einzelrichter)', SZ_EINZEL_RAHMEN,
  () => satz(SZ_EINZELRICHTER, vf === 'summarisch' && 'Ist das Kantonsgericht einzige kantonale Instanz (Art. 5 ZPO), gelten die Ansätze des Bezirksgerichts (§ 34).', SZ_BEMESSUNG, vf === 'summarisch' && 'Nichtstreitige Erbschaftsangelegenheiten: 100–5000 (§ 33 Ziff. 4a).', vf === 'summarisch' && SCHKG_ERSTE));
const szGkRechtsmittel = (vf: Verfahren) => paar(GERICHTSKOSTEN.SZ, GERICHTSKOSTEN_NV.SZ, '§ 34 Ziff. 7 (Kantonsgericht)', rahmen(500, 100000), // § 34 Ziff. 7
  () => satz('Gleicher Rahmen für Berufung und Beschwerde; Verfügungen des Präsidenten 100–10 000 (§ 34 Ziff. 8).', SZ_BEMESSUNG, vf === 'summarisch' && SCHKG_RECHTSMITTEL));

/** § 11: Berufung 20–60 % der Ansätze von §§ 8 und 9; § 12: Beschwerde 180–2400.
 *  Unter 2000 nennt § 8 Abs. 1 keine Untergrenze. § 11 verweist auch dann auf die
 *  §§ 8 und 9, wenn die Vorinstanz im summarischen Verfahren (§ 10) entschieden hat. */
const SZ_BERUFUNG = {
  v: anteil({ typ: 'staffel_rahmen', baender: (rahmenregel(PARTEIENTSCHAEDIGUNG.SZ) as Extract<Rahmenregel, { typ: 'staffel_rahmen' }>).baender.map((b) => ({ ...b, hinweis: undefined, ...(b.minChf === null ? { minChf: 0 } : {}) })) }, 20, 60),
  nv: anteil(rahmenregel(PARTEIENTSCHAEDIGUNG_NV.SZ), 20, 60),
};
const SZ_BESCHWERDE = rahmen(180, 2400);
const szPeRechtsmittel = (vf: Verfahren): TarifPaar => {
  const hinweis = (nv: boolean) => satz(
    beideRechtsmittel(nv,
      nv ? `${rahmenText(SZ_BERUFUNG.nv)} in Ehe- und Vaterschaftssachen, 20–60 % der Ansätze vor erster Instanz (§ 11)`
        : `20–60 % der Ansätze vor erster Instanz (§ 11), je nach Streitwert: ${rahmenText(SZ_BERUFUNG.v)}`,
      `${rahmenText(SZ_BESCHWERDE)} (§ 12)`),
    nv ? 'Sind in Ehesachen zugleich güterrechtliche Ansprüche über 100 000 streitig, gelten die Ansätze nach Streitwert; für die übrigen Streitigkeiten ohne bestimmten Streitwert wird die Vergütung frei bestimmt (§ 9).'
      : `Für das Honorar zählt der vor der Berufungsinstanz noch in Frage kommende Streitwert (§ 11). Unter 2000 nennt der Tarif für die Berufung keine Untergrenze. Ehe- und Vaterschaftssachen: Berufung ${rahmenText(SZ_BERUFUNG.nv)} (20–60 % von § 9 Abs. 1); sind in Ehesachen zugleich güterrechtliche Ansprüche über 100 000 streitig, gelten auch dort die Ansätze nach Streitwert.`,
    vf === 'summarisch' && 'Für die Berufung verweist § 11 nur auf die §§ 8 und 9, nicht auf den Ansatz für das summarische Verfahren (§ 10); ginge man von diesem aus, wären es 60–2880.',
    SZ_HONORAR_MWST, SZ_HONORAR_ZUSCHLAG,
  );
  return {
    vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.SZ, '§ 11 (i.V.m. § 8), § 12', huelle(SZ_BERUFUNG.v, { typ: 'staffel_rahmen', baender: [{ grenzeChf: INF, minChf: SZ_BESCHWERDE.vonChf, maxChf: SZ_BESCHWERDE.bisChf }] }), hinweis(false)),
    nichtVermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG_NV.SZ, '§ 11 (i.V.m. § 9), § 12', huelle(SZ_BERUFUNG.nv, SZ_BESCHWERDE), hinweis(true)),
    vermerk: (sw) => `${huelleVermerk('SZ', 'Parteientschädigung', '§§ 11 und 12 GebT')}${sw > 0 && sw < 2000 ? ' Unter 2000 Streitwert nennt der Tarif für die Berufung keine Untergrenze, darum beginnt der Rahmen bei 0.' : ''}`,
  };
};
const szRechtsmittel = (vf: Verfahren): EigenerTarif => ({ gerichtskosten: szGkRechtsmittel(vf), parteientschaedigung: szPeRechtsmittel(vf) });
const SZ_TARIFE: EigeneTarife = {
  erstinstanz: {
    vereinfacht: { gerichtskosten: szGkErste('vereinfacht') }, // Honorar: § 8 und § 9 gelten für alle Zivilprozesse erster Instanz
    summarisch: {
      gerichtskosten: szGkErste('summarisch'),
      parteientschaedigung: paar(PARTEIENTSCHAEDIGUNG.SZ, PARTEIENTSCHAEDIGUNG_NV.SZ, '§ 10', rahmen(300, 4800), () => `Ein Rahmen für alle summarischen Verfahren, unabhängig vom Streitwert. ${SZ_HONORAR_MWST} ${SZ_HONORAR_ZUSCHLAG}`),
    },
  },
  rechtsmittel: { ordentlich: szRechtsmittel('ordentlich'), vereinfacht: szRechtsmittel('vereinfacht'), summarisch: szRechtsmittel('summarisch') },
};

// ─── Graubünden: VGZ (BR 320.210) ───────────────────────────────────────────
// Das Honorar (HV, BR 310.250, Art. 2/3) unterscheidet weder nach Verfahrensart noch
// nach Instanz: Basistarif. VGZ Art. 4 Abs. 1/2: Einzelgericht 1000–8000, Kollegium
// 3000–8000, zusammen also der Rahmen von Abs. 1.
const GR_VEREINFACHT = 'In der Regel entscheidet die Einzelrichterin oder der Einzelrichter (Art. 5 Abs. 2 lit. b EGzZPO, BR 320.100): 1000–8000 (Art. 4 Abs. 1). Entscheiden drei Richterinnen oder Richter, gilt 3000–8000 (Art. 4 Abs. 2). Das ist so, wenn eine Partei es in der ersten Rechtsschrift beantragt, der Streitwert 10 000 übersteigt und die Eingabe nicht offensichtlich unzulässig oder unbegründet ist (Art. 5 Abs. 3 EGzZPO) oder wenn der Vorsitz es anordnet (Art. 70 Abs. 4 GOG, BR 173.000). In besonders aufwendigen Verfahren bis 16 000 (Art. 4 Abs. 3).';
const GR_SUMMARISCH = `Zuständig ist die Einzelrichterin oder der Einzelrichter (Art. 5 Abs. 2 lit. a EGzZPO, BR 320.100). In besonders aufwendigen Verfahren bis 10 000 (Art. 5 Abs. 2). Verfahren wegen Widerhandlungen gegen gerichtliche Verbote: 100–1000 (Art. 6 Abs. 4). ${SCHKG_ERSTE}`;
const grGk = (artikel: string, regel: Rahmenregel, hinweis: (nv: boolean) => string, vermerk?: Vermerk) => paar(GERICHTSKOSTEN.GR, GERICHTSKOSTEN_NV.GR, artikel, regel, hinweis, vermerk);
const GR_BERUFUNG = rahmen(1000, 30000); // Art. 11 Abs. 1; Abs. 2 einzelrichterlich 1000–15 000
const GR_BESCHWERDE = rahmen(500, 8000); // Art. 12 Abs. 1; Abs. 2 einzelrichterlich 500–4000
const grRechtsmittel = (vf: Verfahren): EigenerTarif => ({
  gerichtskosten: grGk('Art. 11 (Berufung), Art. 12 (Beschwerde)', huelle(GR_BERUFUNG, GR_BESCHWERDE), (nv) => beideRechtsmittel(nv,
    `${rahmenText(GR_BERUFUNG)}, wenn das Obergericht als Kollegialgericht entscheidet, 1000–15 000 bei einzelrichterlicher Kompetenz (Art. 11)`,
    `${rahmenText(GR_BESCHWERDE)} als Kollegialgericht, 500–4000 bei einzelrichterlicher Kompetenz (Art. 12)`,
    'Einzelrichterlich entscheidet das Obergericht über Beschwerden, über Berufungen gegen Entscheide im summarischen Verfahren und über Rechtsmittel, die offensichtlich unzulässig, begründet oder unbegründet sind (Art. 7 Abs. 2 EGzZPO, BR 320.100). Über die ersten beiden entscheiden drei Richterinnen oder Richter, wenn eine Partei es in der ersten Rechtsschrift beantragt, der Streitwert 10 000 übersteigt und kein offensichtlicher Fall vorliegt (Art. 7 Abs. 3 EGzZPO) oder wenn der Vorsitz es anordnet (Art. 38 Abs. 4 GOG, BR 173.000).',
    'In besonders aufwendigen Verfahren bis 100 000 (Art. 13).', vf === 'summarisch' && SCHKG_RECHTSMITTEL),
  huelleVermerk('GR', 'Gerichtskosten', 'Art. 11 und 12 VGZ')),
});
const GR_TARIFE: EigeneTarife = {
  erstinstanz: {
    vereinfacht: { gerichtskosten: grGk('Art. 4', rahmen(1000, 8000), () => `${GR_VEREINFACHT} ${GR_FAMILIE}`) },
    summarisch: { gerichtskosten: grGk('Art. 5 Abs. 1', rahmen(100, 5000), () => GR_SUMMARISCH) },
  },
  rechtsmittel: { ordentlich: grRechtsmittel('ordentlich'), vereinfacht: grRechtsmittel('vereinfacht'), summarisch: grRechtsmittel('summarisch') },
};

// ─── Bern: VKD (BSG 161.12), PKV (BSG 168.811) ──────────────────────────────
// 1 Taxpunkt = 1 Franken (Art. 4 Abs. 2 VKD). Die Stufen überschneiden sich an den
// Grenzbeträgen; im Rechtsmittelverfahren gilt dort die Obergrenze der höheren Stufe,
// die Untergrenze ist überall die der Beschwerde (300).
const BE_BERUFUNG: Rahmenregel = { typ: 'staffel_rahmen', baender: [ // Art. 44 Abs. 1 lit. a–f
  { grenzeChf: 29999.99, minChf: 900, maxChf: 7500 },
  { grenzeChf: 99999.99, minChf: 1500, maxChf: 20000 },
  { grenzeChf: 499999.99, minChf: 6000, maxChf: 40000 },
  { grenzeChf: 999999.99, minChf: 8000, maxChf: 60000 },
  { grenzeChf: 1999999.99, minChf: 12000, maxChf: 120000 },
  { grenzeChf: INF, minProzent: 0.5, maxProzent: 7 },
] };
const BE_BERUFUNG_NV = rahmen(200, 12000); // Art. 45
const BE_BESCHWERDE = rahmen(300, 7500); // Art. 46 Abs. 1
const beGkRechtsmittel = (vf: Verfahren): TarifPaar => ({
  vermoegensrechtlich: tarif(GERICHTSKOSTEN.BE, 'Art. 44 (Berufung), Art. 46 (Beschwerde)',
    huelle(BE_BERUFUNG, { typ: 'staffel_rahmen', baender: [{ grenzeChf: INF, minChf: BE_BESCHWERDE.vonChf, maxChf: BE_BESCHWERDE.bisChf }] }),
    beideRechtsmittel(false, `je nach Streitwert ${rahmenText(BE_BERUFUNG)}; die erste Stufe beginnt bei 10 000 (Art. 44 Abs. 1)`, `${rahmenText(BE_BESCHWERDE)}, unabhängig vom Streitwert (Art. 46 Abs. 1)`,
      'Den gemeinsamen Grenzbetrag nennt der Tarif bei beiden Stufen; ausgewiesen ist dort die höhere. Ist der Streitwert nicht schätzbar, gilt für die Berufung 1000–40 000 (Art. 44 Abs. 1 lit. g). In miet- und arbeitsrechtlichen Streitigkeiten kann die Mindestgebühr der Berufung unterschritten werden, wenn der Streitwert nach Art. 92 Abs. 2 ZPO ermittelt wurde (Art. 44 Abs. 2).',
      'Ob für die Berufungsgebühr der ursprüngliche oder der noch streitige Betrag zählt, sagt Art. 44 nicht.', BE_ERHOEHUNG, vf === 'summarisch' && SCHKG_RECHTSMITTEL)),
  nichtVermoegensrechtlich: tarif(GERICHTSKOSTEN_NV.BE, 'Art. 45 (Berufung), Art. 46 (Beschwerde)', huelle(BE_BERUFUNG_NV, BE_BESCHWERDE),
    beideRechtsmittel(true, `${rahmenText(BE_BERUFUNG_NV)} (Art. 45)`, `${rahmenText(BE_BESCHWERDE)} (Art. 46 Abs. 1)`, BE_ERHOEHUNG, vf === 'summarisch' && SCHKG_RECHTSMITTEL)),
  vermerk: huelleVermerk('BE', 'Gerichtskosten', 'Art. 44–46 VKD'),
});
/** Art. 7 PKV: bis zu 50 % des Honorars nach Art. 5 (bei summarischer Vorinstanz nach dessen Abs. 3). */
const bePeRechtsmittel = (vf: Verfahren): TarifPaar => {
  const summ = vf === 'summarisch';
  const honorar = (t: KantonalerTarif) => anteil(summ ? anteil(rahmenregel(t), 30, 60) : rahmenregel(t), 0, 50);
  const hinweis = satz(
    'Bis zu 50 % des Honorars, das der Tarif für das erstinstanzliche Verfahren vorsieht (Art. 5), soweit die bisherige Anwältin oder der bisherige Anwalt das Verfahren führt; in Beschwerdeverfahren mit geringem Aufwand bis zu 20 % (Art. 7). Nur diesen Fall regelt Art. 7. Keine Untergrenze im Tarif.',
    summ && 'Ausgegangen wird vom Honorar für das summarische Verfahren, 30–60 % der Ansätze (Art. 5 Abs. 3). Das ist eine Auslegung: Art. 7 verweist auf Art. 5, ohne einen Absatz zu nennen. Ginge man auch hier von den vollen Ansätzen aus, wären es bis zu 50 % statt bis zu 30 % davon.');
  const norm = (abs: string) => `Art. 7 (i.V.m. Art. 5 Abs. ${summ ? `${abs} und 3` : abs})`;
  return {
    vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.BE, norm('1'), honorar(PARTEIENTSCHAEDIGUNG.BE), hinweis),
    nichtVermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG_NV.BE, norm('2'), honorar(PARTEIENTSCHAEDIGUNG_NV.BE), hinweis),
    vermerk: 'BE, Parteientschädigung im Rechtsmittelverfahren: Der Tarif nennt nur eine Obergrenze (Art. 7 PKV), darum beginnt der Rahmen bei 0.',
  };
};
const beRechtsmittel = (vf: Verfahren): EigenerTarif => ({ gerichtskosten: beGkRechtsmittel(vf), parteientschaedigung: bePeRechtsmittel(vf) });
/** Art. 5 Abs. 1 PKV: über 2 Millionen «bis zu 3,8 %». */
const beHonorarVermerk = (sw: number) => (sw > 2000000 ? 'BE, Parteientschädigung über 2 000 000 Streitwert: Der Tarif nennt nur eine Obergrenze (Art. 5 PKV), darum beginnt der Rahmen bei 0.' : undefined);
const BE_HONORAR_SUMMARISCH: BasisZusatz = { anteilNorm: 'Art. 5 Abs. 3', anteilVon: 'des Honorars nach Art. 5 Abs. 1 und 2', hinweis: 'Im summarischen Verfahren 30–60 % dieser Ansätze (Art. 5 Abs. 3).' };
// Art. 42 VKD steht im eigenen Abschnitt 5.3 «Verfahren vor dem Handelsgericht»; Art. 36–41 gelten vor den
// Regionalgerichten (Abschnitt 5.2). Gemeinsame Grenzbeträge wie bei Art. 36: ausgewiesen ist die tiefere Stufe.
const BE_HANDELSGERICHT: Rahmenregel = { typ: 'staffel_rahmen', baender: [ // Art. 42 Abs. 1 lit. a–f
  { grenzeChf: 49999.99, minChf: 1000, maxChf: 15000 }, // «weniger als 50'000»
  { grenzeChf: 100000, minChf: 2000, maxChf: 22000 },
  { grenzeChf: 500000, minChf: 5000, maxChf: 40000 },
  { grenzeChf: 1000000, minChf: 9000, maxChf: 70000 },
  { grenzeChf: 2000000, minChf: 13000, maxChf: 140000 },
  { grenzeChf: INF, minProzent: 0.6, maxProzent: 8 },
] };
const BE_HG_MASSNAHMEN = 'Für vorsorgliche Massnahmen vor Eintritt der Rechtshängigkeit einer Klage kann die Mindestgebühr unterschritten werden (Art. 42 Abs. 2).';
const beHandelsgericht: EigenerTarif = {
  gerichtskosten: {
    vermoegensrechtlich: tarif(GERICHTSKOSTEN.BE, 'Art. 42 (Handelsgericht)', BE_HANDELSGERICHT, `Eigener Tarif für Streitigkeiten, in denen das Handelsgericht einzige kantonale Instanz ist; über 2 000 000 sind es 0,6–8 % des Streitwerts. Ab 100 000 nennt der Tarif den gemeinsamen Grenzbetrag bei beiden Stufen; ausgewiesen ist dort die tiefere. Ist der Streitwert nicht schätzbar, gilt 2000–50 000 (Art. 42 Abs. 1 lit. g). ${BE_HG_MASSNAHMEN} ${BE_ERHOEHUNG}`),
    nichtVermoegensrechtlich: tarif(GERICHTSKOSTEN_NV.BE, 'Art. 42 Abs. 1 lit. g (Handelsgericht)', rahmen(2000, 50000), `Für Streitigkeiten ohne Vermögensinteresse nennt der Tarif des Handelsgerichts keinen eigenen Ansatz; ausgewiesen ist der Ansatz für einen nicht schätzbaren Streitwert. Das ist eine Auslegung; vor den Regionalgerichten gilt 200–10 000 (Art. 37). ${BE_HG_MASSNAHMEN} ${BE_ERHOEHUNG}`),
  },
  vermerkParteientschaedigung: beHonorarVermerk,
};
const BE_TARIFE: EigeneTarife = {
  handelsgericht: beHandelsgericht,
  erstinstanz: {
    ordentlich: { vermerkParteientschaedigung: beHonorarVermerk },
    vereinfacht: {
      gerichtskosten: {
        vermoegensrechtlich: tarif(GERICHTSKOSTEN.BE, 'Art. 38 (über 30 000 Art. 36)', GERICHTSKOSTEN.BE.regel, `Art. 38 nennt Ansätze bis 30 000 Streitwert. Für das vereinfachte Verfahren bei höherem Streitwert (Art. 243 Abs. 2 ZPO) nennt der Tarif keinen eigenen Ansatz; ausgewiesen ist dort der Tarif des ordentlichen Verfahrens (Art. 36). ${BE_SCHEIDUNG} ${BE_ERHOEHUNG}`),
        nichtVermoegensrechtlich: tarif(GERICHTSKOSTEN_NV.BE, 'Art. 39', rahmen(200, 7500), `${BE_SCHEIDUNG} ${BE_ERHOEHUNG}`),
      },
      vermerkParteientschaedigung: beHonorarVermerk,
    },
    summarisch: {
      gerichtskosten: paar(GERICHTSKOSTEN.BE, GERICHTSKOSTEN_NV.BE, 'Art. 40', rahmen(100, 20000), () => `Ein Rahmen für alle summarischen Verfahren, unabhängig vom Streitwert. ${BE_ERHOEHUNG} ${SCHKG_ERSTE}`),
      honorarBasis: { vermoegensrechtlich: BE_HONORAR_SUMMARISCH, nichtVermoegensrechtlich: BE_HONORAR_SUMMARISCH },
      vermerkParteientschaedigung: beHonorarVermerk,
    },
  },
  rechtsmittel: { ordentlich: beRechtsmittel('ordentlich'), vereinfacht: beRechtsmittel('vereinfacht'), summarisch: beRechtsmittel('summarisch') },
};

// ─── St. Gallen, Appenzell I.Rh., Appenzell A.Rh.: gemeinsames Honorar-Muster ─
// Die Norm kennt beim Honorar nur Prozentsätze auf das mittlere Honorar (Faktor in
// modifikatoren.ts), und nur für die Bemessung nach Streitwert oder Pauschale. Ohne
// Streitwert gilt Zeitaufwand: dort kein Faktor.
interface HonorarNormen { summarisch: string; prozentSummarisch: string; rechtsmittel: string; streitwert: string; doppelt: string; familie: string; zusatz?: string }
const honorarSummarisch = (n: HonorarNormen): EigenerTarif['honorarBasis'] => ({
  vermoegensrechtlich: { anteilNorm: n.summarisch, anteilVon: 'des mittleren Honorars', hinweis: satz(`Im summarischen Verfahren ${n.prozentSummarisch} des mittleren Honorars (${n.summarisch}).`, n.zusatz ?? false) },
  nichtVermoegensrechtlich: { hinweis: `Die Herabsetzung auf ${n.prozentSummarisch} im summarischen Verfahren (${n.summarisch}) steht im Tarif beim Honorar nach Streitwert; für das Honorar nach Zeitaufwand nennt er keine.` },
});
const honorarRechtsmittel = (n: HonorarNormen, vf: Verfahren): EigenerTarif['honorarBasis'] => {
  const saetze = `20–50 % im schriftlichen Verfahren, 40–75 % mit mündlicher Verhandlung (${n.rechtsmittel})`;
  return {
    vermoegensrechtlich: { anteilNorm: n.rechtsmittel, hinweis: satz(`Im Rechtsmittelverfahren ${saetze}; das gilt auch für die Pauschale ${n.familie}.`, n.streitwert,
      vf === 'summarisch' && `Ob nach einem summarischen Verfahren vom bereits herabgesetzten Honorar auszugehen ist (${n.prozentSummarisch}, ${n.summarisch}), sagt der Tarif nicht; dann wären es zusammen ${n.doppelt} des mittleren Honorars.`) },
    nichtVermoegensrechtlich: { hinweis: `Im Rechtsmittelverfahren wird ebenfalls nach Zeitaufwand bemessen. Prozentsätze gelten nur für die Pauschale ${n.familie}: ${saetze}.` },
  };
};

// ─── St. Gallen: GKV (sGS 941.12), HonO (sGS 963.75) ────────────────────────
// EG-ZPO (sGS 961.2) Art. 6 Abs. 1 lit. a/b: Einzelrichter für summarische und
// vereinfachte Verfahren. Art. 15 Abs. 1: Einzelrichter des Kantonsgerichts für
// Berufungen gegen Summarentscheide und für alle Beschwerden; Art. 16: sonst Kammer.
/** Art. 15 und 16 HonO nennen je einen Prozentsatz des mittleren Honorars, ohne ihr Verhältnis zu regeln: im Hinweis, nicht gerechnet (RV-271). */
const SG_HONORAR_EINZIGE = 'Vor Handelsgericht und vor Kantonsgericht als erster Instanz wird das mittlere Honorar um 20 % erhöht (Art. 15 HonO). Ob das auch im summarischen Verfahren gilt, sagt der Tarif nicht ausdrücklich; es ist nicht eingerechnet.';
const SG_HONORAR: HonorarNormen = { summarisch: 'Art. 16', prozentSummarisch: '10–60 %', rechtsmittel: 'Art. 26 Abs. 1', streitwert: 'Als Streitwert zählt der Umfang der Anfechtung (Art. 13 Abs. 2).', doppelt: '2–45 %', familie: 'in Familiensachen', zusatz: 'Ob der Zuschlag nach Art. 15 auch im summarischen Verfahren gilt, sagt der Tarif nicht ausdrücklich; er ist nicht eingerechnet.' };
const sgGk = (artikel: string, regel: Rahmenregel, hinweis: (nv: boolean) => string, vermerk?: Vermerk) => paar(GERICHTSKOSTEN.SG, GERICHTSKOSTEN_NV.SG, artikel, regel, hinweis, vermerk);
/** Rahmen mit Erhöhung nach Streitwert (SG Art. 11 GKV, AI Art. 15 GGV, AR Art. 20 Gebührenordnung), nur mit Vermögensinteresse. */
const mitErhoehung = (p: TarifPaar): TarifPaar => {
  const t = p.vermoegensrechtlich;
  const r = rahmenregel(t);
  if (r.typ !== 'rahmen') throw new Error(`${t.kanton}: Erhöhung nach Streitwert nur auf einen Rahmen.`);
  return { ...p, vermoegensrechtlich: { ...t, regel: { ...r, streitwertFaktor: t.kanton === 'AI' ? ERHOEHUNG_AI : ERHOEHUNG_NACH_STREITWERT } } };
};
/** Summe des Instanzenzugs, auf die sich ein Vermerk bezieht (Titel wie in `berechneInstanzenzug`). */
const inSumme = (kanton: 'SG' | 'AI', titel: string) => `${kanton}, kantonale Gerichtskosten in der Summe «eine kantonale Instanz (${titel})»`;
/** Erhöhung gerechnet; offen ist nur, wie eine angefangene Stufe zählt. `wo`: Kanton und Posten, für den der Satz gilt. */
const stufenVermerk = (wo: string, norm: string) => (sw: number) =>
  (sw > 250000 ? `${wo}: Die Obergrenze ist nach Streitwert erhöht (${norm}). Eine angefangene Stufe von 250 000 zählt dabei als ganze; ob nur volle Stufen zählen, lässt der Wortlaut offen.` : undefined);
const SG_STUFEN = stufenVermerk('SG, Gerichtskosten', 'Art. 11 GKV');
const SUMMARENTSCHEID = rahmen(200, 3000); // SG Art. 10 Ziff. 112 GKV, AI Art. 10 lit. b GGV
/** Erster Instanz summarisch bleibt der Rahmen ohne Erhöhung (siehe `summarErhoehung`); der Vermerk nennt die mögliche Obergrenze. */
const summarVermerk = (kanton: 'SG' | 'AI', wo: string, norm: string) => (sw: number) => {
  if (sw <= 50000) return undefined;
  const e = auswertenTarif({ ...SUMMARENTSCHEID, streitwertFaktor: kanton === 'AI' ? ERHOEHUNG_AI : ERHOEHUNG_NACH_STREITWERT }, sw);
  if (e.deterministisch) throw new Error('Rahmen erwartet.');
  return satz(`${wo}: Ob die Erhöhung nach Streitwert (${norm}) auch für Summarentscheide gilt, sagt der Tarif nicht ausdrücklich; sie ist nicht eingerechnet. Gälte sie, läge die Obergrenze hier bei ${zahlText(e.bisChf as number)} statt bei ${zahlText(SUMMARENTSCHEID.bisChf)}.`,
    sw > 250000 && 'Eine angefangene Stufe von 250 000 ist dabei als ganze gezählt.');
};
const summarErhoehung = (norm: string) => `Ob die Erhöhung nach Streitwert (${norm}) auch für Summarentscheide gilt, sagt der Tarif nicht ausdrücklich; er nennt dort nur Zwischen- und Endentscheide. Gälte sie, läge die Obergrenze über 50 000 bei 6000, über 100 000 bei 9000 und stiege für je weitere 250 000 um 3000.`;
const SG_KAMMER = rahmen(800, 8000); // Art. 10 Ziff. 221
const SG_EINZEL_KG = rahmen(300, 5000); // Art. 10 Ziff. 211
/** RV-114: Der Rechner fragt nicht, ob das Bundesrecht eine einzige kantonale Instanz vorsieht (Art. 5 ZPO); der Rahmen steht darum
 *  nur im Hinweis. Ziff. 211 gilt für Endentscheide, zu ihnen zählt der Rechtsschutz in klaren Fällen; die Erhöhung nach Art. 11 kommt dazu. */
const SG_EINZIGE_INSTANZ = (nv: boolean) => `Sieht das Bundesrecht eine einzige kantonale Instanz vor und ist nicht das Handelsgericht zuständig (in Betracht kommen Streitigkeiten nach Art. 5 Abs. 1 lit. e, f und i ZPO: Kernenergiehaftpflicht, Klagen gegen den Bund über 30 000 Streitwert, Schutz von Wappen und Zeichen), entscheidet über den Rechtsschutz in klaren Fällen die Einzelrichterin oder der Einzelrichter des Kantonsgerichts (Art. 12 lit. a EG-ZPO). Dafür gilt der ausgewiesene Rahmen nicht, sondern ${rahmenText(SG_EINZEL_KG)} (Art. 10 Ziff. 211)${nv ? '' : ', bei Streitwerten über 50 000 mit höherer Obergrenze (Art. 11)'}.`;
const SG_SUMMAR_HANDELSGERICHT = 'Im Zuständigkeitsbereich des Handelsgerichts entscheidet dessen Präsidentin oder Präsident: 300–3000 (Art. 10 Ziff. 312). Dazu gehören Streitigkeiten nach Art. 5 Abs. 1 lit. a–d und h ZPO (geistiges Eigentum, Kartellrecht, Gebrauch einer Firma, unlauterer Wettbewerb bei über 30 000 Streitwert oder Klage des Bundes, Kollektivanlagen, Finanzmarktinfrastruktur und Finanzinstitute) sowie Streitigkeiten über Handelsgesellschaften und Genossenschaften (Art. 11 Abs. 1 EG-ZPO).';
/** RV-271, Wortlaut gelesen am 25.12.2026 (EG-ZPO Fassung 1.7.2018, GKV Fassung 1.7.2026): Art. 11 Abs. 2 EG-ZPO gibt dem Präsidium des Handelsgerichts
 *  alle Summarsachen, Art. 12 lit. a dem Einzelrichter des Kantonsgerichts nur den Rechtsschutz in klaren Fällen; das Übrige bleibt bei Art. 13 lit. a.
 *  Ob Art. 11 GKV («Zwischen- und Endentscheide») auch Ziff. 312 erhöht, ist so offen wie bei Ziff. 112: gleicher Vermerk, nicht eingerechnet. */
const SG_FALL_KG = 'Kantonsgericht, Rechtsschutz in klaren Fällen';
const SG_FALL_HG = 'Handelsgericht';
const SG_EINZIGE: EinzigeInstanz = {
  faelle: [
    { titel: SG_FALL_KG, gerichtskosten: mitErhoehung(sgGk('Art. 10 Ziff. 211, Art. 11 (Einzelrichter des Kantonsgerichts)', SG_EINZEL_KG, SG_EINZIGE_INSTANZ, stufenVermerk(inSumme('SG', SG_FALL_KG), 'Art. 11 GKV'))) },
    { titel: SG_FALL_HG, gerichtskosten: sgGk('Art. 10 Ziff. 312 (Präsidium des Handelsgerichts)', rahmen(300, 3000), () => SG_SUMMAR_HANDELSGERICHT, summarVermerk('SG', `${inSumme('SG', SG_FALL_HG)} (300–3000)`, 'Art. 11 GKV')) },
  ],
  ohneSumme: 'Für vorsorgliche Massnahmen des Kantonsgerichts als einziger Instanz steht keine Summe da: Der Tarif nennt 200–3000 für die Einzelrichterin oder den Einzelrichter und 200–2000 für die verfahrensleitende Richterin oder den verfahrensleitenden Richter einer Kammer (Art. 10 Ziff. 212 und 223 GKV).',
  vermerkGerichtskosten: (nv) => satz('SG, Gerichtskosten im summarischen Verfahren erster Instanz:', SG_SUMMAR_HANDELSGERICHT, SG_EINZIGE_INSTANZ(nv)),
  vermerkParteientschaedigung: `SG, Parteientschädigung im summarischen Verfahren: ${SG_HONORAR_EINZIGE}`,
};
const sgRechtsmittel = (vf: Verfahren): EigenerTarif => ({
  gerichtskosten: vf === 'summarisch'
    ? mitErhoehung(sgGk('Art. 10 Ziff. 211, Art. 11 (Einzelrichter des Kantonsgerichts)', SG_EINZEL_KG, (nv) => satz('Die Einzelrichterin oder der Einzelrichter des Kantonsgerichts entscheidet über Berufungen gegen Entscheide im summarischen Verfahren und über Beschwerden (Art. 15 Abs. 1 EG-ZPO, sGS 961.2); für beide gilt derselbe Rahmen.', !nv && erhoehungSG(SG_EINZEL_KG.bisChf), SCHKG_RECHTSMITTEL), stufenVermerk('SG, Gerichtskosten im Rechtsmittelverfahren', 'Art. 11 GKV')))
    : mitErhoehung(sgGk('Art. 10 Ziff. 221 (Berufung), Ziff. 211 (Beschwerde), Art. 11', huelle(SG_KAMMER, SG_EINZEL_KG), (nv) => beideRechtsmittel(nv,
      `${rahmenText(SG_KAMMER)}, es entscheidet eine Kammer des Kantonsgerichts (Art. 10 Ziff. 221; Art. 16 Abs. 1 EG-ZPO, sGS 961.2)`,
      `${rahmenText(SG_EINZEL_KG)}, es entscheidet die Einzelrichterin oder der Einzelrichter des Kantonsgerichts (Art. 10 Ziff. 211; Art. 15 Abs. 1 lit. b EG-ZPO)`,
      !nv && `${erhoehungSG(SG_KAMMER.bisChf)} Für die Beschwerde gilt dieselbe Erhöhung, ausgehend von ${zahlText(SG_EINZEL_KG.bisChf)}.`),
    (sw) => satz(huelleVermerk('SG', 'Gerichtskosten', 'Art. 10 GKV'), SG_STUFEN(sw) ?? false))),
  honorarBasis: honorarRechtsmittel(SG_HONORAR, vf),
});
/** Art. 15 HonO: mittleres Honorar vor Handelsgericht um 20 % erhöht (fester Betrag und Prozentsatz, Rundung nur gegen Rechenreste). */
const sgHonorarHandelsgericht = (r: TarifRegel): TarifRegel => {
  if (r.typ !== 'staffel_voll_prozent') throw new Error('SG: Honorar nach Art. 14 HonO erwartet.');
  const plus20 = (x: number) => Math.round(x * 120) / 100;
  return { ...r, baender: r.baender.map((b) => ({ ...b, fixChf: plus20(b.fixChf), prozent: plus20(b.prozent) })) };
};
const SG_HANDELSGERICHT = rahmen(1000, 15000); // Art. 10 Ziff. 321
const sgHandelsgericht: EigenerTarif = {
  gerichtskosten: mitErhoehung(sgGk('Art. 10 Ziff. 321, Art. 11 (Handelsgericht)', SG_HANDELSGERICHT, (nv) => satz(
    `${rahmenText(SG_HANDELSGERICHT)} gilt für End- und Zwischenentscheide des Handelsgerichts (Art. 10 Ziff. 321). In summarischen Verfahren entscheidet die Präsidentin oder der Präsident: 300–3000 (Art. 10 Ziff. 312).`,
    !nv && erhoehungSG(SG_HANDELSGERICHT.bisChf)), SG_STUFEN)),
  parteientschaedigung: {
    vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.SG, 'Art. 14 und 15', sgHonorarHandelsgericht(PARTEIENTSCHAEDIGUNG.SG.regel), satz('Ausgewiesen ist das um 20 % erhöhte mittlere Honorar.', PARTEIENTSCHAEDIGUNG.SG.hinweis ?? false)),
    nichtVermoegensrechtlich: mitHinweis(PARTEIENTSCHAEDIGUNG_NV.SG, 'Die Erhöhung um 20 % vor Handelsgericht (Art. 15) steht im Tarif beim Honorar nach Streitwert; für das Honorar nach Zeitaufwand nennt er keine.'),
  },
};
const SG_TARIFE: EigeneTarife = {
  handelsgericht: sgHandelsgericht,
  einzigeInstanzSummarisch: SG_EINZIGE,
  erstinstanz: {
    ordentlich: { vermerkGerichtskosten: SG_STUFEN },
    vereinfacht: {
      gerichtskosten: mitErhoehung(sgGk('Art. 10 Ziff. 111, Art. 11 (Einzelrichter)', rahmen(500, 5000), (nv) => satz('Die Einzelrichterin oder der Einzelrichter des Kreisgerichts entscheidet im vereinfachten Verfahren (Art. 6 Abs. 1 lit. b EG-ZPO, sGS 961.2). Ist in Ehesachen oder bei eingetragener Partnerschaft das Kreisgericht als Kollegialgericht zuständig (Art. 7 Abs. 2 EG-ZPO), gilt 500–6000 (Art. 10 Ziff. 121).', !nv && erhoehungSG(5000)), SG_STUFEN)),
    },
    summarisch: {
      gerichtskosten: sgGk('Art. 10 Ziff. 112 (Einzelrichter)', SUMMARENTSCHEID, (nv) => satz('Summarentscheide trifft die Einzelrichterin oder der Einzelrichter des Kreisgerichts (Art. 6 Abs. 1 lit. a EG-ZPO, sGS 961.2), in Familiensachen die Familienrichterin oder der Familienrichter (Art. 7 Abs. 1 lit. b EG-ZPO).', SG_SUMMAR_HANDELSGERICHT, SG_EINZIGE_INSTANZ(nv), !nv && summarErhoehung('Art. 11'), SCHKG_ERSTE), summarVermerk('SG', 'SG, Gerichtskosten im summarischen Verfahren erster Instanz (Kreisgericht, 200–3000)', 'Art. 11 GKV')),
      honorarBasis: honorarSummarisch(SG_HONORAR),
      vermerkAufKarte: true,
    },
  },
  rechtsmittel: { ordentlich: sgRechtsmittel('ordentlich'), vereinfacht: sgRechtsmittel('vereinfacht'), summarisch: sgRechtsmittel('summarisch') },
};

// ─── Appenzell I.Rh.: GGV (GS 173.810), AnwHV (GS 177.410) ──────────────────
// EG ZPO (GS 270.000) Art. 4: Bezirksgerichtspräsident für summarische und vereinfachte
// Verfahren. Art. 7 Ziff. 2: gegen seine Entscheide ist der Kantonsgerichtspräsident
// Rechtsmittelinstanz (Berufung und Beschwerde); Art. 9 Abs. 1 Ziff. 2: gegen Entscheide
// des Bezirksgerichts die Abteilung. Der Rahmen hängt also nicht am Rechtsmittel.
const AI_HONORAR_EINZIGE = 'Vor Kantonsgericht, Abteilung Zivil- und Strafgericht, als einziger Instanz wird das mittlere Honorar um einen Fünftel erhöht (Art. 12 AnwHV). Ob das auch gilt, wenn der Kantonsgerichtspräsident im summarischen Verfahren entscheidet, sagt der Tarif nicht ausdrücklich; es ist nicht eingerechnet.';
const AI_HONORAR: HonorarNormen = { summarisch: 'Art. 11', prozentSummarisch: '10–50 %', rechtsmittel: 'Art. 26', streitwert: 'Als Streitwert zählt der Umfang der Anfechtung (Art. 9 Abs. 2).', doppelt: '2–37,5 %', familie: 'in Familiensachen', zusatz: AI_HONORAR_EINZIGE };
const aiGk = (artikel: string, regel: Rahmenregel, hinweis: (nv: boolean) => string, vermerk?: Vermerk) => paar(GERICHTSKOSTEN.AI, GERICHTSKOSTEN_NV.AI, artikel, regel, hinweis, vermerk);
const AI_STUFEN = stufenVermerk('AI, Gerichtskosten', 'Art. 15 GGV');
const aiRechtsmittel = (vf: Verfahren): EigenerTarif => ({
  gerichtskosten: mitErhoehung(vf === 'ordentlich'
    ? aiGk('Art. 13 lit. a, Art. 15 (Kantonsgericht als Kollegialgericht)', rahmen(800, 8000), (nv) => satz('Gleicher Rahmen für Berufung und Beschwerde: Gegen Entscheide des Bezirksgerichts entscheidet das Kantonsgericht als Kollegialgericht (Art. 9 Abs. 1 Ziff. 2 EG ZPO, GS 270.000). Richtet sich das Rechtsmittel gegen einen Entscheid des Bezirksgerichtspräsidenten, entscheidet der Kantonsgerichtspräsident (Art. 7 Abs. 1 Ziff. 2 EG ZPO): 300–5000 (Art. 12 lit. a).', !nv && erhoehungAI(8000)), AI_STUFEN)
    : aiGk('Art. 12 lit. a, Art. 15 (Kantonsgerichtspräsident)', rahmen(300, 5000), (nv) => satz('Gleicher Rahmen für Berufung und Beschwerde: Gegen Entscheide des Bezirksgerichtspräsidenten entscheidet der Kantonsgerichtspräsident (Art. 7 Abs. 1 Ziff. 2 EG ZPO, GS 270.000).', vf === 'vereinfacht' && 'Hat über eine Scheidungsklage das Bezirksgericht als Kollegialgericht entschieden, gilt 800–8000 (Art. 13 lit. a).', !nv && erhoehungAI(5000), vf === 'summarisch' && SCHKG_RECHTSMITTEL), vf === 'summarisch' ? stufenVermerk('AI, Gerichtskosten im Rechtsmittelverfahren', 'Art. 15 GGV') : AI_STUFEN)),
  honorarBasis: honorarRechtsmittel(AI_HONORAR, vf),
});
/** EG ZPO (Fassung 1.6.2021) ist älter als die ZPO-Revision vom 1.1.2025; gleiche offene Frage wie RV-110 (OW). */
const AI_SCHEIDUNG = 'Wer über eine Scheidungsklage entscheidet, ist offen: Für sie gilt seit 1.1.2025 das vereinfachte Verfahren (Art. 291 Abs. 3 ZPO), was für den Bezirksgerichtspräsidenten spricht; das EG ZPO nennt ihn ausdrücklich aber nur für Scheidungen auf gemeinsames Begehren (Art. 4 Abs. 1 Ziff. 3 EG ZPO). Entscheidet das Bezirksgericht als Kollegialgericht, gilt 500–6000 (Art. 11 lit. a).';
const AI_EINZEL_KG = rahmen(300, 5000); // Art. 12 lit. a
/** RV-270: wie SG und AR. Art. 7 Abs. 1 Ziff. 1 EG ZPO erfasst alle summarischen Verfahren vor Kantonsgericht nach Art. 248 lit. a–d ZPO,
 *  Art. 12 GGV trennt Endentscheide und vorsorgliche Massnahmen. Wortlaut gelesen am 25.12.2026 (Fassungen 1.6.2021 und 1.1.2024). */
const AI_EINZIGE_INSTANZ = (nv: boolean) => `Ist das Kantonsgericht einzige kantonale Instanz, ist für summarische Verfahren nach Art. 248 lit. a–d ZPO der Kantonsgerichtspräsident zuständig (Art. 7 Abs. 1 Ziff. 1 EG ZPO). Dann gilt statt des ausgewiesenen Rahmens ${rahmenText(AI_EINZEL_KG)} für Endentscheide (Art. 12 lit. a)${nv ? '' : ', bei Streitwerten über 50 000 mit höherer Obergrenze (Art. 15)'}; unverändert bleibt es bei 200–3000 für vorsorgliche Massnahmen (Art. 12 lit. b).`;
/** RV-271: Art. 15 Abs. 1 GGV erhöht nur Zwischen- und Endentscheide, nicht die vorsorglichen Massnahmen (Art. 12 lit. b). */
const AI_EINZIGE: EinzigeInstanz = {
  faelle: [
    { titel: 'Endentscheid', gerichtskosten: mitErhoehung(aiGk('Art. 12 lit. a, Art. 15 (Kantonsgerichtspräsident)', AI_EINZEL_KG, AI_EINZIGE_INSTANZ, stufenVermerk(inSumme('AI', 'Endentscheid'), 'Art. 15 GGV'))) },
    { titel: 'vorsorgliche Massnahmen', gerichtskosten: aiGk('Art. 12 lit. b (Kantonsgerichtspräsident)', rahmen(200, 3000), AI_EINZIGE_INSTANZ) },
  ],
  vermerkGerichtskosten: (nv) => `AI, Gerichtskosten im summarischen Verfahren erster Instanz: ${AI_EINZIGE_INSTANZ(nv)}`,
  vermerkParteientschaedigung: `AI, Parteientschädigung im summarischen Verfahren: ${AI_HONORAR_EINZIGE}`,
};
const AI_TARIFE: EigeneTarife = {
  einzigeInstanzSummarisch: AI_EINZIGE,
  erstinstanz: {
    ordentlich: { vermerkGerichtskosten: AI_STUFEN },
    vereinfacht: { gerichtskosten: mitErhoehung(aiGk('Art. 10 lit. a, Art. 15 (Bezirksgerichtspräsident)', rahmen(300, 5000), (nv) => satz('Der Bezirksgerichtspräsident entscheidet im vereinfachten Verfahren (Art. 4 Abs. 1 Ziff. 2 EG ZPO, GS 270.000).', AI_SCHEIDUNG, !nv && erhoehungAI(5000)), AI_STUFEN)) },
    summarisch: {
      gerichtskosten: aiGk('Art. 10 lit. b (Bezirksgerichtspräsident)', SUMMARENTSCHEID, (nv) => satz('Der Bezirksgerichtspräsident entscheidet im summarischen Verfahren (Art. 4 Abs. 1 Ziff. 1 EG ZPO, GS 270.000).', AI_EINZIGE_INSTANZ(nv), !nv && summarErhoehung('Art. 15'), SCHKG_ERSTE), summarVermerk('AI', 'AI, Gerichtskosten im summarischen Verfahren erster Instanz (Bezirksgericht, 200–3000)', 'Art. 15 GGV')),
      honorarBasis: honorarSummarisch(AI_HONORAR),
      vermerkAufKarte: true,
    },
  },
  rechtsmittel: { ordentlich: aiRechtsmittel('ordentlich'), vereinfacht: aiRechtsmittel('vereinfacht'), summarisch: aiRechtsmittel('summarisch') },
};

// ─── Appenzell A.Rh.: Gebührenordnung (bGS 233.3), Anwaltstarif (bGS 145.53) ─
// JG (bGS 145.31) Art. 14 Abs. 1 lit. a/c: Einzelrichter für alle vereinfachten und
// summarischen Verfahren. Art. 25 Abs. 1 lit. a: gegen seine Entscheide ist der
// Einzelrichter des Obergerichts Berufungs- und Beschwerdeinstanz; Art. 24 Abs. 1 lit. b:
// sonst das Obergericht. Art. 20 Gebührenordnung erhöht alle Ansätze der Art. 14–19.
// Tarif Art. 10 Abs. 2 behält Art. 68 Abs. 1 GebV SchKG vor; die Verordnung (SR 281.35, Fassung 1.1.2026) endet mit Art. 63a.
const AR_HONORAR: HonorarNormen = { summarisch: 'Art. 10 Abs. 1', prozentSummarisch: '10–50 %', rechtsmittel: 'Art. 20', streitwert: '', doppelt: '2–37,5 %', familie: 'in Ehe- und Verwandtschaftssachen und im Bereich des Kindes- und Erwachsenenschutzes', zusatz: 'Art. 10 Abs. 2 behält Art. 68 Abs. 1 der Gebührenverordnung zum Bundesgesetz über Schuldbetreibung und Konkurs vor; deren geltende Fassung enthält diese Bestimmung nicht mehr.' };
const arGk = (artikel: string, regel: Rahmenregel, hinweis: (nv: boolean) => string, vermerk?: Vermerk) => paar(GERICHTSKOSTEN.AR, GERICHTSKOSTEN_NV.AR, artikel, regel, hinweis, vermerk);
const AR_EINZEL_OG = rahmen(30, 2000); // Art. 16 Abs. 1
const AR_STUFEN = stufenVermerk('AR, Gerichtskosten', 'Art. 20 Gebührenordnung');
const arErhoehung = (nv: boolean, hoechst: number) => (nv ? 'In besonders aufwendigen Fällen kann die Gebühr vervierfacht werden (Art. 20 Abs. 2).' : erhoehungAR(hoechst));
const arScheidung = (vf: Verfahren, artikel: string) => `In Scheidungssachen: 500–6000 (${artikel}).${vf === 'summarisch' ? ' Ob dazu auch vorsorgliche Massnahmen im Scheidungsverfahren (Art. 276 ZPO) zählen, sagt die Gebührenordnung nicht.' : ''}`;
/** RV-114: wie SG; Art. 25 Abs. 1 lit. b JG nennt auch die vorsorglichen Massnahmen. */
const AR_EINZIGE_INSTANZ = (nv: boolean) => `Sieht das Bundesrecht eine einzige kantonale Instanz vor, entscheidet über vorsorgliche Massnahmen und den Rechtsschutz in klaren Fällen die Einzelrichterin oder der Einzelrichter des Obergerichts (Art. 25 Abs. 1 lit. b JG). Dafür gilt der ausgewiesene Rahmen nicht, sondern ${rahmenText(AR_EINZEL_OG)} (Art. 16 Abs. 1)${nv ? '' : ', bei Streitwerten über 50 000 mit höherer Obergrenze (Art. 20 Abs. 1)'}.`;
/** RV-271: Art. 16 kennt einen Rahmen «für einen Entscheid oder eine Verfügung», darum eine Summe für beide Fälle von Art. 25 Abs. 1 lit. b JG. */
const AR_EINZIGE: EinzigeInstanz = {
  faelle: [{ titel: 'Rechtsschutz in klaren Fällen oder vorsorgliche Massnahmen', gerichtskosten: mitErhoehung(arGk('Art. 16 Abs. 1, Art. 20 (Einzelrichter des Obergerichts)', AR_EINZEL_OG, AR_EINZIGE_INSTANZ, AR_STUFEN)) }],
  ohneSumme: 'Andere summarische Sachen, für die eine einzige kantonale Instanz zuständig ist, entscheidet das Obergericht (Art. 24 Abs. 1 lit. a JG, bGS 145.31): 100–3000 für einen Beschluss, 200–5000 für ein Urteil oder einen Vorentscheid (Art. 19 lit. a und b der Gebührenordnung), bei Streitwerten über 50 000 erhöhbar (Art. 20 Abs. 1); dafür steht keine Summe da.',
  vermerkGerichtskosten: (nv) => `AR, Gerichtskosten im summarischen Verfahren erster Instanz: ${AR_EINZIGE_INSTANZ(nv)}`,
};
const arErste = (vf: 'vereinfacht' | 'summarisch') => mitErhoehung(arGk('Art. 14 Abs. 1, Art. 20 (Einzelrichter)', rahmen(30, 1500), (nv) => satz(
  'Die Einzelrichterin oder der Einzelrichter des Kantonsgerichts entscheidet alle vereinfachten und summarischen Verfahren (Art. 14 Abs. 1 lit. a und c JG, bGS 145.31).',
  vf === 'summarisch' && AR_EINZIGE_INSTANZ(nv), arScheidung(vf, 'Art. 14 Abs. 2'), arErhoehung(nv, 1500), vf === 'summarisch' && SCHKG_ERSTE), AR_STUFEN));
const arRechtsmittel = (vf: Verfahren): EigenerTarif => ({
  gerichtskosten: mitErhoehung(vf === 'ordentlich'
    ? arGk('Art. 19 lit. a und b, Art. 20 (Obergericht)', huelle(rahmen(100, 3000), rahmen(200, 5000)), (nv) => satz('Gleiche Ansätze für Berufung und Beschwerde: 200–5000 für ein Urteil oder einen Vorentscheid (Art. 19 lit. b), 100–3000 für einen Beschluss (Art. 19 lit. a). Ausgewiesen ist der Rahmen beider zusammen, denn die Form des Entscheids steht nicht im Voraus fest. Gegen Entscheide der Einzelrichterin oder des Einzelrichters des Kantonsgerichts entscheidet die Einzelrichterin oder der Einzelrichter des Obergerichts (Art. 25 Abs. 1 lit. a JG, bGS 145.31): 30–2000, in Scheidungssachen 500–6000 (Art. 16).', arErhoehung(nv, 5000), !nv && 'Für einen Beschluss gilt dieselbe Erhöhung, ausgehend von 3000.'),
      (sw) => satz('AR, Gerichtskosten im Rechtsmittelverfahren: Ausgewiesen ist der Rahmen von Urteil und Beschluss zusammen (Art. 19 Gebührenordnung).', AR_STUFEN(sw) ?? false))
    : arGk('Art. 16 Abs. 1, Art. 20 (Einzelrichter des Obergerichts)', AR_EINZEL_OG, (nv) => satz(
      'Gleicher Rahmen für Berufung und Beschwerde: Gegen Entscheide der Einzelrichterin oder des Einzelrichters des Kantonsgerichts entscheidet die Einzelrichterin oder der Einzelrichter des Obergerichts (Art. 25 Abs. 1 lit. a JG, bGS 145.31).',
      arScheidung(vf, 'Art. 16 Abs. 2'), arErhoehung(nv, 2000), vf === 'summarisch' && SCHKG_RECHTSMITTEL), AR_STUFEN)),
  honorarBasis: honorarRechtsmittel(AR_HONORAR, vf),
});
const AR_TARIFE: EigeneTarife = {
  einzigeInstanzSummarisch: AR_EINZIGE,
  erstinstanz: {
    ordentlich: { vermerkGerichtskosten: AR_STUFEN },
    vereinfacht: { gerichtskosten: arErste('vereinfacht') },
    summarisch: { gerichtskosten: arErste('summarisch'), honorarBasis: honorarSummarisch(AR_HONORAR) },
  },
  rechtsmittel: { ordentlich: arRechtsmittel('ordentlich'), vereinfacht: arRechtsmittel('vereinfacht'), summarisch: arRechtsmittel('summarisch') },
};

// ─── Wallis: LTar/GTar (RS 173.8) ───────────────────────────────────────────
// Gebühr, Art. 19: Tabelle erster Instanz, «kann einen Reduktions-Koeffizienten von 60 Prozent
// berücksichtigen» / «peut tenir compte». Das Kantonsgericht liest das als Kürzung UM höchstens 60 %:
// Rahmen 40–100 %. Tabelle ist Art. 16 (geldwert), Art. 17 (nicht geldwert, ordentlich und vereinfacht)
// oder Art. 18 (summarisch, Beschwerde «limité au droit»). Beschwerde: C3 25 186 (1.6.2026) und
// C1 25 138 (18.11.2025) nach Art. 18, C3 24 121 (24.1.2025) nach Art. 16; beides liegt in der Hülle.
// Honorar, Art. 35 Abs. 1 lit. a: Berufung, Kürzung um 60 %, ohne «kann»: 40 % der Ansätze von Art. 32
// bzw. 34 (C1 23 80 vom 23.10.2025 E. 20.2.3; C1 22 116 vom 31.7.2024 E. 7.2.3; C1 25 161 vom 14.10.2025:
// 440–4400). Abs. 2 lit. a: Beschwerde 550 bis 8'880 (DE) / 8'800 (FR); W-15 (a): der weitere Rahmen.
// Summarisches Verfahren: Die Tabellen Art. 16 und 32 gelten nur für geldwerte Streitigkeiten, die mit einem Endurteil
// enden (Art. 16 Abs. 3, 32 Abs. 2); sonst Art. 18 (Gebühr) und 34 (Honorar). Ob ein Endurteil ergeht, weiss der Rechner nicht.
const VS_GK_SUMMARISCH = rahmen(90, 4800); // Art. 18
const vsGebuehr = (r: Rahmenregel) => anteil(r, 40, 100);
const vsBerufungPe = (r: Rahmenregel) => anteil(r, 40, 40);
export const alsStaffel = (r: Rahmenregel): Rahmenregel => (r.typ === 'staffel_rahmen' ? r : { typ: 'staffel_rahmen', baender: [{ grenzeChf: INF, minChf: r.vonChf, maxChf: r.bisChf }] });
const VS_GK_BESCHWERDE = rahmen(36, 4800); // Art. 18 mit Art. 19: 40 % von 90
const VS_PE_BESCHWERDE = rahmen(550, 8880); // Art. 35 Abs. 2 lit. a
const VS_PE_BERUFUNG = { v: vsBerufungPe(rahmenregel(PARTEIENTSCHAEDIGUNG.VS)), nv: vsBerufungPe(rahmenregel(PARTEIENTSCHAEDIGUNG_NV.VS)) };
const VS_KUERZUNG = 'das Kantonsgericht kann die Gebühr um bis zu 60 % kürzen (Art. 19)';
const VS_STREITWERT = 'Massgebend ist der im Rechtsmittelverfahren noch streitige Betrag (so das Kantonsgericht im Urteil C1 22 116 vom 31.7.2024).';
/** Rahmen der Stufe, in die der Streitwert fällt. */
const vsRahmenBei = (r: Rahmenregel, sw: number) => {
  const b = r.typ === 'staffel_rahmen' && r.baender.find((x) => sw <= x.grenzeChf);
  return b ? rahmenText(rahmen(b.minChf as number, b.maxChf as number)) : '';
};
/** `ohneEndurteil`: nur im summarischen Verfahren, wo die Berufung nach Streitwert ein Endurteil voraussetzt. */
const vsBeide = (berufung: Rahmenregel, beschwerde: Rahmenregel, sw: number, ohneEndurteil?: Rahmenregel) =>
  `Bei diesem Streitwert: Berufung ${ohneEndurteil ? 'mit Endurteil ' : ''}${vsRahmenBei(berufung, sw)}, ${ohneEndurteil ? `Berufung ohne Endurteil ${rahmenText(ohneEndurteil)}, ` : ''}Beschwerde ${rahmenText(beschwerde)}.`;
const vsGkRechtsmittel = (vf: Verfahren): TarifPaar => {
  const v = vsGebuehr(rahmenregel(GERICHTSKOSTEN.VS));
  const nv = vsGebuehr(vf === 'summarisch' ? VS_GK_SUMMARISCH : rahmenregel(GERICHTSKOSTEN_NV.VS));
  const beschwerde = `${rahmenText(VS_GK_BESCHWERDE)}, nämlich 90–4800 (Art. 18), ebenfalls um bis zu 60 % kürzbar (Art. 19)`;
  const schluss = vf === 'summarisch' && SCHKG_RECHTSMITTEL;
  return {
    vermoegensrechtlich: tarif(GERICHTSKOSTEN.VS, 'Art. 19 (i.V.m. Art. 16 und 18)', huelle(v, alsStaffel(VS_GK_BESCHWERDE)), beideRechtsmittel(false,
      `Rahmen wie vor erster Instanz (Art. 16), doch ${VS_KUERZUNG}; je nach Streitwert ${rahmenText(v)}`, beschwerde,
      'In einzelnen Urteilen wendet das Kantonsgericht auch bei der Beschwerde den Ansatz nach Streitwert an (C3 24 121 vom 24.1.2025).',
      vf === 'summarisch' && `Der Ansatz nach Streitwert setzt im summarischen Verfahren ein Endurteil voraus (Art. 16 Abs. 3); sonst gilt auch für die Berufung ${rahmenText(VS_GK_BESCHWERDE)}.`,
      VS_STREITWERT, VS_VERDOPPELUNG, schluss)),
    nichtVermoegensrechtlich: tarif(GERICHTSKOSTEN_NV.VS, vf === 'summarisch' ? 'Art. 19 (i.V.m. Art. 18)' : 'Art. 19 (i.V.m. Art. 17 und 18)', huelle(nv, VS_GK_BESCHWERDE), vf === 'summarisch'
      ? satz(`Gleicher Rahmen für Berufung und Beschwerde: 90–4800 (Art. 18), doch ${VS_KUERZUNG}.`, VS_VERDOPPELUNG, schluss)
      : beideRechtsmittel(true, `${rahmenText(nv)}; vor erster Instanz gilt ${rahmenText(rahmenregel(GERICHTSKOSTEN_NV.VS))} (Art. 17), doch ${VS_KUERZUNG}`, beschwerde, VS_GUETERRECHT('Art. 17 Abs. 3'), VS_VERDOPPELUNG)),
    vermerk: (sw) => (vf === 'summarisch' && sw === 0 ? undefined : satz(huelleVermerk('VS', 'Gerichtskosten', 'Art. 16–19 LTar'), sw > 0 && vsBeide(v, VS_GK_BESCHWERDE, sw, vf === 'summarisch' ? VS_GK_BESCHWERDE : undefined))),
  };
};
const VS_PE_SONDERFAELLE = `Bei einem offensichtlichen Missverhältnis zum Streitwert oder zur tatsächlichen Arbeit darf das Gericht das Honorar tiefer ansetzen (Art. 29 Abs. 2), bei aussergewöhnlicher Arbeit höher (Art. 29 Abs. 1). ${VS_RECHTSBEISTAND}`;
const VS_PE_KUERZUNG = 'Das Gesetz spricht von einem «Reduktions-Koeffizienten von 60 Prozent»; das Kantonsgericht kürzt um 60 % (Urteile C1 23 80 vom 23.10.2025 und C1 22 116 vom 31.7.2024).';
const VS_PE_SCHKG = rahmenText(vsBerufungPe(rahmen(250, 3300))); // Art. 33 mit Art. 35 Abs. 1
const VS_PE_SCHKG_BERUFUNG = `Für die Berufung in Betreibungs- und Konkurssachen gilt ${VS_PE_SCHKG}, also 40 % von 250–3300 (Art. 35 Abs. 1 lit. a mit Art. 33). Dafür ist der ausgewiesene Rahmen zu eng, denn er beginnt höher.`;
const VS_PE_BESCHWERDE_TEXT = `550–8800 nach der französischen oder ${rahmenText(VS_PE_BESCHWERDE)} nach der deutschen Fassung, unabhängig vom Streitwert (Art. 35 Abs. 2 lit. a); ausgewiesen ist der weitere Rahmen`;
/** Art. 32 Abs. 1: über 1 Million «3.3 Prozent ohne 140'000 Franken zu überschreiten». `anteilProzent`: 40 für die Berufung. */
const vsSatz = (sw: number, anteilProzent = 100) => zahlText(Math.round((Math.min(sw * 0.033, 140000) * anteilProzent) / 100));
const vsPeRechtsmittel = (vf: Verfahren): TarifPaar => ({
  vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.VS, vf === 'summarisch' ? 'Art. 35 (i.V.m. Art. 32 und 34)' : 'Art. 35 (i.V.m. Art. 32)', vf === 'summarisch'
    ? huelle(huelle(VS_PE_BERUFUNG.v, alsStaffel(VS_PE_BERUFUNG.nv)), alsStaffel(VS_PE_BESCHWERDE))
    : huelle(VS_PE_BERUFUNG.v, alsStaffel(VS_PE_BESCHWERDE)), beideRechtsmittel(false,
    vf === 'summarisch'
      ? `40 % der Ansätze vor erster Instanz (Art. 35 Abs. 1 lit. a); endet das Verfahren mit einem Endurteil, sind das die Ansätze nach Streitwert (Art. 32 Abs. 2), sonst gilt ${rahmenText(VS_PE_BERUFUNG.nv)}, also 40 % von ${rahmenText(rahmenregel(PARTEIENTSCHAEDIGUNG_NV.VS))} (Art. 34)`
      : '40 % der Ansätze vor erster Instanz (Art. 35 Abs. 1 lit. a mit Art. 32)', VS_PE_BESCHWERDE_TEXT, VS_PE_KUERZUNG,
    `Über 1 000 000 Streitwert sind das 40 % des Rahmens von 33 000 bis 140 000, den das Kantonsgericht dort annimmt, also ${vsRahmenBei(VS_PE_BERUFUNG.v, INF)}. Über 300 000 bis 350 000 und über 900 000 bis 1 000 000 weichen die beiden Sprachfassungen auch bei Art. 32 voneinander ab; gerechnet ist mit dem weiteren Rahmen.`,
    VS_PE_SCHKG_BERUFUNG, VS_STREITWERT, 'Die MwSt. ist inbegriffen (Art. 27 Abs. 5).', VS_PE_SONDERFAELLE)),
  nichtVermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG_NV.VS, 'Art. 35 (i.V.m. Art. 34)', huelle(VS_PE_BERUFUNG.nv, VS_PE_BESCHWERDE), beideRechtsmittel(true,
    `${rahmenText(VS_PE_BERUFUNG.nv)}, also 40 % des Ansatzes vor erster Instanz (Art. 35 Abs. 1 lit. a mit Art. 34)`, VS_PE_BESCHWERDE_TEXT, VS_PE_KUERZUNG,
    VS_GUETERRECHT('Art. 34 Abs. 3'), VS_PE_SCHKG_BERUFUNG, 'Die MwSt. ist inbegriffen (Art. 27 Abs. 5).', VS_PE_SONDERFAELLE)),
  vermerk: (sw) => satz(huelleVermerk('VS', 'Parteientschädigung', 'Art. 35 LTar'),
    sw > 0 && vsBeide(VS_PE_BERUFUNG.v, VS_PE_BESCHWERDE, sw, vf === 'summarisch' ? VS_PE_BERUFUNG.nv : undefined),
    vf === 'summarisch' && `Für die Berufung in Betreibungs- und Konkurssachen gilt ${VS_PE_SCHKG} (Art. 33 und 35 LTar); der ausgewiesene Rahmen beginnt höher.`,
    sw > 1000000 && `Der Rahmen der Berufung${vf === 'summarisch' ? ' mit Endurteil' : ''} geht auf die Praxis des Kantonsgerichts zurück; vom gesetzlichen Satz (3,3 %, höchstens 140 000) wären 40 % hier ${vsSatz(sw, 40)}.`),
});
const vsHonorarVermerk = (sw: number) => (sw > 1000000 ? `VS, Parteientschädigung über 1 000 000 Streitwert: Das Gesetz nennt 3,3 % des Streitwerts, höchstens 140 000 (Art. 32 Abs. 1 LTar); das sind hier ${vsSatz(sw)}. Ausgewiesen ist der Rahmen, von dem das Kantonsgericht ausgeht: 33 000–140 000.` : undefined);
const vsRechtsmittel = (vf: Verfahren): EigenerTarif => ({ gerichtskosten: vsGkRechtsmittel(vf), parteientschaedigung: vsPeRechtsmittel(vf), vermerkAufKarte: true });
/** Mit Streitwert ausgewiesen: gemeinsamer Rahmen der Ansätze mit Endurteil (Art. 16 Abs. 3, 32 Abs. 2), ohne Endurteil
 *  (Art. 18, 34) und beim Honorar in SchKG-Sachen (Art. 33); welcher gilt, weiss der Rechner nicht. */
const VS_PE_SCHKG_ERSTE = rahmen(250, 3300); // Art. 33
const vsSummarisch: EigenerTarif = {
  gerichtskosten: {
    vermoegensrechtlich: { ...mitHinweis(GERICHTSKOSTEN.VS, SCHKG_ERSTE), artikel: 'Art. 16 und 18', regel: huelle(rahmenregel(GERICHTSKOSTEN.VS), alsStaffel(VS_GK_SUMMARISCH)), verifiziert: 'recherche' },
    nichtVermoegensrechtlich: tarif(GERICHTSKOSTEN_NV.VS, 'Art. 18', VS_GK_SUMMARISCH, `Gilt im summarischen Verfahren. ${VS_VERDOPPELUNG} ${SCHKG_ERSTE}`),
    vermerk: (sw) => (sw > 0 ? `VS, Gerichtskosten im summarischen Verfahren: Ausgewiesen ist der gemeinsame Rahmen zweier Ansätze. Endet das Verfahren mit einem Endurteil, gilt bei diesem Streitwert ${vsRahmenBei(rahmenregel(GERICHTSKOSTEN.VS), sw)} (Art. 16 LTar), sonst ${rahmenText(VS_GK_SUMMARISCH)} (Art. 18 LTar).` : undefined),
  },
  parteientschaedigung: {
    vermoegensrechtlich: { ...mitHinweis(PARTEIENTSCHAEDIGUNG.VS, `Im summarischen Verfahren gelten diese Ansätze nur, wenn es mit einem Endurteil endet (Art. 32 Abs. 2); sonst gilt ${rahmenText(rahmenregel(PARTEIENTSCHAEDIGUNG_NV.VS))} (Art. 34).`), artikel: 'Art. 32–34 (i.V.m. Art. 27)', regel: huelle(huelle(rahmenregel(PARTEIENTSCHAEDIGUNG.VS), alsStaffel(rahmenregel(PARTEIENTSCHAEDIGUNG_NV.VS))), alsStaffel(VS_PE_SCHKG_ERSTE)), verifiziert: 'recherche' },
    nichtVermoegensrechtlich: PARTEIENTSCHAEDIGUNG_NV.VS,
    vermerk: (sw) => (sw > 0
      ? satz(`VS, Parteientschädigung im summarischen Verfahren: Ausgewiesen ist der gemeinsame Rahmen dreier Ansätze. Endet das Verfahren mit einem Endurteil, gilt bei diesem Streitwert ${vsRahmenBei(rahmenregel(PARTEIENTSCHAEDIGUNG.VS), sw)} (Art. 32 LTar), sonst ${rahmenText(rahmenregel(PARTEIENTSCHAEDIGUNG_NV.VS))} (Art. 34 LTar); in Betreibungs- und Konkurssachen gilt ${rahmenText(VS_PE_SCHKG_ERSTE)} (Art. 33 LTar).`,
        sw > 1000000 && `Über 1 000 000 Streitwert nennt das Gesetz 3,3 % des Streitwerts, höchstens 140 000 (Art. 32 Abs. 1 LTar); das sind hier ${vsSatz(sw)}. Das Kantonsgericht geht dort von 33 000–140 000 aus.`)
      : 'VS, Parteientschädigung im summarischen Verfahren: In Betreibungs- und Konkurssachen gilt 250–3300 (Art. 33 LTar); im ausgewiesenen Rahmen ist das nicht berücksichtigt.'),
  },
  vermerkAufKarte: true,
};
const VS_TARIFE: EigeneTarife = {
  // Ordentlich und vereinfacht: Basistarif (gerichtskosten.ts, parteientschaedigung.ts), hier nur der Vermerk.
  erstinstanz: { ordentlich: { vermerkParteientschaedigung: vsHonorarVermerk, vermerkAufKarte: true }, vereinfacht: { vermerkParteientschaedigung: vsHonorarVermerk, vermerkAufKarte: true }, summarisch: vsSummarisch },
  rechtsmittel: { ordentlich: vsRechtsmittel('ordentlich'), vereinfacht: vsRechtsmittel('vereinfacht'), summarisch: vsRechtsmittel('summarisch') },
};

export const EIGENE_TARIFE: Partial<Record<KantonCode, EigeneTarife>> = {
  LU: {
    erstinstanz: { ordentlich: luOrdentlich, vereinfacht: luErste('vereinfacht'), summarisch: luErste('summarisch') },
    rechtsmittel: { ordentlich: luRechtsmittel('ordentlich'), vereinfacht: luRechtsmittel('vereinfacht'), summarisch: luRechtsmittel('summarisch') },
  },
  UR: {
    erstinstanz: {
      ordentlich: {
        gerichtskosten: { vermoegensrechtlich: mitHinweis(GERICHTSKOSTEN.UR, UR_FAMILIE_GK), nichtVermoegensrechtlich: mitHinweis(GERICHTSKOSTEN_NV.UR, UR_FAMILIE_GK) },
        parteientschaedigung: urPeErste,
      },
      vereinfacht: { gerichtskosten: urGkErste('vereinfacht'), parteientschaedigung: urPeErste },
      summarisch: {
        gerichtskosten: urGkErste('summarisch'),
        parteientschaedigung: {
          vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.UR, 'Art. 28 Abs. 4 (i.V.m. Abs. 1)', urPe.summarisch.v, `Maximal 50 % des Maximalansatzes nach Abs. 1; keine Untergrenze im Tarif. ${UR_FAMILIE_PE}`),
          nichtVermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG_NV.UR, 'Art. 28 Abs. 4 (i.V.m. Abs. 2)', urPe.summarisch.nv, `Maximal 50 % des Maximalansatzes nach Abs. 2; keine Untergrenze im Tarif. ${UR_FAMILIE_PE}`),
          vermerk: 'UR, Parteientschädigung im summarischen Verfahren: In familienrechtlichen Verfahren gilt 1000–10 000 (Art. 28 Abs. 3 GGebR). Für die übrigen nennt der Tarif nur eine Obergrenze (Art. 28 Abs. 4 GGebR), darum beginnt der Rahmen bei 0.',
        },
      },
    },
    rechtsmittel: { ordentlich: urRechtsmittel('ordentlich'), vereinfacht: urRechtsmittel('vereinfacht'), summarisch: urRechtsmittel('summarisch') },
  },
  OW: {
    erstinstanz: {
      ordentlich: { gerichtskosten: owOrdentlich, parteientschaedigung: owPeErste },
      vereinfacht: { gerichtskosten: owGkErste, parteientschaedigung: owPeErste },
      summarisch: { gerichtskosten: owGkErste, parteientschaedigung: owPeSummarisch },
    },
    rechtsmittel: { ordentlich: owRechtsmittel('ordentlich'), vereinfacht: owRechtsmittel('vereinfacht'), summarisch: owRechtsmittel('summarisch') },
  },
  SZ: SZ_TARIFE,
  GR: GR_TARIFE,
  BE: BE_TARIFE,
  SG: SG_TARIFE,
  AI: AI_TARIFE,
  AR: AR_TARIFE,
  VS: VS_TARIFE,
};
