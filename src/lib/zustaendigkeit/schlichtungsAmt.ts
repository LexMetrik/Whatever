// Dossier: bibliothek/behoerden/schlichtungsaemter-gemeindezuordnung.md
//
// ─── Schlichtungsamt aus Ort, Behördentyp und Streitwert — EINE Kaskade ──────
//
// RV-33 (25.12.2026): Die Reihenfolge «PLZ → Gemeinde → Sonderfall des Kantons →
// Amt» stand doppelt in useZustaendigkeitForm.ts und SgBehoerdenWahl.tsx und wich
// ab: Bei einer PLZ über der Kantonsgrenze suchte der Rechner die Gemeinde des
// anderen Kantons und fand kein Amt, die Vorlage schon. Beide Oberflächen rufen seither nur noch diese Funktion auf (§3/§5).
// Welche ART von Behörde zuständig ist, sagt `bestimmeZustaendigkeit` (Art. 197,
// 200 ZPO); hier geht es allein um die konkrete Stelle nach kantonalem Recht.

import type { Kanton } from '../../types/legal';
import type { SchlichtungsbehoerdeTyp } from './erstinstanz';
import { hauptTreffer, plzAufloesen, type PlzTreffer } from '../../data/plz/plzAufloesung';
import {
  amtFuer, AMT_KANTONE, mieteAmtFuer, MIETE_AMT_KANTONE, vdAmtFuer, type SchlichtungsAmt,
} from '../../data/schlichtung/amtAufloesung';
import { tiKandidaten, tiMieteKandidaten } from '../../data/schlichtung/tiAmt';
import {
  zuerichAemterFuerPlz, zuerichAmtFuerStrasse, zuerichKreisAemter, type ZhKreisAmt,
} from '../../data/schlichtung/zhAmt';
import { vdSchlichtungsStufe } from '../vdSchlichtung';

export interface SchlichtungsAmtEingabe {
  kanton: Kanton;
  typ: SchlichtungsbehoerdeTyp;
  plz: string;
  gemeinde: string;
  /** Nur Stadt Zürich: Strasse und Nummer gehen der PLZ vor. */
  zhStrasse: string;
  zhNummer: string;
  /** null = nicht vermögensrechtlich oder nicht beziffert (VD: Art. 41 CDPJ-VD). */
  streitwertCHF: number | null;
  /** VD: eigene Kaskade der Arbeitsstreitigkeiten (Art. 2 LJT-VD). */
  arbeitsrechtlich: boolean;
  /** SO: beide Parteien in derselben Gemeinde (§ 5 Abs. 1 GO SO); undefined = offen. */
  soGleicheGemeinde: boolean | undefined;
}

export type SchlichtungsKandidat = ZhKreisAmt & { anteilProzent?: number };
export type ZhStrassenInfo = 'strasse' | 'nummer_noetig' | 'unbekannt' | null;

export interface SchlichtungsAmtErgebnis {
  amt: SchlichtungsAmt | null;
  /** Mehrere Stellen in derselben Gemeinde (Zürcher Kreise, Tessiner Ortsteile). */
  kandidaten: SchlichtungsKandidat[] | null;
  zhInfo: ZhStrassenInfo;
  /** Treffer der PLZ im gewählten Kanton; null, wenn keine. */
  plzImKanton: PlzTreffer[] | null;
}

/** Führt das Register für Kanton und Behördentyp eine Auflösung nach Gemeinde? */
export function schlichtungsAmtAufloesbar(kanton: Kanton, typ: SchlichtungsbehoerdeTyp): boolean {
  if (typ === 'ordentlich') return AMT_KANTONE.includes(kanton);
  if (typ === 'paritaetisch_miete') return MIETE_AMT_KANTONE.includes(kanton);
  // VD: Gleichstellungsstreitigkeiten gehören vor das Tribunal de prud'hommes
  // des Arrondissements (Art. 1 Abs. 1 lit. c, Art. 2 und 5 LJT-VD).
  return kanton === 'VD';
}

/** Gemeinde einer PLZ INNERHALB des Kantons: einziger Treffer, sonst die amtliche
 *  Hauptgemeinde (≥ 50 % der Adressen); null, wenn echt mehrdeutig. */
export function gemeindeAusPlz(treffer: readonly PlzTreffer[] | null, kanton: Kanton): string | null {
  const imKanton = (treffer ?? []).filter((t) => t.kanton === kanton);
  return (imKanton.length === 1 ? imKanton[0] : hauptTreffer(imKanton))?.gemeinde ?? null;
}

export async function loeseSchlichtungsAmt(e: SchlichtungsAmtEingabe): Promise<SchlichtungsAmtErgebnis> {
  const { kanton, typ } = e;
  const treffer = await plzAufloesen(e.plz);
  const imKanton = treffer?.filter((t) => t.kanton === kanton) ?? [];
  const plzImKanton = imKanton.length > 0 ? imKanton : null;
  const gemeinde = e.gemeinde.trim() || (gemeindeAusPlz(treffer, kanton) ?? '');
  const ergebnis = (
    amt: SchlichtungsAmt | null, kandidaten: SchlichtungsKandidat[] | null = null, zhInfo: ZhStrassenInfo = null,
  ): SchlichtungsAmtErgebnis => ({ amt, kandidaten, zhInfo, plzImKanton });

  if (gemeinde === '' || !schlichtungsAmtAufloesbar(kanton, typ)) return ergebnis(null);

  if (typ === 'paritaetisch_miete') {
    // TI: Lugano, Bellinzona und Val Mara liegen in mehreren Uffici (Dossier §51).
    const kandidaten = kanton === 'TI' ? await tiMieteKandidaten(gemeinde) : null;
    return kandidaten ? ergebnis(null, kandidaten) : ergebnis(await mieteAmtFuer(kanton, gemeinde));
  }

  if (kanton === 'VD') {
    // Stufengerechte Instanz (Art. 41 CDPJ-VD; Arbeit und GlG: Art. 2 LJT-VD).
    const stufe = vdSchlichtungsStufe(e.streitwertCHF !== null, e.streitwertCHF)?.stufe ?? null;
    if (typ === 'paritaetisch_glg') {
      // Ohne Geldbegehren prud'hommes unabhängig vom Streitwert (Art. 2 Abs. 2 LJT-VD).
      return ergebnis(await vdAmtFuer(gemeinde, stufe ?? 'justice_de_paix', true));
    }
    return ergebnis(stufe ? await vdAmtFuer(gemeinde, stufe, e.arbeitsrechtlich) : null);
  }

  if (kanton === 'ZH' && gemeinde.toLowerCase() === 'zürich') {
    // Strasse (+ Nr.) hat Vorrang: amtliche Einzeladresse. Danach die PLZ — sie ist
    // nicht kreisscharf; mehrdeutige PLZ grenzen auf die möglichen Ämter ein.
    let zhInfo: ZhStrassenInfo = null;
    if (e.zhStrasse.trim() !== '') {
      const t = await zuerichAmtFuerStrasse(e.zhStrasse, e.zhNummer);
      if (t?.typ === 'amt') return ergebnis(t.amt, null, 'strasse');
      zhInfo = t ? 'nummer_noetig' : 'unbekannt';
    }
    const nachPlz = /^\d{4}$/.test(e.plz) ? await zuerichAemterFuerPlz(e.plz) : null;
    if (nachPlz?.length === 1) return ergebnis(nachPlz[0], null, zhInfo);
    return ergebnis(null, nachPlz ?? await zuerichKreisAemter(), zhInfo);
  }

  if (kanton === 'TI') {
    // Lugano, Lema und Tresa liegen in mehreren Circoli.
    const kandidaten = await tiKandidaten(gemeinde);
    if (kandidaten) return ergebnis(null, kandidaten);
  }

  // SO: Amtsgerichtspräsidium nur bei verschiedenen Gemeinden (§ 10 GO SO); bei
  // gleicher Gemeinde der Friedensrichter (§ 5 Abs. 1), der im Register fehlt.
  if (kanton === 'SO' && e.soGleicheGemeinde !== false) return ergebnis(null);

  return ergebnis(await amtFuer(kanton, gemeinde));
}
