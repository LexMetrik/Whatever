// ─── Prozesskosten-Engine (Art. 95/96 ZPO) ─────────────────────────────────
//
// FAHRPLAN-PRODUKTAUSBAU-BURGGRABEN P1 (Hauptmoat). Dünner Lader über dem
// fachneutralen Tarif-Primitiv (`tarif/staffel`) und der kantonalen Datenschicht
// (`data/tarif/*`). Gliederung strikt nach Art. 95 ZPO:
//   Prozesskosten = Gerichtskosten (Entscheidgebühr) + Parteientschädigung.
// Vorgeschaltet die kostenlosen Verfahren nach Art. 113/114 ZPO (mit der
// Unterscheidung Schlichtung ↔ Entscheidverfahren). Determinismus §2: keine
// Schätzung — Ermessenstarife liefern die Spanne, nie einen erfundenen Punkt.
// Grundlage/Verifikation: bibliothek/recherche/prozesskosten-zpo-95-96.md.

import type { Berechnungsergebnis, Rechenschritt, Normverweis } from '../types/legal';
import { chfBedingt, chfGanz } from './format';
import { auswertenTarif, skaliereErgebnis, type TarifErgebnis } from './tarif/staffel';
import { MODIFIKATOREN } from '../data/tarif/modifikatoren';
import { EIGENE_TARIFE as EIGENE_TARIFE_UEBRIGE, mitHinweis, vermerkText, type EigeneTarife, type TarifPaar } from '../data/tarif/verfahrensart-tarife';
import { BL_PE_BESCHWERDE, EIGENE_TARIFE_DEUTSCHSCHWEIZ } from '../data/tarif/verfahrensart-tarife-deutschschweiz';
import { EIGENE_TARIFE_ROMANDIE } from '../data/tarif/verfahrensart-tarife-romandie';
import { GERICHTSKOSTEN } from '../data/tarif/gerichtskosten';
import { SCHLICHTUNG, SCHLICHTUNG_ARBEIT } from '../data/tarif/schlichtung';
import { HANDELSGERICHT_TARIF } from '../data/tarif/hinweistexte';
import { PARTEIENTSCHAEDIGUNG, RICHTPUNKT_GRUNDLAGE } from '../data/tarif/parteientschaedigung';
import { KANTONE, MWST_NORMALSATZ_PROZENT, type KantonCode, type KantonalerTarif } from '../data/tarif/typen';
import {
  BGER_GERICHTSKOSTEN, BGER_GERICHTSKOSTEN_REDUZIERT, BGER_GERICHTSKOSTEN_OHNE_VERMOEGEN,
  BGER_PARTEIENTSCHAEDIGUNG, BGER_PARTEIENTSCHAEDIGUNG_OHNE_VERMOEGEN, type BgerTarif,
} from '../data/tarif/bundesgericht';
import { GERICHTSKOSTEN_NV, PARTEIENTSCHAEDIGUNG_NV, SCHLICHTUNG_NV } from '../data/tarif/nicht-vermoegensrechtlich';

export type { KantonCode } from '../data/tarif/typen';
export { KANTONE } from '../data/tarif/typen';

/** Eigene Tarife je Verfahrensart, aus allen Tabellen (jeder Kanton steht in genau einer). */
const EIGENE_TARIFE: Partial<Record<KantonCode, EigeneTarife>> = { ...EIGENE_TARIFE_UEBRIGE, ...EIGENE_TARIFE_DEUTSCHSCHWEIZ, ...EIGENE_TARIFE_ROMANDIE };

export type Verfahrensphase = 'schlichtung' | 'entscheid';

export type Materie =
  | 'allgemein'
  | 'arbeit'
  | 'miete_pacht'
  | 'gleichstellung'
  | 'behindertengleichstellung'
  | 'mitwirkung'
  | 'zusatzversicherung_kvg'
  | 'datenschutz'
  | 'gewaltschutz';

export const MATERIEN: { wert: Materie; label: string }[] = [
  { wert: 'allgemein', label: 'Allgemeine vermögensrechtliche Streitigkeit' },
  { wert: 'arbeit', label: 'Arbeitsrecht (inkl. AVG)' },
  { wert: 'miete_pacht', label: 'Miete/Pacht von Wohn-/Geschäftsräumen' },
  { wert: 'gleichstellung', label: 'Gleichstellung (GlG)' },
  { wert: 'behindertengleichstellung', label: 'Behindertengleichstellung (BehiG)' },
  { wert: 'mitwirkung', label: 'Mitwirkungsgesetz' },
  { wert: 'zusatzversicherung_kvg', label: 'Zusatzversicherung zur sozialen Krankenversicherung' },
  { wert: 'datenschutz', label: 'Datenschutz (DSG)' },
  { wert: 'gewaltschutz', label: 'Gewaltschutz (Art. 28b/28c ZGB)' },
];

export const VERFAHRENSPHASEN: { wert: Verfahrensphase; label: string }[] = [
  { wert: 'entscheid', label: 'Entscheidverfahren (Gericht)' },
  { wert: 'schlichtung', label: 'Schlichtungsverfahren' },
];

/** Instanz. 'erstinstanz' = kantonale erste Instanz; 'rechtsmittel' = obere
 *  kantonale Instanz (Berufung/Beschwerde, Faktor auf den kant. Tarif);
 *  'handelsgericht' = einzige kantonale Instanz für handelsrechtliche
 *  Streitigkeiten (Art. 6 ZPO; nur ZH/BE/AG/SG), in BE und SG eigener Tarif, direkt → BGer;
 *  'bundesgericht' = Beschwerde ans BGer (bundesrechtlicher Tarif, Art. 65/68 BGG). */
export type Instanz = 'erstinstanz' | 'rechtsmittel' | 'handelsgericht' | 'bundesgericht';

/** Kantone mit einem Handelsgericht (Art. 6 ZPO). */
const HANDELSGERICHT_KANTONE: readonly KantonCode[] = ['ZH', 'BE', 'AG', 'SG'];

/** Verfahrensart als Kosten-Modifikator (nur erste/Rechtsmittelinstanz, nicht BGer). */
export type Verfahrensart = 'ordentlich' | 'vereinfacht' | 'summarisch';

export const INSTANZEN: { wert: Instanz; label: string }[] = [
  { wert: 'erstinstanz', label: 'Erste Instanz (kantonal)' },
  { wert: 'rechtsmittel', label: 'Rechtsmittel (Berufung/Beschwerde)' },
  { wert: 'handelsgericht', label: 'Handelsgericht (einzige Instanz)' },
  { wert: 'bundesgericht', label: 'Bundesgericht' },
];
export const VERFAHRENSARTEN: { wert: Verfahrensart; label: string }[] = [
  { wert: 'ordentlich', label: 'Ordentliches Verfahren' },
  { wert: 'vereinfacht', label: 'Vereinfachtes Verfahren (Art. 243 ZPO)' },
  { wert: 'summarisch', label: 'Summarisches Verfahren' },
];

export interface ProzesskostenEingabe {
  kanton: KantonCode;
  streitwertCHF: number;
  phase: Verfahrensphase;
  materie: Materie;
  /** Default 'erstinstanz' (additiv; bestehende Aufrufe unverändert). */
  instanz?: Instanz;
  /** Default 'ordentlich' (sonst eigener kantonaler Tarif oder Faktor auf den Basistarif). */
  verfahren?: Verfahrensart;
  /** true = nicht vermögensrechtliche Streitigkeit (kein Streitwert): eigener
   *  kantonaler Gebührenrahmen, Festsetzung nach Bedeutung/Aufwand (Ermessen). */
  nichtVermoegensrechtlich?: boolean;
}

/** Herkunfts-/Anzeige-Metadaten eines Tarifs (ohne die Regel selbst). */
interface TarifQuelle {
  erlassName: string;
  erlassNr: string;
  artikel: string;
  quelleUrl: string;
  stand: string;
  verifiziert: KantonalerTarif['verifiziert'];
  hinweis?: string;
  /** true = Betrag bereits inkl. MwSt (kein MwSt-Aufschlag auf die PE). */
  mwstInbegriffen?: boolean;
  /** Norm dazu, wenn sie nicht in `artikel` steht. */
  mwstNorm?: string;
  /** Bedingung dazu (SZ). */
  mwstBedingung?: string;
  /** I4 — Bemessungskriterien der kantonalen Norm (Anzeige bei Spanne, §8). */
  kriterien?: string[];
  /** Bezeichnung der Bemessungsnorm, aus der `kriterien` stammen. */
  kriterienNorm?: string;
  /** Norm des interpolierten Richtpunkts (nur Tarife mit `interpoliert`). */
  richtpunktNorm?: string;
}

export interface PostenErgebnis {
  /** true = für diese Konstellation werden keine Kosten gesprochen. */
  kostenlos: boolean;
  /** Norm + Materie, wenn kostenlos (Art. 113/114 ZPO). */
  kostenlosGrund?: string;
  /** true = die Parteientschädigung ist ausgeschlossen (Art. 113 Abs. 1 ZPO, GL, BS); der eigene Anwalt bleibt geschuldet, sein Betrag ist offen. */
  eigenerAnwaltOffen?: true;
  /** true = Schlichtungspauschale (Art. 95 II lit. a ZPO): eigener, meist
   *  reduzierter Tarif (nicht die Entscheidgebühr) — hier nicht beziffert. */
  schlichtungspauschale?: boolean;
  /** Tarif-Ergebnis (Betrag oder Rahmen), wenn nicht kostenlos. */
  ergebnis?: TarifErgebnis;
  quelle: TarifQuelle;
  /** Kurztext zum Rahmen für Übersichten ohne Tarifhinweis (Kantonsvergleich, Instanzenzug). */
  vermerk?: string;
  /** Rahmen, der vor der einzigen kantonalen Instanz gilt (SG, AR, AI summarisch); ebenfalls für Übersichten, auf der Karte steht er im Tarifhinweis. */
  vermerkEinzigeInstanz?: string;
}

export interface ProzesskostenErgebnis {
  kanton: KantonCode;
  streitwertCHF: number;
  phase: Verfahrensphase;
  materie: Materie;
  gerichtskosten: PostenErgebnis;
  parteientschaedigung: PostenErgebnis;
  hinweise: string[];
}

const quelle = (t: KantonalerTarif): TarifQuelle => ({
  erlassName: t.erlassName, erlassNr: t.erlassNr, artikel: t.artikel,
  quelleUrl: t.quelleUrl, stand: t.stand, verifiziert: t.verifiziert, hinweis: t.hinweis, mwstInbegriffen: t.mwstInbegriffen, mwstNorm: t.mwstNorm, mwstBedingung: t.mwstBedingung,
  kriterien: t.kriterien, kriterienNorm: t.kriterienNorm,
});

const bgerQuelle = (t: BgerTarif): TarifQuelle => ({
  erlassName: t.erlassName, erlassNr: t.erlassNr, artikel: t.artikel,
  quelleUrl: t.quelleUrl, stand: t.stand, verifiziert: 'doppelt', hinweis: t.hinweis, mwstInbegriffen: t.mwstInbegriffen,
});

/** true = Posten nach dem Tarif des Bundesgerichts; dann gilt für Vorschuss, Verteilung und unentgeltliche
 *  Rechtspflege das BGG (Art. 62–68), nicht die ZPO. Am Tarif gelesen, damit Posten und Norm nie auseinanderlaufen. */
const nachBgg = (p: PostenErgebnis): boolean =>
  p.quelle.erlassNr === BGER_GERICHTSKOSTEN.erlassNr || p.quelle.erlassNr === BGER_PARTEIENTSCHAEDIGUNG.erlassNr;

interface KostenlosBefund { kostenlos: boolean; norm?: string; grund?: string; }

/** Gerichtskosten-Kostenlosigkeit nach Art. 113 Abs. 2 (Schlichtung) bzw.
 *  Art. 114 ZPO (Entscheidverfahren). WICHTIG: Miete/Pacht ist NUR in der
 *  Schlichtung kostenfrei (Art. 113 II lit. c), NICHT im Entscheidverfahren. */
function gerichtskostenKostenlos(phase: Verfahrensphase, materie: Materie, streitwertCHF: number, nichtVermoegensrechtlich = false): KostenlosBefund {
  // Die Arbeits-Kostenfreiheit (Art. 113 II lit. d / 114 lit. c) knüpft an einen
  // Streitwert ≤ 30 000 an — bei einer nicht vermögensrechtlichen Streitigkeit
  // (kein Streitwert) greift sie nicht automatisch (§8: ehrlich nicht annehmen).
  const arbeitFrei = !nichtVermoegensrechtlich && streitwertCHF <= 30000;
  if (phase === 'schlichtung') {
    switch (materie) {
      case 'gleichstellung': return { kostenlos: true, norm: 'Art. 113 Abs. 2 lit. a ZPO', grund: 'Gleichstellungsgesetz' };
      case 'behindertengleichstellung': return { kostenlos: true, norm: 'Art. 113 Abs. 2 lit. b ZPO', grund: 'Behindertengleichstellungsgesetz' };
      case 'miete_pacht': return { kostenlos: true, norm: 'Art. 113 Abs. 2 lit. c ZPO', grund: 'Miete/Pacht von Wohn-/Geschäftsräumen' };
      case 'arbeit': return arbeitFrei ? { kostenlos: true, norm: 'Art. 113 Abs. 2 lit. d ZPO', grund: 'Arbeitsverhältnis bis Streitwert CHF 30 000' } : { kostenlos: false };
      case 'mitwirkung': return { kostenlos: true, norm: 'Art. 113 Abs. 2 lit. e ZPO', grund: 'Mitwirkungsgesetz' };
      case 'zusatzversicherung_kvg': return { kostenlos: true, norm: 'Art. 113 Abs. 2 lit. f ZPO', grund: 'Zusatzversicherung zur sozialen Krankenversicherung' };
      case 'datenschutz': return { kostenlos: true, norm: 'Art. 113 Abs. 2 lit. g ZPO', grund: 'Datenschutzgesetz' };
      default: return { kostenlos: false };
    }
  }
  switch (materie) {
    case 'gleichstellung': return { kostenlos: true, norm: 'Art. 114 lit. a ZPO', grund: 'Gleichstellungsgesetz' };
    case 'behindertengleichstellung': return { kostenlos: true, norm: 'Art. 114 lit. b ZPO', grund: 'Behindertengleichstellungsgesetz' };
    case 'arbeit': return arbeitFrei ? { kostenlos: true, norm: 'Art. 114 lit. c ZPO', grund: 'Arbeitsverhältnis bis Streitwert CHF 30 000' } : { kostenlos: false };
    case 'mitwirkung': return { kostenlos: true, norm: 'Art. 114 lit. d ZPO', grund: 'Mitwirkungsgesetz' };
    case 'zusatzversicherung_kvg': return { kostenlos: true, norm: 'Art. 114 lit. e ZPO', grund: 'Zusatzversicherung zur sozialen Krankenversicherung' };
    case 'gewaltschutz': return { kostenlos: true, norm: 'Art. 114 lit. f ZPO', grund: 'Gewalt/Drohung/Nachstellung (Art. 28b/28c ZGB)' };
    case 'datenschutz': return { kostenlos: true, norm: 'Art. 114 lit. g ZPO', grund: 'Datenschutzgesetz' };
    // miete_pacht: im Entscheidverfahren NICHT kostenlos (nur Schlichtung)
    default: return { kostenlos: false };
  }
}

/** Streitwertgrenze des vereinfachten Verfahrens (Art. 243 Abs. 1 ZPO). */
const VEREINFACHT_GRENZE_CHF = 30_000;

/** Materien, die ganz unter Art. 243 Abs. 2 ZPO fallen, mit dem Buchstaben. Nur teilweise erfasst
 *  und darum nicht hier: Miete/Pacht (lit. c) und Datenschutz (lit. d, nur Auskunftsrecht). */
const VEREINFACHT_OHNE_STREITWERTGRENZE: Partial<Record<Materie, string>> = {
  gleichstellung: 'a', gewaltschutz: 'b', mitwirkung: 'e', zusatzversicherung_kvg: 'f',
};
/** Die vier Fälle von Art. 243 Abs. 2 lit. c ZPO. */
const MIETE_ABS2 = 'die Hinterlegung von Miet- und Pachtzinsen, den Schutz vor missbräuchlichen Miet- und Pachtzinsen, den Kündigungsschutz oder die Erstreckung des Miet- oder Pachtverhältnisses';

/** Selbstständige Klagen über Kinderbelange: vereinfacht, unabhängig vom Streitwert; darum keine Sicherheit
 *  (Art. 99 Abs. 3 lit. a ZPO). Die Materie «allgemein» umfasst sie, der Rechner kennt sie nicht einzeln. */
const KINDERBELANGE = 'Ausnahme: Selbstständige Klagen über Kinderunterhalt und weitere Kinderbelange laufen im vereinfachten Verfahren (Art. 295 ZPO)';

/** `pruefen`: Bedingung, unter der statt der Vorgabe «vereinfacht» gilt (Miete/Pacht, Datenschutz); der letzte Satz von `grund` nennt sie. */
export interface VerfahrensartVorgabe { verfahren: Verfahrensart; grund: string; pruefen?: string }

/** Verfahrensart, die Art. 243 ZPO (Fassung 1.7.2026) aus Streitwert und Materie ergibt; nur
 *  kantonale Instanzen. Das summarische Verfahren hängt an der Art des Begehrens (Art. 248 ZPO)
 *  und ist darum nie Vorgabe. Miete/Pacht und Datenschutz ausserhalb von Abs. 1: ob ein Fall von
 *  Abs. 2 vorliegt, weiss der Rechner nicht; Vorgabe «ordentlich», der Grund nennt die Fälle (§8). */
export function verfahrensartVorgabe(
  e: Pick<ProzesskostenEingabe, 'streitwertCHF' | 'materie' | 'instanz' | 'nichtVermoegensrechtlich'>,
): VerfahrensartVorgabe {
  pruefeStreitwert(e.streitwertCHF);
  if (e.instanz === 'handelsgericht') return { verfahren: 'ordentlich', grund: 'Vor dem Handelsgericht gilt das vereinfachte Verfahren nicht (Art. 243 Abs. 3 ZPO).' };
  const lit = VEREINFACHT_OHNE_STREITWERTGRENZE[e.materie];
  if (lit) return { verfahren: 'vereinfacht', grund: `Diese Streitigkeit läuft unabhängig vom Streitwert im vereinfachten Verfahren (Art. 243 Abs. 2 lit. ${lit} ZPO).` };
  const vorinstanz = e.instanz === 'rechtsmittel' && !e.nichtVermoegensrechtlich ? ' Für die Verfahrensart massgebend ist der Streitwert vor der Vorinstanz.' : '';
  if (!e.nichtVermoegensrechtlich && e.streitwertCHF <= VEREINFACHT_GRENZE_CHF) {
    const einzigeInstanz = e.materie === 'allgemein' ? ' Ausnahme: Vor der einzigen kantonalen Instanz nach Art. 5 ZPO (z. B. geistiges Eigentum, Kartell- oder Firmenrecht) gilt das ordentliche Verfahren (Art. 243 Abs. 3 ZPO).' : '';
    return { verfahren: 'vereinfacht', grund: `Bis CHF 30 000 Streitwert gilt in vermögensrechtlichen Streitigkeiten das vereinfachte Verfahren (Art. 243 Abs. 1 ZPO).${einzigeInstanz}${vorinstanz}` };
  }
  const ausnahme = e.materie === 'miete_pacht' ? ` Betrifft der Streit ${MIETE_ABS2}, gilt unabhängig vom Streitwert das vereinfachte Verfahren (Art. 243 Abs. 2 lit. c ZPO).`
    : e.materie === 'datenschutz' ? ' Geht es um die Durchsetzung des Auskunftsrechts nach Art. 25 DSG, gilt unabhängig vom Streitwert das vereinfachte Verfahren (Art. 243 Abs. 2 lit. d ZPO).'
    : e.materie === 'allgemein' ? ` ${KINDERBELANGE}.` : '';
  return { verfahren: 'ordentlich', grund: `${e.nichtVermoegensrechtlich
    ? 'In nicht vermögensrechtlichen Streitigkeiten gilt das ordentliche Verfahren, soweit das Gesetz nichts anderes bestimmt (Art. 219, 243 ZPO).'
    : 'Über CHF 30 000 Streitwert gilt das ordentliche Verfahren (Art. 219, 243 Abs. 1 ZPO).'}${vorinstanz}${ausnahme}`,
    ...(e.materie === 'miete_pacht' || e.materie === 'datenschutz' ? { pruefen: e.materie === 'miete_pacht'
      ? `der Streit ${MIETE_ABS2} betrifft (Art. 243 Abs. 2 lit. c ZPO)`
      : 'es um die Durchsetzung des Auskunftsrechts nach Art. 25 DSG geht (Art. 243 Abs. 2 lit. d ZPO)' } : {}) };
}

/** Warnt die Wahl? Nicht, wer dem Rat aus `pruefen` folgt und «vereinfacht» wählt. */
export const verfahrensartWarnt = (vorgabe: VerfahrensartVorgabe, gewaehlt: Verfahrensart): boolean =>
  gewaehlt !== vorgabe.verfahren && !(vorgabe.pruefen && gewaehlt === 'vereinfacht');

/** Satz zur gewählten Verfahrensart, für Formular und Bericht derselbe (§5). `nurInstanzenzug`: Phase
 *  «Schlichtung», dort gibt es kein Feld; die Verfahrensart wirkt nur auf den Instanzenzug. */
export function verfahrensartHinweis(vorgabe: VerfahrensartVorgabe, gewaehlt: Verfahrensart, nurInstanzenzug = false): string {
  if (gewaehlt === vorgabe.verfahren) return nurInstanzenzug
    ? `Verfahrensart des Instanzenzugs, Vorgabe nach Streitwert und Materie: ${vorgabe.grund} Gilt ein anderes Verfahren, bitte die Verfahrensphase «Entscheidverfahren» wählen; dort lässt sich die Verfahrensart ändern.`
    : `Vorgabe nach Streitwert und Materie: ${vorgabe.grund}${vorgabe.pruefen ? ' Dann bitte «Vereinfachtes Verfahren» wählen.' : ''} Summarische Sachen (Art. 248 ZPO, z. B. Rechtsöffnung) bitte selbst wählen.`;
  const beginn = nurInstanzenzug ? 'Für den Instanzenzug gewählt' : 'Gewählt';
  if (!verfahrensartWarnt(vorgabe, gewaehlt)) return `${beginn} ist das vereinfachte Verfahren. Es gilt hier nur, wenn ${vorgabe.pruefen}; sonst gilt das ordentliche Verfahren.`;
  const label = (v: Verfahrensart) => VERFAHRENSARTEN.find((x) => x.wert === v)!.label;
  const summarisch = gewaehlt === 'summarisch' ? ' Das summarische Verfahren gilt nur in den Fällen von Art. 248 ZPO (z. B. Rechtsöffnung, Rechtsschutz in klaren Fällen).' : '';
  return `${beginn} ist «${label(gewaehlt)}», die Vorgabe wäre «${label(vorgabe.verfahren)}»: ${vorgabe.grund}${summarisch}`;
}

const pruefeStreitwert = (chf: number): void => {
  if (!Number.isFinite(chf) || chf < 0) throw new RangeError(`Streitwert muss eine Zahl ≥ 0 sein (erhalten: ${chf}).`);
};

/** Verfahren mit Vorschuss bis zur Höhe der gesamten Gerichtskosten (Art. 98 Abs. 2
 *  lit. b–d ZPO); null = höchstens die Hälfte (Abs. 1). Lit. a (Art. 6 Abs. 4 lit. c,
 *  Art. 8 ZPO) hängt an einer Parteivereinbarung und steht darum nur im Hinweis. */
function vollerVorschuss(phase: Verfahrensphase, instanz: Instanz | undefined, verfahren: Verfahrensart): { name: string; lit: 'b' | 'c' | 'd' } | null {
  if (phase === 'schlichtung') return { name: 'Schlichtungsverfahren', lit: 'b' };
  if (instanz === 'rechtsmittel') return { name: 'Rechtsmittelverfahren', lit: 'd' };
  if (verfahren === 'summarisch') return { name: 'summarisches Verfahren', lit: 'c' };
  return null;
}

/** Vorrang des Bundestarifs in betreibungsrechtlichen Summarsachen (Art. 96 Abs. 1 Satz 2 ZPO,
 *  Art. 16 Abs. 1 SchKG); derselbe Satz in der Hinweisliste und im Querverweis des Formulars (§5). */
export const bundestarifHinweis = (instanz: Instanz | undefined): string =>
  `In betreibungsrechtlichen Summarsachen (z. B. Rechtsöffnung, Art. 251 ZPO) gilt für die Gerichtsgebühr nicht der kantonale Tarif, sondern ${instanz === 'rechtsmittel' ? 'Art. 61 GebV SchKG (höchstens das Anderthalbfache der für die Vorinstanz zulässigen Gebühr)' : 'Art. 48 GebV SchKG'} (Art. 96 Abs. 1 ZPO, Art. 16 Abs. 1 SchKG).`;

/** Vorschuss-Satz der Hinweisliste, je Verfahren (Art. 98 ZPO). */
function vorschussHinweis(kostenlos: string | undefined, phase: Verfahrensphase, instanz: Instanz | undefined, verfahren: Verfahrensart, kanton: KantonCode): string {
  if (kostenlos) return `Kein Kostenvorschuss, weil keine Gerichtskosten anfallen (${kostenlos} ZPO; Vorbehalt Art. 115 ZPO).`;
  const voll = vollerVorschuss(phase, instanz, verfahren);
  if (voll?.lit === 'c') return 'Kostenvorschuss im summarischen Verfahren bis zur Höhe der gesamten mutmasslichen Gerichtskosten, bei vorsorglichen Massnahmen und familienrechtlichen Streitigkeiten nach Art. 271, 276, 302 und 305 ZPO höchstens bis zur Hälfte (Art. 98 Abs. 2 lit. c ZPO).';
  if (voll) return `Kostenvorschuss im ${voll.name} bis zur Höhe der gesamten mutmasslichen Gerichtskosten (Art. 98 Abs. 2 lit. ${voll.lit} ZPO).`;
  if (instanz === 'handelsgericht' && HANDELSGERICHT_KANTONE.includes(kanton)) return 'Kostenvorschuss höchstens bis zur Hälfte der mutmasslichen Gerichtskosten; volle Höhe nur in internationalen Fällen nach Art. 6 Abs. 4 lit. c ZPO, wenn der Kanton dies vorsieht, der Streitwert mindestens CHF 100 000 beträgt, mindestens eine Partei im Ausland ist und die Parteien zustimmen (Art. 98 Abs. 2 lit. a ZPO).';
  return 'Kostenvorschuss höchstens bis zur Hälfte der mutmasslichen Gerichtskosten (Art. 98 Abs. 1 ZPO; Ausnahmen in Abs. 2).';
}

const GL_ARBEIT = 'Art. 20 Abs. 3 EG ZPO (GS III C/1): In arbeitsrechtlichen Streitigkeiten bis 30 000 trägt jede Partei ihre Parteikosten selbst, ausser bei mutwilliger Prozessführung';
/** BS, § 2a des Gesetzes über die Gerichtsgebühren (SG 154.800, Fassung 5.7.2018, gelesen 25.12.2026). Summarverfahren
 *  haben keine Schlichtung (Art. 198 lit. a ZPO), die übrigen Mietsachen beginnen dort (Art. 197, 200 Abs. 1 ZPO). */
const BS_MIETE = 'Paragraf 2a Abs. 1 des Gesetzes über die Gerichtsgebühren (SG 154.800): In Verfahren, die bei der Staatlichen Schlichtungsstelle für Mietstreitigkeiten begonnen haben, wird keine Parteientschädigung gesprochen';
const BS_MIETE_VERMERK = {
  gk: 'BS, Gerichtskosten in Mietsachen: Beträgt die monatliche Nettomiete höchstens 2500 (Wohnung) oder 3500 (Geschäftsräume) und hat das Verfahren bei der Staatlichen Schlichtungsstelle für Mietstreitigkeiten begonnen, gilt statt des ausgewiesenen Rahmens 200–500 (Paragraf 2a Abs. 2 des Gesetzes über die Gerichtsgebühren, SG 154.800).',
  pe: `BS, Parteientschädigung: ${BS_MIETE}. Die eigenen Anwaltskosten sind darum nicht beziffert. Ging keine Schlichtung voraus, etwa bei Verzicht (Art. 199 ZPO), gilt der Tarif nach Streitwert (HoR, SG 291.400).`,
};

/** Anteil als Text: in Prozent, wo beide Grenzen glatt sind, sonst als Bruch (z. B. «1/5–2/3»). */
function anteilText(von: number, bis: number): string {
  const glatt = (x: number) => Math.abs(x * 1000 - Math.round(x * 1000)) < 1e-9;
  if (glatt(von) && glatt(bis)) return `${String(Math.round(von * 1000) / 10).replace('.', ',')}–${String(Math.round(bis * 1000) / 10).replace('.', ',')} %`;
  const bruch = (x: number) => { let n = 2; while (Math.abs(x * n - Math.round(x * n)) > 1e-9) n += 1; return `${Math.round(x * n)}/${n}`; };
  return `${bruch(von)}–${bruch(bis)}`;
}

/** Prozesskosten für EINEN Kanton (Art. 95 ZPO: Gerichtskosten + Parteientschädigung). */
export function berechneProzesskosten(e: ProzesskostenEingabe): ProzesskostenErgebnis {
  pruefeStreitwert(e.streitwertCHF);

  // Instanz Bundesgericht (Art. 65/68 BGG): bundesrechtlicher Tarif,
  // kantonsunabhängig. Kein Art.-113/114-Vorschalter — reduzierter Ansatz nach
  // Art. 65 Abs. 4 BGG (NICHT Mietrecht!), sonst ordentliche BGer-Staffel.
  if (e.instanz === 'bundesgericht') {
    const nv = e.nichtVermoegensrechtlich === true;
    // Art. 65 Abs. 4 BGG (CHF 200–1000, «wird nicht nach dem Streitwert bemessen»)
    // ist lex specialis zu Abs. 3 und greift bei Diskriminierung wegen des
    // Geschlechts (lit. b) und nach Art. 7/8 BehiG (lit. d) UNABHÄNGIG von einem
    // Vermögensinteresse — gerade diese Klagen sind typischerweise nicht
    // vermögensrechtlich. Nur die Arbeits-Reduktion (lit. c) trägt die
    // Streitwert-Bedingung ≤ 30 000 (also vermögensrechtlich). Verifiziert an
    // Fedlex eli/cc/2006/218, Konsolidierung 1.4.2026 (QS-GP 2.7.2026): früher
    // wählte der `!nv`-Riegel für nv-GlG/BehiG fälschlich Abs. 3 lit. a (200–5000).
    const reduziert = e.materie === 'gleichstellung' || e.materie === 'behindertengleichstellung'
      || (!nv && e.materie === 'arbeit' && e.streitwertCHF <= 30000);
    const gkB = reduziert ? BGER_GERICHTSKOSTEN_REDUZIERT : nv ? BGER_GERICHTSKOSTEN_OHNE_VERMOEGEN : BGER_GERICHTSKOSTEN;
    const peB = nv ? BGER_PARTEIENTSCHAEDIGUNG_OHNE_VERMOEGEN : BGER_PARTEIENTSCHAEDIGUNG;
    return {
      kanton: e.kanton, streitwertCHF: e.streitwertCHF, phase: 'entscheid', materie: e.materie,
      gerichtskosten: { kostenlos: false, ergebnis: auswertenTarif(gkB.regel, e.streitwertCHF), quelle: bgerQuelle(gkB) },
      parteientschaedigung: { kostenlos: false, ergebnis: auswertenTarif(peB.regel, e.streitwertCHF), quelle: bgerQuelle(peB) },
      hinweise: [
        'Beschwerde ans Bundesgericht (Art. 65/68 BGG); Tarife bundesrechtlich, kantonsunabhängig.',
        reduziert ? 'Reduzierter Ansatz nach Art. 65 Abs. 4 BGG (CHF 200–1000, streitwertunabhängig; lex specialis, gilt auch ohne Vermögensinteresse).'
          : nv ? 'Streitigkeit ohne Vermögensinteresse: Gerichtsgebühr nach Art. 65 Abs. 3 lit. a BGG (CHF 200–5000), streitwertunabhängig; die Parteientschädigung setzt das Gericht nach Ermessen fest.'
          : 'Gerichtsgebühr nach Streitwert (Art. 65 Abs. 3 lit. b BGG); Überschreitung bis zum Doppelten möglich (Abs. 5).',
        ...(e.materie === 'behindertengleichstellung' ? ['Der reduzierte Ansatz gilt bei Behindertengleichstellung nur für Streitigkeiten nach Art. 7 und 8 BehiG (Art. 65 Abs. 4 lit. d BGG); sonst gilt Art. 65 Abs. 3 BGG, ausser ein anderer Fall von Abs. 4 liegt vor (z. B. Arbeitsverhältnis bis CHF 30 000, lit. c).'] : []),
        'Kostenvorschuss in Höhe der mutmasslichen Gerichtskosten (Art. 62 BGG); unentgeltliche Rechtspflege Art. 64 BGG.',
      ],
    };
  }

  const nv = e.nichtVermoegensrechtlich === true;
  // Eigener kantonaler Tarif für Verfahrensart/Rechtsmittel (RV-22) ersetzt den
  // Faktor. Handelsgericht: eigener Tarif, sonst ordentliches Verfahren erster Instanz; Schlichtung: Basistarif.
  const verfahren = e.instanz === 'handelsgericht' ? 'ordentlich' : e.verfahren ?? 'ordentlich';
  const eigene = e.phase === 'entscheid' ? EIGENE_TARIFE[e.kanton] : undefined;
  const stufe = e.instanz === 'rechtsmittel' ? 'rechtsmittel' : 'erstinstanz';
  // Miet- und Arbeitsgericht mit eigenem Tarif (RV-22): ersetzt je Posten den allgemeinen.
  const jeMaterie: Partial<Record<Materie, Pick<EigeneTarife, 'erstinstanz' | 'rechtsmittel'>>> | undefined = eigene?.jeMaterie;
  const eigenMaterie = jeMaterie?.[e.materie]?.[stufe][verfahren];
  const eigenAllgemein = (e.instanz === 'handelsgericht' ? eigene?.handelsgericht : undefined) ?? eigene?.[stufe][verfahren];
  const eigen = eigenMaterie ? { ...eigenAllgemein, ...eigenMaterie } : eigenAllgemein;
  const swVermerk = nv ? 0 : e.streitwertCHF;
  const gegenstand = nv ? 'nichtVermoegensrechtlich' : 'vermoegensrechtlich';
  const eigenGk = eigen?.gerichtskosten?.[gegenstand];
  // BL: Die Berufung wird nach Streitwert entschädigt, die Beschwerde nach Zeitaufwand; unter 10 000 bleibt nur sie (Art. 308 Abs. 2 ZPO).
  const blBeschwerde = e.kanton === 'BL' && e.phase === 'entscheid' && e.instanz === 'rechtsmittel' && !nv && e.streitwertCHF < 10000;
  const eigenPe = blBeschwerde ? BL_PE_BESCHWERDE : eigen?.parteientschaedigung?.[gegenstand];
  const gkZusatz = eigenGk ? undefined : eigen?.gerichtskostenBasis?.[gegenstand];
  const gkBasis = nv ? GERICHTSKOSTEN_NV[e.kanton] : GERICHTSKOSTEN[e.kanton];
  const gkTarif = eigenGk ?? (gkZusatz ? mitHinweis(gkBasis, gkZusatz.hinweis) : gkBasis);
  const schlichtungArbeit = e.phase === 'schlichtung' && e.materie === 'arbeit' ? SCHLICHTUNG_ARBEIT[e.kanton] : undefined;
  const schlichtungTarif = nv ? SCHLICHTUNG_NV[e.kanton] : schlichtungArbeit?.tarif ?? SCHLICHTUNG[e.kanton];
  const peZusatz = eigenPe ? undefined : eigen?.honorarBasis?.[gegenstand];
  const peBasis = nv ? PARTEIENTSCHAEDIGUNG_NV[e.kanton] : PARTEIENTSCHAEDIGUNG[e.kanton];
  const peKanton = eigenPe ?? (peZusatz ? mitHinweis(peBasis, peZusatz.hinweis) : peBasis);
  // SZ: Unter 2000 bemisst sich das Honorar in der Regel nach Zeitaufwand (§ 8 Abs. 1 GebT); dann ist die MwSt. nicht enthalten (§ 2 Abs. 2).
  const szZeitaufwand = e.kanton === 'SZ' && !eigenPe && !nv && e.streitwertCHF < 2000;
  const peTarif = szZeitaufwand ? { ...peKanton, mwstInbegriffen: undefined, mwstNorm: undefined, mwstBedingung: undefined } : peKanton;

  // Gerichtskosten (Art. 95 II): im Entscheidverfahren die Entscheidgebühr
  // (lit. b) nach kantonalem Tarif; im Schlichtungsverfahren die Pauschale für
  // das Schlichtungsverfahren (lit. a) nach dem EIGENEN kantonalen Schlichtungs-
  // tarif (data/tarif/schlichtung.ts — regime-treu getrennt vom Entscheidgebühr-
  // Tarif, §4). Vorbehältlich Kostenlosigkeit (Art. 113/114 ZPO).
  const gkFreiBund = gerichtskostenKostenlos(e.phase, e.materie, e.streitwertCHF, nv);
  const schlichtungFrei = gkFreiBund.kostenlos ? undefined : schlichtungArbeit?.kostenlos;
  const gkFreiKanton = gkFreiBund.kostenlos ? undefined : schlichtungFrei?.grund ?? vermerkText(eigen?.kostenlos?.gerichtskosten, swVermerk);
  const gkFrei = { kostenlos: gkFreiBund.kostenlos || gkFreiKanton !== undefined, grund: gkFreiKanton ?? `${gkFreiBund.norm}: ${gkFreiBund.grund}` };
  const aktiverGkTarif = e.phase === 'schlichtung' ? schlichtungTarif : gkTarif;
  let gerichtskosten: PostenErgebnis = gkFrei.kostenlos
    ? { kostenlos: true, kostenlosGrund: gkFrei.grund, quelle: quelle(aktiverGkTarif) }
    : { kostenlos: false, ergebnis: auswertenTarif(aktiverGkTarif.regel, e.streitwertCHF), quelle: quelle(aktiverGkTarif) };

  // Parteientschädigung (Art. 95 III): im Schlichtungsverfahren wird KEINE
  // gesprochen (Art. 113 Abs. 1 ZPO); im Entscheidverfahren nach kant. Tarif.
  // GL, Art. 20 Abs. 3 EG ZPO: in Arbeitssachen bis 30 000 trägt jede Partei ihre Parteikosten selbst.
  const glArbeit = e.phase === 'entscheid' && e.kanton === 'GL' && e.materie === 'arbeit' && !nv && e.streitwertCHF <= 30000;
  const bsMiete = e.phase === 'entscheid' && e.kanton === 'BS' && e.materie === 'miete_pacht' && e.instanz !== 'handelsgericht' && verfahren !== 'summarisch';
  let parteientschaedigung: PostenErgebnis = e.phase === 'schlichtung'
    ? { kostenlos: true, eigenerAnwaltOffen: true, kostenlosGrund: 'Art. 113 Abs. 1 ZPO: im Schlichtungsverfahren keine Parteientschädigung', quelle: quelle(peTarif) }
    : glArbeit || bsMiete || eigen?.kostenlos?.parteientschaedigung ? { kostenlos: true, eigenerAnwaltOffen: true, kostenlosGrund: glArbeit ? GL_ARBEIT : bsMiete ? BS_MIETE : eigen!.kostenlos!.parteientschaedigung, quelle: quelle(peTarif) }
    : { kostenlos: false, ergebnis: auswertenTarif(peTarif.regel, e.streitwertCHF), quelle: quelle(peTarif) };

  // Was im Rahmen schon steckt, darf der Standardsatz nicht verneinen (§8).
  const gkErhoeht = !gkFrei.kostenlos && e.phase === 'entscheid' && gkTarif.regel.typ === 'rahmen'
    && gkTarif.regel.streitwertFaktor !== undefined && e.streitwertCHF > 50000;
  const eingerechnet = gkErhoeht ? ` (ausser der Erhöhung der Gerichtsgebühr nach Streitwert${e.kanton === 'AR' ? ', die das Gericht vornehmen kann' : ''})`
    : e.kanton === 'VS' && e.phase === 'entscheid' && e.instanz === 'rechtsmittel' ? ' (ausser der Kürzung im Rechtsmittelverfahren)' : '';
  const mwstSatz = !parteientschaedigung.kostenlos && peTarif.mwstInbegriffen
    ? ', Auslagen und Beweis-/Übersetzungskosten sind nicht enthalten; die MwSt. ist in der Parteientschädigung inbegriffen'
      + `${peTarif.mwstNorm ? ` (${peTarif.mwstNorm})` : ''}${peTarif.mwstBedingung ? `, ${peTarif.mwstBedingung}` : ''}.`
    : ', Auslagen, Beweis-/Übersetzungskosten und MwSt. sind nicht enthalten.';
  const hinweise = [
    'Prozesskosten = Gerichtskosten + Parteientschädigung (Art. 95 ZPO); die Kantone setzen die Tarife fest (Art. 96 ZPO).',
    vorschussHinweis(!gkFrei.kostenlos ? undefined : gkFreiKanton ? 'Art. 116' : e.phase === 'schlichtung' ? 'Art. 113 Abs. 2' : 'Art. 114', e.phase, e.instanz, verfahren, e.kanton),
    `Beträge sind die Grund-/Entscheidgebühr bzw. das Grundhonorar; gerichtliche Erhöhungen/Ermässigungen${eingerechnet}${mwstSatz}`,
  ];
  if (e.phase === 'entscheid' && verfahren === 'summarisch' && !gkFrei.kostenlos) hinweise.push(bundestarifHinweis(e.instanz));
  if (e.phase === 'schlichtung') {
    hinweise.push('Im Schlichtungsverfahren gilt der kantonale Schlichtungstarif (Pauschale, Art. 95 II lit. a ZPO) — ein eigener, vom Entscheidgebühr-Tarif getrennter Ansatz. Fällt die Schlichtungsbehörde einen Entscheid oder unterbreitet sie einen Urteilsvorschlag (Art. 210/212 ZPO), kann er sich erhöhen (siehe Tarif-Hinweis).');
  }
  if (nv) {
    hinweise.push('Nicht vermögensrechtliche Streitigkeit: kein Streitwert — die Gebühr wird im gesetzlichen Rahmen nach Bedeutung der Sache, Umfang/Schwierigkeit und Zeitaufwand festgesetzt (Ermessen, daher Spanne).');
    if (e.materie === 'arbeit') hinweise.push('Hinweis Arbeitsrecht: Die Kostenfreiheit nach Art. 113 II lit. d / 114 lit. c ZPO knüpft an einen Streitwert ≤ CHF 30 000 an und greift bei einer nicht vermögensrechtlichen Streitigkeit nicht ohne Weiteres.');
  }
  // §8-Ehrlichkeit: Kostenlosigkeit (Art. 113/114 ZPO) steht unter dem Vorbehalt
  // des Art. 115 ZPO (dieselbe Regel formuliert zustaendigkeit.ts, §5).
  if (gkFrei.kostenlos) {
    hinweise.push('Kostenlosigkeit vorbehältlich Art. 115 ZPO: Bei bös- oder mutwilliger Prozessführung können die Gerichtskosten auch im unentgeltlichen Verfahren einer Partei auferlegt werden (Abs. 1); bei Gewaltschutz-Verfahren (Art. 114 lit. f) trägt die unterliegende Partei die Gerichtskosten, wenn gegen sie ein Verbot nach Art. 28b ZGB oder eine elektronische Überwachung nach Art. 28c ZGB angeordnet wird (Abs. 2).');
  }
  // Gewaltschutz: das Schlichtungsverfahren entfällt von Gesetzes wegen (Art. 198
  // lit. abis ZPO, Fassung seit 1.7.2020) — eine Schlichtungsgebühr fällt nicht an.
  if (e.phase === 'schlichtung' && e.materie === 'gewaltschutz') {
    hinweise.push('Bei Klagen wegen Gewalt, Drohungen oder Nachstellungen (Art. 28b/28c ZGB) entfällt das Schlichtungsverfahren von Gesetzes wegen (Art. 198 lit. abis ZPO); die Klage ist direkt beim Gericht einzureichen — die angezeigte Schlichtungsgebühr kommt daher in der Regel nicht zum Tragen.');
  }
  if (e.instanz === 'handelsgericht') {
    hinweise.push(HANDELSGERICHT_KANTONE.includes(e.kanton)
      ? `Handelsgericht ${e.kanton}: einzige kantonale Instanz für handelsrechtliche Streitigkeiten (Art. 6 ZPO; Voraussetzungen Abs. 2). Die klagende Partei kann die Klage direkt beim Gericht einreichen (Art. 199 Abs. 3 ZPO, Fassung seit 1.1.2025) — ein Schlichtungsverfahren ist nicht erforderlich (nicht mehr Art. 198 lit. f, der seit 1.1.2025 die Art.-7-Instanzen betrifft). Weiterzug direkt mit Beschwerde in Zivilsachen ans Bundesgericht (Art. 75 Abs. 2 lit. b BGG). ${HANDELSGERICHT_TARIF[e.kanton]}`
      : `Der Kanton ${e.kanton} führt kein Handelsgericht (nur ZH/BE/AG/SG, Art. 6 ZPO); angezeigt ist zum Vergleich der ordentliche erstinstanzliche Tarif.`);
  }

  // Nur ausgewiesene Posten nennen (Art. 114 ZPO: keine Gerichtskosten); kantonal freie Schlichtung: ihre Ausnahmen.
  const vermerkGk = gkFrei.kostenlos ? schlichtungFrei?.vermerk(swVermerk)
    : [bsMiete && BS_MIETE_VERMERK.gk, vermerkText(eigen?.gerichtskosten?.vermerk, swVermerk), vermerkText(eigen?.vermerkGerichtskosten, swVermerk)].filter(Boolean).join(' ') || undefined;
  const vermerkPe = glArbeit ? `GL, Parteientschädigung: ${GL_ARBEIT}. Die eigenen Anwaltskosten sind darum nicht beziffert.` : bsMiete ? BS_MIETE_VERMERK.pe : [eigen?.parteientschaedigung?.vermerk, eigen?.vermerkParteientschaedigung].map((v) => vermerkText(v, swVermerk)).filter(Boolean).join(' ') || undefined;
  if (vermerkGk) gerichtskosten = { ...gerichtskosten, vermerk: vermerkGk };
  if (vermerkPe) parteientschaedigung = { ...parteientschaedigung, vermerk: vermerkPe };
  if (eigen?.vermerkAufKarte || glArbeit || bsMiete || schlichtungFrei) hinweise.push(...[vermerkGk, vermerkPe].filter((v) => v !== undefined));
  // SG, AR, AI (RV-271): Rahmen der einzigen kantonalen Instanz für die Übersichten; auf der Karte steht er schon im Tarifhinweis.
  const einzig = stufe === 'erstinstanz' && verfahren === 'summarisch' ? eigene?.einzigeInstanzSummarisch : undefined;
  if (einzig && !gerichtskosten.kostenlos) gerichtskosten = { ...gerichtskosten, vermerkEinzigeInstanz: einzig.vermerkGerichtskosten(nv) };
  if (einzig?.vermerkParteientschaedigung && !nv && !parteientschaedigung.kostenlos) parteientschaedigung = { ...parteientschaedigung, vermerkEinzigeInstanz: einzig.vermerkParteientschaedigung };
  // Das ordentliche Verfahren erster Instanz ist der Basistarif selbst: kein eigener Satz.
  // Stehen Gebühr und Honorar in zwei Erlassen, trägt jeder Teil seine Nummer.
  const eigenPeGilt = parteientschaedigung.kostenlos ? undefined : eigenPe;
  const zweiErlasse = !!eigenGk && !!eigenPeGilt && !gkFrei.kostenlos && eigenGk.erlassNr !== eigenPeGilt.erlassNr;
  const nr = (t: KantonalerTarif) => (zweiErlasse ? `, ${t.erlassNr}` : '');
  const teile = [!gkFrei.kostenlos && eigenGk && `Gerichtskosten ${eigenGk.artikel}${nr(eigenGk)}`, eigenPeGilt && `Parteientschädigung ${eigenPeGilt.artikel}${nr(eigenPeGilt)}`].filter(Boolean).join('; ');
  if (teile && (e.instanz === 'rechtsmittel' || verfahren !== 'ordentlich' || eigenMaterie)) {
    const vf = verfahren === 'summarisch' ? 'summarisches Verfahren' : verfahren === 'vereinfacht' ? 'vereinfachtes Verfahren' : 'ordentliches Verfahren';
    hinweise.push(`${e.instanz === 'rechtsmittel' ? `Rechtsmittelinstanz (Vorinstanz: ${vf})` : `Vor erster Instanz, ${vf}`}: eigener Tarif des Kantons ${e.kanton}${zweiErlasse ? '' : ` (${(gkFrei.kostenlos ? eigenPeGilt : eigenGk ?? eigenPeGilt)!.erlassNr})`}: ${teile}; nicht abschliessend verifiziert.`);
  }

  // Anteil an einer Formel des Basistarifs (Entscheidphase, kantonale Instanz): nur wo die Norm einen
  // Prozentsatz nennt (modifikatoren.ts). Ein Posten mit eigenem Tarif (oben) bleibt ohne.
  const mod = e.phase === 'entscheid' && e.instanz !== 'handelsgericht' ? MODIFIKATOREN[e.kanton] : undefined;
  const fak = e.instanz === 'rechtsmittel' ? (verfahren === 'summarisch' ? mod?.rechtsmittelNachSummarisch : undefined) ?? mod?.rechtsmittel
    : verfahren === 'summarisch' ? mod?.summarisch : undefined;
  if (mod && fak) {
    const label = e.instanz === 'rechtsmittel' ? 'Rechtsmittelinstanz' : 'summarisches Verfahren';
    const auf3 = (x: number) => Math.round(x * 1000) / 1000;
    const caveat = mod.verifiziert === 'recherche' ? ', nicht abschliessend verifiziert' : '';
    if (!eigenGk && !gerichtskosten.kostenlos && gerichtskosten.ergebnis) {
      gerichtskosten = { ...gerichtskosten, ergebnis: skaliereErgebnis(gerichtskosten.ergebnis, fak.gkMin, fak.gkMax, `${label}: Faktor ${auf3(fak.gkMin)}–${auf3(fak.gkMax)} (${mod.artikel}${caveat})`) };
    }
    if (!eigenPe && !parteientschaedigung.kostenlos && parteientschaedigung.ergebnis) {
      parteientschaedigung = { ...parteientschaedigung, ergebnis: skaliereErgebnis(parteientschaedigung.ergebnis, fak.peMin, fak.peMax, `${label}: Faktor ${auf3(fak.peMin)}–${auf3(fak.peMax)} (${mod.artikel}${caveat})`) };
    }
    if (gkZusatz?.anteilNorm && !gkFrei.kostenlos) hinweise.push(`Gerichtskosten, ${label}: ${anteilText(fak.gkMin, fak.gkMax)} ${gkZusatz.anteilVon} (${gkZusatz.anteilNorm}, ${gkBasis.erlassNr})${caveat}.`);
    if (peZusatz?.anteilNorm) hinweise.push(`Parteientschädigung, ${label}: ${anteilText(fak.peMin, fak.peMax)} ${peZusatz.anteilVon ?? 'des Honorars, das der Tarif für die erste Instanz vorsieht'} (${peZusatz.anteilNorm}, ${peBasis.erlassNr})${caveat}.`);
  }

  // Ermessenskriterien (Auftrag David): bei Spannen nennen, wonach die Behörde
  // innerhalb des Rahmens festsetzt. Die genaue Bemessungsnorm je Tarif steht im
  // quelle.hinweis; hier die kantonsübergreifend einschlägigen Kriterien.
  const istSpanne = (p: PostenErgebnis) => !p.kostenlos && p.ergebnis !== undefined && !p.ergebnis.deterministisch;
  if (istSpanne(gerichtskosten) || istSpanne(parteientschaedigung)) {
    hinweise.push('Innerhalb des Rahmens setzt die Behörde nach Ermessen fest — massgebend sind Bedeutung der Sache, tatsächliche und rechtliche Schwierigkeit/Komplexität, Umfang der Sache und Zeitaufwand (teils wirtschaftliche Verhältnisse der Parteien); die genaue Bemessungsnorm steht beim jeweiligen Tarif.');
  }

  // RV-21: Norm, Tarifhinweis «interpoliert» und Annahme nur, wo ein Richtpunkt
  // ausgewiesen ist (nicht skaliert, nicht Schlichtung, nicht im offenen Band).
  const grundlage = nv ? undefined : RICHTPUNKT_GRUNDLAGE[e.kanton];
  if (grundlage && richtpunktText(parteientschaedigung)) {
    const q = parteientschaedigung.quelle;
    parteientschaedigung = { ...parteientschaedigung, quelle: { ...q, richtpunktNorm: grundlage.norm, hinweis: [q.hinweis, grundlage.hinweis].filter(Boolean).join(' ') } };
    if (grundlage.annahme && e.streitwertCHF <= grundlage.annahme.bisStreitwertChf) hinweise.push(grundlage.annahme.text);
  }

  return { kanton: e.kanton, streitwertCHF: e.streitwertCHF, phase: e.phase, materie: e.materie, gerichtskosten, parteientschaedigung, hinweise };
}

// ─── Kostenrisiko nach Obsiegensquote (Art. 106/111 ZPO) ────────────────────
// Verteilung der Prozesskosten nach Ausgang des Verfahrens (Art. 106 Abs. 2:
// «nach dem Ausgang verteilt»); die unterliegende Partei zahlt der anderen die
// zugesprochene Parteientschädigung (Art. 111 Abs. 2). Vorbehalten bleibt die
// Verteilung nach Ermessen (Art. 107, u. a. Familienrecht) und Art. 108 — daher
// als Schätzung mit Hinweis. Ermessenstarife → Spanne (von/bis).
// Vor Bundesgericht gelten Art. 64, 66 und 68 BGG (Fassung 1.4.2026, Fedlex 25.12.2026): gleiche Rechnung, eigene Sätze (RV-171).

interface Spanne { vonChf: number; bisChf: number }

export interface Kostenrisiko {
  obsiegensquote: number; // 0..1
  berechenbar: boolean;
  /** true = unter Annahme bewilligter unentgeltlicher Rechtspflege (Art. 118 ZPO). */
  unentgeltlich?: boolean;
  /** Gerichtskosten zu eigenen Lasten = Gerichtskosten × (1 − Quote). */
  gerichtskostenZuLasten?: Spanne;
  /** Saldo Parteientschädigung = (2·Quote − 1) × Tarif; positiv = Sie erhalten,
   *  negativ = Sie zahlen (Art. 111 Abs. 2). */
  parteientschaedigungSaldo?: Spanne;
  /** Eigene Anwaltskosten als Richtwert (kant. Tarif). Achtung Deckungslücke:
   *  das effektiv vereinbarte Honorar kann höher sein als der Tarif. */
  eigeneAnwaltskostenRichtwert?: Spanne;
  /** Geschätzte Netto-Kostenbelastung = (1−Quote) × (Gerichtskosten + 2 ×
   *  Parteientschädigung): eigener + gegnerischer Tarifanteil abzüglich
   *  Erstattung. */
  nettoBelastung?: Spanne;
  hinweise: string[];
}

const postenSpanne = (p: PostenErgebnis): Spanne | null => {
  if (p.kostenlos) return { vonChf: 0, bisChf: 0 };
  if (p.schlichtungspauschale) return null;
  const e = p.ergebnis;
  if (!e) return null;
  if (e.deterministisch) return { vonChf: e.betragChf, bisChf: e.betragChf };
  if (typeof e.vonChf === 'number' && typeof e.bisChf === 'number') return { vonChf: e.vonChf, bisChf: e.bisChf };
  return null; // formel_extern / nur einseitig offene Spanne → nicht rechenbar
};

const skaliere = (s: Spanne, f: number): Spanne => {
  const [von, bis] = f >= 0 ? [s.vonChf, s.bisChf] : [s.bisChf, s.vonChf];
  return { vonChf: Math.round(von * f) + 0, bisChf: Math.round(bis * f) + 0 }; // «+ 0»: aus −0 wird 0
};

/** Kostenrisiko aus Gerichtskosten- und Parteientschädigungs-Posten bei
 *  gegebener Obsiegensquote (0..1). gk/pe stammen aus berechneProzesskosten.
 *  `unentgeltlich` = bewilligte unentgeltliche Rechtspflege (Art. 118 ZPO):
 *  eigene Gerichtskosten befreit, Vorschuss entfällt, Rechtsbeistand vom Kanton —
 *  ABER die Parteientschädigung an die Gegenpartei bleibt geschuldet (Abs. 3),
 *  Nachzahlungsvorbehalt (Art. 123). Vor Bundesgericht ebenso nach Art. 64 BGG
 *  (Abs. 1 nennt die Parteientschädigung nicht; Ersatzpflicht Abs. 4 ohne Frist). */
export function berechneKostenrisiko(gk: PostenErgebnis, pe: PostenErgebnis, obsiegensquote: number, unentgeltlich = false): Kostenrisiko {
  const q = Math.min(1, Math.max(0, obsiegensquote));
  const gkS = postenSpanne(gk);
  const peS = postenSpanne(pe);
  const bgg = nachBgg(gk);
  const hinweise = bgg ? [
    'Verteilung: Die Gerichtskosten trägt in der Regel die unterliegende Partei (Art. 66 Abs. 1 BGG); sie ersetzt der obsiegenden Partei in der Regel auch die notwendigen Kosten nach dem Tarif des Bundesgerichts (Art. 68 Abs. 2 BGG).',
    'Schätzung: Bei teilweisem Obsiegen ist nach der Quote gerechnet; eine feste Regel dafür nennt das BGG nicht. Das Bundesgericht kann die Gerichtskosten anders verteilen oder auf sie verzichten, wenn die Umstände es rechtfertigen (Art. 66 Abs. 1 BGG), und bestimmt, in welchem Mass Parteikosten zu ersetzen sind (Art. 68 Abs. 1 BGG). Unnötige Kosten zahlt, wer sie verursacht (Art. 66 Abs. 3 BGG, Art. 68 Abs. 4 BGG).',
    'Deckungslücke: die zugesprochene Parteientschädigung (Tarif) kann unter dem effektiv vereinbarten Anwaltshonorar liegen.',
  ] : [
    'Verteilung nach Ausgang des Verfahrens (Art. 106 ZPO); die unterliegende Partei zahlt die zugesprochene Parteientschädigung (Art. 111 Abs. 2 ZPO).',
    'Schätzung: das Gericht kann nach Ermessen abweichen (Art. 107 ZPO, u. a. familienrechtliche Verfahren) und unnötige Kosten gesondert auferlegen (Art. 108 ZPO).',
    'Deckungslücke: die zugesprochene Parteientschädigung (Tarif) kann unter dem effektiv vereinbarten Anwaltshonorar liegen.',
  ];
  if (unentgeltlich) hinweise.push(...(bgg ? [
    'Unentgeltliche Rechtspflege bewilligt: Befreiung von den Gerichtskosten und von der Sicherstellung der Parteientschädigung (Art. 64 Abs. 1 BGG); einen Anwalt oder eine Anwältin bestellt das Bundesgericht, wenn es zur Wahrung der Rechte notwendig ist (Art. 64 Abs. 2 BGG).',
    'ABER: keine Befreiung von der Parteientschädigung an die Gegenpartei. Art. 64 Abs. 1 BGG nennt sie nicht; dieses Risiko bleibt (Art. 68 Abs. 2 BGG).',
    'Ersatzpflicht: Wer später dazu in der Lage ist, hat der Gerichtskasse Ersatz zu leisten (Art. 64 Abs. 4 BGG). Eine Frist nennt das BGG dafür nicht.',
  ] : [
    'Unentgeltliche Rechtspflege bewilligt: Befreiung von Vorschuss/Sicherheit und Gerichtskosten, unentgeltlicher Rechtsbeistand (Art. 118 Abs. 1 ZPO).',
    'ABER: keine Befreiung von der Parteientschädigung an die Gegenpartei (Art. 118 Abs. 3 ZPO) — dieses Risiko bleibt.',
    'Nachzahlungspflicht, sobald die Partei dazu in der Lage ist; der Anspruch des Kantons verjährt 10 Jahre nach Verfahrensabschluss (Art. 123 ZPO).',
  ]));
  // VS: Rahmen über 1 Mio und im Rechtsmittelverfahren weiter als der Ansatz im Einzelfall (Art. 32, 35 LTar).
  // TG: Rahmen weiter als der Anteil am interpolierten Grundhonorar (§ 5 Abs. 2 AnwT); GL: Art. 20 Abs. 3 EG ZPO.
  // Romandie und TI: Beträge für Wohn- und Geschäftsräume, Arbeitsgericht, Berufung und Beschwerde.
  if (pe.eigenerAnwaltOffen || ([
    'VS', 'TG', 'GL', 'FR', 'TI', 'VD', 'NE', 'GE', 'JU',
  ] as const).some((k) => PARTEIENTSCHAEDIGUNG[k].erlassNr === pe.quelle.erlassNr)) hinweise.push(...[gk.vermerk, pe.vermerk].filter((v) => v !== undefined));
  if (!gkS || !peS) {
    return { obsiegensquote: q, berechenbar: false, unentgeltlich, hinweise: [...hinweise, 'Für diese Konstellation (z. B. Schlichtungspauschale oder aufwandbasierter Anwaltstarif) ist das Kostenrisiko nicht beziffert.'] };
  }
  // Ohne Parteientschädigung trägt jede Seite ihren Anwalt selbst: eine Netto-Belastung ohne ihn wäre zu tief.
  if (pe.eigenerAnwaltOffen && !unentgeltlich) {
    return { obsiegensquote: q, berechenbar: false, unentgeltlich, hinweise: [...hinweise, `Nicht beziffert, weil die eigenen Anwaltskosten offen sind: Sie tragen sie unabhängig vom Ausgang selbst. Dazu kommt Ihr Anteil an den Gerichtskosten, bei ${Math.round(q * 100)} % Obsiegen ${spanneAlsText(skaliere(gkS, 1 - q))}.`] };
  }
  // Bei UR trägt die Partei die eigenen Gerichtskosten nicht (Art. 118 I lit. b)
  // und der eigene Rechtsbeistand wird vom Kanton entschädigt; es bleibt das
  // Risiko der gegnerischen Parteientschädigung bei (teilweisem) Unterliegen.
  const gkZuLasten = unentgeltlich ? { vonChf: 0, bisChf: 0 } : skaliere(gkS, 1 - q);
  const netto = unentgeltlich
    ? skaliere(peS, 1 - q) // nur die gegnerische Parteientschädigung
    : { vonChf: Math.round((1 - q) * (gkS.vonChf + 2 * peS.vonChf)), bisChf: Math.round((1 - q) * (gkS.bisChf + 2 * peS.bisChf)) };
  return {
    obsiegensquote: q,
    berechenbar: true,
    unentgeltlich,
    gerichtskostenZuLasten: gkZuLasten,
    parteientschaedigungSaldo: skaliere(peS, 2 * q - 1),
    eigeneAnwaltskostenRichtwert: peS,
    nettoBelastung: netto,
    hinweise,
  };
}

// ─── Vollständigkeit der Kostenposten (I6 — Art. 95/98/117 ff. ZPO) ─────────
// Über die Entscheidgebühr + Parteientschädigung hinaus prägen weitere Posten
// das Kostenbild: der Kostenvorschuss (Liquidität, Art. 98), die MwSt auf die
// Parteientschädigung (fallabhängig) sowie die nicht bezifferbaren Auslagen-/
// Beweis-/Übersetzungs-/Kindesvertretungskosten und die unentgeltliche
// Rechtspflege (Hinweis). Grundlage/Verifikation: prozesskosten-zpo-95-96.md §A
// (Art. 98 Rev. 1.1.2025) + prozesskosten-sonderkonstellationen.md §6.4/§6.7/§3.

/** Kostenvorschuss nach Art. 98 ZPO (Stand 1.1.2025): Regel = höchstens die
 *  Hälfte der mutmasslichen Gerichtskosten; voller Vorschuss im Schlichtungs-,
 *  summarischen und Rechtsmittelverfahren (sowie Art. 6 IV lit. c / Art. 8 ZPO).
 *  Am Bundesgericht gilt Art. 62 BGG (voller mutmasslicher Betrag). */
export interface Kostenvorschuss {
  /** Vorschuss-Spanne aus den mutmasslichen Gerichtskosten × Faktor; null =
   *  nicht bezifferbar (Schlichtungspauschale / aufwandbasierte Gerichtskosten). */
  spanne: Spanne | null;
  /** true = voller Vorschuss (Faktor 1); false = höchstens die Hälfte (Faktor ½). */
  voll: boolean;
  faktor: 0.5 | 1;
  norm: string;
  hinweis: string;
}

export function berechneKostenvorschuss(
  gk: PostenErgebnis, phase: Verfahrensphase, instanz: Instanz, verfahren: Verfahrensart,
): Kostenvorschuss {
  if (gk.kostenlos) {
    return { spanne: { vonChf: 0, bisChf: 0 }, voll: false, faktor: 0.5, norm: 'Art. 98 ZPO',
      hinweis: 'Für diese Konstellation fallen keine Gerichtskosten an — kein Kostenvorschuss.' };
  }
  // Bundesgericht: Art. 62 BGG (voller mutmasslicher Betrag), nicht Art. 98 ZPO.
  if (instanz === 'bundesgericht') {
    const s = postenSpanne(gk);
    return { spanne: s, voll: true, faktor: 1, norm: 'Art. 62 BGG',
      hinweis: 'Beschwerde ans Bundesgericht: Vorschuss in Höhe der mutmasslichen Gerichtskosten (Art. 62 Abs. 1 BGG).' };
  }
  const grundVoll = vollerVorschuss(phase, instanz, verfahren)?.name ?? null;
  const voll = grundVoll !== null;
  const faktor: 0.5 | 1 = voll ? 1 : 0.5;
  const s = postenSpanne(gk);
  const spanne = s ? skaliere(s, faktor) : null;
  const summarischAusnahme = grundVoll === 'summarisches Verfahren'
    ? ' — im summarischen Verfahren mit Ausnahmen (Art. 248 lit. d sowie bestimmte familienrechtliche Angelegenheiten: dort nur die Hälfte)'
    : '';
  const hinweis = voll
    ? `Voller Vorschuss möglich (${grundVoll}, Art. 98 Abs. 2 ZPO)${gk.schlichtungspauschale ? ' — die Schlichtungspauschale ist hier nicht beziffert' : ''}${summarischAusnahme}.`
    : 'Regel: höchstens die Hälfte der mutmasslichen Gerichtskosten (Art. 98 Abs. 1 ZPO, Fassung seit 1.1.2025); bis zur vollen Höhe bei Klagen nach Art. 6 Abs. 4 lit. c oder Art. 8 ZPO (Art. 98 Abs. 2 lit. a ZPO).';
  return { spanne, voll, faktor, norm: voll ? 'Art. 98 Abs. 2 ZPO' : 'Art. 98 Abs. 1 ZPO', hinweis };
}

/** MwSt auf die Parteientschädigung (Art. 95 III lit. b ZPO i.V.m. MWSTG):
 *  Normalsatz 8,1 % (seit 1.1.2024). Kommt hinzu, wenn die berechtigte Partei
 *  NICHT vorsteuerabzugsberechtigt ist (z. B. Privatperson); die kantonale
 *  Behandlung ist uneinheitlich (inkl./zzgl./ohne). Anwendbarkeit fallabhängig
 *  → nur auf ausdrücklichen Wunsch hinzugerechnet (§8). */
export interface MwstAufschlag {
  satzProzent: number;
  /** MwSt-Betrag auf die Parteientschädigung; null = PE nicht beziffert. */
  betrag: Spanne | null;
  /** Parteientschädigung inkl. MwSt; null = nicht beziffert. */
  bruttoSpanne: Spanne | null;
  hinweis: string;
}

export function berechneMwstParteientschaedigung(
  pe: PostenErgebnis, satzProzent: number = MWST_NORMALSATZ_PROZENT,
): MwstAufschlag {
  const s = postenSpanne(pe);
  // Enthält der Tarif die MwSt bereits (z. B. Bundesgericht-Reglement, VS LTar),
  // wird KEIN Aufschlag gerechnet — sonst Doppelzählung (§1/§8, Bug-Check 15.6.2026).
  if (pe.quelle.mwstInbegriffen && !pe.kostenlos) {
    return { satzProzent, betrag: null, bruttoSpanne: s,
      hinweis: `Die Parteientschädigung enthält die MwSt bereits${pe.quelle.mwstBedingung ? `, ${pe.quelle.mwstBedingung}` : ''} (${pe.quelle.mwstNorm ?? pe.quelle.artikel}) — kein zusätzlicher Aufschlag.` };
  }
  const basis = `MwSt-Normalsatz ${satzProzent.toLocaleString('de-CH')} % (seit 1.1.2024) auf die Parteientschädigung — anwendbar, wenn die berechtigte Partei nicht vorsteuerabzugsberechtigt ist (z. B. Privatperson); die kantonale Behandlung ist uneinheitlich (inkl./zzgl./ohne).`;
  if (!s || (s.vonChf === 0 && s.bisChf === 0)) {
    return { satzProzent, betrag: null, bruttoSpanne: null,
      hinweis: pe.kostenlos ? 'Keine Parteientschädigung — kein MwSt-Aufschlag.' : `${basis} Hier nicht beziffert.` };
  }
  const f = satzProzent / 100;
  const betrag: Spanne = { vonChf: Math.round(s.vonChf * f), bisChf: Math.round(s.bisChf * f) };
  const bruttoSpanne: Spanne = { vonChf: Math.round(s.vonChf * (1 + f)), bisChf: Math.round(s.bisChf * (1 + f)) };
  return { satzProzent, betrag, bruttoSpanne, hinweis: basis };
}

// ─── Sicherheit für die Parteientschädigung (Art. 99 ZPO — Kaution) ─────────
// Die beklagte Partei kann von der klagenden Partei Sicherheit für ihre
// Parteientschädigung verlangen (Kautionsgründe Art. 99 Abs. 1 lit. a–d). Höhe
// = mutmassliche Parteientschädigung der Gegenpartei. Ausgeschlossen in den
// Fällen von Art. 99 Abs. 3 (vereinfachtes Verfahren ausser Art. 243 I,
// Scheidung, summarisch ausser Art. 257, DSG). Wortlaut Fedlex 1.7.2026
// verifiziert (25.12.2026); Recherche: prozesskosten-sonderkonstellationen.md §3.17–3.19.
// Vor Bundesgericht gilt allein Art. 62 Abs. 2 BGG (Fassung 1.4.2026): eigene Gründe, kein Ausschluss.

export interface Sicherheitsleistung {
  /** false = im aktuellen Verfahren von Gesetzes wegen ausgeschlossen (Art. 99 III). */
  moeglich: boolean;
  /** Höhe = mutmassliche Parteientschädigung der beklagten Partei (null = nicht beziffert). */
  spanne: Spanne | null;
  /** Ausschlussgrund (Art. 99 Abs. 3 ZPO), wenn moeglich = false. */
  ausschluss?: string;
  /** Wer sie verlangen kann und aus welchem Grund (Kurzform im Bericht). */
  voraussetzung: string;
  /** Vorbehalt zur Verfahrensart (Art. 243 ZPO), derselbe Satz auf Karte und im Bericht (§5). */
  vorbehalt?: string;
  norm: string;
  hinweise: string[];
  /** Vorbehalt der Staatsverträge beim fehlenden Wohnsitz (auch in `hinweise`), mit den Verträgen; fehlt bzw. leer, wo keine Sicherheit verlangt werden kann. */
  vertragsHinweis?: string;
  staatsvertraege: readonly Staatsvertrag[];
}

interface Staatsvertrag { artikel: string; name: string; url: string }

/** Haager Verträge, die eine Sicherheit wegen fehlenden Wohnsitzes ausschliessen (Fedlex, gelesen am 25.12.2026: Fassungen
 *  23.5.2023 und 13.7.2020). Die Vertragsstaaten stehen bewusst nicht hier: massgebend ist der Geltungsbereich auf Fedlex (§5, §7). */
const STAATSVERTRAEGE: readonly Staatsvertrag[] = [
  { artikel: 'Art. 14 SR 0.274.133', name: 'Haager Übereinkommen über den internationalen Zugang zur Rechtspflege', url: 'https://www.fedlex.admin.ch/eli/cc/1994/2835_2835_2835/de' },
  { artikel: 'Art. 17 SR 0.274.12', name: 'Haager Übereinkunft betreffend Zivilprozessrecht', url: 'https://www.fedlex.admin.ch/eli/cc/1957/467_467_485/de' },
];

/** Vorbehalt der Staatsverträge; `grund` = Fundstelle des fehlenden Wohnsitzes, `rest` = Gründe, die davon unberührt bleiben. */
const staatsvertragHinweis = (grund: string, rest: string): string =>
  `Fehlender Wohnsitz oder Sitz in der Schweiz (${grund}): Allein deswegen darf keine Sicherheit verlangt werden, wenn ein Staatsvertrag die Partei befreit. Das tun namentlich das Haager Übereinkommen über den internationalen Zugang zur Rechtspflege (SR 0.274.133, Artikel 14: gewöhnlicher Aufenthalt in einem Vertragsstaat) und die Haager Übereinkunft betreffend Zivilprozessrecht (SR 0.274.12, Artikel 17: Angehörige eines Vertragsstaats mit Wohnsitz in einem Vertragsstaat). Ob ein Staat beteiligt ist, zeigt der Geltungsbereich am Ende des Vertrags auf Fedlex; Vorbehalte einzelner Staaten sind zu beachten. ${rest}`;

/** Unsicherheit bis CHF 30 000 (§8), je mit dem Fall, zu dem ein Entscheid fehlt. Beide Entscheide
 *  (9.4.2018 und 9.2.2023, gelesen am 25.12.2026) betrafen Abs.-1-Forderungen aus Miete. */
const nichtGesichert = (fall: string): string => `Bis CHF 30 000 ist das nicht abschliessend geklärt: Zwei kantonale Gerichte haben so abgegrenzt, aber in gewöhnlichen Mietforderungen, in denen die Sicherheit möglich blieb (Kantonsgericht St. Gallen BE.2017.42, Mietgericht Zürich MJ220072); ein Entscheid zu ${fall} ist nicht bekannt.`;

/** `pe` und `e` gehören zusammen: `pe` ist die Parteientschädigung aus `berechneProzesskosten(e)`. */
export function berechneSicherheitsleistung(pe: PostenErgebnis, e: ProzesskostenEingabe): Sicherheitsleistung {
  pruefeStreitwert(e.streitwertCHF);
  if (e.instanz === 'bundesgericht') {
    const vertragsHinweis = staatsvertragHinweis('Art. 62 Abs. 2 BGG', 'Bei nachweislicher Zahlungsunfähigkeit hilft der Vertrag nicht. Die Verträge nennen Parteien, die «als Kläger oder Intervenienten» auftreten; das Bundesgericht hat Artikel 17 der Übereinkunft von 1954 auch zugunsten einer beschwerdeführenden Partei angewandt, die im Schiedsverfahren beklagt war (Verfügung 4A_396/2017 vom 23. November 2017, E. 2.2 und 2.3). Zum Übereinkommen von 1980 ist hier kein Entscheid bekannt.');
    return {
      moeglich: true, spanne: postenSpanne(pe), norm: 'Art. 62 Abs. 2 BGG',
      voraussetzung: 'auf Begehren der Gegenpartei, Gründe nach Art. 62 Abs. 2 BGG',
      hinweise: [
        'Auf Begehren der Gegenpartei kann das Bundesgericht die Partei, die es anruft, zur Sicherstellung einer allfälligen Parteientschädigung verpflichten, wenn diese in der Schweiz keinen festen Wohnsitz hat oder nachweislich zahlungsunfähig ist (Art. 62 Abs. 2 BGG).',
        vertragsHinweis,
        'Höhe der Sicherheit = mutmassliche Parteientschädigung der Gegenpartei (Tarif des Bundesgerichts).',
        'Wird die Sicherheit auch innert der Nachfrist nicht geleistet, tritt das Bundesgericht auf die Eingabe nicht ein (Art. 62 Abs. 3 BGG).',
      ],
      vertragsHinweis, staatsvertraege: STAATSVERTRAEGE,
    };
  }
  const { phase, materie } = e;
  const verfahren = e.instanz === 'handelsgericht' ? 'ordentlich' : e.verfahren ?? 'ordentlich';
  const nichtVermoegensrechtlich = e.nichtVermoegensrechtlich === true;
  const ueberGrenze = !nichtVermoegensrechtlich && e.streitwertCHF > VEREINFACHT_GRENZE_CHF;
  const abs2Lit = VEREINFACHT_OHNE_STREITWERTGRENZE[materie];
  const ausschluss = phase === 'schlichtung'
    ? 'Im Schlichtungsverfahren wird keine Parteientschädigung gesprochen (Art. 113 Abs. 1 ZPO) — keine Sicherheitsleistung.'
    : materie === 'datenschutz'
      ? 'Keine Sicherheit in Streitigkeiten nach dem DSG (Art. 99 Abs. 3 lit. d ZPO).'
      : verfahren === 'summarisch'
        ? 'Keine Sicherheit im summarischen Verfahren (Art. 99 Abs. 3 lit. c ZPO) — Ausnahme: Rechtsschutz in klaren Fällen (Art. 257 ZPO).'
        : (verfahren === 'vereinfacht' && nichtVermoegensrechtlich)
          ? 'Keine Sicherheit im vereinfachten Verfahren (Art. 99 Abs. 3 lit. a ZPO); Ausnahme nur für vermögensrechtliche Streitigkeiten nach Art. 243 Abs. 1 ZPO.'
          : (verfahren === 'vereinfacht' && abs2Lit)
            ? `Keine Sicherheit für die Parteientschädigung: Diese Streitigkeit läuft unabhängig vom Streitwert im vereinfachten Verfahren (Art. 243 Abs. 2 lit. ${abs2Lit} ZPO). Dort ist eine Sicherheit nur möglich, wenn das Verfahren wegen des Streitwerts bis CHF 30 000 vereinfacht ist (Art. 99 Abs. 3 lit. a ZPO mit Art. 243 Abs. 1 ZPO).${ueberGrenze ? '' : ` ${nichtGesichert('einer Streitigkeit wie dieser')}`}`
            : (verfahren === 'vereinfacht' && materie === 'miete_pacht' && ueberGrenze)
              ? `Keine Sicherheit für die Parteientschädigung: Über CHF 30 000 läuft eine Streitigkeit aus Miete oder Pacht nur dann im vereinfachten Verfahren, wenn sie ${MIETE_ABS2} betrifft (Art. 243 Abs. 2 lit. c ZPO). In diesen Fällen ist keine Sicherheit zu leisten (Art. 99 Abs. 3 lit. a ZPO). Andere Forderungen aus Miete und Pacht laufen über CHF 30 000 im ordentlichen Verfahren; dort kann Sicherheit verlangt werden.`
              : undefined;
  const moeglich = ausschluss === undefined;
  // Bis CHF 30 000 ist die Abgrenzung zu Abs. 2 unsicher; ohne Vermögenswert greift die Ausnahme (Abs. 1) nie.
  const unsicher = (fall: string) => (nichtVermoegensrechtlich || ueberGrenze ? '' : ` ${nichtGesichert(fall)}`);
  const kinderbelange = `${KINDERBELANGE}; dort ist keine Sicherheit zu leisten (Art. 99 Abs. 3 lit. a ZPO).`;
  // Cour de justice GE, ACJC/1075/2023 vom 24.8.2023 (gelesen am 25.12.2026): Unterhalt nach Art. 295 fällt nicht unter
  // Art. 243 Abs. 1; ein Entscheid zu einem Fall bis CHF 30 000 ist nicht bekannt, darum «dürfte».
  const kinderbelangeBisGrenze = 'Bei selbstständigen Klagen über Kinderunterhalt und weitere Kinderbelange (Art. 295 ZPO) dürfte auch bis CHF 30 000 keine Sicherheit zu leisten sein (Art. 99 Abs. 3 lit. a ZPO); abschliessend geklärt ist das nicht.';
  const vorbehalt = !moeglich || e.instanz === 'handelsgericht' ? undefined
    : verfahren === 'ordentlich' ? (
      abs2Lit ? `Diese Streitigkeit läuft unabhängig vom Streitwert im vereinfachten Verfahren (Art. 243 Abs. 2 lit. ${abs2Lit} ZPO); dort ist keine Sicherheit zu leisten (Art. 99 Abs. 3 lit. a ZPO).${unsicher('einer Streitigkeit wie dieser')}`
      : materie === 'miete_pacht' ? `Keine Sicherheit ist zu leisten, wenn der Streit ${MIETE_ABS2} betrifft: Dann gilt unabhängig vom Streitwert das vereinfachte Verfahren (Art. 99 Abs. 3 lit. a, Art. 243 Abs. 2 lit. c ZPO).${unsicher('einem dieser Fälle')}`
      : materie === 'allgemein' ? (ueberGrenze || nichtVermoegensrechtlich ? kinderbelange : kinderbelangeBisGrenze)
      : undefined)
    : materie === 'miete_pacht' ? `Bei gewöhnlichen Forderungen aus Miete und Pacht, z. B. ausstehendem Mietzins, kann Sicherheit verlangt werden (Art. 99 Abs. 3 lit. a, Art. 243 Abs. 1 ZPO). Keine Sicherheit ist zu leisten, wenn der Streit ${MIETE_ABS2} betrifft (Art. 243 Abs. 2 lit. c ZPO). ${nichtGesichert('einem dieser Fälle')}`
    : ueberGrenze && materie === 'allgemein' ? `Über CHF 30 000 kann Sicherheit verlangt werden: Es gilt in der Regel das ordentliche statt des vereinfachten Verfahrens (Art. 219, 243 Abs. 1 ZPO). ${kinderbelange}`
    : ueberGrenze ? 'Über CHF 30 000 gilt in dieser Sache das ordentliche statt des vereinfachten Verfahrens (Art. 243 ZPO); auch dort kann Sicherheit verlangt werden.'
    : materie === 'allgemein' ? kinderbelangeBisGrenze
    : undefined;
  const vertragsHinweis = moeglich ? staatsvertragHinweis('Art. 99 Abs. 1 lit. a ZPO; Vorbehalt der Staatsverträge in Art. 2 ZPO', 'Die Gründe nach lit. b–d bleiben vorbehalten.') : undefined;
  const hinweise = moeglich ? [
    'Auf Antrag der beklagten Partei (Art. 99 Abs. 1 ZPO), wenn die klagende Partei: keinen Wohnsitz/Sitz in der Schweiz hat (lit. a); zahlungsunfähig erscheint — Konkurs, Nachlassverfahren, Verlustscheine (lit. b); Prozesskosten aus früheren Verfahren schuldet (lit. c); oder die Parteientschädigung aus anderen Gründen erheblich gefährdet ist (lit. d).',
    vertragsHinweis!,
    'Höhe der Sicherheit = mutmassliche Parteientschädigung der Gegenpartei (kantonaler Tarif).',
    'Bei notwendiger Streitgenossenschaft nur, wenn bei allen Streitgenossen ein Grund vorliegt (Art. 99 Abs. 2 ZPO).',
    'Nicht im Scheidungsverfahren (Art. 99 Abs. 3 lit. b ZPO).',
    ...(vorbehalt ? [vorbehalt] : []),
  ] : [ausschluss];
  return { moeglich, spanne: moeglich ? postenSpanne(pe) : null, ausschluss, vorbehalt, norm: 'Art. 99 ZPO', voraussetzung: 'auf Antrag der beklagten Partei, Kautionsgründe Art. 99 Abs. 1 lit. a–d', hinweise, vertragsHinweis, staatsvertraege: moeglich ? STAATSVERTRAEGE : [] };
}

/** Nicht bezifferbare weitere Kostenposten (Art. 95 II lit. c–e / III lit. a ZPO)
 *  und die unentgeltliche Rechtspflege (Art. 117 ff. ZPO) — ehrlich als Hinweis
 *  ausgewiesen (§2/§8: aufwand-/bedürftigkeitsabhängig, kein deterministischer
 *  Betrag). Reine, statische Aufklärung; keine fallabhängige Berechnung. */
export const WEITERE_KOSTENPOSTEN: readonly string[] = [
  'Kosten der Beweisführung (Gutachten, Zeugen) — Art. 95 Abs. 2 lit. c ZPO: aufwandabhängig, nicht im Voraus beziffert.',
  'Übersetzungskosten — Art. 95 Abs. 2 lit. d ZPO; Kosten der Kindesvertretung (Art. 299/300) — Art. 95 Abs. 2 lit. e ZPO.',
  'Notwendige Auslagen der Partei (z. B. Reise-/Porto-/Kopierkosten) — Art. 95 Abs. 3 lit. a ZPO.',
  'Unentgeltliche Rechtspflege bei Mittellosigkeit und nicht aussichtsloser Sache: Befreiung von Vorschüssen und Gerichtskosten, unentgeltlicher Rechtsbeistand (Art. 117–118 ZPO) — mit Nachzahlungspflicht binnen 10 Jahren (Art. 123 ZPO); die Parteientschädigung an die Gegenpartei bleibt geschuldet.',
];

/** Dasselbe vor Bundesgericht (Art. 63–65, 68 BGG). */
const WEITERE_KOSTENPOSTEN_BGG: readonly string[] = [
  'Weitere Gerichtskosten neben der Gerichtsgebühr: Kopien von Rechtsschriften, Auslagen für Übersetzungen (ausgenommen zwischen Amtssprachen), Entschädigungen für Sachverständige, Zeuginnen und Zeugen — Art. 65 Abs. 1 BGG: aufwandabhängig, nicht im Voraus beziffert.',
  'Barauslagen, die durch die eigenen Anträge entstehen, hat jede Partei vorzuschiessen (Art. 63 Abs. 1 BGG).',
  'Weitere notwendige Kosten der obsiegenden Partei, die der Rechtsstreit verursacht hat (Art. 68 Abs. 2 BGG).',
  'Unentgeltliche Rechtspflege bei fehlenden Mitteln und nicht aussichtslosem Rechtsbegehren: Befreiung von den Gerichtskosten und von der Sicherstellung der Parteientschädigung, wenn nötig ein Anwalt oder eine Anwältin (Art. 64 Abs. 1 und 2 BGG). Wer später dazu in der Lage ist, hat der Gerichtskasse Ersatz zu leisten (Art. 64 Abs. 4 BGG); die Parteientschädigung an die Gegenpartei bleibt geschuldet.',
];

export const weitereKostenposten = (instanz: Instanz): readonly string[] =>
  instanz === 'bundesgericht' ? WEITERE_KOSTENPOSTEN_BGG : WEITERE_KOSTENPOSTEN;

// ─── Instanz-Akkumulation (I7 — Gesamtkostenrisiko über den Instanzenzug) ───
// Eine Streitsache durchläuft oft mehrere Stufen (Schlichtung → erste Instanz →
// Rechtsmittel → Bundesgericht). Die Gerichtskosten fallen je Stufe an, die
// Parteientschädigung schuldet die unterliegende Partei je Stufe. Dieser
// Aggregator summiert die bezifferbaren Posten über die gewählten Stufen
// (Maximalbetrachtung: Unterliegen auf jeder Stufe) und weist nicht bezifferte
// Stufen (Schlichtungspauschale, aufwandbasierte Tarife) ehrlich aus (§8).

export interface InstanzenzugWahl {
  schlichtung: boolean;
  erstinstanz: boolean;
  rechtsmittel: boolean;
  bundesgericht: boolean;
}

interface InstanzStufe {
  schluessel: keyof InstanzenzugWahl;
  label: string;
  ergebnis: ProzesskostenErgebnis;
  /** Gerichtskosten dieser Stufe (null = nicht beziffert, z. B. Schlichtungspauschale). */
  gk: Spanne | null;
  /** Parteientschädigung dieser Stufe (null = nicht beziffert / aufwandbasiert). */
  pe: Spanne | null;
}

interface InstanzenzugSumme { titel: string; gesamtGk: Spanne | null; gesamtPe: Spanne | null; gesamt: Spanne | null; unbeziffert: boolean }

export interface Instanzenzug {
  stufen: InstanzStufe[];
  /** Schlichtung nach Art. 197–199 ZPO; fehlt, wenn die Stufe nicht gewählt ist. */
  schlichtung?: Schlichtungsbefund;
  /** Satz, wenn im Kanton eine einzige Instanz entscheiden kann (Art. 5–8 ZPO); dann stehen auch die Summen ohne Rechtsmittel da. */
  einzigeInstanz?: string;
  /** Wofür die Hauptsumme gilt (z. B. «mit Schlichtung»); leer, wenn es nur eine Summe gibt. */
  gesamtTitel: string;
  /** Summen der übrigen Verläufe, die nach den Eingaben möglich sind (ohne Schlichtung, eine kantonale Instanz). */
  weitereSummen: InstanzenzugSumme[];
  gesamtGk: Spanne | null;
  gesamtPe: Spanne | null;
  /** Gerichtskosten + Parteientschädigung über alle gewählten Stufen summiert. */
  gesamt: Spanne | null;
  /** true = mindestens eine gewählte Stufe ist nicht beziffert (Summe = Untergrenze). */
  unbeziffert: boolean;
  /** Satz zur Verfahrensart, mit der die kantonalen Gerichte gerechnet sind (Karte und Bericht, §5). */
  verfahrensart: string;
  hinweise: string[];
}

/** `entfaellt`: keine Stufe Schlichtung. `kostenlos`: ob sie stattfindet, ändert die Summe nicht.
 *  `offen`: hängt an Angaben, die der Rechner nicht kennt (z. B. Verzicht); dann stehen beide Summen (§8). */
export interface Schlichtungsbefund { status: 'entfaellt' | 'kostenlos' | 'offen'; text: string }

/** Streitwert, ab dem die Parteien gemeinsam auf die Schlichtung verzichten (Art. 199 Abs. 1 ZPO) und
 *  mit Zustimmung direkt an das obere Gericht gelangen können (Art. 8 Abs. 1 ZPO). */
const VERZICHT_GRENZE_CHF = 100_000;

/** Aufzählung von Artikelnummern: «5», «5 oder 6», «5, 6 oder 8». */
const oder = (a: string[]): string => a.length === 1 ? a[0] : `${a.slice(0, -1).join(', ')} oder ${a.at(-1)}`;

/** Findet vor dem Entscheidverfahren eine Schlichtung statt? Art. 197–199 ZPO, Fassung 1.7.2026 (Fedlex, 25.12.2026). */
export function schlichtungsbefund(
  e: Pick<ProzesskostenEingabe, 'kanton' | 'streitwertCHF' | 'materie' | 'verfahren' | 'nichtVermoegensrechtlich'>,
): Schlichtungsbefund {
  pruefeStreitwert(e.streitwertCHF);
  const ohneKosten = 'Die Summe enthält darum keine Schlichtungskosten.';
  if (e.verfahren === 'summarisch') return { status: 'entfaellt', text: `Im summarischen Verfahren entfällt die Schlichtung (Art. 198 lit. a ZPO). ${ohneKosten}` };
  if (e.materie === 'gewaltschutz') return { status: 'entfaellt', text: `Bei Klagen wegen Gewalt, Drohungen oder Nachstellungen entfällt die Schlichtung (Art. 198 lit. abis ZPO). ${ohneKosten}` };
  const nv = e.nichtVermoegensrechtlich === true;
  const frei = gerichtskostenKostenlos('schlichtung', e.materie, e.streitwertCHF, nv);
  if (frei.kostenlos) return { status: 'kostenlos', text: `Die Schlichtung ist hier kostenlos (${frei.norm}); ob sie stattfindet, ändert die Summe nicht.` };
  const freiKanton = e.materie === 'arbeit' ? SCHLICHTUNG_ARBEIT[e.kanton]?.kostenlos : undefined;
  if (freiKanton) return { status: 'kostenlos', text: `Die Schlichtung ist hier grundsätzlich kostenlos (${freiKanton.norm}); ob sie stattfindet, ändert die Summe dann nicht.` };
  const allgemein = e.materie === 'allgemein';
  const gemeinsam = !nv && e.streitwertCHF >= VERZICHT_GRENZE_CHF;
  const direkt = [...(allgemein ? ['5', ...(HANDELSGERICHT_KANTONE.includes(e.kanton) ? ['6'] : [])] : []), ...(gemeinsam ? ['8'] : [])];
  return { status: 'offen', text: [
    'Ob eine Schlichtung stattfindet, weiss der Rechner nicht; darum stehen die Summen mit und ohne Schlichtung da. Grundsätzlich geht dem Gerichtsverfahren ein Schlichtungsversuch voraus (Art. 197 ZPO).',
    `Er entfällt unter anderem ${allgemein ? 'bei Klagen über den Personenstand, bei Kinderbelangen, in der Scheidung, bei der Auflösung einer eingetragenen Partnerschaft, ' : ''}bei bestimmten Klagen aus dem SchKG (z. B. ${allgemein ? 'Aberkennungsklage' : 'Kollokationsklage'}), bei einer Widerklage und wenn das Gericht eine Klagefrist gesetzt hat (Art. 198 ZPO).`,
    `${gemeinsam ? 'Ab CHF 100 000 Streitwert können die Parteien gemeinsam darauf verzichten (Art. 199 Abs. 1 ZPO). ' : ''}Allein verzichten kann die klagende Partei, wenn die beklagte Partei Sitz oder Wohnsitz im Ausland hat oder ihr Aufenthaltsort unbekannt ist (Art. 199 Abs. 2 ZPO)${direkt.length ? `, und wenn eine einzige kantonale Instanz nach Art. ${oder(direkt)} ZPO zuständig ist (Art. 199 Abs. 3 ZPO)` : ''}.`,
  ].join(' ') };
}

/** Fälle, in denen der Kanton nur eine Instanz kennt (Art. 5–8 ZPO, Art. 75 Abs. 2 BGG); undefined = keiner denkbar.
 *  `verlaeufe`: je Verfahrensart, die vor ihr gilt, einer. Vor der Instanz nach Art. 5, 6 und 8 gibt es kein
 *  vereinfachtes Verfahren (Art. 243 Abs. 3 ZPO); vor jener nach Art. 7 bleibt es dabei. */
function einzigeInstanzBefund(kanton: KantonCode, streitwertCHF: number, materie: Materie, verfahren: Verfahrensart, nv: boolean):
  { text: string; ordentlichNach?: string; verlaeufe: { titel: string; verfahren: Verfahrensart; gerichtskosten?: TarifPaar }[] } | undefined {
  const art8 = !nv && streitwertCHF >= VERZICHT_GRENZE_CHF && verfahren !== 'summarisch' && materie !== 'gewaltschutz';
  const art7 = materie === 'zusatzversicherung_kvg';
  const artikel = [...(materie === 'allgemein' ? ['5', ...(HANDELSGERICHT_KANTONE.includes(kanton) ? ['6'] : [])] : []), ...(art7 ? ['7'] : []), ...(art8 ? ['8'] : [])];
  if (!artikel.length) return undefined;
  const nachArt243 = verfahren === 'vereinfacht' ? 'ordentlich' : verfahren;
  const titel = 'eine kantonale Instanz';
  // SG, AR, AI: im summarischen Verfahren je Fall der Norm ein Verlauf mit der Gebühr der einzigen Instanz (RV-271); nur «allgemein» umfasst Art. 5 und 6.
  const eigene = materie === 'allgemein' && verfahren === 'summarisch' ? EIGENE_TARIFE[kanton]?.einzigeInstanzSummarisch : undefined;
  if (eigene) return {
    verlaeufe: eigene.faelle.map((f) => ({ titel: `${titel} (${f.titel})`, verfahren, gerichtskosten: f.gerichtskosten })),
    text: [
      `Entscheidet im Kanton eine einzige Instanz (Art. ${oder(artikel)} ZPO), gibt es dort kein Rechtsmittel (Art. 75 Abs. 2 BGG); dafür ${eigene.faelle.length > 1 ? 'steht je Fall eine eigene Summe' : 'steht eine eigene Summe'} da. Die Gerichtskosten sind darin nach dem Tarif der einzigen Instanz gerechnet, die Parteientschädigung nach dem Tarif der ersten Instanz. Die Rahmen und Normen stehen in den Hinweisen.`,
      eigene.ohneSumme,
    ].filter(Boolean).join(' '),
  };
  const verlaeufe = art7 && art8 && nachArt243 !== verfahren ? [{ titel: `${titel} nach Art. 7 ZPO`, verfahren }, { titel: `${titel} nach Art. 8 ZPO`, verfahren: nachArt243 }]
    : [{ titel, verfahren: art7 ? verfahren : nachArt243 }];
  const ohneArt7 = artikel.filter((a) => a !== '7');
  const ordentlichNach = verfahren === 'vereinfacht' && ohneArt7.length ? oder(ohneArt7) : undefined;
  return { verlaeufe, ordentlichNach, text: [
    `Entscheidet im Kanton eine einzige Instanz (Art. ${oder(artikel)} ZPO), gibt es dort kein Rechtsmittel (Art. 75 Abs. 2 BGG); dafür steht eine eigene Summe da, gerechnet mit dem Tarif der ersten Instanz (für die einzige Instanz kann der Kanton einen eigenen Tarif haben).`,
    ...(ordentlichNach ? [`Vor der einzigen Instanz nach Art. ${ordentlichNach} ZPO gilt das vereinfachte Verfahren nicht (Art. 243 Abs. 3 ZPO); die Summe dafür ist mit dem ordentlichen Verfahren gerechnet.`] : []),
    ...(art7 ? ['In den Fällen von Art. 7 ZPO entfällt auch die Schlichtung (Art. 198 lit. f ZPO).'] : []),
  ].join(' ') };
}

const addiere = (a: Spanne | null, b: Spanne | null): Spanne | null => {
  if (!a) return b;
  if (!b) return a;
  return { vonChf: a.vonChf + b.vonChf, bisChf: a.bisChf + b.bisChf };
};

/** Vermerke zu den Rahmen einer Übersicht (Kantonsvergleich, Instanzenzug), je einmal. */
export const rahmenVermerke = (liste: ProzesskostenErgebnis[]): string[] =>
  [...new Set(liste.flatMap((r) => [r.gerichtskosten, r.parteientschaedigung].flatMap((p) => [p.vermerk, p.vermerkEinzigeInstanz])).filter((v) => v !== undefined))];

const STUFEN_REIHENFOLGE: { schluessel: keyof InstanzenzugWahl; label: string; phase: Verfahrensphase; instanz: Instanz }[] = [
  { schluessel: 'schlichtung', label: 'Schlichtungsverfahren', phase: 'schlichtung', instanz: 'erstinstanz' },
  { schluessel: 'erstinstanz', label: 'Erste Instanz (kantonal)', phase: 'entscheid', instanz: 'erstinstanz' },
  { schluessel: 'rechtsmittel', label: 'Rechtsmittel (Berufung/Beschwerde)', phase: 'entscheid', instanz: 'rechtsmittel' },
  { schluessel: 'bundesgericht', label: 'Bundesgericht', phase: 'entscheid', instanz: 'bundesgericht' },
];

/** Gesamtkostenrisiko über die gewählten Stufen des Instanzenzugs (Auftrag David,
 *  I7). Jede Stufe wird über `berechneProzesskosten` gerechnet; bezifferte Posten
 *  werden summiert (kumulatives Unterliegens-Szenario), nicht bezifferte ehrlich
 *  ausgewiesen. `verfahren` gilt für die kantonalen Tatsacheninstanzen. */
export function berechneInstanzenzug(
  kanton: KantonCode, streitwertCHF: number, materie: Materie, verfahren: Verfahrensart, wahl: InstanzenzugWahl,
  nichtVermoegensrechtlich = false,
): Instanzenzug {
  pruefeStreitwert(streitwertCHF);
  const schlichtung = wahl.schlichtung ? schlichtungsbefund({ kanton, streitwertCHF, materie, verfahren, nichtVermoegensrechtlich }) : undefined;
  const rechne = (s: (typeof STUFEN_REIHENFOLGE)[number], kantonal: Verfahrensart, einzige?: TarifPaar): InstanzStufe => {
    // Verfahrensart wirkt nur auf den kantonalen Tatsachen-/Rechtsmittelzweig.
    const vf: Verfahrensart = (s.instanz === 'bundesgericht' || s.phase === 'schlichtung') ? 'ordentlich' : kantonal;
    let ergebnis = berechneProzesskosten({ kanton, streitwertCHF, phase: s.phase, materie, instanz: s.instanz, verfahren: vf, nichtVermoegensrechtlich });
    if (einzige && s.schluessel === 'erstinstanz' && !ergebnis.gerichtskosten.kostenlos) {
      const t = einzige[nichtVermoegensrechtlich ? 'nichtVermoegensrechtlich' : 'vermoegensrechtlich'];
      ergebnis = { ...ergebnis, gerichtskosten: { kostenlos: false, ergebnis: auswertenTarif(t.regel, streitwertCHF), quelle: quelle(t), vermerk: vermerkText(einzige.vermerk, nichtVermoegensrechtlich ? 0 : streitwertCHF) } };
    }
    return { schluessel: s.schluessel, label: s.label, ergebnis, gk: postenSpanne(ergebnis.gerichtskosten), pe: postenSpanne(ergebnis.parteientschaedigung) };
  };
  const stufen: InstanzStufe[] = STUFEN_REIHENFOLGE
    .filter((s) => wahl[s.schluessel] && !(s.schluessel === 'schlichtung' && schlichtung?.status === 'entfaellt'))
    .map((s) => rechne(s, verfahren));

  const einzig = wahl.rechtsmittel ? einzigeInstanzBefund(kanton, streitwertCHF, materie, verfahren, nichtVermoegensrechtlich) : undefined;
  const einzigeInstanz = einzig?.text;
  // Je möglichem Verlauf eine Summe: zwei/eine kantonale Instanz (RV-188) × mit/ohne Schlichtung (RV-170).
  const instanzen = [
    { titel: einzig ? 'zwei kantonale Instanzen' : '', liste: stufen },
    ...(einzig?.verlaeufe ?? []).map((v) => ({
      titel: v.titel,
      liste: STUFEN_REIHENFOLGE.filter((s) => s.schluessel !== 'rechtsmittel' && stufen.some((x) => x.schluessel === s.schluessel)).map((s) => rechne(s, v.verfahren, v.gerichtskosten)),
    })),
  ];
  const summen = instanzen.flatMap((v) => [true, ...(schlichtung?.status === 'offen' ? [false] : [])].map((mitSchlichtung): InstanzenzugSumme => {
    const liste = v.liste.filter((s) => mitSchlichtung || s.schluessel !== 'schlichtung');
    const gk = liste.reduce<Spanne | null>((acc, s) => addiere(acc, s.gk), null);
    const pe = liste.reduce<Spanne | null>((acc, s) => addiere(acc, s.pe), null);
    const titel = [schlichtung?.status === 'offen' ? (mitSchlichtung ? 'mit Schlichtung' : 'ohne Schlichtung') : '', v.titel].filter(Boolean).join(', ');
    return { titel, gesamtGk: gk, gesamtPe: pe, gesamt: addiere(gk, pe), unbeziffert: liste.some((s) => s.gk === null || s.pe === null) };
  }));
  const [{ titel: gesamtTitel, gesamtGk, gesamtPe, gesamt, unbeziffert }, ...weitereSummen] = summen;

  const hinweise = [
    'Kumulative Maximalbetrachtung über den Instanzenzug: Gerichtskosten fallen je Stufe an, die Parteientschädigung schuldet die jeweils unterliegende Partei (Unterliegen auf jeder Stufe).',
    `Bei (teilweisem) Obsiegen verschiebt sich die Verteilung nach Art. 106 ff. ZPO${wahl.bundesgericht ? ', vor Bundesgericht nach Art. 66 und 68 BGG' : ''}; die effektive Belastung liegt dann tiefer.`,
    'Die eigenen Anwaltskosten sind in dieser Summe nicht enthalten; sie kommen auf jeder Stufe dazu.',
  ];
  hinweise.push(...rahmenVermerke(instanzen.flatMap((v) => v.liste).map((s) => s.ergebnis)));
  if (summen.some((s) => s.unbeziffert)) hinweise.push('Mindestens eine Stufe ist nicht beziffert (Schlichtungspauschale oder aufwandbasierter Tarif) — die Summe ist insoweit eine Untergrenze.');

  const verfahrensart = `Verfahrensart der kantonalen Gerichte in dieser Rechnung: ${VERFAHRENSARTEN.find((v) => v.wert === verfahren)!.label}${einzig?.ordentlichNach ? `; vor der einzigen Instanz nach Art. ${einzig.ordentlichNach} ZPO: Ordentliches Verfahren` : ''}.`;
  return { stufen, schlichtung, einzigeInstanz, gesamtTitel, weitereSummen, gesamtGk, gesamtPe, gesamt, unbeziffert, verfahrensart, hinweise };
}

// ─── PDF-Rechenbericht (I8 — mandatstauglicher Output) ──────────────────────
// Bildet das berechnete Kostenbild (Gerichtskosten + Parteientschädigung +
// Vorschuss + optional MwSt/Kostenrisiko/Instanzenzug) auf das gemeinsame
// `Berechnungsergebnis` ab, das die zentrale PDF-Schicht (lib/pdf) rendert.
// Reine Abbildung bereits berechneter Werte (§3: Text/Norm stammen aus der
// Engine, kein neuer Inhalt; §5: ein Assemble-Ergebnis für die Anzeige).

const spanneAlsText = (s: Spanne | null): string =>
  !s ? '—' : s.vonChf === s.bisChf ? chfText(s.vonChf) : `${chfText(s.vonChf)} – ${chfText(s.bisChf)}`;
const chfText = chfGanz; // geteilte Formatter-Heimat (lib/format, H-9), byte-gleich

export interface BerichtZusatz {
  vorschuss?: Kostenvorschuss;
  mwst?: MwstAufschlag | null;
  kostenrisiko?: Kostenrisiko | null;
  instanzenzug?: Instanzenzug | null;
  sicherheit?: Sicherheitsleistung | null;
  /** Satz aus `verfahrensartHinweis`. */
  verfahrensart?: string;
}

/** Baut den Berechnungsergebnis-Bericht für den PDF-Export. `e` ist das
 *  Hauptergebnis (eine Instanz); die optionalen Zusatzposten werden, wenn
 *  übergeben, als eigene Rechenschritte ausgewiesen. */
export function prozesskostenBericht(e: ProzesskostenErgebnis, zusatz: BerichtZusatz = {}): Berechnungsergebnis {
  // Vor Bundesgericht trägt jede Aussage ihre Norm aus dem BGG, nicht aus der ZPO (RV-171).
  const bgg = nachBgg(e.gerichtskosten);
  const norm = (artikel: string, bemerkung?: string, url?: string): Normverweis => ({ artikel, bemerkung, url });
  const postenSchritt = (titel: string, p: PostenErgebnis, grundnorm: string): Rechenschritt => {
    const detail = !p.kostenlos && !p.schlichtungspauschale && p.ergebnis?.deterministisch && p.ergebnis.schritte.length
      ? ` (${p.ergebnis.schritte.join('; ')})` : '';
    const zwischen = p.kostenlos ? `keine Kosten — ${p.kostenlosGrund ?? ''}`
      : p.schlichtungspauschale ? 'Schlichtungspauschale (separater kantonaler Tarif, hier nicht beziffert)'
      : [`${postenText(p)}${detail}`, richtpunktText(p)].filter(Boolean).join('; ');
    return {
      beschreibung: `${titel}: ${p.quelle.erlassName} (${p.quelle.erlassNr}), ${p.quelle.artikel}, Stand ${p.quelle.stand}${p.quelle.verifiziert === 'recherche' ? ' — nicht abgenommen' : ''}`,
      zwischenergebnis: zwischen,
      normen: [norm(grundnorm), norm(`${p.quelle.artikel} (${p.quelle.erlassNr})`, p.quelle.erlassName, p.quelle.quelleUrl)],
    };
  };

  const rechenweg: Rechenschritt[] = [
    postenSchritt('Gerichtskosten', e.gerichtskosten, bgg ? 'Art. 65 BGG' : 'Art. 95 ZPO'),
    postenSchritt('Parteientschädigung', e.parteientschaedigung, bgg ? 'Art. 68 BGG' : 'Art. 95 ZPO'),
  ];

  if (zusatz.vorschuss) {
    rechenweg.push({
      beschreibung: `Kostenvorschuss (${zusatz.vorschuss.norm})`,
      zwischenergebnis: `${zusatz.vorschuss.spanne ? spanneAlsText(zusatz.vorschuss.spanne) : '—'} — ${zusatz.vorschuss.hinweis}`,
      normen: [norm(zusatz.vorschuss.norm)],
    });
  }
  if (zusatz.mwst && zusatz.mwst.bruttoSpanne) {
    rechenweg.push({
      beschreibung: `Parteientschädigung inkl. MwSt ${zusatz.mwst.satzProzent.toLocaleString('de-CH')} %`,
      zwischenergebnis: `${spanneAlsText(zusatz.mwst.bruttoSpanne)} (${zusatz.mwst.betrag ? `MwSt-Anteil ${spanneAlsText(zusatz.mwst.betrag)}` : `MwSt im Tarif bereits enthalten${e.parteientschaedigung.quelle.mwstBedingung ? `, ${e.parteientschaedigung.quelle.mwstBedingung}` : ''}`})`,
      normen: [bgg ? norm('Art. 68 BGG', 'Reglement SR 173.110.210.3, Art. 12 Abs. 1: MwSt inbegriffen') : norm('Art. 95 ZPO', 'Abs. 3 lit. b i.V.m. MWSTG')],
    });
  }
  if (zusatz.kostenrisiko && zusatz.kostenrisiko.berechenbar) {
    const k = zusatz.kostenrisiko;
    rechenweg.push({
      beschreibung: `Kostenrisiko bei ${Math.round(k.obsiegensquote * 100)} % Obsiegen`,
      zwischenergebnis: `geschätzte Netto-Kostenbelastung ${spanneAlsText(k.nettoBelastung ?? null)}; Parteientschädigungs-Saldo ${spanneAlsText(k.parteientschaedigungSaldo ?? null)} (+ erhalten / − zu zahlen)`,
      normen: bgg ? [norm('Art. 66 BGG'), norm('Art. 68 BGG')] : [norm('Art. 106 ZPO'), norm('Art. 111 ZPO')],
    });
  }
  if (zusatz.instanzenzug) {
    const z = zusatz.instanzenzug;
    const summe = (s: InstanzenzugSumme) =>
      `${s.titel ? `${s.titel[0].toUpperCase()}${s.titel.slice(1)}: ` : ''}Gerichtskosten ${spanneAlsText(s.gesamtGk)} + Parteientschädigung ${spanneAlsText(s.gesamtPe)} = ${spanneAlsText(s.gesamt)}${s.unbeziffert ? ' (Untergrenze — nicht bezifferte Stufen)' : ''}.`;
    rechenweg.push({
      beschreibung: `Gesamtkostenrisiko über den Instanzenzug (${z.stufen.map((s) => s.label).join(' → ')})`,
      zwischenergebnis: `${[{ ...z, titel: z.gesamtTitel }, ...z.weitereSummen].map(summe).join(' ')} ${z.verfahrensart}`,
      normen: [norm('Art. 106 ZPO'), ...(z.schlichtung ? [norm(z.schlichtung.status === 'entfaellt' ? 'Art. 198 ZPO' : 'Art. 197 ZPO')] : []), ...(z.stufen.some((s) => s.schluessel === 'bundesgericht') ? [norm('Art. 66 BGG'), norm('Art. 68 BGG')] : [])],
    });
  }
  if (zusatz.sicherheit) {
    const si = zusatz.sicherheit;
    rechenweg.push({
      beschreibung: 'Sicherheit für die Parteientschädigung (Kaution)',
      zwischenergebnis: si.moeglich ? `mutmasslich ${spanneAlsText(si.spanne)} (${si.voraussetzung})${si.vorbehalt ? `. ${si.vorbehalt}` : ''}` : (si.ausschluss ?? 'im aktuellen Verfahren ausgeschlossen'),
      normen: [norm(si.norm), ...si.staatsvertraege.map((v) => norm(v.artikel, v.name, v.url))],
    });
  }

  // Tarifhinweise der Karte, derselbe Text (§5): nennen Lesarten und Bedingungen der
  // eigenen Tarife (RV-22) und des Honorars VS über 1 Mio (RV-23). Nur Kantone mit eigenem Tarif; das Bundesgericht (anderer Erlass) nicht;
  // kein Hinweis zu einem Posten, der nicht ausgewiesen ist (Art. 113/114 ZPO).
  const tarifhinweise = ([['Gerichtskosten', e.gerichtskosten], ['Parteientschädigung', e.parteientschaedigung]] as const)
    .filter(([, p]) => !p.kostenlos && EIGENE_TARIFE[e.kanton] && [GERICHTSKOSTEN, PARTEIENTSCHAEDIGUNG].some((t) => t[e.kanton].erlassNr === p.quelle.erlassNr) && p.quelle.hinweis)
    .map(([titel, p]) => `Tarif ${titel}: ${p.quelle.hinweis}`);
  const z = zusatz.instanzenzug;
  // Schlichtung, einzige Instanz und Staatsverträge stehen im Bericht wie auf der Karte (RV-170, RV-172).
  const kartenSaetze = [z?.schlichtung?.text, z?.einzigeInstanz, zusatz.sicherheit?.vertragsHinweis].filter((t) => t !== undefined);
  const warnungen = [...(zusatz.verfahrensart ? [zusatz.verfahrensart] : []), ...kartenSaetze, ...tarifhinweise, ...e.hinweise];
  // Derselbe Vermerk (VS) steht in Karte, Kostenrisiko und Instanzenzug: im Bericht nur einmal.
  for (const h of [...(zusatz.kostenrisiko?.hinweise ?? []), ...(zusatz.instanzenzug?.hinweise ?? [])]) if (!warnungen.includes(h)) warnungen.push(h);
  warnungen.push(...weitereKostenposten(bgg ? 'bundesgericht' : 'erstinstanz'));

  const normverweise: Normverweis[] = [
    ...(bgg ? [
      norm('Art. 65 BGG', 'Gerichtskosten'),
      norm('Art. 68 BGG', 'Parteientschädigung'),
      norm('Art. 62 BGG', 'Kostenvorschuss'),
    ] : [
      norm('Art. 95 ZPO', 'Begriffe der Prozesskosten'),
      norm('Art. 96 ZPO', 'kantonale Tarife; vorbehalten Gebühren nach Art. 16 Abs. 1 SchKG'),
      norm('Art. 98 ZPO', 'Kostenvorschuss'),
    ]),
    norm(`${e.gerichtskosten.quelle.erlassName} (${e.gerichtskosten.quelle.erlassNr}), ${e.gerichtskosten.quelle.artikel}`, 'Gerichtskosten-Tarif', e.gerichtskosten.quelle.quelleUrl),
    norm(`${e.parteientschaedigung.quelle.erlassName} (${e.parteientschaedigung.quelle.erlassNr}), ${e.parteientschaedigung.quelle.artikel}`, 'Parteientschädigungs-Tarif', e.parteientschaedigung.quelle.quelleUrl),
  ];

  return {
    ergebnis: `Gerichtskosten ${postenText(e.gerichtskosten)} · Parteientschädigung ${postenText(e.parteientschaedigung)}`,
    status: 'ok',
    rechenweg,
    annahmen: [],
    warnungen,
    normverweise,
  };
}

// ─── Verfahrensausgang & Verteilungs-Sonderfälle (Art. 106–109 ZPO) ─────────
// Art. 106 I S. 2: Nichteintreten/Rückzug → Kläger gilt als unterliegend;
// Anerkennung → Beklagter unterliegt — deterministisch auf eine Obsiegensquote
// abbildbar. Billigkeit (Art. 107), unnötige Kosten (Art. 108) und der Vergleich
// (Art. 109) sind Ermessen → ehrlicher Hinweis statt Punktwert (§2/§8).
// Recherche: prozesskosten-sonderkonstellationen.md §2 (ZPO 1.1.2025).

export type Verfahrensausgang = 'quote' | 'anerkennung' | 'rueckzug' | 'vergleich' | 'billigkeit';

export const VERFAHRENSAUSGAENGE: { wert: Verfahrensausgang; label: string }[] = [
  { wert: 'quote', label: 'Obsiegen nach Quote (Art. 106 II)' },
  { wert: 'anerkennung', label: 'Klageanerkennung (Beklagter unterliegt)' },
  { wert: 'rueckzug', label: 'Klagerückzug / Nichteintreten (Kläger unterliegt)' },
  { wert: 'vergleich', label: 'Vergleich (Art. 109)' },
  { wert: 'billigkeit', label: 'Billigkeitsverteilung (Art. 107)' },
];

const VERFAHRENSAUSGAENGE_BGG: typeof VERFAHRENSAUSGAENGE = [
  { wert: 'quote', label: 'Obsiegen nach Quote (Art. 66, 68 BGG)' },
  { wert: 'anerkennung', label: 'Gegenpartei anerkennt (sie unterliegt)' },
  { wert: 'rueckzug', label: 'Rückzug / Nichteintreten (beschwerdeführende Partei unterliegt)' },
  { wert: 'vergleich', label: 'Vergleich (Art. 66 Abs. 2 BGG)' },
  { wert: 'billigkeit', label: 'Andere Verteilung nach den Umständen (Art. 66 Abs. 1 BGG)' },
];

export const verfahrensausgaenge = (instanz: Instanz): typeof VERFAHRENSAUSGAENGE =>
  instanz === 'bundesgericht' ? VERFAHRENSAUSGAENGE_BGG : VERFAHRENSAUSGAENGE;

export interface AusgangResolved {
  /** Obsiegensquote 0..1 aus Sicht der klagenden (vor Bundesgericht: der beschwerdeführenden) Partei; null = Ermessen (nicht beziffert). */
  quote: number | null;
  norm: string;
  hinweis: string;
}

/** Das BGG kennt keine Fiktion des Unterliegens wie Art. 106 Abs. 1 Satz 2 ZPO und keinen Katalog wie Art. 107 ZPO:
 *  Quote 1 und 0 folgen der Regel «unterliegende Partei» und sind als Annahme bezeichnet (§8). */
function ausgangBgg(a: Verfahrensausgang, quoteManuell: number): AusgangResolved {
  const abstand = 'Wird der Fall durch Abstandserklärung erledigt, kann das Bundesgericht ganz oder teilweise auf Gerichtskosten verzichten (Art. 66 Abs. 2 BGG).';
  switch (a) {
    case 'anerkennung':
      return { quote: 1, norm: 'Art. 66 Abs. 1 und Art. 68 Abs. 2 BGG', hinweis: `Anerkennung: Gerechnet ist, dass die Gegenpartei als unterliegend gilt; eine eigene Regel dafür enthält das BGG nicht. ${abstand}` };
    case 'rueckzug':
      return { quote: 0, norm: 'Art. 66 Abs. 1 und Art. 68 Abs. 2 BGG', hinweis: `Rückzug oder Nichteintreten: Gerechnet ist, dass die beschwerdeführende Partei als unterliegend gilt; eine eigene Regel dafür enthält das BGG nicht. ${abstand}` };
    case 'vergleich':
      return { quote: null, norm: 'Art. 66 Abs. 2 BGG', hinweis: 'Vergleich: Das Bundesgericht kann ganz oder teilweise auf Gerichtskosten verzichten. Eine Regel, wer die übrigen Kosten trägt, enthält das BGG für den Vergleich nicht — kein berechenbarer Wert.' };
    case 'billigkeit':
      return { quote: null, norm: 'Art. 66 Abs. 1 BGG', hinweis: 'Andere Verteilung: Wenn die Umstände es rechtfertigen, kann das Bundesgericht die Gerichtskosten anders verteilen oder auf sie verzichten — kein berechenbarer Wert.' };
    case 'quote':
    default:
      return { quote: Math.min(1, Math.max(0, quoteManuell)), norm: 'Art. 66 Abs. 1 und Art. 68 Abs. 1 BGG', hinweis: 'Verteilung nach dem Mass des Obsiegens (Obsiegensquote).' };
  }
}

/** Bildet den Verfahrensausgang auf eine Obsiegensquote ab, soweit deterministisch
 *  (Art. 106 I). `quoteManuell` (0..1) gilt nur im Modus 'quote'. Vor Bundesgericht
 *  gleiche Quoten, Begründung nach Art. 66 und 68 BGG (RV-171). */
export function verfahrensausgang(a: Verfahrensausgang, quoteManuell: number, instanz: Instanz = 'erstinstanz'): AusgangResolved {
  if (instanz === 'bundesgericht') return ausgangBgg(a, quoteManuell);
  switch (a) {
    case 'anerkennung':
      return { quote: 1, norm: 'Art. 106 Abs. 1 ZPO', hinweis: 'Klageanerkennung: die beklagte Partei gilt als unterliegend (volles Obsiegen der klagenden Partei). Billigkeitskorrektur nach Art. 107 Abs. 1 lit. b vorbehalten.' };
    case 'rueckzug':
      return { quote: 0, norm: 'Art. 106 Abs. 1 ZPO', hinweis: 'Klagerückzug / Nichteintreten: die klagende Partei gilt als unterliegend. Billigkeitskorrektur nach Art. 107 Abs. 1 lit. e (Gegenstandslosigkeit) vorbehalten.' };
    case 'vergleich':
      return { quote: null, norm: 'Art. 109 ZPO', hinweis: 'Vergleich: Kostenverteilung nach Parteivereinbarung. Fehlt eine Regelung oder belastet sie eine unentgeltlich prozessführende Partei einseitig, gilt die gesetzliche Verteilung (Art. 106–108 ZPO).' };
    case 'billigkeit':
      return { quote: null, norm: 'Art. 107 ZPO', hinweis: 'Billigkeitsverteilung nach gerichtlichem Ermessen — kein berechenbarer Wert (Wettschlagung oder Auferlegung an die obsiegende Partei je nach Tatbestand Art. 107 Abs. 1 lit. a–f).' };
    case 'quote':
    default:
      return { quote: Math.min(1, Math.max(0, quoteManuell)), norm: 'Art. 106 Abs. 2 ZPO', hinweis: 'Quotale Verteilung der Prozesskosten nach Ausgang (Obsiegensquote).' };
  }
}

/** Verteilungs-Sonderfälle (Art. 106 III / 107 / 108 / 109 ZPO) als ehrliche
 *  Aufklärung — Ermessens-Tatbestände, daher Hinweis statt Berechnung (§8). */
export const KOSTENVERTEILUNG_SONDERFAELLE: readonly string[] = [
  'Mehrere Parteien/Streitgenossen: interne Aufteilung nach Beteiligung (Art. 106 Abs. 3 Satz 1 ZPO); solidarische Haftung nur bei notwendiger Streitgenossenschaft (Art. 106 Abs. 3 Satz 2 ZPO, Fassung seit 1.1.2025).',
  'Billigkeit (Art. 107 Abs. 1 ZPO): Abweichung vom Unterliegerprinzip u. a. bei nur grundsätzlich, nicht in der Höhe gutgeheissener Klage (lit. a), gutgläubiger Veranlassung (lit. b), familienrechtlichen Verfahren / eingetragener Partnerschaft (lit. c/d), gegenstandslos abgeschriebenem Verfahren (lit. e) oder anderen besonderen Umständen (lit. f).',
  'Unnötige Prozesskosten trägt, wer sie verursacht hat — auch eine obsiegende Partei oder ein Dritter (Art. 108 ZPO).',
  'Bei einem Vergleich gilt die vereinbarte Kostenregelung; fehlt sie, wird nach Art. 106–108 ZPO verteilt (Art. 109 ZPO).',
];

/** Dasselbe vor Bundesgericht (Art. 66–68 BGG). */
const KOSTENVERTEILUNG_SONDERFAELLE_BGG: readonly string[] = [
  'Mehrere Personen tragen gemeinsam auferlegte Gerichtskosten zu gleichen Teilen und haften solidarisch, wenn nichts anderes bestimmt ist (Art. 66 Abs. 5 BGG); für die Parteientschädigung gilt das sinngemäss (Art. 68 Abs. 4 BGG).',
  'Wenn die Umstände es rechtfertigen, kann das Bundesgericht die Gerichtskosten anders verteilen oder auf sie verzichten (Art. 66 Abs. 1 BGG).',
  'Unnötige Kosten hat zu bezahlen, wer sie verursacht (Art. 66 Abs. 3 BGG, Art. 68 Abs. 4 BGG).',
  'Bei Abstandserklärung oder Vergleich kann das Bundesgericht ganz oder teilweise auf Gerichtskosten verzichten (Art. 66 Abs. 2 BGG).',
  'Ändert das Bundesgericht den angefochtenen Entscheid, kann es die Kosten der Vorinstanz anders verteilen (Art. 67 BGG); die Parteientschädigung der Vorinstanz bestätigt, ändert oder hebt es je nach Ausgang auf (Art. 68 Abs. 5 BGG).',
  'Wird die Sache gegenstandslos, entscheidet das Gericht über die Kosten nach der Sachlage vor dem Erledigungsgrund (Art. 72 BZP, sinngemäss nach Art. 71 BGG).',
];

export const kostenverteilungSonderfaelle = (instanz: Instanz): readonly string[] =>
  instanz === 'bundesgericht' ? KOSTENVERTEILUNG_SONDERFAELLE_BGG : KOSTENVERTEILUNG_SONDERFAELLE;

/** Interkantonaler Vergleich: dieselbe Konstellation über ALLE 26 Kantone
 *  (Auftrag David — Vergleichstabelle «was kostet es anderswo»). */
export function vergleichAlleKantone(
  streitwertCHF: number, phase: Verfahrensphase, materie: Materie,
  instanz?: Instanz, verfahren?: Verfahrensart, nichtVermoegensrechtlich?: boolean,
): ProzesskostenErgebnis[] {
  return KANTONE.map((kanton) => berechneProzesskosten({ kanton, streitwertCHF, phase, materie, instanz, verfahren, nichtVermoegensrechtlich }));
}

/** Anzeige-Hilfe: interpolierter Richtpunkt innerhalb des Rahmens mit Norm, für
 *  Karte und Bericht dieselbe Zeile (§5). `null`, wenn der Posten keinen trägt
 *  (kein interpolierender Tarif, offenes Band oder skalierter Rahmen). */
export function richtpunktText(p: PostenErgebnis): string | null {
  const e = p.ergebnis;
  if (p.kostenlos || !e || e.deterministisch || e.richtpunktChf === undefined) return null;
  return `Richtpunkt nach Streitwert${p.quelle.richtpunktNorm ? `, ${p.quelle.richtpunktNorm}` : ''}: ${chfBedingt(e.richtpunktChf)}`;
}

/** Anzeige-Hilfe: ein PostenErgebnis als kurzer Text (Betrag, Spanne oder
 *  «kostenlos»/«nach Aufwand»). Reine Darstellung. */
export function postenText(p: PostenErgebnis): string {
  if (p.kostenlos) return 'keine Kosten';
  if (p.schlichtungspauschale) return 'Schlichtungspauschale (separater Tarif)';
  const e = p.ergebnis;
  if (!e) return '—';
  if (e.deterministisch) return chfGanz(e.betragChf);
  // Nullable-Wrapper um chfGanz (Randsemantik n==null → null) — bewusst KEIN
  // Merge in chfGanz, sondern lokale Hülle (H-9).
  const f = (n: number | undefined) => n == null ? null : chfGanz(n);
  const von = f(e.vonChf); const bis = f(e.bisChf);
  if (von && bis) return von === bis ? von : `${von} – ${bis}`;
  if (bis) return `bis ${bis}`;
  if (von) return `ab ${von}`;
  return 'nach Aufwand';
}
