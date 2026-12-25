import type { Berechnungsergebnis } from './legal';
import type { Bruch } from '../lib/bruch';

// ─── Erbteilung & Pflichtteil: Typen (Art. 457 ff., 462, 470 ff. ZGB) ─────
//
// Massgebend ist das Todesdatum (Art. 15/16 SchlT ZGB):
//   Tod ≤ 31.12.2022 → altes Recht (Nachkommen-PT 3/4, Eltern-PT 1/2)
//   Tod ≥ 1.1.2023  → neues Recht (einheitlich 1/2, Eltern ohne PT)

export type Zivilstand =
  | 'verheiratet'
  | 'eingetragene_partnerschaft'
  | 'ledig'; // ledig / verwitwet / geschieden (kein Ehegatten-Erbrecht)

export type Gueterstand =
  | 'errungenschaftsbeteiligung'
  | 'guetertrennung'
  | 'guetergemeinschaft';

// Nachkommen EINER vorverstorbenen Person; sie treten «in allen Graden nach
// Stämmen» an deren Stelle (Art. 457 Abs. 3, 458 Abs. 3, 459 Abs. 3 ZGB).
// Ein vorverstorbenes Kind ohne lebende Nachkommen bildet keinen Stamm.
export type Stamm = {
  lebend: number;          // lebende Kinder dieser Person
  vorverstorben?: Stamm[]; // ihre vorverstorbenen Kinder, je mit deren Nachkommen
};

// Eltern- oder Grosselternteil (Art. 458, 459 ZGB).
export type Elternteil = {
  lebt: boolean;
  // Falls vorverstorben: gibt es Nachkommen (ausser dem Zweig des Erblassers)?
  // Sonst Anwachsung an die andere Seite (Art. 458 Abs. 4, 459 Abs. 4).
  stammNachkommen?: boolean;
};

// Kinder eines Elternpaares nach gemeinsamem Elternteil: Vollbürtige stehen in
// BEIDEN Hälften, Halbbürtige nur in der Hälfte ihres Elternteils.
export type Seitenlinie = { voll?: Stamm; halbVater?: Stamm; halbMutter?: Stamm };

// Elternpaar samt seinen Kindern: Eltern mit Geschwistern (2. Parentel) oder
// Grosseltern einer Seite mit Onkeln/Tanten (3. Parentel).
export type Elternpaar = { vater?: Elternteil; mutter?: Elternteil; kinder?: Seitenlinie };

export type ErbteilungInput = {
  todesdatum: string;            // yyyy-MM-dd → Recht-Schalter
  zivilstand: Zivilstand;

  // Art. 472 ZGB: hängiges Scheidungs-/Auflösungsverfahren mit erfüllten
  // Voraussetzungen (gemeinsames Begehren oder ≥ 2 Jahre getrennt).
  scheidungHaengig?: boolean;
  scheidung472Erfuellt?: boolean;

  // 1. Parentel
  kinderLebend: number;
  kinderVorverstorben?: Stamm[];

  // 2. Parentel (nur relevant, wenn 1. Parentel leer)
  vater?: Elternteil;
  mutter?: Elternteil;
  // Ohne Angabe bleibt der Anteil vorverstorbener Eltern eine Sammelposition.
  geschwister?: Seitenlinie;

  // 3. Parentel (nur relevant, wenn 1. und 2. Parentel leer und kein Ehegatte)
  dritteParentelVorhanden?: boolean; // ohne Einzelangaben: Sammelposition
  grosselternVaeterlich?: Elternpaar;
  grosselternMuetterlich?: Elternpaar;

  // Güterrechtliche Vorstufe (optional): bestimmt den Nachlass in CHF.
  gueterstand?: Gueterstand;
  eigengutErblasser?: number;        // Errungenschaftsbeteiligung / Gütergemeinschaft
  vorschlagErblasser?: number;       // Errungenschaftsbeteiligung (negativ = Rückschlag)
  vorschlagUeberlebender?: number;
  gesamtgut?: number;                // Gütergemeinschaft
  vermoegenErblasser?: number;       // Gütertrennung / unverheiratet
  nachlassDirekt?: number;           // alternativ: Nachlass direkt angeben
};

export type ErbeGruppe = 'ehegatte' | 'nachkommen' | 'eltern_stamm' | 'dritte_parentel' | 'gemeinwesen';

export type ErbeAnteil = {
  bezeichnung: string;        // «Ehegatte/Partner», «Kind 1», «Enkel (Stamm 2)», «Mutter», …
  gruppe: ErbeGruppe;
  erbteil: Bruch;             // gesetzlicher Erbteil (Anteil am Nachlass)
  pflichtteil: Bruch;         // Anteil am Nachlass (0 = nicht pflichtteilsberechtigt)
  anzahl?: number;            // bei Sammelpositionen (z. B. «2 Enkel zu je …»)
  // CHF-Beträge aus der ENGINE (Ultra-Review NIEDRIG 7.6.2026, §3/§5: zuvor
  // rechnete die UI Quote × Nachlass selbst — Drift-Risiko, sobald die
  // Pflichtteils-Bemessung von «nachlassChf» abweicht, etwa bei künftigen
  // Hinzurechnungen nach Art. 475/476 ZGB). Nur gesetzt, wenn Nachlass bekannt;
  // bei überschuldetem Nachlass 0, nie negativ (RV-38).
  erbteilChf?: number;
  pflichtteilChf?: number;
};

export type ErbteilungErgebnis = Berechnungsergebnis & {
  rechtsstand: 'neu' | 'alt';            // ab 1.1.2023 / bis 31.12.2022
  erben: ErbeAnteil[];
  verfuegbareQuote: Bruch;
  nachlassChf?: number;                  // falls güterrechtlich/direkt bestimmt (negativ = überschuldet)
  verfuegbareQuoteChf?: number;          // Engine-gerechnet (§3, s. ErbeAnteil)
};
