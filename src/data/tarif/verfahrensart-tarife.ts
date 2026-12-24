// ─── Eigene Tarife je Verfahrensart und Rechtsmittel (RV-22) ────────────────
//
// Manche Kantone setzen für das vereinfachte und das summarische Verfahren sowie
// für Rechtsmittel EIGENE Frankenrahmen. Ein Faktor auf den ordentlichen Tarif
// (modifikatoren.ts) bildet das falsch ab. Ein Eintrag hier ERSETZT den Faktor;
// wo keiner steht, gilt weiter Tarif × Faktor. Stand 24.12.2026: LU, UR, OW
// (SZ, SG, AI, AR, GR, BE folgen, RV-22 Teil b).
//
// Am amtlichen Wortlaut gelesen am 24.12.2026 (LexWork-API, je geltende Fassung,
// keine künftige Fassung angekündigt):
//  · LU  JusKV SRL 265, Fassung 1.1.2026: §§ 5–10, 31
//  · UR  GGebR RB 2.3232, Fassung 1.10.2023: Art. 5–9, 28, 29
//  · OW  GebOR GDB 134.15, Fassung 1.3.2015: Art. 9, 12, 14, 32, 35, 35a, 36;
//        Zuständigkeit GOG GDB 134.1, Fassung 1.4.2022: Art. 34 Abs. 1
// Erlass, Quelle, Stand und Bemessungskriterien kommen aus dem Basistarif (§5);
// Prozent-Tarife werden aus dem Rahmen gerechnet, auf den die Norm verweist.
// Abnahme David offen (§7): nichts trägt 'geprüft'.

import type { TarifRegel } from '../../lib/tarif/staffel';
import type { KantonCode, KantonalerTarif } from './typen';
import { GERICHTSKOSTEN } from './gerichtskosten';
import { PARTEIENTSCHAEDIGUNG } from './parteientschaedigung';
import { GERICHTSKOSTEN_NV, PARTEIENTSCHAEDIGUNG_NV } from './nicht-vermoegensrechtlich';

const INF = Infinity;

/** Ein Tarif je Streitgegenstand: mit und ohne Vermögensinteresse. */
export interface TarifPaar {
  vermoegensrechtlich: KantonalerTarif;
  nichtVermoegensrechtlich: KantonalerTarif;
  /** Kurztext für Übersichten ohne Tarifhinweis (Kantonsvergleich, Instanzenzug),
   *  wo der Rahmen allein missverstanden würde (§8). */
  vermerk?: string;
}
/** Fehlt ein Posten, gilt dafür der Basistarif (× Faktor aus modifikatoren.ts). */
export interface EigenerTarif {
  gerichtskosten?: TarifPaar;
  parteientschaedigung?: TarifPaar;
}
type JeVerfahren = Partial<Record<'ordentlich' | 'vereinfacht' | 'summarisch', EigenerTarif>>;
export interface EigeneTarife {
  erstinstanz: JeVerfahren;
  /** Schlüssel = Verfahrensart der VORINSTANZ (die Normen verweisen auf deren Rahmen). */
  rechtsmittel: JeVerfahren;
}

type Rahmenregel = Extract<TarifRegel, { typ: 'rahmen' | 'staffel_rahmen' }>;

const rahmenregel = (t: KantonalerTarif): Rahmenregel => {
  if (t.regel.typ !== 'rahmen' && t.regel.typ !== 'staffel_rahmen') throw new Error(`${t.kanton}: Rahmenregel erwartet, nicht ${t.regel.typ}.`);
  return t.regel;
};

/** Rahmen «von % bis % der Ansätze»: Untergrenze × von, Obergrenze × bis.
 *  `vonProzent` 0 = die Norm nennt keine Untergrenze. `mindestChf` hebt die
 *  Untergrenze an («jedenfalls nicht weniger als»). */
function anteil(regel: Rahmenregel, vonProzent: number, bisProzent: number, mindestChf = 0): Rahmenregel {
  const unten = (chf: number) => Math.max((chf * vonProzent) / 100, mindestChf);
  const oben = (x: number) => (x * bisProzent) / 100;
  if (regel.typ === 'rahmen') return { typ: 'rahmen', vonChf: unten(regel.vonChf), bisChf: oben(regel.bisChf) };
  return {
    typ: 'staffel_rahmen',
    baender: regel.baender.map((b) => ({
      grenzeChf: b.grenzeChf,
      ...(vonProzent === 0 ? { minChf: 0 }
        : b.minProzent != null ? { minProzent: (b.minProzent * vonProzent) / 100 }
        : { minChf: unten(b.minChf as number) }),
      ...(b.maxProzent != null ? { maxProzent: oben(b.maxProzent) } : { maxChf: oben(b.maxChf as number) }),
      ...(b.hinweis ? { hinweis: b.hinweis } : {}),
    })),
  };
}

/** Hülle zweier Rahmen: tiefste Unter- bis höchste Obergrenze, je Band beider Staffeln.
 *  Für Fälle, in denen zwei Normen in Frage kommen und der Rechner nicht weiss, welche gilt (§8). */
function huelle(a: Rahmenregel, b: Rahmenregel): Rahmenregel {
  if (a.typ === 'rahmen' && b.typ === 'rahmen') return rahmen(Math.min(a.vonChf, b.vonChf), Math.max(a.bisChf, b.bisChf));
  if (a.typ !== 'staffel_rahmen' || b.typ !== 'staffel_rahmen') throw new Error('Hülle: zwei Rahmen oder zwei Staffeln erwartet.');
  const grenzen = [...new Set([...a.baender, ...b.baender].map((x) => x.grenzeChf))].sort((x, y) => x - y);
  return {
    typ: 'staffel_rahmen',
    baender: grenzen.map((grenzeChf) => {
      const beide = [a, b].map((s) => s.baender.find((x) => grenzeChf <= x.grenzeChf)!);
      const prozent = Math.max(...beide.map((x) => x.maxProzent ?? 0));
      const fest = Math.max(...beide.map((x) => x.maxChf ?? 0));
      // Treffen Franken und Prozent zusammen, müssen die Franken im ganzen Band höher sein.
      if (fest > 0 && prozent > 0 && fest < (prozent * grenzeChf) / 100) throw new Error(`Hülle: Obergrenze im Band bis ${grenzeChf} nicht eindeutig.`);
      const hinweis = beide.find((x) => x.hinweis)?.hinweis;
      return {
        grenzeChf,
        minChf: Math.min(...beide.map((x) => x.minChf as number)),
        ...(fest > 0 ? { maxChf: fest } : { maxProzent: prozent }),
        ...(hinweis ? { hinweis } : {}),
      };
    }),
  };
}

const zahlText = (n: number): string => (n < 10000 ? String(n) : String(n).replace(/\B(?=(\d{3})+$)/g, ' '));
/** Rahmen als Hinweistext, aus denselben Daten wie die Rechnung (§5). */
const rahmenText = (r: Rahmenregel): string => r.typ === 'rahmen'
  ? `${zahlText(r.vonChf)}–${zahlText(r.bisChf)}`
  : r.baender.map((b, i) => {
    const vor = r.baender[i - 1]?.grenzeChf;
    const wo = b.grenzeChf === INF ? 'darüber'
      : b.grenzeChf % 1 !== 0 ? `unter ${zahlText(Math.ceil(b.grenzeChf))}`
      : vor !== undefined && vor % 1 !== 0 ? `genau ${zahlText(b.grenzeChf)}` : `bis ${zahlText(b.grenzeChf)}`;
    return `${wo}: ${zahlText(b.minChf as number)}${b.maxProzent != null ? ` bis ${String(b.maxProzent).replace('.', ',')} % des Streitwerts` : `–${zahlText(b.maxChf as number)}`}`;
  }).join('; ');

const tarif = (basis: KantonalerTarif, artikel: string, regel: TarifRegel, hinweis?: string): KantonalerTarif =>
  ({ ...basis, artikel, regel, hinweis, verifiziert: 'recherche' });

const rahmen = (vonChf: number, bisChf: number): Rahmenregel => ({ typ: 'rahmen', vonChf, bisChf });

/** Basistarif unverändert, nur mit ergänztem Hinweis. */
const mitHinweis = (basis: KantonalerTarif, zusatz: string): KantonalerTarif =>
  ({ ...basis, hinweis: [basis.hinweis, zusatz].filter(Boolean).join(' ') });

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
const OW_NUR_BESCHWERDE = 'Nur die Beschwerde steht offen gegen Entscheide des Vollstreckungsgerichts und in den SchKG-Sachen nach Art. 309 ZPO, namentlich Rechtsöffnung und Arrest. Gegen prozessleitende Verfügungen ist sie nur in den vom Gesetz bestimmten Fällen zulässig oder wenn ein nicht leicht wiedergutzumachender Nachteil droht (Art. 319 lit. b ZPO).';
const OW_BERUFUNG_AB = 'Die Berufung setzt voraus, dass die zuletzt aufrechterhaltenen Rechtsbegehren vor erster Instanz mindestens 10 000 betrugen (Art. 308 Abs. 2 ZPO); der noch streitige Betrag ist dafür nicht massgebend. Sonst bleibt die Beschwerde.';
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
    ...weitere, OW_NUR_BESCHWERDE,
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
        gkHinweis(berufungV, OW_BESCHWERDE.v, familie(false), OW_STREITWERT, OW_BERUFUNG_AB)),
      nichtVermoegensrechtlich: tarif(GERICHTSKOSTEN_NV.OW, `Art. 14 Abs. 1 (i.V.m. ${vorinstanz})`, huelle(berufungNv, OW_BESCHWERDE.nv), gkHinweis(berufungNv, OW_BESCHWERDE.nv, ...(vf === 'ordentlich' ? [familie(true)] : []))),
      vermerk: 'OW, Gerichtskosten im Rechtsmittelverfahren: Ausgewiesen ist der Rahmen von Berufung und Beschwerde zusammen (Art. 14 GebOR).',
    },
    parteientschaedigung: {
      vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.OW, `Art. 36 (i.V.m. ${peNorm})`, anteil(rahmenregel(peV), 20, 100, 500), peHinweis(`Bemessen nach dem in zweiter Instanz noch streitigen Betrag.${vf === 'summarisch' ? '' : ` ${OW_EHE}`}`)),
      nichtVermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG_NV.OW, `Art. 36 (i.V.m. ${peNorm})`, anteil(rahmenregel(peNv), 20, 100, 500), peHinweis(ehesachen)),
    },
  };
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
};
