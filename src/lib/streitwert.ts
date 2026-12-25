// Dossier: bibliothek/recherche/zpo-kosten-streitwert.md
import type { Berechnungsergebnis, Normverweis, Rechenschritt } from '../types/legal';
import { chfPraefix } from './format';

// ─── Streitwert-Engine (Art. 91–94a ZPO, Konsolidierung 1.1.2025) ───────────
//
// Grundlage: Recherche-Dossier bibliothek/recherche/zpo-kosten-streitwert.md
// (Rechner 1; Wortlaute am Fedlex-Cache /tmp/zpo.html verifiziert, inkl.
// Rev. 2025: Art. 94 Abs. 3 Teilklage, Art. 94a Verbandsklage).
//
// §2-Schnitt (Dossier §4): Hart regelbasiert sind ×20-Kapitalisierung,
// Zusammenrechnung, Widerklage-Maximum und die Teilklage-Sonderregel.
// ERMESSEN (nicht beziffert, Leibrenten-Barwert ohne Eingabe, Verbandsklage)
// wird NIE geschätzt — die Engine gibt dann KEINEN Wert aus, sondern die
// Weiche «das Gericht setzt den Streitwert fest» (Art. 91 Abs. 2 / 94a).
//
// Zwei getrennte Ausgaben (Art. 94 Abs. 1 vs. Abs. 2/3): «Streitwert für
// Verfahren/Rechtsmittel» und «Kosten-Bemessungsgrundlage».

export type BegehrenTyp = 'einmalig' | 'wiederkehrend' | 'unbeziffert';
export type WiederkehrDauer = 'unbestimmt' | 'bestimmt' | 'leibrente';

export type Begehren = {
  typ: BegehrenTyp;
  /** einmalig bezifferte Forderung (CHF, ohne Zinsen/Kosten — Art. 91 Abs. 1). */
  betragCHF?: number;
  /** wiederkehrend: Jahresbetrag der Nutzung/Leistung (Art. 92 Abs. 1). */
  jahresbetragCHF?: number;
  dauer?: WiederkehrDauer;
  /** bestimmte Dauer in Jahren (Art. 92 Abs. 1 Kapitalwert). */
  jahre?: number;
  /** Leibrente: BARWERT als Eingabe (Art. 92 Abs. 2 — nicht berechenbar). */
  barwertCHF?: number;
};

export type StreitwertInput = {
  begehren: Begehren[];
  /** Die Begehren schliessen sich gegenseitig aus (Art. 93 Abs. 1 Halbs. 2). */
  begehrenSchliessenSichAus?: boolean;
  widerklage?: {
    betragCHF: number;
    /** Klage und Widerklage schliessen sich gegenseitig aus (Art. 94 Abs. 2). */
    schliesstAus?: boolean;
  };
  /** Hauptklage ist eine Teilklage (Art. 94 Abs. 3, Rev. 2025). */
  hauptklageIstTeilklage?: boolean;
};

export type StreitwertErgebnis = Berechnungsergebnis & {
  /** Massgeblicher Streitwert für Verfahrensart/Rechtsmittel — null = Ermessen. */
  streitwertVerfahrenCHF: number | null;
  /** Wert der Hauptklage allein (ohne Widerklage) — null = Ermessen. */
  hauptklageCHF: number | null;
  /** Bemessungsgrundlage der Prozesskosten (Art. 94 Abs. 2/3) — null = Ermessen. */
  kostenBasisCHF: number | null;
};

const N = (artikel: string, bemerkung?: string): Normverweis => ({ artikel, bemerkung });
const N91 = N('Art. 91 ZPO', 'Grundsatz: Rechtsbegehren; ohne Zinsen und Kosten');
const N92 = N('Art. 92 ZPO', 'Wiederkehrende Nutzungen/Leistungen: Kapitalwert');
const N93 = N('Art. 93 ZPO', 'Klagenhäufung/Streitgenossenschaft: Zusammenrechnung');
const N94 = N('Art. 94 ZPO', 'Widerklage');

/** Eingegebene, aber unmögliche Zahl ⇒ Eingabefehler, nicht «das Gericht setzt fest» (Art. 91 Abs. 2 ZPO). */
const pruefeEingabe = (n: number | undefined, was: string): void => {
  if (n !== undefined && !gueltigerBetrag(n)) throw new Error(`${was}: Zahl ≥ 0 erforderlich.`);
};
const gueltigerBetrag = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;

/** Wert eines einzelnen Begehrens — null = Ermessens-Weiche (kein Schätzen, §2). */
function begehrenWert(b: Begehren): { wert: number | null; text: string; normen: Normverweis[]; warnung?: string } {
  if (b.typ === 'unbeziffert') {
    return {
      wert: null,
      text: 'Nicht beziffertes Begehren (Forderung unbestimmter Höhe, Gestaltungs-/Naturalleistung oder Verbandsklage): Das GERICHT setzt den Streitwert fest (Art. 91 Abs. 2 bzw. Art. 94a ZPO) — keine Berechnung.',
      normen: [N91, N('Art. 94a ZPO', 'Verbandsklage: Ermessen')],
    };
  }
  if (b.typ === 'einmalig') {
    pruefeEingabe(b.betragCHF, 'Betrag des Begehrens');
    if (!gueltigerBetrag(b.betragCHF)) return { wert: null, text: 'Einmaliges Begehren ohne gültigen Betrag.', normen: [N91] };
    return { wert: b.betragCHF, text: `Einmalig beziffertes Begehren: ${chfPraefix(b.betragCHF)} (Art. 91 Abs. 1 ZPO; Zinsen und Kosten werden nicht hinzugerechnet).`, normen: [N91] };
  }
  // wiederkehrend
  if (b.dauer === 'leibrente') {
    pruefeEingabe(b.barwertCHF, 'Barwert der Leibrente');
    if (!gueltigerBetrag(b.barwertCHF)) {
      return {
        wert: null,
        text: 'Leibrente: Massgeblich ist der BARWERT (Art. 92 Abs. 2 ZPO) — er hängt von Alter/Sterbetafeln ab und wird hier nicht geschätzt; Barwert beziffern oder gerichtliche Festsetzung.',
        normen: [N92],
      };
    }
    return { wert: b.barwertCHF, text: `Leibrente: eingegebener Barwert ${chfPraefix(b.barwertCHF)} (Art. 92 Abs. 2 ZPO).`, normen: [N92] };
  }
  pruefeEingabe(b.jahresbetragCHF, 'Jahresbetrag');
  if (!gueltigerBetrag(b.jahresbetragCHF)) return { wert: null, text: 'Wiederkehrende Leistung ohne gültigen Jahresbetrag.', normen: [N92] };
  if (b.dauer === 'bestimmt') {
    if (b.jahre !== undefined && (!gueltigerBetrag(b.jahre) || b.jahre === 0)) throw new Error('Dauer in Jahren: Zahl > 0 erforderlich.');
    if (!gueltigerBetrag(b.jahre) || b.jahre! <= 0) return { wert: null, text: 'Bestimmte Dauer ohne gültige Jahresangabe.', normen: [N92] };
    const wert = b.jahresbetragCHF * b.jahre!;
    return {
      wert,
      text: `Wiederkehrende Leistung, bestimmte Dauer: Kapitalwert ${chfPraefix(b.jahresbetragCHF)} × ${b.jahre} Jahre = ${chfPraefix(wert)} (Art. 92 Abs. 1 ZPO).`,
      normen: [N92],
      warnung: 'Kapitalwert bei BESTIMMTER Dauer als ungeschmälerte Summe gerechnet (ohne Abdiskontierung) — ob ein Barwert-Abzug zulässig/geboten ist, ist zu verifizieren (Dossier-Vorbehalt).',
    };
  }
  // ungewisse/unbeschränkte Dauer → ×20
  const wert = b.jahresbetragCHF * 20;
  return {
    wert,
    text: `Wiederkehrende Leistung, ungewisse/unbeschränkte Dauer: ${chfPraefix(b.jahresbetragCHF)} × 20 = ${chfPraefix(wert)} (Art. 92 Abs. 2 ZPO).`,
    normen: [N92],
  };
}

export function berechneStreitwert(input: StreitwertInput): StreitwertErgebnis {
  if (!input.begehren.length) throw new Error('Mindestens ein Rechtsbegehren erfassen.');
  if (input.widerklage && !gueltigerBetrag(input.widerklage.betragCHF)) {
    throw new Error('Widerklage: gültigen Streitwert (CHF ≥ 0) angeben.');
  }

  const rechenweg: Rechenschritt[] = [];
  const warnungen: string[] = [];
  const annahmen: string[] = [
    'Massgeblich ist das Rechtsbegehren; Zinsen, laufende Verfahrens- und Publikationskosten sowie EVENTUALBEGEHREN werden NICHT hinzugerechnet (Art. 91 Abs. 1 ZPO).',
    'Massgeblicher Zeitpunkt im Rechtsmittel: die zuletzt aufrechterhaltenen Rechtsbegehren (Art. 308 Abs. 2 ZPO); vor Bundesgericht gilt die EIGENE Streitwertordnung der Art. 51–53 BGG.',
  ];

  // ── Schritt 1: Wert je Begehren ──
  const werte = input.begehren.map((b, i) => {
    const w = begehrenWert(b);
    rechenweg.push({
      beschreibung: `Begehren ${i + 1}`,
      zwischenergebnis: w.text,
      normen: w.normen,
    });
    if (w.warnung) warnungen.push(w.warnung);
    return w.wert;
  });
  const ermessen = werte.some((w) => w === null);

  // ── Schritt 2: Häufung (Art. 93) ──
  let haupt: number | null = null;
  if (ermessen) {
    warnungen.push('Mindestens ein Begehren ist nicht berechenbar (Ermessen) — der Gesamtstreitwert wird vom GERICHT festgesetzt (Art. 91 Abs. 2 ZPO); die berechneten Teilwerte dienen nur der Orientierung.');
  } else if (werte.length === 1) {
    haupt = werte[0]!;
  } else if (input.begehrenSchliessenSichAus) {
    haupt = Math.max(...(werte as number[]));
    rechenweg.push({
      beschreibung: 'Klagenhäufung — sich ausschliessende Begehren',
      zwischenergebnis: `Die Begehren schliessen sich gegenseitig aus → KEINE Zusammenrechnung; massgeblich ist der höchste Einzelwert: ${chfPraefix(haupt)} (Art. 93 Abs. 1 ZPO e contrario).`,
      normen: [N93],
    });
  } else {
    haupt = (werte as number[]).reduce((a, b) => a + b, 0);
    rechenweg.push({
      beschreibung: 'Klagenhäufung/Streitgenossenschaft — Zusammenrechnung',
      zwischenergebnis: `Die geltend gemachten Ansprüche werden zusammengerechnet: ${chfPraefix(haupt)} (Art. 93 Abs. 1 ZPO). Bei einfacher Streitgenossenschaft bleibt die Verfahrensart trotz Zusammenrechnung erhalten (Abs. 2).`,
      normen: [N93],
    });
  }

  // ── Schritt 3: Widerklage (Art. 94) — zwei getrennte Grössen ──
  let verfahren: number | null = haupt;
  let kosten: number | null = haupt;
  if (input.widerklage && haupt !== null) {
    const wk = input.widerklage.betragCHF;
    verfahren = Math.max(haupt, wk);
    rechenweg.push({
      beschreibung: 'Widerklage — Streitwert für Verfahren/Rechtsmittel',
      zwischenergebnis: `Massgeblich ist das HÖHERE Rechtsbegehren: max(${chfPraefix(haupt)}, ${chfPraefix(wk)}) = ${chfPraefix(verfahren)} (Art. 94 Abs. 1 ZPO).`,
      normen: [N94],
    });
    if (input.hauptklageIstTeilklage) {
      kosten = haupt;
      rechenweg.push({
        beschreibung: 'Prozesskosten bei Teilklage (Rev. 2025)',
        zwischenergebnis: `Die Hauptklage ist eine TEILKLAGE: Die Prozesskosten werden ausschliesslich auf der Grundlage des Streitwerts der Hauptklage berechnet: ${chfPraefix(haupt)} (Art. 94 Abs. 3 ZPO, in Kraft seit 1.1.2025).`,
        normen: [N('Art. 94 Abs. 3 ZPO', 'Teilklage: Kosten nur nach Hauptklage')],
      });
    } else if (input.widerklage.schliesstAus) {
      kosten = Math.max(haupt, wk);
      rechenweg.push({
        beschreibung: 'Prozesskosten — sich ausschliessende Klagen',
        zwischenergebnis: `Klage und Widerklage schliessen sich gegenseitig aus → die Streitwerte werden NICHT zusammengerechnet (Art. 94 Abs. 2 ZPO); als Bemessungsgrundlage gilt der höhere Wert: ${chfPraefix(kosten)}.`,
        normen: [N94],
      });
      warnungen.push('Kosten-Bemessung bei sich ausschliessenden Klagen: Art. 94 Abs. 2 ZPO schliesst nur die Zusammenrechnung aus; dass der HÖHERE Wert massgeblich ist, entspricht der herrschenden Lesart — zu verifizieren.');
    } else {
      kosten = haupt + wk;
      rechenweg.push({
        beschreibung: 'Prozesskosten — Zusammenrechnung',
        zwischenergebnis: `Für die Prozesskosten werden die Streitwerte zusammengerechnet: ${chfPraefix(haupt)} + ${chfPraefix(wk)} = ${chfPraefix(kosten)} (Art. 94 Abs. 2 ZPO).`,
        normen: [N94],
      });
    }
  } else if (input.widerklage && haupt === null) {
    verfahren = null;
    kosten = null;
  }

  const ergebnis = verfahren !== null
    ? `Massgeblicher Streitwert (Verfahren/Rechtsmittel): ${chfPraefix(verfahren)}.` +
      (kosten !== null && kosten !== verfahren ? ` Kosten-Bemessungsgrundlage: ${chfPraefix(kosten)} (Art. 94 ZPO).` : '')
    : 'Der Streitwert ist nicht berechenbar — das Gericht setzt ihn fest (Art. 91 Abs. 2 ZPO); siehe Rechenweg.';

  return {
    ergebnis,
    status: 'ok',
    rechenweg,
    annahmen,
    warnungen,
    normverweise: [N91, N92, N93, N94],
    streitwertVerfahrenCHF: verfahren,
    hauptklageCHF: haupt,
    kostenBasisCHF: kosten,
  };
}

// ─── Grenzwert-Abgleich (ROADMAP Schritt 3 #2) ──────────────────────────────
//
// Ordnet den massgeblichen VERFAHRENS-Streitwert den DREI streng getrennten
// Regimes zu (Funktions-Katalog-Auflage «ZPO-Streitwert ≠ BGG-Schwelle»):
//   • ZPO-Verfahrensart — Art. 243 Abs. 1 ZPO: vereinfacht bis CHF 30 000.
//   • ZPO-Berufung — Art. 308 Abs. 2 ZPO: ab CHF 10 000, zuletzt aufrechterhaltene
//     Rechtsbegehren; darunter Beschwerde (Art. 319 lit. a ZPO).
//   • BGG-Beschwerde in Zivilsachen — Art. 74 Abs. 1 BGG: CHF 15 000
//     (arbeits-/mietrechtlich, lit. a) bzw. CHF 30 000 (übrige, lit. b).
// Schwellen an Fedlex verifiziert (ZPO 1.7.2026, BGG 1.4.2026; 25.12.2026). Rein
// deterministisch; nicht-rechenbare Tore (Art. 243 II, Art. 74 II, kantonale
// sachliche Zuständigkeit, BGG-Streitwert nach Art. 51–53) als «selbst prüfen»
// geflaggt (§8). Schwellen sind datierte Parameter → Verfallsregister-Kandidat.

const ZPO_VEREINFACHT_GRENZE_CHF = 30_000; // Art. 243 Abs. 1 ZPO
const ZPO_BERUFUNG_GRENZE_CHF = 10_000; // Art. 308 Abs. 2 ZPO
const BGG_STREITWERT_UEBRIGE_CHF = 30_000; // Art. 74 Abs. 1 lit. b BGG
const BGG_STREITWERT_MIETE_ARBEIT_CHF = 15_000; // Art. 74 Abs. 1 lit. a BGG

/** Für die BGG-Schwelle relevante Gebiets-Gabelung (Art. 74 Abs. 1 lit. a/b). */
export type StreitwertGebiet = 'miete_arbeit' | 'uebrige';

export type Grenzwert = {
  regime: 'zpo-verfahrensart' | 'zpo-berufung' | 'bgg-beschwerde-zivil';
  titel: string;
  schwelleCHF: number;
  /** true = Schwelle im günstigen Sinn erreicht; null = nicht bezifferbar (Ermessen)
   *  oder von einer Bedingung abhängig (Art. 53 Abs. 2 BGG). */
  erfuellt: boolean | null;
  aussage: string;
  norm: Normverweis;
  /** Nicht-rechenbare Tore — ehrlich als selbst zu prüfen ausgewiesen (§8). */
  selbstPruefen: string[];
};

/**
 * Grenzwert-Abgleich für den Verfahrens-Streitwert. `gebiet` betrifft NUR die
 * BGG-Schwelle (Art. 74 I lit. a/b); die ZPO-Verfahrensgrenze (Art. 243 I) ist
 * gebietsunabhängig 30 000. `null` (Ermessen) ⇒ keine Schwellen-Aussage.
 *
 * `klagen` (nur bei Widerklage): Vor Bundesgericht wird die Widerklage NICHT mit
 * der Hauptklage zusammengerechnet (Art. 53 Abs. 1 BGG) und es gilt auch nicht das
 * höhere der beiden Begehren (so Art. 94 Abs. 1 ZPO): die Schwelle ist je Klage zu
 * prüfen; schliessen sich die Ansprüche aus, gilt sie auch für die kleinere Klage
 * als erreicht, wenn sich die Beschwerde auf beide bezieht (Abs. 2).
 */
export function streitwertGrenzwerte(
  streitwertVerfahrenCHF: number | null,
  gebiet: StreitwertGebiet,
  klagen?: { hauptklageCHF: number | null; widerklageCHF: number; schliesstAus: boolean },
): Grenzwert[] {
  const ermessen = streitwertVerfahrenCHF === null;
  const sw = streitwertVerfahrenCHF;

  const zpoErfuellt = ermessen ? null : sw! <= ZPO_VEREINFACHT_GRENZE_CHF;
  const zpo: Grenzwert = {
    regime: 'zpo-verfahrensart',
    titel: 'Verfahrensart (ZPO)',
    schwelleCHF: ZPO_VEREINFACHT_GRENZE_CHF,
    erfuellt: zpoErfuellt,
    aussage: ermessen
      ? 'Streitwert nicht bezifferbar – das Gericht setzt ihn fest (Art. 91 Abs. 2 ZPO); danach steht die Verfahrensart fest.'
      : zpoErfuellt
        ? `Streitwert bis ${chfPraefix(ZPO_VEREINFACHT_GRENZE_CHF)} → vereinfachtes Verfahren (Art. 243 Abs. 1 ZPO).`
        : `Streitwert über ${chfPraefix(ZPO_VEREINFACHT_GRENZE_CHF)} → ordentliches Verfahren.`,
    norm: N('Art. 243 ZPO', 'Vereinfachtes Verfahren bis CHF 30 000'),
    selbstPruefen: [
      'Art. 243 Abs. 2 ZPO: bestimmte Streitigkeiten (Gleichstellung, Gewaltschutz Art. 28b ZGB, mietrechtlicher Kündigungs-/Missbrauchsschutz u. a.) gelten OHNE Rücksicht auf den Streitwert als vereinfacht.',
      'Art. 243 Abs. 3 ZPO: vor der einzigen kantonalen Instanz (Art. 5 und 8 ZPO) und vor dem Handelsgericht (Art. 6 ZPO) gilt das vereinfachte Verfahren nicht.',
      'Die sachliche Zuständigkeit (Einzelgericht/Kollegium, Handelsgericht) richtet sich nach kantonalem Recht – nicht bundesrechtlich vorgegeben.',
    ],
  };

  const bggSchwelle = gebiet === 'miete_arbeit' ? BGG_STREITWERT_MIETE_ARBEIT_CHF : BGG_STREITWERT_UEBRIGE_CHF;
  const bggLit = gebiet === 'miete_arbeit' ? 'lit. a' : 'lit. b';
  /** Eine BGG-Prüfung je Klage; `andere` = Wert der Gegenklage, wenn sich die
   *  Ansprüche ausschliessen (null = nicht bezifferbar), sonst undefined. */
  const bggFuer = (titel: string, wert: number | null, andere: number | null | undefined): Grenzwert => {
    const allein = wert === null ? null : wert >= bggSchwelle;
    const ueberGegenklage = allein === false && andere != null && andere >= bggSchwelle;
    const gegenklageOffen = allein === false && andere === null;
    const bggErfuellt = ueberGegenklage || gegenklageOffen ? null : allein;
    return {
      regime: 'bgg-beschwerde-zivil',
      titel,
      schwelleCHF: bggSchwelle,
      erfuellt: bggErfuellt,
      aussage: wert === null
        ? 'Streitwert nicht bezifferbar – die Streitwertgrenze fürs Bundesgericht im Einzelfall bestimmen.'
        : allein
          ? `Streitwert ${chfPraefix(wert)} ≥ ${chfPraefix(bggSchwelle)} → Streitwertgrenze erreicht (Art. 74 Abs. 1 ${bggLit} BGG).`
          : ueberGegenklage
            ? `Streitwert ${chfPraefix(wert)} unter ${chfPraefix(bggSchwelle)} (Art. 74 Abs. 1 ${bggLit} BGG). Weil sich die Ansprüche ausschliessen und die andere Klage die Grenze erreicht, gilt sie auch hier als erreicht, WENN sich die Beschwerde auf beide Klagen bezieht (Art. 53 Abs. 2 BGG).`
            : gegenklageOffen
            ? `Streitwert ${chfPraefix(wert)} unter ${chfPraefix(bggSchwelle)} (Art. 74 Abs. 1 ${bggLit} BGG). Die Ansprüche schliessen sich aus und die andere Klage ist nicht beziffert: Erreicht sie die Grenze und bezieht sich die Beschwerde auf beide Klagen, gilt die Grenze auch hier als erreicht (Art. 53 Abs. 2 BGG) – offen.`
          : `Streitwert ${chfPraefix(wert)} unter ${chfPraefix(bggSchwelle)} → Streitwertgrenze NICHT erreicht (Art. 74 Abs. 1 ${bggLit} BGG).`,
      norm: N('Art. 74 BGG', 'Streitwertgrenze Beschwerde in Zivilsachen'),
      selbstPruefen: [
        'Der fürs Bundesgericht massgebliche Streitwert bestimmt sich EIGENSTÄNDIG nach Art. 51–53 BGG und kann vom ZPO-Streitwert abweichen.',
        ...(klagen ? ['Hauptklage und Widerklage werden vor Bundesgericht nicht zusammengerechnet (Art. 53 Abs. 1 BGG); die Grenze ist je Klage geprüft.'] : []),
        ...(bggErfuellt === false
          ? ['Trotz Unterschreitens ist die Beschwerde zulässig bei einer Rechtsfrage von grundsätzlicher Bedeutung (Art. 74 Abs. 2 lit. a BGG) u. a.; sonst bleibt die subsidiäre Verfassungsbeschwerde (Art. 113 ff. BGG).']
          : []),
      ],
    };
  };
  const bgg: Grenzwert[] = klagen
    ? [
        bggFuer('Beschwerde in Zivilsachen (BGG) – Hauptklage', klagen.hauptklageCHF, klagen.schliesstAus ? klagen.widerklageCHF : undefined),
        bggFuer('Beschwerde in Zivilsachen (BGG) – Widerklage', klagen.widerklageCHF, klagen.schliesstAus ? klagen.hauptklageCHF : undefined),
      ]
    : [bggFuer('Beschwerde in Zivilsachen (BGG)', sw, undefined)];

  const berufungErfuellt = ermessen ? null : sw! >= ZPO_BERUFUNG_GRENZE_CHF;
  const berufung: Grenzwert = {
    regime: 'zpo-berufung',
    titel: 'Berufung (ZPO)',
    schwelleCHF: ZPO_BERUFUNG_GRENZE_CHF,
    erfuellt: berufungErfuellt,
    aussage: ermessen
      ? 'Streitwert nicht bezifferbar – die Streitwertgrenze der Berufung im Einzelfall bestimmen.'
      : berufungErfuellt
        ? `Streitwert ${chfPraefix(sw!)} ≥ ${chfPraefix(ZPO_BERUFUNG_GRENZE_CHF)} → Streitwertgrenze der Berufung erreicht (Art. 308 Abs. 2 ZPO).`
        : `Streitwert ${chfPraefix(sw!)} unter ${chfPraefix(ZPO_BERUFUNG_GRENZE_CHF)} → keine Berufung, nur Beschwerde (Art. 308 Abs. 2, Art. 319 lit. a ZPO).`,
    norm: N('Art. 308 ZPO', 'Berufung ab CHF 10 000'),
    selbstPruefen: [
      'Massgeblich sind die zuletzt aufrechterhaltenen Rechtsbegehren (Art. 308 Abs. 2 ZPO), nicht der Streitwert bei Klageeinreichung.',
      'Unabhängig vom Streitwert unzulässig ist die Berufung u. a. gegen Entscheide des Vollstreckungsgerichts und in bestimmten SchKG-Sachen wie Rechtsöffnung und Arrest (Art. 309 ZPO).',
    ],
  };

  return [zpo, ...bgg, berufung];
}
