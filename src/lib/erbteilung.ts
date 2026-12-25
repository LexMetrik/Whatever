// Dossier: bibliothek/normen/erbrecht-regelwerk.md
import type { Normverweis, Rechenschritt } from '../types/legal';
import type {
  Elternpaar, Elternteil, ErbeAnteil, ErbeGruppe, ErbteilungErgebnis, ErbteilungInput, Stamm,
} from '../types/erbrecht';
import { br, addB, subB, mulB, divB, fmtB, istNull, EINS, NULL_BRUCH, type Bruch } from './bruch';
import { chf as fmtCHF } from './vorlagen/datum';
import { istGueltigesISO } from './datumsUtils';

// ─── Erbteilung & Pflichtteil (Art. 457 ff., 462, 470 ff. ZGB) ────────────
//
// Zweistufige Berechnung (Konzept §1): (1) güterrechtliche Auseinandersetzung
// bestimmt den Nachlass, (2) erbrechtliche Teilung verteilt Quoten und
// Pflichtteile. Alle Quoten als exakte Brüche.
//
// Wortlaut gelesen am 25.12.2026 (RV-08, RV-29, RV-38): Fedlex SR 210, Fassung
// 1.7.2026, Art. 457–474, 560, 566–597, 603; Art. 457–473, 566, 567, 572 und 580
// wortgleich in den Fassungen 1.1.2023 und 1.1.2027. Revision der Pflichtteile:
// BG vom 18.12.2020 (AS 2021 312), in Kraft seit 1.1.2023.

// ─── Feste Normverweise ───────────────────────────────────────────────────

const N_457: Normverweis = { artikel: 'Art. 457 ZGB', bemerkung: 'Nachkommen erben zu gleichen Teilen; Eintritt nach Stämmen' };
const N_458: Normverweis = { artikel: 'Art. 458 ZGB', bemerkung: 'Elterlicher Stamm; Hälften, Eintritt, Anwachsung' };
const N_459: Normverweis = { artikel: 'Art. 459 ZGB', bemerkung: 'Stamm der Grosseltern (3. Parentel)' };
const N_460: Normverweis = { artikel: 'Art. 460 ZGB', bemerkung: 'Ende der Verwandtenerbfolge mit der 3. Parentel' };
const N_462: Normverweis = { artikel: 'Art. 462 ZGB', bemerkung: 'Ehegatte/eingetragene Partner: 1/2, 3/4 oder ganze Erbschaft' };
const N_466: Normverweis = { artikel: 'Art. 466 ZGB', bemerkung: 'Erbschaft fällt an das Gemeinwesen' };
const N_470: Normverweis = { artikel: 'Art. 470 ZGB', bemerkung: 'Kreis der Pflichtteilsberechtigten (seit 1.1.2023 ohne Eltern)' };
const N_471: Normverweis = { artikel: 'Art. 471 ZGB', bemerkung: 'Pflichtteil = Hälfte des gesetzlichen Erbanspruchs (Fassung ab 1.1.2023)' };
// Altrechtliche Fassungen (Tod ≤ 31.12.2022) – andere Pflichtteilsquoten und Berechtigtenkreis.
const N_470_AF: Normverweis = { artikel: 'Art. 470 ZGB', bemerkung: 'Kreis der Pflichtteilsberechtigten (Fassung bis 31.12.2022, inkl. Eltern)' };
const N_471_AF: Normverweis = { artikel: 'Art. 471 ZGB', bemerkung: 'Pflichtteile (Fassung bis 31.12.2022): Nachkommen 3/4, Eltern 1/2, überlebender Ehegatte 1/2' };
const N_472: Normverweis = { artikel: 'Art. 472 ZGB', bemerkung: 'Verlust des Pflichtteils bei hängigem Scheidungsverfahren (Fassung ab 1.1.2023)' };
const N_473: Normverweis = { artikel: 'Art. 473 ZGB', bemerkung: 'Nutzniessungslösung gegenüber gemeinsamen Nachkommen' };
const N_215: Normverweis = { artikel: 'Art. 215 ZGB', bemerkung: 'Hälftige Vorschlagsbeteiligung (Errungenschaftsbeteiligung)' };
const N_210_2: Normverweis = { artikel: 'Art. 210 Abs. 2 ZGB', bemerkung: 'Rückschlag wird nicht geteilt' };
const N_209_2: Normverweis = { artikel: 'Art. 209 Abs. 2 ZGB', bemerkung: 'Schuld belastet die zugehörige Masse, im Zweifel die Errungenschaft' };
const N_247: Normverweis = { artikel: 'Art. 247 ZGB', bemerkung: 'Gütertrennung: keine Vorschlagsteilung' };
const N_221: Normverweis = { artikel: 'Art. 221 ZGB', bemerkung: 'Gütergemeinschaft: Umfang des Gesamtguts' };
// Audit-Fix 6.6.2026: Die HÄLFTIGE Teilung des Gesamtguts trägt Art. 241 Abs. 1
// ZGB («steht jedem Ehegatten oder seinen Erben die Hälfte des Gesamtgutes zu»),
// nicht Art. 221 (definiert nur den Umfang des Güterstands).
const N_241: Normverweis = { artikel: 'Art. 241 Abs. 1 ZGB', bemerkung: 'Gütergemeinschaft: hälftige Teilung des Gesamtguts' };
const N_SCHLT: Normverweis = { artikel: 'Art. 15 SchlT ZGB', bemerkung: 'Übergangsrecht: massgebend ist das Todesdatum' };

// Überschuldeter Nachlass (RV-38).
const N_560: Normverweis = { artikel: 'Art. 560 ZGB', bemerkung: 'Schulden des Erblassers werden persönliche Schulden der Erben' };
const N_566: Normverweis = { artikel: 'Art. 566 ZGB', bemerkung: 'Ausschlagung; Vermutung bei Zahlungsunfähigkeit' };
const N_567: Normverweis = { artikel: 'Art. 567 ZGB', bemerkung: 'Frist zur Ausschlagung: drei Monate' };
const N_592: Normverweis = { artikel: 'Art. 592 ZGB', bemerkung: 'Haftung des Gemeinwesens nur mit den erworbenen Vermögenswerten' };
// Eingetragene Partnerschaft: kein gemeinsamer Güterstand von Gesetzes wegen
// (gelesen 25.12.2026, Fedlex SR 211.231, Fassung 1.1.2025).
const N_PARTG_18: Normverweis = { artikel: 'Art. 18 PartG', bemerkung: 'Jede Partnerin und jeder Partner verfügt über das eigene Vermögen' };
const N_PARTG_25: Normverweis = { artikel: 'Art. 25 PartG', bemerkung: 'Vermögensvertrag, öffentlich beurkundet; Teilung nach Art. 196–219 ZGB vereinbar' };
const N_580: Normverweis = { artikel: 'Art. 580 ZGB', bemerkung: 'Öffentliches Inventar: Begehren binnen Monatsfrist' };

const HALB = br(1, 2);
const DREIVIERTEL = br(3, 4);

// Interner Verteilungs-Eintrag: Flag für den Eltern-Pflichtteil im alten Recht
// und für Sammelpositionen (Erben nicht einzeln erfasst).
type Position = ErbeAnteil & { istLebenderElternteil?: boolean; sammel?: boolean };

const personen = (n: number): string => (n === 1 ? '1 Person' : `${n} Personen`);

// ─── Eintritt nach Stämmen (Art. 457 Abs. 3, 458 Abs. 3, 459 Abs. 3 ZGB) ──

const erbt = (s: Stamm): boolean => s.lebend > 0 || (s.vorverstorben ?? []).some(erbt);
/** Teilungszahl: lebende Kinder und vorverstorbene Kinder mit lebenden Nachkommen. */
const koepfe = (s: Stamm | undefined): number =>
  s ? s.lebend + (s.vorverstorben ?? []).filter(erbt).length : 0;

function pruefeStamm(s: Stamm | undefined, was: string): void {
  if (!s) return;
  if (!Number.isInteger(s.lebend) || s.lebend < 0) throw new Error(`${was}: Anzahl muss eine ganze Zahl ≥ 0 sein.`);
  (s.vorverstorben ?? []).forEach((u) => pruefeStamm(u, was));
}

/** Verteilt `jeKopf` in jedem vorverstorbenen Kind von `s` weiter, bis zu lebenden
 *  Personen. Nummern wie in der Eingabe: zuerst die lebenden, dann die vorverstorbenen
 *  Kinder; «2.3» ist das dritte Kind der Person 2. */
function unterstaemme(
  s: Stamm, jeKopf: Bruch, gruppe: ErbeGruppe, von: (nr: string, tiefe: number) => string, pfad = '', tiefe = 0,
): Position[] {
  return (s.vorverstorben ?? []).flatMap((u, i) => {
    if (!erbt(u)) return [];
    const nr = `${pfad}${s.lebend + i + 1}`;
    const je = divB(jeKopf, br(koepfe(u)));
    return [
      ...(u.lebend > 0
        ? [{ bezeichnung: `Nachkommen ${von(nr, tiefe)} (je)`, gruppe, erbteil: je, pflichtteil: NULL_BRUCH, anzahl: u.lebend }]
        : []),
      ...unterstaemme(u, je, gruppe, von, `${nr}.`, tiefe + 1),
    ];
  });
}

const vonKind = (nr: string, tiefe: number): string =>
  tiefe < 3
    ? `des vorverstorbenen ${['Kindes', 'Enkelkindes', 'Urenkelkindes'][tiefe]} ${nr}`
    : `der vorverstorbenen Person ${nr}`;

// ─── Elternpaar: Hälften, Eintritt, Anwachsung (Art. 458 / Art. 459 ZGB) ───
//
// Art. 458 Abs. 2–4 (Eltern) und Art. 459 Abs. 2–4 (Grosseltern EINER Seite)
// ordnen dasselbe an: je die Hälfte, an die Stelle Vorverstorbener treten deren
// Nachkommen, eine leere Hälfte fällt an die andere. Die Anwachsung zwischen
// den Seiten der Grosseltern (Art. 459 Abs. 5) steht in `verteileQuoten`.

type PaarNamen = {
  vater: string; mutter: string;
  vaterSammel: string; mutterSammel: string; // ohne Einzelangaben
  voll: string; halbVater: string; halbMutter: string;
};

const ELTERN: PaarNamen = {
  vater: 'Vater', mutter: 'Mutter',
  vaterSammel: 'Nachkommen des Vaters (Geschwister/Nichten/Neffen, zusammen)',
  mutterSammel: 'Nachkommen der Mutter (Geschwister/Nichten/Neffen, zusammen)',
  voll: 'Vollgeschwister', halbVater: 'Halbgeschwister väterlicherseits', halbMutter: 'Halbgeschwister mütterlicherseits',
};
const grosseltern = (seite: 'väterlicherseits' | 'mütterlicherseits'): PaarNamen => ({
  vater: `Grossvater ${seite}`, mutter: `Grossmutter ${seite}`,
  vaterSammel: `Nachkommen des Grossvaters ${seite} (zusammen)`,
  mutterSammel: `Nachkommen der Grossmutter ${seite} (zusammen)`,
  voll: `Onkel/Tanten ${seite}`,
  halbVater: `Onkel/Tanten ${seite}, nur vom Grossvater`,
  halbMutter: `Onkel/Tanten ${seite}, nur von der Grossmutter`,
});
const GROSSELTERN_V = grosseltern('väterlicherseits');
const GROSSELTERN_M = grosseltern('mütterlicherseits');

const staemmeVater = (p: Elternpaar): number => koepfe(p.kinder?.voll) + koepfe(p.kinder?.halbVater);
const staemmeMutter = (p: Elternpaar): number => koepfe(p.kinder?.voll) + koepfe(p.kinder?.halbMutter);
const haelfteErbt = (e: Elternteil | undefined, staemme: number): boolean =>
  !!e && (e.lebt || !!e.stammNachkommen || staemme > 0);
const paarErbt = (p: Elternpaar | undefined): boolean =>
  !!p && (haelfteErbt(p.vater, staemmeVater(p)) || haelfteErbt(p.mutter, staemmeMutter(p)));

function pruefePaar(p: Elternpaar | undefined, namen: PaarNamen): void {
  if (!p) return;
  pruefeStamm(p.kinder?.voll, namen.voll);
  pruefeStamm(p.kinder?.halbVater, namen.halbVater);
  pruefeStamm(p.kinder?.halbMutter, namen.halbMutter);
  // Kinder eines Elternteils sind dessen Nachkommen: Eine fehlende oder
  // gegenteilige Angabe ergäbe eine falsche Anwachsung.
  const widerspruch = (e: Elternteil | undefined, staemme: number, name: string) => {
    if (staemme > 0 && (!e || (!e.lebt && e.stammNachkommen === false))) {
      throw new Error(`${name}: Es sind Nachkommen erfasst; bitte angeben, ob die Person lebt oder mit Nachkommen vorverstorben ist.`);
    }
  };
  widerspruch(p.vater, staemmeVater(p), namen.vater);
  widerspruch(p.mutter, staemmeMutter(p), namen.mutter);
}

function verteilePaar(p: Elternpaar, quote: Bruch, gruppe: ErbeGruppe, namen: PaarNamen): Position[] {
  const staemmeV = staemmeVater(p);
  const staemmeM = staemmeMutter(p);
  const beide = haelfteErbt(p.vater, staemmeV) && haelfteErbt(p.mutter, staemmeM);
  const haelfte = beide ? divB(quote, br(2)) : quote; // Anwachsung (Art. 458 Abs. 4, 459 Abs. 4)

  const positionen: Position[] = [];
  /** Liefert den Anteil je Stamm in dieser Hälfte; 0, wenn dort niemand eintritt. */
  const seite = (e: Elternteil | undefined, staemme: number, name: string, sammelName: string): Bruch => {
    if (!haelfteErbt(e, staemme)) return NULL_BRUCH;
    if (e!.lebt) {
      positionen.push({ bezeichnung: name, gruppe, erbteil: haelfte, pflichtteil: NULL_BRUCH, istLebenderElternteil: true });
      return NULL_BRUCH;
    }
    if (staemme === 0) {
      positionen.push({ bezeichnung: sammelName, gruppe, erbteil: haelfte, pflichtteil: NULL_BRUCH, sammel: true });
      return NULL_BRUCH;
    }
    return divB(haelfte, br(staemme));
  };
  const jeV = seite(p.vater, staemmeV, namen.vater, namen.vaterSammel);
  const jeM = seite(p.mutter, staemmeM, namen.mutter, namen.mutterSammel);

  const linie = (s: Stamm | undefined, je: Bruch, name: string) => {
    if (!s || istNull(je)) return;
    if (s.lebend > 0) positionen.push({ bezeichnung: `${name} (je)`, gruppe, erbteil: je, pflichtteil: NULL_BRUCH, anzahl: s.lebend });
    positionen.push(...unterstaemme(s, je, gruppe, (nr) => `der vorverstorbenen Person ${nr} im Stamm «${name}»`));
  };
  linie(p.kinder?.voll, addB(jeV, jeM), namen.voll);
  linie(p.kinder?.halbVater, jeV, namen.halbVater);
  linie(p.kinder?.halbMutter, jeM, namen.halbMutter);
  return positionen;
}

// ─── Schritt: gesetzliche Erbquoten verteilen ─────────────────────────────

function verteileQuoten(input: ErbteilungInput, mitEhegatte: boolean): { positionen: Position[]; parentel: 0 | 1 | 2 | 3 } {
  const positionen: Position[] = [];
  /** Setzt den Ehegatten mit seinem Erbteil und liefert den Rest für die Verwandten. */
  const nachEhegatte = (erbteil: Bruch): Bruch => {
    if (!mitEhegatte) return EINS;
    positionen.push({ bezeichnung: 'Ehegatte/Partner', gruppe: 'ehegatte', erbteil, pflichtteil: NULL_BRUCH });
    return subB(EINS, erbteil);
  };

  const kinder: Stamm = { lebend: input.kinderLebend, vorverstorben: input.kinderVorverstorben };
  if (erbt(kinder)) {
    // 1. Parentel (Art. 457; Ehegatte 1/2 nach Art. 462 Ziff. 1)
    const jeStamm = divB(nachEhegatte(HALB), br(koepfe(kinder)));
    for (let i = 1; i <= input.kinderLebend; i++) {
      positionen.push({ bezeichnung: input.kinderLebend === 1 ? 'Kind' : `Kind ${i}`, gruppe: 'nachkommen', erbteil: jeStamm, pflichtteil: NULL_BRUCH });
    }
    positionen.push(...unterstaemme(kinder, jeStamm, 'nachkommen', vonKind));
    return { positionen, parentel: 1 };
  }

  const eltern: Elternpaar = { vater: input.vater, mutter: input.mutter, kinder: input.geschwister };
  pruefePaar(eltern, ELTERN);
  if (paarErbt(eltern)) {
    // 2. Parentel (Art. 458; Ehegatte 3/4 nach Art. 462 Ziff. 2)
    const rest = nachEhegatte(DREIVIERTEL);
    positionen.push(...verteilePaar(eltern, rest, 'eltern_stamm', ELTERN));
    return { positionen, parentel: 2 };
  }

  if (mitEhegatte) {
    // Art. 462 Ziff. 3: ganze Erbschaft; 3. Parentel wird verdrängt.
    nachEhegatte(EINS);
    return { positionen, parentel: 0 };
  }

  // 3. Parentel (Art. 459): je Seite die Hälfte; eine leere Seite fällt an die andere (Abs. 5).
  const { grosselternVaeterlich: gv, grosselternMuetterlich: gm } = input;
  pruefePaar(gv, GROSSELTERN_V);
  pruefePaar(gm, GROSSELTERN_M);
  if (paarErbt(gv) || paarErbt(gm)) {
    const jeSeite = paarErbt(gv) && paarErbt(gm) ? HALB : EINS;
    if (gv && paarErbt(gv)) positionen.push(...verteilePaar(gv, jeSeite, 'dritte_parentel', GROSSELTERN_V));
    if (gm && paarErbt(gm)) positionen.push(...verteilePaar(gm, jeSeite, 'dritte_parentel', GROSSELTERN_M));
    return { positionen, parentel: 3 };
  }
  // Sind alle vier Grosseltern erfasst, geht die Einzelangabe der Sammelangabe vor (Art. 460, 466).
  const alleErfasst = !!(gv?.vater && gv.mutter && gm?.vater && gm.mutter);
  if (input.dritteParentelVorhanden && !alleErfasst) {
    positionen.push({ bezeichnung: 'Stamm der Grosseltern (3. Parentel, zusammen)', gruppe: 'dritte_parentel', erbteil: EINS, pflichtteil: NULL_BRUCH, sammel: true });
    return { positionen, parentel: 3 };
  }

  positionen.push({ bezeichnung: 'Gemeinwesen (Kanton/Gemeinde)', gruppe: 'gemeinwesen', erbteil: EINS, pflichtteil: NULL_BRUCH });
  return { positionen, parentel: 0 };
}

/** §8: «keine Angabe» rechnet wie «keine Erben auf dieser Seite»; das wird genannt. */
function ohneAngabe(input: ErbteilungInput, parentel: 0 | 1 | 2 | 3, sammel: boolean): string[] {
  if (parentel === 1) return [];
  const fehlt = (p: Elternpaar | undefined, namen: PaarNamen) =>
    [...(!p?.vater ? [namen.vater] : []), ...(!p?.mutter ? [namen.mutter] : [])];
  const grosselternZaehlen = input.zivilstand === 'ledig' && parentel !== 2 && !sammel;
  return [
    ...fehlt(input, ELTERN),
    ...(grosselternZaehlen
      ? [...fehlt(input.grosselternVaeterlich, GROSSELTERN_V), ...fehlt(input.grosselternMuetterlich, GROSSELTERN_M)]
      : []),
  ];
}

// ─── Pflichtteilsfaktor je Gruppe und Rechtsstand ─────────────────────────

function ptFaktor(gruppe: ErbeGruppe, istLebenderElternteil: boolean, rechtsstand: 'neu' | 'alt'): Bruch {
  if (gruppe === 'ehegatte') return HALB;
  if (gruppe === 'nachkommen') return rechtsstand === 'neu' ? HALB : DREIVIERTEL;
  if (gruppe === 'eltern_stamm' && istLebenderElternteil && rechtsstand === 'alt') return HALB;
  return NULL_BRUCH; // Eltern (neu), Geschwister, 3. Parentel, Gemeinwesen
}

// ─── Güterrechtliche Vorstufe ─────────────────────────────────────────────

function gueterrecht(input: ErbteilungInput): { nachlass?: number; schritt?: Rechenschritt } {
  if (input.nachlassDirekt != null) {
    return {
      nachlass: input.nachlassDirekt,
      schritt: {
        beschreibung: 'Schritt 1 – Nachlass (direkt angegeben)',
        zwischenergebnis: `Nachlass: CHF ${fmtCHF(input.nachlassDirekt)} (güterrechtliche Auseinandersetzung als bereits erfolgt unterstellt).`,
        normen: [],
      },
    };
  }
  if (!input.gueterstand) return {};
  const partnerschaft = input.zivilstand === 'eingetragene_partnerschaft';

  if (input.gueterstand === 'errungenschaftsbeteiligung') {
    if (input.eigengutErblasser == null && input.vorschlagErblasser == null && input.vorschlagUeberlebender == null) return {};
    const eigengut = input.eigengutErblasser ?? 0;
    // B3-01 (Prüfung Rechtslogik 23.9.2026): Art. 210 Abs. 2 ZGB heisst nur, dass
    // der ANDERE Ehegatte keine Hälfte eines Rückschlags trägt. Der Rückschlag des
    // Erblassers bleibt seine Schuld (Art. 202, 209 Abs. 2 ZGB) und mindert den
    // Nachlass voll (Art. 474 Abs. 2, 560 Abs. 2 ZGB); nur ein positiver Vorschlag
    // wird hälftig geteilt (Art. 215 Abs. 1 ZGB). Der Rückschlag des Überlebenden
    // wird nicht übernommen → dort 0.
    const vsERoh = input.vorschlagErblasser ?? 0;
    const rueckschlagE = vsERoh < 0;
    const rueckschlagU = (input.vorschlagUeberlebender ?? 0) < 0;
    const anteilE = rueckschlagE ? vsERoh : vsERoh / 2;
    const vsU = Math.max(0, input.vorschlagUeberlebender ?? 0);
    const nachlass = eigengut + anteilE + vsU / 2;
    return {
      nachlass,
      schritt: {
        beschreibung: 'Schritt 1 – Güterrecht (Errungenschaftsbeteiligung)',
        zwischenergebnis:
          `Nachlass = Eigengut (CHF ${fmtCHF(eigengut)}) ` +
          (rueckschlagE
            ? `− Rückschlag des Erblassers (CHF ${fmtCHF(-vsERoh)}) `
            : `+ 1/2 eigener Vorschlag (CHF ${fmtCHF(anteilE)}) `) +
          `+ güterrechtliche Forderung = 1/2 Vorschlag des Überlebenden (CHF ${fmtCHF(vsU / 2)}) ` +
          `= CHF ${fmtCHF(nachlass)}.` +
          (rueckschlagE
            ? ' Der Rückschlag des Erblassers wird nicht geteilt (Art. 210 Abs. 2 ZGB), bleibt aber seine Schuld und mindert den Nachlass voll (Art. 209 Abs. 2, 474 Abs. 2 ZGB).'
            : '') +
          (rueckschlagU
            ? ' Der Rückschlag des Überlebenden wird nicht berücksichtigt (Art. 210 Abs. 2 ZGB): keine Beteiligungsforderung, der Nachlass übernimmt ihn nicht.'
            : ''),
        normen: [
          ...(partnerschaft ? [N_PARTG_25] : []),
          ...(rueckschlagE ? [N_215, N_210_2, N_209_2] : [N_215, N_210_2]),
        ],
      },
    };
  }
  if (input.gueterstand === 'guetertrennung') {
    if (input.vermoegenErblasser == null) return {};
    return {
      nachlass: input.vermoegenErblasser,
      schritt: {
        beschreibung: partnerschaft ? 'Schritt 1 – Vermögen (eingetragene Partnerschaft)' : 'Schritt 1 – Güterrecht (Gütertrennung)',
        zwischenergebnis: `Keine Vorschlagsteilung: das gesamte Vermögen des Erblassers (CHF ${fmtCHF(input.vermoegenErblasser)}) fällt in den Nachlass.`,
        normen: [partnerschaft ? N_PARTG_18 : N_247],
      },
    };
  }
  // Gütergemeinschaft
  if (input.eigengutErblasser == null && input.gesamtgut == null) return {};
  const eigengut = input.eigengutErblasser ?? 0;
  const gesamtgut = input.gesamtgut ?? 0;
  const nachlass = eigengut + gesamtgut / 2;
  return {
    nachlass,
    schritt: {
      beschreibung: 'Schritt 1 – Güterrecht (Gütergemeinschaft)',
      zwischenergebnis: `Nachlass = Eigengut (CHF ${fmtCHF(eigengut)}) + hälftiges Gesamtgut (CHF ${fmtCHF(gesamtgut / 2)}) = CHF ${fmtCHF(nachlass)} (hälftige Teilung mangels abweichender ehevertraglicher Regelung, Art. 241 Abs. 1/2 ZGB).`,
      normen: [N_241, N_221],
    },
  };
}

// ─── Hauptfunktion ────────────────────────────────────────────────────────

export function berechneErbteilung(input: ErbteilungInput): ErbteilungErgebnis {
  if (!Number.isInteger(input.kinderLebend) || input.kinderLebend < 0) {
    throw new Error('Anzahl lebender Kinder muss eine ganze Zahl ≥ 0 sein.');
  }
  (input.kinderVorverstorben ?? []).forEach((s) => pruefeStamm(s, 'Nachkommen je Stamm'));
  // RV-29 (B3-07): Das Todesdatum ist der Schalter des Übergangsrechts (Art. 15
  // SchlT ZGB); ohne gültiges Datum gibt es kein Ergebnis.
  if (!istGueltigesISO(input.todesdatum)) throw new Error('Das Todesdatum ist kein gültiges Datum.');
  // Bis 31.12.1987 galten andere Erbteile und Pflichtteile (BG vom 5.10.1984,
  // AS 1986 122, in Kraft seit 1.1.1988); sie sind nicht abgebildet.
  if (input.todesdatum < '1988-01-01') {
    throw new Error('Todesfälle vor dem 1.1.1988 sind nicht abgebildet: Damals galt ein anderes Erbrecht (Art. 15 SchlT ZGB).');
  }
  // Art. 462 ZGB nennt eingetragene Partner seit dem Partnerschaftsgesetz (AS 2005 5685).
  if (input.zivilstand === 'eingetragene_partnerschaft' && input.todesdatum < '2007-01-01') {
    throw new Error('Die eingetragene Partnerschaft gibt es erst seit dem 1.1.2007; das Todesdatum liegt davor.');
  }
  if (input.zivilstand === 'ledig' && input.gueterstand) {
    throw new Error('Die güterrechtliche Herleitung setzt eine Ehe beim Tod voraus; sonst den Nachlass direkt angeben.');
  }
  if (input.zivilstand === 'eingetragene_partnerschaft' && input.gueterstand === 'guetergemeinschaft') {
    throw new Error('Gütergemeinschaft ist für eingetragene Partnerschaften nicht abgebildet (Art. 25 PartG); bitte den Nachlass direkt angeben.');
  }

  const rechenweg: Rechenschritt[] = [];
  const annahmen: string[] = [];
  const warnungen: string[] = [];

  // Rechtsstand (Art. 15/16 SchlT ZGB) – ISO-Vergleich genügt.
  const rechtsstand: 'neu' | 'alt' = input.todesdatum >= '2023-01-01' ? 'neu' : 'alt';
  // Fassungsabhängige Pflichtteils-Normanker (Art. 470/471 ZGB; A5-2): altrechtliche
  // Todesfälle dürfen nicht die nF-Bemerkung zitieren.
  const N470 = rechtsstand === 'neu' ? N_470 : N_470_AF;
  const N471 = rechtsstand === 'neu' ? N_471 : N_471_AF;
  rechenweg.push({
    beschreibung: 'Rechtsstand (Übergangsrecht)',
    zwischenergebnis:
      rechtsstand === 'neu'
        ? `Todesdatum ${input.todesdatum.split('-').reverse().join('.')} ≥ 1.1.2023 → neues Recht: einheitlicher Pflichtteil 1/2 des gesetzlichen Erbanspruchs; Eltern ohne Pflichtteil (BG vom 18.12.2020, AS 2021 312).`
        : `Todesdatum ${input.todesdatum.split('-').reverse().join('.')} ≤ 31.12.2022 → altes Recht: Pflichtteil Nachkommen 3/4, Eltern 1/2, Ehegatte 1/2.`,
    normen: [N_SCHLT, N471],
  });

  // Schritt 1 – Güterrecht
  const g = gueterrecht(input);
  if (g.schritt) rechenweg.push(g.schritt);

  const hatEhe = input.zivilstand !== 'ledig';

  // Schritt 2/3 – Parentel und gesetzliche Erbquoten
  const { positionen, parentel } = verteileQuoten(input, hatEhe);
  const parentelText =
    parentel === 1 ? `1. Parentel (Nachkommen, Art. 457 ZGB)${hatEhe ? '; Ehegatte/Partner erhält daneben 1/2 (Art. 462 Ziff. 1)' : ''}.`
    : parentel === 2 ? `2. Parentel (elterlicher Stamm, Art. 458 ZGB)${hatEhe ? '; Ehegatte/Partner erhält daneben 3/4 (Art. 462 Ziff. 2)' : ''}.`
    : parentel === 3 ? '3. Parentel (Stamm der Grosseltern, Art. 459 ZGB).'
    : hatEhe ? 'Weder 1. noch 2. Parentel vorhanden → Ehegatte/Partner ist Alleinerbe (Art. 462 Ziff. 3); die 3. Parentel wird verdrängt.'
    : 'Keine erbberechtigten Verwandten (bis 3. Parentel) → Erbschaft fällt an das Gemeinwesen (Art. 466 ZGB).';

  rechenweg.push({
    beschreibung: 'Schritt 2 – Gesetzliche Erbfolge (Parentelsystem)',
    zwischenergebnis:
      parentelText + ' Verteilung: ' +
      positionen.map((p) => `${p.bezeichnung}${p.anzahl ? ` (${personen(p.anzahl)})` : ''}: ${fmtB(p.erbteil)}${p.anzahl ? ' je Person' : ''}`).join('; ') + '.',
    normen: parentel === 1 ? [N_457, ...(hatEhe ? [N_462] : [])]
      : parentel === 2 ? [N_458, ...(hatEhe ? [N_462] : [])]
      : parentel === 3 ? [N_459, N_460]
      : hatEhe ? [N_462] : [N_466],
  });

  // Schritt 4 – Pflichtteile
  // Art. 472 ZGB (Pflichtteilsverlust bei hängigem Scheidungsverfahren) existiert in dieser
  // Fassung erst seit 1.1.2023 (BG vom 18.12.2020, AS 2021 312). Massgebend ist nach Art. 15/16
  // SchlT ZGB das Todesdatum → für altrechtliche Todesfälle (≤ 31.12.2022) greift er NICHT (A5-1).
  const art472 = rechtsstand === 'neu' && hatEhe
    && input.scheidungHaengig === true && input.scheidung472Erfuellt === true;
  if (rechtsstand === 'alt' && hatEhe && input.scheidungHaengig === true && input.scheidung472Erfuellt === true) {
    annahmen.push(
      'Hängiges Scheidungsverfahren bei altrechtlichem Todesfall (≤ 31.12.2022): Der automatische ' +
      'Pflichtteilsverlust nach Art. 472 ZGB gilt erst für Todesfälle ab 1.1.2023 und wird hier daher ' +
      'NICHT angewandt – der überlebende Ehegatte behält seinen altrechtlichen Pflichtteil (1/2).',
    );
  }
  let ptBasis: Position[] = positionen;
  if (art472) {
    // Pflichtteile, «wie wenn der Erblasser nicht verheiratet wäre» (Art. 472 Abs. 2).
    const hypo = verteileQuoten(input, false).positionen;
    const reale = positionen.filter((p) => p.gruppe !== 'ehegatte');
    ptBasis = positionen.map((p) => {
      if (p.gruppe === 'ehegatte') return { ...p };
      const idx = reale.indexOf(p);
      return { ...p, erbteil: hypo[idx]?.erbteil ?? p.erbteil };
    });
    rechenweg.push({
      beschreibung: 'Pflichtteilsverlust im Scheidungsverfahren (Art. 472 ZGB)',
      zwischenergebnis:
        'Hängiges Scheidungs-/Auflösungsverfahren mit erfüllten Voraussetzungen (gemeinsames Begehren oder ≥ 2 Jahre getrennt): ' +
        'Der überlebende Ehegatte/Partner verliert den Pflichtteilsschutz; die Pflichtteile gelten, wie wenn der Erblasser ' +
        'nicht verheiratet wäre (Abs. 2). Der GESETZLICHE Erbanspruch bleibt bis zur Rechtskraft bestehen – ohne Verfügung ' +
        'von Todes wegen erbt der Noch-Ehegatte seinen gesetzlichen Anteil.',
      normen: [N_472],
    });
  }

  const erben: ErbeAnteil[] = positionen.map((p, i) => {
    const faktor = art472 && p.gruppe === 'ehegatte'
      ? NULL_BRUCH
      : ptFaktor(p.gruppe, ptBasis[i].istLebenderElternteil ?? false, rechtsstand);
    const basisErbteil = art472 ? ptBasis[i].erbteil : p.erbteil;
    const { istLebenderElternteil: _drop, sammel: _sammel, ...rest } = p;
    void _drop; void _sammel;
    return { ...rest, pflichtteil: istNull(faktor) ? NULL_BRUCH : mulB(basisErbteil, faktor) };
  });

  const faktorText = rechtsstand === 'neu'
    ? 'Pflichtteil = gesetzlicher Erbteil × 1/2 (Nachkommen und Ehegatte/Partner); Eltern und übrige Verwandte: kein Pflichtteil (Art. 470/471 ZGB).'
    : 'Altes Recht: Nachkommen × 3/4, Ehegatte/Partner × 1/2, Eltern × 1/2; übrige Verwandte: kein Pflichtteil.';
  rechenweg.push({
    beschreibung: 'Schritt 3 – Pflichtteile',
    zwischenergebnis:
      faktorText + ' Ergebnis: ' +
      erben.map((e) => `${e.bezeichnung}: ${fmtB(e.pflichtteil)}${e.anzahl ? ' je Person' : ''}`).join('; ') + '.',
    normen: [N470, N471],
  });

  // Schritt 5 – verfügbare Quote
  const summePt = erben.reduce((acc, e) => addB(acc, mulB(e.pflichtteil, br(e.anzahl ?? 1))), NULL_BRUCH);
  const verfuegbareQuote = subB(EINS, summePt);
  rechenweg.push({
    beschreibung: 'Schritt 4 – Verfügbare Quote',
    zwischenergebnis:
      `Verfügbare Quote = Nachlass − Summe der Pflichtteile = 1 − ${fmtB(summePt)} = ${fmtB(verfuegbareQuote)}. ` +
      'Über diesen Teil kann durch Verfügung von Todes wegen frei verfügt werden; bei Verletzung eines Pflichtteils steht die Herabsetzungsklage offen (Art. 522 ff. ZGB).',
    normen: [N470, N471],
  });

  // Nutzniessungs-Hinweis (Art. 473) bei Ehegatte + Nachkommen
  if (hatEhe && parentel === 1 && rechtsstand === 'neu' && !art472) {
    rechenweg.push({
      beschreibung: 'Alternative: Nutzniessungslösung (Hinweis)',
      zwischenergebnis:
        'Gegenüber GEMEINSAMEN Nachkommen kann dem überlebenden Ehegatten/Partner die Nutzniessung am ganzen ' +
        'ihnen zufallenden Teil zugewendet werden; daneben beträgt der verfügbare Teil die Hälfte des Nachlasses ' +
        '(Art. 473 Abs. 2 ZGB). Bei Wiederverheiratung entfällt die Nutzniessung auf dem Pflichtteilsteil (Abs. 3). Wird hier nicht berechnet.',
      normen: [N_473],
    });
  }

  // ─── Annahmen / Warnungen ───────────────────────────────────────────────

  annahmen.push(
    `Rechtsstand: ${rechtsstand === 'neu' ? 'neues Recht (Tod ab 1.1.2023)' : 'altes Recht (Tod bis 31.12.2022)'} – massgebend ist das Todesdatum (Art. 15/16 SchlT ZGB).`,
    'Eingetragene Partner sind Ehegatten erbrechtlich gleichgestellt (Art. 462 ZGB).',
    'Geteilt wird nach Seiten und Stämmen: An die Stelle Vorverstorbener treten ihre Nachkommen, jeder Stamm zu gleichen Teilen; fehlen sie, fällt der Anteil an die übrigen (Art. 457–459 ZGB).',
  );
  annahmen.push(
    'Massgebend ist, wer den Tod des Erblassers erlebt hat: Wer vorher oder gleichzeitig gestorben ist, ist als vorverstorben zu erfassen, wer später gestorben ist, als lebend (Art. 32 Abs. 2, 542 ZGB).',
  );
  const sammel = positionen.some((p) => p.sammel);
  const luecken = ohneAngabe(input, parentel, sammel);
  if (luecken.length) {
    annahmen.push(`Keine Angabe zu: ${luecken.join(', ')}. Gerechnet ist, als gäbe es dort weder die lebende Person noch Nachkommen; sonst ändern sich die Quoten.`);
  }
  if (input.zivilstand === 'eingetragene_partnerschaft' && input.gueterstand === 'errungenschaftsbeteiligung') {
    annahmen.push('Hälftige Teilung des Vorschlags: Bei eingetragener Partnerschaft gilt sie nur, wenn ein öffentlich beurkundeter Vermögensvertrag die Teilung nach den Art. 196–219 ZGB vorsieht (Art. 25 PartG); sonst behält jede Person ihr eigenes Vermögen (Art. 18 PartG).');
  }
  if (g.nachlass == null) {
    annahmen.push('Ohne Vermögensangaben werden nur Quoten (Bruchteile des Nachlasses) berechnet.');
  }

  warnungen.push(
    'Der Rechner liefert Quoten bzw. Wertansprüche, nicht die Realteilung einzelner Gegenstände (Art. 522 Abs. 1 ZGB: Pflichtteil ist Wertanspruch).',
    'Pflichtteilsberechnungsmasse: Hinzurechnungen (lebzeitige Zuwendungen Art. 475 ZGB, Versicherungs-/Säule-3a-Ansprüche Art. 476 ZGB) und die Herabsetzungsreihenfolge (Art. 532 ZGB) werden nicht berechnet – bei solchen Sachverhalten Ergebnis fachlich prüfen.',
    'Ausgleichung von Vorempfängen unter Nachkommen (Art. 626 ff. ZGB) kann die effektive Teilung verschieben und ist hier nicht modelliert.',
    'Internationale Sachverhalte (Art. 86 ff. IPRG, professio iuris) können anderes Recht zur Anwendung bringen.',
  );
  if (rechtsstand === 'neu') {
    warnungen.push(
      'Bei Verfügungen von Todes wegen, die VOR dem 1.1.2023 errichtet wurden, ist durch Auslegung zu ermitteln, ob alte oder neue Quoten gemeint sind (abstrakte Pflichtteils-Verweisungen führen im Zweifel zu den neuen Quoten; fixe Bruchangaben bleiben grundsätzlich bestehen).',
    );
  }
  // Gegenprüfung 2.7.2026: Diese Warnung nur im neuen Recht (Tod ab 1.1.2023).
  // Art. 472 ZGB nF existiert erst seit 1.1.2023 (BG vom 18.12.2020, AS 2021 312);
  // die aF wurde 1988 aufgehoben (AS 1986 122). Für altrechtliche Todesfälle mit
  // hängiger Scheidung UND erfüllten Voraussetzungen trägt bereits die Annahme
  // (oben) die korrekte Begründung; die «OHNE erfüllte Voraussetzungen»-Warnung
  // hätte ihr widersprochen. Quelle: Fedlex SR 210, Konsolidierung 1.7.2026 i.V.m.
  // Art. 15/16 SchlT ZGB.
  if (rechtsstand === 'neu' && hatEhe && input.scheidungHaengig && !art472) {
    warnungen.push(
      'Hängiges Scheidungsverfahren OHNE erfüllte Voraussetzungen von Art. 472 ZGB: Erbrecht UND Pflichtteilsschutz des Ehegatten/Partners bestehen unverändert weiter.',
    );
  }
  warnungen.push(
    'Nicht berücksichtigt sind Enterbung (Art. 477 ff. ZGB), Erbverzicht (Art. 495 ZGB), Erbunwürdigkeit (Art. 540 f. ZGB), die Ausschlagung durch einzelne Erben (Art. 572 ZGB) und ein noch nicht geborenes Kind (Art. 544, 605 ZGB).',
  );
  if (sammel) {
    warnungen.push('Der mit «zusammen» bezeichnete Anteil ist nicht auf die einzelnen Erben aufgeteilt, weil sie nicht einzeln erfasst sind; er verteilt sich in allen Graden nach Stämmen (Art. 458 Abs. 3, 459 Abs. 3 ZGB).');
  }

  // RV-38: Überschuldung. Kein Anteil unter 0; die Schulden bleiben sichtbar.
  const ueberschuldet = g.nachlass != null && g.nachlass < 0;
  const gemeinwesen = positionen[0].gruppe === 'gemeinwesen';
  if (ueberschuldet && gemeinwesen) {
    warnungen.unshift(
      `Der Nachlass ist nach den erfassten Beträgen überschuldet (CHF ${fmtCHF(g.nachlass!)}). Fällt er an das Gemeinwesen, wird von Amtes wegen ein Rechnungsruf vorgenommen; das Gemeinwesen haftet für die Schulden nur im Umfang der Vermögenswerte, die es aus der Erbschaft erworben hat (Art. 592 ZGB).`,
    );
  } else if (ueberschuldet) {
    warnungen.unshift(
      `Der Nachlass ist nach den erfassten Beträgen überschuldet (CHF ${fmtCHF(g.nachlass!)}): Die Erb- und Pflichtteile betragen CHF 0. Wer die Erbschaft annimmt, haftet persönlich für die Schulden des Erblassers (Art. 560 Abs. 2 ZGB), mehrere Erben solidarisch (Art. 603 Abs. 1 ZGB).`,
      'Ausschlagung: Die Erben können die Erbschaft innert drei Monaten ausschlagen, gesetzliche Erben in der Regel ab Kenntnis vom Tod (Art. 566 Abs. 1, 567 ZGB). Vermutet wird die Ausschlagung nur, wenn die Zahlungsunfähigkeit des Erblassers im Zeitpunkt des Todes amtlich festgestellt oder offenkundig ist (Art. 566 Abs. 2 ZGB). Sonst gilt Schweigen als vorbehaltlose Annahme, und wer sich vorher in die Erbschaft einmischt, kann nicht mehr ausschlagen (Art. 571 ZGB).',
      'Ist die Überschuldung unsicher, kann jeder Erbe binnen Monatsfrist ein öffentliches Inventar verlangen (Art. 580 ZGB); möglich ist auch die amtliche Liquidation, solange kein Miterbe die Annahme erklärt (Art. 593 ZGB).',
      'Unterliegen lebzeitige Zuwendungen der Herabsetzung (Art. 475, 527 ZGB), kann trotz Überschuldung ein Pflichtteil bestehen; das ist hier nicht gerechnet.',
    );
  }

  const normverweise: Normverweis[] = [
    ...(parentel === 1 ? [N_457] : parentel === 2 ? [N_458] : parentel === 3 ? [N_459, N_460] : []),
    ...(hatEhe ? [N_462] : []),
    ...(parentel === 0 && !hatEhe ? [N_466] : []),
    N470, N471,
    ...(art472 ? [N_472] : []),
    ...(ueberschuldet ? (gemeinwesen ? [N_592] : [N_560, N_566, N_567, N_580]) : []),
    N_SCHLT,
  ];

  // CHF-Beträge GENAU EINMAL hier rechnen (Ultra-Review NIEDRIG 7.6.2026,
  // §3/§5): UI und PDF rendern nur noch — keine Quote-×-Nachlass-Arithmetik
  // mehr in der Darstellungsschicht.
  const chf = (b: { z: number; n: number }) =>
    g.nachlass != null ? (b.z / b.n) * Math.max(0, g.nachlass) : undefined;

  // Ergebnistext
  const titelzeile = erben
    .map((e) => `${e.bezeichnung}: Erbteil ${fmtB(e.erbteil)}, Pflichtteil ${fmtB(e.pflichtteil)}`)
    .join(' · ');

  const erbenMitChf = erben.map((e) => ({
    ...e,
    erbteilChf: chf(e.erbteil),
    pflichtteilChf: chf(e.pflichtteil),
  }));

  return {
    ergebnis: `${ueberschuldet ? (gemeinwesen ? 'Der Nachlass ist überschuldet. ' : 'Der Nachlass ist überschuldet: Ausschlagung innert drei Monaten prüfen (Art. 566 f. ZGB). ') : ''}Verfügbare Quote: ${fmtB(verfuegbareQuote)}${g.nachlass != null ? ` (CHF ${fmtCHF(chf(verfuegbareQuote)!)})` : ''}. ${titelzeile}.`,
    status: 'ok',
    rechenweg,
    annahmen,
    warnungen,
    normverweise,
    rechtsstand,
    erben: erbenMitChf,
    verfuegbareQuote,
    nachlassChf: g.nachlass,
    verfuegbareQuoteChf: chf(verfuegbareQuote),
  };
}
