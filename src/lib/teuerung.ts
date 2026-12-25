import type { Berechnungsergebnis, Normverweis, Rechenschritt } from '../types/legal';
import { LIK_REIHEN, LIK_LETZTER_MONAT, LIK_STAND, LIK_QUELLE } from '../data/likReihe';
import { chf as fmtCHF } from './vorlagen/datum';

// ─── LIK-Teuerungsrechner (Art. 269b OR / Art. 17 VMWG · Art. 286/128 ZGB) ──
//
// Grundlage: Konzept-Bericht 5.6.2026. Kernformel aller drei Modi:
//   Betrag_neu = Betrag_alt × (Index_neu / Index_alt)
// Datenbasis: amtliche BFS-Indexierungstabelle (gerundete Originalbasen-
// Reihen, src/data/likReihe.ts – generiert, OPEN-BY). Basis-Wahl wie der
// offizielle BFS-Rechner («AUTO»): die JÜNGSTE Originalbasis, die beide
// Monate abdeckt – so entfallen Verkettungs-Rundungsfehler; das Verhältnis
// ist basisinvariant. Wortlaut-Verifikation: Art. 17 VMWG am Filestore-HTML
// byte-genau geprüft (Konsolidierung 20250101, 5.6.2026; gegen 20251001
// am 7.6.2026 als byte-identisch bestätigt — die VMWG-Änderung per 1.10.2025
// [AS 2025 191] betrifft nur Art. 19/19a); Art. 269b OR, Art. 286/128
// ZGB Anker empirisch verifiziert (5.6.2026).
// Rein, deterministisch, clientseitig – kein Date.now (Default-Endmonat =
// letzter Wert der hinterlegten Reihe).

export type TeuerungModus = 'generisch' | 'indexmiete' | 'unterhalt';
export type TeuerungRundung = '0.01' | '0.05' | '1';

export interface TeuerungInput {
  modus: TeuerungModus;
  betrag: number;            // CHF, > 0 (Miete: NETTOmietzins; Unterhalt: Beitrag gemäss Urteil)
  vonMonat: string;          // 'YYYY-MM' – Indexstand alt (Vertrag/Urteil/letzte Anpassung)
  bisMonat: string;          // 'YYYY-MM' – Indexstand neu
  rundung?: TeuerungRundung; // Default: Miete/Unterhalt 0.05, generisch 0.01
}

export type TeuerungErgebnis = Berechnungsergebnis & {
  indexAlt: number;
  indexNeu: number;
  basis: string;             // verwendete Originalbasis, z. B. '2005-12'
  prozent: number;           // Veränderung in % (eine Dezimalstelle, wie BFS)
  betragNeu: number;
};

const MONAT_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const MONATSNAMEN = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export function monatLabel(m: string): string {
  const [j, mm] = m.split('-');
  return `${MONATSNAMEN[Number(mm) - 1]} ${j}`;
}

export const TEUERUNG_ERSTER_MONAT = '1966-09';
export { LIK_LETZTER_MONAT, LIK_STAND, LIK_QUELLE };

/** Jüngste Originalbasis, die BEIDE Monate abdeckt (BFS-«AUTO»-Logik). */
export function basisAuto(vonMonat: string, bisMonat: string): string | null {
  const basen = Object.keys(LIK_REIHEN).sort().reverse(); // jüngste zuerst
  for (const b of basen) {
    const r = LIK_REIHEN[b];
    if (r[vonMonat] !== undefined && r[bisMonat] !== undefined) return b;
  }
  return null;
}

export function indexWert(basis: string, monat: string): number | undefined {
  return LIK_REIHEN[basis]?.[monat];
}

/**
 * Neuer Betrag, gerechnet in Rappen und Zehntel-Indexpunkten (ganze Zahlen), damit
 * aufgehende Beträge und halbe Schritte nicht an der Gleitkomma-Darstellung scheitern.
 * Generisch/Unterhalt: kaufmännisch auf den Rundungsschritt.
 * Indexmiete: ABgerundet. Die Erhöhung darf die Zunahme des LIK nicht übersteigen
 * (Art. 17 Abs. 1 VMWG, nach dem Wortlaut nur Wohnungen); eine Senkung (Abs. 2) soll
 * ganz weitergegeben werden. Steigt der Index nicht oder ist die Erhöhung in Franken
 * kleiner als ein Rundungsschritt, bleibt der bisherige Mietzins stehen (`unveraendert`).
 */
function neuerBetrag(betrag: number, indexAlt: number, indexNeu: number, rundung: TeuerungRundung, miete: boolean) {
  const altRp = Math.round(betrag * 100);
  const schrittRp = Math.round(Number(rundung) * 100);
  const zaehler = altRp * Math.round(indexNeu * 10);
  const nenner = Math.round(indexAlt * 10) * schrittRp;
  const rest = zaehler % nenner;
  const ab = ((zaehler - rest) / nenner) * schrittRp;
  if (!miete) return { betragNeu: (2 * rest >= nenner ? ab + schrittRp : ab) / 100, gerundet: rest > 0, unveraendert: false };
  if (indexNeu >= indexAlt && ab <= altRp) return { betragNeu: altRp / 100, gerundet: false, unveraendert: true };
  return { betragNeu: ab / 100, gerundet: rest > 0, unveraendert: false };
}

const RUNDUNG_LABEL: Record<TeuerungRundung, string> = {
  '0.01': 'auf den Rappen', '0.05': 'auf 5 Rappen', '1': 'auf ganze Franken',
};

/** Begründung des neuen Mietzinses, getrennt nach Erhöhung, Senkung und unverändertem Zins. */
function mietAnnahmen(indexAlt: number, indexNeu: number, gerundet: boolean, unveraendert: boolean): string[] {
  if (indexNeu === indexAlt) return ['Der Landesindex steht in beiden Monaten gleich; der Mietzins bleibt unverändert.'];
  if (indexNeu < indexAlt) {
    return [
      'Der Landesindex ist gesunken; der Mietzins ist entsprechend anzupassen (Art. 17 Abs. 2 VMWG).'
      + (gerundet ? ' Der Rechner rundet ab, damit die Senkung ganz weitergegeben wird; eine Rundungsregel enthält die Verordnung nicht.' : ''),
    ];
  }
  return [
    ...(unveraendert ? ['Der Landesindex ist gestiegen, die Erhöhung in Franken ist aber kleiner als ein Rundungsschritt; der bisherige Mietzins bleibt stehen.']
      : gerundet ? ['Der neue Mietzins ist abgerundet, damit die Erhöhung die Zunahme des Landesindexes nicht übersteigt.'] : []),
    'Die Grenze «höchstens die Zunahme des Landesindexes» gilt nach dem Wortlaut für Wohnungen (Art. 17 Abs. 1 VMWG). Für Geschäftsräume nennt die Verordnung sie nicht; dort sind die Indexklausel des Vertrags und Art. 269b OR massgebend. Der Rechner fragt nicht nach der Art der Räume und rechnet beide gleich.',
  ];
}

export function berechneTeuerung(input: TeuerungInput): TeuerungErgebnis {
  if (!(input.betrag > 0)) throw new Error('Betrag muss grösser als 0 sein.');
  if (!MONAT_RE.test(input.vonMonat) || !MONAT_RE.test(input.bisMonat)) {
    throw new Error('Monate im Format JJJJ-MM angeben.');
  }
  if (input.vonMonat >= input.bisMonat) {
    throw new Error('Der Ausgangsmonat muss vor dem Zielmonat liegen.');
  }
  if (input.bisMonat > LIK_LETZTER_MONAT) {
    throw new Error(`Der Indexstand ${monatLabel(input.bisMonat)} ist hier noch nicht hinterlegt – letzter hinterlegter Monat: ${monatLabel(LIK_LETZTER_MONAT)}.`);
  }
  if (input.vonMonat < TEUERUNG_ERSTER_MONAT) {
    throw new Error(`Hinterlegt sind Indexstände ab ${monatLabel(TEUERUNG_ERSTER_MONAT)}.`);
  }

  const basis = basisAuto(input.vonMonat, input.bisMonat);
  if (!basis) throw new Error('Für diese Monate ist keine gemeinsame Indexbasis hinterlegt.');
  const indexAlt = indexWert(basis, input.vonMonat)!;
  const indexNeu = indexWert(basis, input.bisMonat)!;

  // Aus den publizierten, GERUNDETEN Indexständen — wie der Betrag. Die vom BFS
  // veröffentlichte Teuerungsrate kann abweichen (AV-03, offengelegt); ungerundete Stände
  // enthält die amtliche Tabelle nicht.
  const alt10 = Math.round(indexAlt * 10);
  const diff10 = Math.round(indexNeu * 10) - alt10;
  const prozent = (Math.sign(diff10) * Math.round((Math.abs(diff10) * 1000) / alt10)) / 10 + 0;
  const rundung = input.rundung ?? (input.modus === 'generisch' ? '0.01' : '0.05');
  const miete = input.modus === 'indexmiete';
  const { betragNeu, gerundet, unveraendert } = neuerBetrag(input.betrag, indexAlt, indexNeu, rundung, miete);
  const rundungsText = unveraendert ? 'bisheriger Mietzins bleibt'
    : miete && !gerundet ? 'geht ohne Rundung auf'
    : `${miete ? 'abgerundet' : 'gerundet'} ${RUNDUNG_LABEL[rundung]}`;

  const N_269B: Normverweis = { artikel: 'Art. 269b OR', bemerkung: 'Indexmiete: nur LIK, Vertrag ≥ 5 Jahre' };
  const N_17: Normverweis = { artikel: 'Art. 17 VMWG', bemerkung: 'Wohnungen: Erhöhung max. im Umfang der LIK-Zunahme; Senkungspflicht (Abs. 2)' };
  const N_286: Normverweis = { artikel: 'Art. 286 ZGB', bemerkung: 'Indexierung des Kindesunterhalts' };
  const N_128: Normverweis = { artikel: 'Art. 128 ZGB', bemerkung: 'Indexierung des nachehelichen Unterhalts (fakultativ)' };

  const normverweise: Normverweis[] =
    input.modus === 'indexmiete' ? [N_269B, N_17]
    : input.modus === 'unterhalt' ? [N_286, N_128]
    : [];

  const rechenweg: Rechenschritt[] = [
    {
      beschreibung: `Indexstand alt – ${monatLabel(input.vonMonat)} (Basis ${monatLabel(basis)} = 100)`,
      zwischenergebnis: `${indexAlt.toFixed(1)} Punkte`,
      normen: [],
    },
    {
      beschreibung: `Indexstand neu – ${monatLabel(input.bisMonat)} (gleiche Basis)`,
      zwischenergebnis: `${indexNeu.toFixed(1)} Punkte`,
      normen: [],
    },
    {
      beschreibung: `Veränderung: (${indexNeu.toFixed(1)} ÷ ${indexAlt.toFixed(1)} − 1) × 100`,
      zwischenergebnis: `${prozent > 0 ? '+' : ''}${prozent.toFixed(1)} %`,
      normen: input.modus === 'indexmiete' ? [N_17] : [],
    },
    {
      beschreibung: `Betrag neu: CHF ${fmtCHF(input.betrag)} × ${indexNeu.toFixed(1)} ÷ ${indexAlt.toFixed(1)}, ${rundungsText}`,
      zwischenergebnis: `CHF ${fmtCHF(betragNeu)}`,
      normen: input.modus === 'unterhalt' ? [N_286] : input.modus === 'indexmiete' ? [N_269B, N_17] : [],
    },
  ];

  const annahmen = [
    `Gerechnet mit den publizierten, GERUNDETEN BFS-Indexreihen auf der Originalbasis ${monatLabel(basis)} = 100 (BFS-«AUTO»-Wahl: jüngste Basis, die beide Monate abdeckt). Auf einer anderen Basis kann ein leicht abweichender Betrag herauskommen, weil das BFS jede Reihe einzeln auf eine Dezimalstelle rundet.`,
    'Die Veränderung in Prozent ist aus denselben gerundeten Indexständen gerechnet; die vom BFS veröffentlichte Teuerungsrate kann davon abweichen. Der neue Betrag wird direkt aus den Indexständen gerechnet, nicht aus der Prozentzahl.',
    ...(miete ? mietAnnahmen(indexAlt, indexNeu, gerundet, unveraendert) : []),
    `${LIK_QUELLE} – ${LIK_STAND}. Freie Nutzung, Quellenangabe Pflicht (OPEN-BY).`,
  ];

  const warnungen: string[] = [];
  if (input.modus === 'indexmiete') {
    warnungen.push('Indexmiete: Die Anpassung bezieht sich auf den NETTOmietzins. Voraussetzungen: Vertrag für mindestens fünf Jahre, Bindung ausschliesslich an den LIK (Art. 269b OR). Die Erhöhung ist mit dem kantonal genehmigten amtlichen Formular und einer Frist von 30 Tagen auf ein Monatsende anzukündigen (Art. 17 Abs. 3, Art. 19 VMWG); der neue Indexstand muss publiziert sein (keine Vorwegnahme, Art. 19 Abs. 2 VMWG). Einziger Anfechtungsgrund ist die falsche Berechnung (Art. 270c OR).');
    warnungen.push('Wird ein indexierter Vertrag stillschweigend unbefristet fortgesetzt, kann sich der Vermieter nicht mehr auf die Indexklausel berufen (BGer 4A_252/2023 – zu verifizieren).');
  }
  if (input.modus === 'unterhalt') {
    warnungen.push('Unterhalts-Praxis: Index alt = Stand bei Urteil/Vereinbarung (bleibt konstant); Index neu = üblicherweise NOVEMBER des Vorjahres, Anpassung per 1. Januar. Massgeblich ist die Indexklausel im Urteil – häufige Vorbehalte: Anpassung nur bei teuerungsangepasstem Einkommen der pflichtigen Person (Beweislast bei ihr) oder erst je 10 Punkte Indexveränderung. Vergessene Anpassungen sind höchstens 5 Jahre rückwirkend nachforderbar.');
    warnungen.push('Ohne Indexklausel im Urteil besteht beim nachehelichen Unterhalt grundsätzlich kein Anpassungsanspruch (Art. 128 ZGB fakultativ; BGE 100 II 245 – zu verifizieren); die Indexierung wirkt dann auch bei sinkendem Index nach unten.');
  }
  if (indexNeu < indexAlt && miete) {
    warnungen.push('Der Index ist GESUNKEN: Bei Indexmiete besteht eine Senkungspflicht (Art. 17 Abs. 2 VMWG) – der Mieter kann die Herabsetzung verlangen.');
  }

  return {
    ergebnis: `CHF ${fmtCHF(betragNeu)} (${prozent > 0 ? '+' : ''}${prozent.toFixed(1)} %)`,
    status: 'ok',
    rechenweg,
    annahmen,
    warnungen,
    normverweise,
    indexAlt, indexNeu, basis, prozent, betragNeu,
  };
}
