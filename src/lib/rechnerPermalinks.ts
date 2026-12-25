import { permalinkKodieren, istISO, istDatumsEingabe, istKanton, einerVon, type PermalinkSpec } from './permalink';
import type { ArbeitsrechtInput, LohnfortzahlungInput, SperrfristenInput } from '../types/legal';
import { istGueltigeArbeitstage } from './kuendigungsfristProbezeit';
import { PHASEN as ZPO_PHASEN, PRESETS as ZPO_PRESETS } from './zpoPresets';
import { PHASEN_SCHKG, PRESETS_SCHKG } from './schkgPresets';

// ─── Geteilte Rechner-Permalink-Specs (FAHRPLAN-PRAXIS 1.3/2.1) ─────────────
//
// Hier liegen die Specs jener Rechner, deren Links auch VON ANDEREN Seiten
// vorbefüllt erzeugt werden (Prefill-Brücken, Etappe 2.1) — eine Spec, zwei
// Nutzer: die Form liest/teilt, die Quell-Seite baut den vorbefüllten Link
// (§5: dieselbe Kodierung an genau einer Stelle). Reine Infrastruktur (§3).

// ── ZPO-Fristenrechner ──────────────────────────────────────────────────────

export type ZpoLink = {
  ereignis: string; einheit: string; laenge: number; verfahren: string;
  kanton: string; fristnatur: string; zustellart?: string; modus?: string;
  gerichtshinweisStillstand?: boolean;
  erstreckungAn?: boolean; erstreckungLaenge?: number; erstreckungEinheit?: string;
  presetKey?: string; presetKeyAlt?: string; phase?: string;
};

export const ZPO_LINK_SPEC: PermalinkSpec<ZpoLink & Record<string, unknown>> = {
  ereignis: { p: 'e', typ: 'str', gueltig: istDatumsEingabe, leer: true },
  einheit: { p: 'u', typ: 'str', gueltig: einerVon('tage', 'wochen', 'monate', 'jahre') },
  laenge: { p: 'l', typ: 'num' }, // auch 0 und 1.5: Das Formular meldet den Fehler, statt still die Vorgabe zu zeigen
  verfahren: { p: 'v', typ: 'str', gueltig: einerVon('ordentlich', 'vereinfacht', 'familienrecht', 'klagefrist_klagebewilligung', 'schlichtung', 'summarisch', 'rechtsmittel_summarisch', 'bgg') },
  kanton: { p: 'k', typ: 'str', gueltig: istKanton },
  fristnatur: { p: 'n', typ: 'str', gueltig: einerVon('gesetzlich', 'gerichtlich') },
  zustellart: { p: 'z', typ: 'str', gueltig: einerVon('empfangsbestaetigung', 'gewoehnliche_post') },
  modus: { p: 'm', typ: 'str', gueltig: einerVon('bundesgericht', 'mindermeinung') },
  gerichtshinweisStillstand: { p: 'gh', typ: 'bool' },
  erstreckungAn: { p: 'ea', typ: 'bool' },
  erstreckungLaenge: { p: 'el', typ: 'num' },
  erstreckungEinheit: { p: 'eu', typ: 'str', gueltig: einerVon('tage', 'wochen') },
  // Gewählte Vorlage und Phase: Neuladen und geteilter Link zeigen denselben Stand. Nicht `p`: So heisst in der Adresse
  // auch das Fenster-Layout (usePaneLayout), das die Vorlage überschriebe. Links von vor dem 25.12.2026 tragen `p`.
  presetKey: { p: 'vl', typ: 'str', gueltig: einerVon(...ZPO_PRESETS.map((x) => x.key)) },
  presetKeyAlt: { p: 'p', typ: 'str', gueltig: einerVon(...ZPO_PRESETS.map((x) => x.key)) },
  phase: { p: 'ph', typ: 'str', gueltig: einerVon(...ZPO_PHASEN.map((x) => x.code)) },
};

/** Vorbefüllter Link in den ZPO-Fristenrechner (Brücke 2.1a). */
export function zpoFristenLink(teil: Partial<ZpoLink>): string {
  return '/rechner/zpo-fristen' + permalinkKodieren(ZPO_LINK_SPEC, teil as ZpoLink & Record<string, unknown>);
}

// ── SchKG-Fristenrechner ────────────────────────────────────────────────────
// Verbatim aus SchkgFristenForm.tsx hierher gehoben (FE-3, §6-verhaltens-
// neutral): der Preset-Index baut dieselben Links, die die Form liest/teilt.

export type SchkgLink = {
  ereignis: string; einheit: string; laenge: number; modus: string; fristnatur: string;
  kanton: string; ausloeser?: string; phase?: string; presetKey?: string; presetKeyAlt?: string; override?: string;
  hemmungAn?: boolean; hemmungVon?: string; hemmungBis?: string;
  hemmung2Von?: string; hemmung2Bis?: string; hemmungNorm?: string;
  rsAn?: boolean; rsVon?: string; rsBis?: string;
};

export const SCHKG_LINK_SPEC: PermalinkSpec<SchkgLink & Record<string, unknown>> = {
  ereignis: { p: 'e', typ: 'str', gueltig: istDatumsEingabe, leer: true },
  einheit: { p: 'u', typ: 'str', gueltig: einerVon('tage', 'monate', 'jahre') },
  laenge: { p: 'l', typ: 'num' }, // auch 0 und 1.5: Das Formular meldet den Fehler, statt still die Vorgabe zu zeigen
  // RL-19 / F2-05: Regime 'schkg_wechsel' (Wechselbetreibung mit Rechtsstillstand).
  modus: { p: 'm', typ: 'str', gueltig: einerVon('schkg_betreibungsferien', 'zpo_stillstand', 'kein', 'schkg_wechsel') },
  // Deklarierter Fix (FE-3-Befund 10.6.2026): Die Form kennt SECHS Natur-
  // Werte (types/schkg.ts) — die alte Dreier-Liste verwarf 'klagefrist'/
  // 'beschwerdefrist'/'ordnungsfrist' beim DEKODIEREN, Empfänger geteilter
  // Links sahen «Rechtsnatur: frist» samt falscher Warnlage.
  fristnatur: { p: 'n', typ: 'str', gueltig: einerVon('verwirkung', 'wartefrist', 'frist', 'klagefrist', 'beschwerdefrist', 'ordnungsfrist') },
  kanton: { p: 'k', typ: 'str', gueltig: istKanton },
  ausloeser: { p: 'a', typ: 'str' },
  phase: { p: 'ph', typ: 'str', gueltig: einerVon(...PHASEN_SCHKG.map((x) => x.code)) },
  presetKey: { p: 'vl', typ: 'str', gueltig: einerVon(...PRESETS_SCHKG.map((x) => x.key)) },
  presetKeyAlt: { p: 'p', typ: 'str', gueltig: einerVon(...PRESETS_SCHKG.map((x) => x.key)) }, // wie ZPO
  override: { p: 'o', typ: 'str', gueltig: einerVon('schkg_betreibungsferien', 'zpo_stillstand', 'kein', 'schkg_wechsel') },
  hemmungAn: { p: 'ha', typ: 'bool' },
  hemmungVon: { p: 'hv', typ: 'str', gueltig: istDatumsEingabe },
  hemmungBis: { p: 'hb', typ: 'str', gueltig: istDatumsEingabe },
  // RL-19 / F2-06: zweiter Stillstands-Zeitraum (Art. 188 Abs. 2 SchKG); nur
  // kodiert, wenn gesetzt — bestehende Links bleiben byte-gleich.
  hemmung2Von: { p: 'h2v', typ: 'str', gueltig: istDatumsEingabe },
  hemmung2Bis: { p: 'h2b', typ: 'str', gueltig: istDatumsEingabe },
  // Sichtbare Hemmungs-Regel, wenn nicht Art. 88/166 SchKG. Ohne `hn` gilt die Regel der Vorlage, nie eine aus
  // h2v/h2b erschlossene: Links von vor dem 25.12.2026 tragen dort auch verborgene Zeiträume.
  hemmungNorm: { p: 'hn', typ: 'str', gueltig: einerVon('art154', 'art188') },
  rsAn: { p: 'ra', typ: 'bool' },
  rsVon: { p: 'rv', typ: 'str', gueltig: istDatumsEingabe },
  rsBis: { p: 'rb', typ: 'str', gueltig: istDatumsEingabe },
};

// ── Allgemeiner Fristenrechner: Reiter «Rückwärts» und «Tage zwischen» ──────
// Der Reiter «Fristende» kodiert über fristQueryKodieren (lib/allgemeineFrist.ts).

export const ALLG_HILFE_LINK_SPEC: PermalinkSpec<Record<string, unknown>> = {
  tab: { p: 't', typ: 'str', gueltig: einerVon('rueckwaerts', 'zwischen') },
  stichtag: { p: 'st', typ: 'str', gueltig: istDatumsEingabe, leer: true },
  laenge: { p: 'sl', typ: 'num' },
  einheit: { p: 'su', typ: 'str', gueltig: einerVon('tage', 'wochen', 'monate', 'jahre') },
  verschiebung: { p: 'sv', typ: 'str', gueltig: einerVon('keine', 'vorverlegen') },
  kanton: { p: 'k', typ: 'str', gueltig: istKanton },
  regime: { p: 'sr', typ: 'str', gueltig: einerVon('stpo') }, // «Rückwärts» nennt die gewählte Fristart StPO
  von: { p: 'zv', typ: 'str', gueltig: istDatumsEingabe, leer: true },
  bis: { p: 'zb', typ: 'str', gueltig: istDatumsEingabe, leer: true },
};

// ── Kündigungs-/Sperrfristen-Rechner ────────────────────────────────────────

const SPERR_TYPEN_GUELTIG = new Set(['krankheit_unfall', 'schwangerschaft', 'mutterschaftsurlaub_verlaengert', 'zusatzurlaub_tod_elternteil', 'urlaub_tod_mutter', 'militaer_zivil', 'hilfsaktion', 'betreuungsurlaub', 'dienst_vorgesetzter']);

export const KSP_LINK_SPEC: PermalinkSpec<SperrfristenInput & Record<string, unknown>> = {
  vertragsbeginn: { p: 'vb', typ: 'str', gueltig: istDatumsEingabe, leer: true },
  zugangKuendigung: { p: 'z', typ: 'str', gueltig: istDatumsEingabe, leer: true },
  kuendigendePartei: { p: 'kp', typ: 'str', gueltig: einerVon('arbeitgeber', 'arbeitnehmer') },
  probezeitMonate: { p: 'pm', typ: 'num' },
  abweichendeFristMonate: { p: 'af', typ: 'num' },
  abweichendeFristFormGueltig: { p: 'ag', typ: 'bool' },
  abweichendeFristQuelleGAV: { p: 'aq', typ: 'bool' },
  kuendigungsterminMonatsende: { p: 'me', typ: 'bool' },
  vaterschaftsurlaubResttage: { p: 'vu', typ: 'num' },
  // RL-16b: Arbeitstage der Woche (0 = So … 6 = Sa) für Art. 335b Abs. 3 OR.
  arbeitstageWoche: { p: 'at', typ: 'json', gueltig: istGueltigeArbeitstage },
  sperrereignisse: {
    p: 'se', typ: 'json',
    // Der Editor kennt keine Höchstzahl: Eine Grenze von 20 verwarf beim Empfänger still ALLE
    // Ereignisse, das Ergebnis des Links war ein anderes (RV-160).
    gueltig: (v): boolean => Array.isArray(v) && v.length <= 1000 && v.every((e) =>
      e && typeof e === 'object'
      && SPERR_TYPEN_GUELTIG.has((e as { typ?: string }).typ ?? '')
      && [(e as { von?: string }).von, (e as { bis?: string }).bis].every((x) => x === '' || istDatumsEingabe(x ?? 'fehlt'))), // '' = geleertes Feld
  },
};

/** Reiter «Lohnfortzahlung» (FAHRPLAN-PRAXIS 1.3). */
export const LF_LINK_SPEC: PermalinkSpec<LohnfortzahlungInput & Record<string, unknown>> = {
  vertragsbeginn: { p: 'vb', typ: 'str', gueltig: istDatumsEingabe, leer: true },
  verhinderungBeginn: { p: 'a', typ: 'str', gueltig: istDatumsEingabe, leer: true },
  verhinderungsgrund: { p: 'g', typ: 'str', gueltig: einerVon('krankheit', 'unfall', 'schwangerschaft', 'dienst', 'amt', 'uebrige') },
  verhinderungEnde: { p: 've', typ: 'str', gueltig: istDatumsEingabe },
  arbeitsunfaehigkeitProzent: { p: 'au', typ: 'num' },
  pensumProzent: { p: 'pp', typ: 'num' },
  kanton: { p: 'k', typ: 'str', gueltig: istKanton },
  ktgGleichwertigVorhanden: { p: 'kt', typ: 'bool' },
  monatslohnBrutto: { p: 'ml', typ: 'num', gueltig: (n) => n >= 0 },
  // B3/B4-Fix 10.6.2026 (SHK-Abgleich): Vorabsenzen-Verrechnung + AV-Ende-Kappung
  bereitsBezogeneTageImDienstjahr: { p: 'bz', typ: 'num' },
  arbeitsverhaeltnisEnde: { p: 'ave', typ: 'str', gueltig: istDatumsEingabe },
  // Rechnen mit und fehlten in der Adresse; nur kodiert, wenn erfasst — übrige Links bleiben byte-gleich.
  vereinbarteKuendigungsfristMonate: { p: 'kf', typ: 'num' },
  anrechenbareVordienstzeitMonate: { p: 'vd', typ: 'num' },
  befristetFest: { p: 'bf', typ: 'bool' },
  dreizehnterMonatslohn: { p: 'dm', typ: 'bool' },
  ktgKriterien: { p: 'kk', typ: 'json', gueltig: (v) => !!v && !Array.isArray(v) && Object.values(v).every((x) => typeof x === 'number' || typeof x === 'boolean') },
};

/** Reiter «Kombiniert»: die Eingaben beider Reiter, damit Teil A gleich rechnet wie Reiter A. */
export const KOMBI_LINK_SPEC: PermalinkSpec<ArbeitsrechtInput & Record<string, unknown>> = {
  ...(KSP_LINK_SPEC as PermalinkSpec<ArbeitsrechtInput & Record<string, unknown>>),
  ...(LF_LINK_SPEC as PermalinkSpec<ArbeitsrechtInput & Record<string, unknown>>),
};

/** Vorbefüllter Link in den Kündigungs-/Sperrfristen-Rechner (Brücke 2.1c).
 *  Der Rechner lebt als Tab «B+C» unter /rechner/kuendigung (Hash-Vorauswahl). */
export function sperrfristenLink(teil: Partial<SperrfristenInput>): string {
  const q = permalinkKodieren(KSP_LINK_SPEC, teil as SperrfristenInput & Record<string, unknown>);
  return '/rechner/kuendigung' + q + '#kuendigung';
}

// ── Fristenspiegel (FAHRPLAN-PRAXIS 3.1b/3.1c) ─────────────────────────────

import type { VermieterkuendigungSpiegelInput } from './fristenspiegel/vermieterkuendigung';
import type { ZivilentscheidSpiegelInput } from './fristenspiegel/zivilentscheid';
import type { KlagebewilligungSpiegelInput } from './fristenspiegel/klagebewilligung';
import type { ErbgangSpiegelInput } from './fristenspiegel/erbgang';

type FspFelder = { ereignis: string }
  & Partial<VermieterkuendigungSpiegelInput>
  & Partial<ZivilentscheidSpiegelInput>
  & Partial<KlagebewilligungSpiegelInput>
  & Partial<ErbgangSpiegelInput>;

export const FSP_LINK_SPEC: PermalinkSpec<FspFelder & Record<string, unknown>> = {
  ereignis: { p: 'ev', typ: 'str', gueltig: einerVon('vermieterkuendigung', 'zivilentscheid', 'zahlungsbefehl', 'klagebewilligung', 'erbgang', 'agkuendigung') },
  kanton: { p: 'k', typ: 'str', gueltig: istKanton },
  // A.4 Vermieter-Kündigung
  zugang: { p: 'z', typ: 'str', gueltig: istDatumsEingabe },
  objekt: { p: 'o', typ: 'str', gueltig: einerVon('wohnung', 'geschaeftsraum') },
  kuendigungsart: { p: 'a', typ: 'str', gueltig: einerVon('ordentlich', 'zahlungsverzug', 'pflichtverletzung', 'wichtige_gruende') },
  // A.1 Zivilentscheid (3.1c)
  zustellung: { p: 'zu', typ: 'str', gueltig: istDatumsEingabe },
  vermoegensrechtlich: { p: 'vr', typ: 'bool' },
  streitwertCHF: { p: 'sw', typ: 'num', gueltig: (n) => Number.isFinite(n) && n >= 0 },
  verfahren: { p: 'vf', typ: 'str', gueltig: einerVon('ordentlich_vereinfacht', 'summarisch') },
  familienSummarsache: { p: 'fs', typ: 'bool' },
  mietOderArbeit: { p: 'ma', typ: 'bool' },
  nurDispositiv: { p: 'nd', typ: 'bool' },
  // A.7 Klagebewilligung · A.6 Erbgang (3.1d)
  mietOderPacht: { p: 'mp', typ: 'bool' },
  erbenstellung: { p: 'es', typ: 'str', gueltig: einerVon('gesetzlich', 'eingesetzt') },
};

// S-5c 10.6.2026: fristenspiegelLink() entfernt — der eigenständige
// Fristenspiegel ist aufgelöst; FSP_LINK_SPEC bleibt als gemeinsame
// Kodierung der EreignisFristen-Blöcke und des Link-Erbe-Redirects (§5/§8).

// ── BGer-Rechtsweg (FAHRPLAN-BGER-RECHTSWEG; Brücken aus den drei
// Rechtsmittel-Fahrplänen Zivil/SchKG/Straf, Auftrag David 11.6.2026) ───────
// Aus BgerRechtswegForm.tsx hierher gehoben (§6-verhaltensneutral, gleiche
// Parameter): die Form liest/teilt, die Fahrpläne bauen vorbefüllte Links.

export type BgerLink = {
  weg: string; zivilGebiet?: string; objekt?: string; art93?: string;
  wdBetrag?: number; wdPeriode?: string; wdDauer?: string; wdJahre?: number;
  vermoegensrechtlich?: boolean; streitwert?: number;
  vorsorglich?: boolean; eheschutz?: boolean; einzigeInstanz?: boolean;
  konkursrichter?: boolean; schiedsgericht?: boolean; markenwiderspruch?: boolean; hkue?: boolean;
  wechsel?: boolean; sonderfall?: string; eroeffnung?: string; kanton?: string;
};

export const BGER_LINK_SPEC: PermalinkSpec<BgerLink & Record<string, unknown>> = {
  weg: { p: 'w', typ: 'str', gueltig: einerVon('zivil', 'schkg_aufsicht', 'straf', 'verwaltung') },
  zivilGebiet: { p: 'g', typ: 'str', gueltig: einerVon('schuldrecht', 'arbeit', 'miete', 'versicherungsvertrag', 'haftpflicht', 'uwg', 'immaterialgueter', 'rechtsoeffnung', 'schkg_uebrig', 'personenrecht', 'familienrecht', 'erbrecht', 'sachenrecht', 'baeuerliches_bodenrecht') },
  objekt: { p: 'o', typ: 'str', gueltig: einerVon('endentscheid', 'teilentscheid', 'zwischen_zustaendigkeit_ausstand', 'zwischen_anderer') },
  art93: { p: 'z', typ: 'str', gueltig: einerVon('offen', 'nachteil', 'ersparnis', 'keine') },
  // Wiederkehrende Leistung (Art. 51 Abs. 4 BGG): aktiv, sobald `wdDauer` gesetzt ist.
  wdDauer: { p: 'wd', typ: 'str', gueltig: einerVon('unbestimmt', 'bestimmt', 'leibrente') },
  wdBetrag: { p: 'wl', typ: 'num', gueltig: (n) => Number.isFinite(n) && n >= 0 },
  wdPeriode: { p: 'wp', typ: 'str', gueltig: einerVon('monat', 'jahr') },
  wdJahre: { p: 'wj', typ: 'num', gueltig: (n) => Number.isFinite(n) && n > 0 },
  vermoegensrechtlich: { p: 'v', typ: 'bool' },
  streitwert: { p: 's', typ: 'num', gueltig: (n) => Number.isFinite(n) && n >= 0 },
  vorsorglich: { p: 'vm', typ: 'bool' },
  eheschutz: { p: 'eh', typ: 'bool' },
  einzigeInstanz: { p: 'ei', typ: 'bool' },
  konkursrichter: { p: 'kr', typ: 'bool' },
  schiedsgericht: { p: 'sg', typ: 'bool' },
  markenwiderspruch: { p: 'mw', typ: 'bool' },
  hkue: { p: 'hk', typ: 'bool' },
  wechsel: { p: 'wb', typ: 'bool' },
  // 'stimmrechtssache' nachgezogen (Bug-Check 11.6.2026 MITTEL: der Wächter
  // kannte den neuen Wert nicht — geteilte Links fielen still auf 'keiner'
  // zurück und zeigten das Fristende MIT Stillstand, bis 32 Tage zu spät).
  sonderfall: { p: 'sf', typ: 'str', gueltig: einerVon('keiner', 'rechtshilfe_amtshilfe', 'abstimmung', 'nationalratswahl', 'stimmrechtssache', 'beschaffung') },
  eroeffnung: { p: 'e', typ: 'str', gueltig: istISO },
  kanton: { p: 'k', typ: 'str', gueltig: istKanton },
};

/** Vorbefüllter Link in den BGer-Rechtsweg-Rechner. */
export function bgerRechtswegLink(teil: Partial<BgerLink>): string {
  return '/rechner/bgg-fristen' + permalinkKodieren(BGER_LINK_SPEC, teil as BgerLink & Record<string, unknown>);
}
