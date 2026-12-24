import { useEffect, useState } from 'react';
import { BeruehrtRahmen, Checkbox, EckdatenKachel, FehlerBox, Field, inputCls } from '../vorlagen/ui';
import { NormText } from '../NormText';
import { ErgebnisBlock } from '../ErgebnisBlock';
import { Tabs } from '../ui/Tabs';
import { Link } from 'react-router-dom';
import {
  allgemeineFristErgebnis, tageZwischen, ALLG_FRIST_HINWEIS,
  rueckwaertsErgebnis, zustellHinweis, fristQueryKodieren, fristQueryLesen, mechanikPresetsFuer, mechanikPresetQuery, MECHANIK_PRESETS,
  type AllgFristInput, type AllgFristResult, type Einheit, type FristArt, type RueckVerschiebung, type ZustellArt,
} from '../../lib/allgemeineFrist';
import { FAM_STATUS_PRESETS, famPresetPatch, type FamStatusPreset } from '../../lib/famStatusPresets';
import type { Berechnungsergebnis, Kanton } from '../../types/legal';
import type { PdfDocConfig } from '../../lib/pdf/pdfModel';
import { ErgebnisAnzeige } from '../ErgebnisAnzeige';
import { FristenKalender } from '../FristenKalender';
import { DatumsFeld } from '../DatumsFeld';
import { ErgebnisExport } from '../ErgebnisExport';
import { BegruendungSlot } from '../BegruendungSlot';
import { fristbeginnZusatz } from '../../lib/begruendung';
import { IcsExportButton } from '../IcsExportButton';
import { PflichtDisclaimer } from '../PflichtDisclaimer';
import { KANTONE } from '../../lib/kantone';
import { getStandardKanton } from '../../lib/einstellungen';
import { usePaneKlasse } from '../layout/PaneKontext';
import { FERIEN_OPTIONEN, KANTON_ANKNUEPFUNG, type EinfacheFristMeldung } from './einfacheFristTexte';

// ─── Allgemeiner Fristenrechner (Free) – UI ─────────────────────────────────
// Reine Darstellung; sämtliche Rechtsregeln liegen in lib/allgemeineFrist.ts.
// Zwei Tabs: «Fristende berechnen» (Hauptmodus) und das rein informative
// Hilfsmittel «Tage zwischen zwei Daten» (ohne Rechtsbezug, Auftrag §4).

const DISCLAIMER =
  'Automatisierte Orientierungsberechnung nach Art. 77/78 OR – keine Rechtsberatung. ' +
  'Der Rechner ermittelt das Fristende ab dem eingegebenen Startdatum; den Fristbeginn ' +
  '(z. B. Zustellfiktionen) bestimmt er nicht. Verfahrensspezifische Stillstände ' +
  '(Gerichts-/Betreibungsferien) berücksichtigt er nicht.';

const EINHEITEN: { code: Einheit; label: string }[] = [
  { code: 'tage', label: 'Tage' },
  { code: 'wochen', label: 'Wochen' },
  { code: 'monate', label: 'Monate' },
  { code: 'jahre', label: 'Jahre' },
];

type State = Omit<AllgFristInput, 'kanton'> & { kanton: Kanton };

const DEFAULTS: State = {
  start: '2026-06-05', laenge: 30, einheit: 'tage',
  wochenendeVerschieben: true, feiertageVerschieben: true, kanton: 'ZH',
  fristart: 'gesetzlich',
};

// RL-24/F1-02: Regime-Wahl (Art. 78 Abs. 1 OR vs. SR 173.110.3) — Rechtsregel
// in lib/allgemeineFrist.ts, hier nur Beschriftung (§3).
// RV-103: dritte Wahl «Strafprozessuale Frist (StPO)» = fristart 'gesetzlich' + kontext 'stpo'
// (Art. 90 Abs. 2 StPO). EIN Feld statt zweier verhindert die Kombination stpo+vertraglich.
type Regime = FristArt | 'stpo';
const FRISTARTEN: { code: Regime; label: string }[] = [
  { code: 'gesetzlich', label: 'Gesetzliche oder behördliche Frist' },
  { code: 'vertraglich', label: 'Vertragsfrist / Erfüllungstag' },
  { code: 'stpo', label: 'Strafprozessuale Frist (StPO)' },
];

// Der StPO-Modus nennt Art. 90 StPO statt Art. 77/78 OR (Rechtsgrundlage steht in der Engine; hier nur Beschriftung, §3).
const DISCLAIMER_STPO =
  'Automatisierte Orientierungsberechnung nach Art. 90 StPO – keine Rechtsberatung. ' +
  'Der Rechner ermittelt das Fristende ab dem eingegebenen Startdatum; den Fristbeginn ' +
  '(z. B. Zustellfiktionen) bestimmt er nicht. Im Strafverfahren gibt es keine Gerichtsferien (Art. 89 Abs. 2 StPO).';

// Mechanik-Presets seit FE-3 in lib/allgemeineFrist.ts (MECHANIK_PRESETS) —
// der Preset-Index des Tagerechners listet sie von dort (§5).

type Dauer = { laenge: number; einheit: Einheit };

/** Womit ein Voll-Formular gerade rechnet. `regime`: Name des Regimes; `dauer` als Text, wenn das Preset
 *  zwei Fristen rechnet; `endeISO` fehlt, solange nichts gerechnet wird. */
export type HierGerechnet = {
  regime: string; start: string; dauer: Dauer | string; kanton: Kanton; endeISO?: string;
  /** Weitere Angaben, die nur dieses Formular kennt und mitrechnet (z. B. Rechtsstillstand). */
  zusaetzlich: string[];
};

const EINZAHL: Record<Einheit, string> = { tage: 'Tag', wochen: 'Woche', monate: 'Monat', jahre: 'Jahr' };
const dauerText = ({ laenge, einheit }: Dauer) => `${laenge} ${laenge === 1 ? EINZAHL[einheit] : EINHEITEN.find((e) => e.code === einheit)?.label}`;

/** Gewählte Frist-Vorlage: `dauer` nur, wenn sie eine Länge festlegt; `regime` = was sie zu Fristart und Verschiebung festlegt. */
type RegimeFelder = Partial<Pick<State, 'kontext' | 'fristart' | 'wochenendeVerschieben' | 'feiertageVerschieben'>>;
type Vorlage = { key: string; dauer?: Dauer; regime: RegimeFelder; fam?: FamStatusPreset };
/** Legt `regime` etwas anders fest, als es in `stand` gilt? */
const weichtAb = (regime: RegimeFelder, stand: RegimeFelder) =>
  (Object.keys(regime) as (keyof RegimeFelder)[]).some((k) => regime[k] !== stand[k]);
const mechanikVorlage = ({ key, patch: { laenge, einheit, ...regime } }: (typeof MECHANIK_PRESETS)[number]): Vorlage => ({
  key, ...(laenge ? { dauer: { laenge, einheit: einheit! } } : {}),
  // Ohne Verschiebung ist mit Art. 90 Abs. 2 StPO unvereinbar (mechanikPresetsFuer).
  regime: regime.wochenendeVerschieben ? regime : { ...regime, kontext: 'allgemein' },
});
// RV-103: Fach-Presets sind gesetzliche OR/ZGB-Fristen, darum Kontext Standard und Fristart «gesetzlich». RL-24/R5-06: Verschiebung aus famPresetPatch.
const famVorlage = (p: FamStatusPreset): Vorlage => {
  const { laenge, einheit, ...verschiebung } = famPresetPatch(p);
  return { key: p.key, dauer: { laenge, einheit }, regime: { ...verschiebung, kontext: 'allgemein', fristart: 'gesetzlich' }, fam: p };
};
/** Art. 90 Abs. 2 StPO zwingend: gesetzliche Frist, beide Verschiebungen an. Der einfache Rechner rechnet auch ohne StPO so. */
const REGIME_GESETZLICH = { fristart: 'gesetzlich', wochenendeVerschieben: true, feiertageVerschieben: true } as const;

/** RV-104: Was hier anders gerechnet wird als im einfachen Rechner oben, steht sichtbar da — aus dem Vergleich der
 *  Werte, nicht aus der Bedienfolge abgeleitet (so kann keine Folge still abweichen). Alle drei Reiter. */
export function AbweichungVonOben({ live, obenLeer, vorweg, hier, stattKanton, endeObenISO }: {
  live: EinfacheFristMeldung;
  /** Oben steht gerade kein Ergebnis (z. B. leere Dauer): `live` ist dann die letzte GÜLTIGE Eingabe, kein Vergleichswert. */
  obenLeer: boolean;
  vorweg: string[];
  hier: Omit<HierGerechnet, 'regime'>;
  stattKanton?: string;
  /** Fristende oben; verglichen nur, wenn sonst nichts abweicht (weitere Angaben des Formulars, z. B. Hemmung). */
  endeObenISO?: string;
}) {
  if (obenLeer) {
    return (
      <p className="lc-notice text-body-s">
        Im einfachen Rechner oben ist die Eingabe unvollständig oder ungültig; dort wird nichts gerechnet. Hier gilt,
        was in diesem Formular steht.
      </p>
    );
  }
  const datum = (iso: string) => iso.split('-').reverse().join('.') || 'kein gültiges Datum';
  const text = (d: HierGerechnet['dauer']) => (typeof d === 'string' ? d
    : Number.isInteger(d.laenge) && d.laenge > 0 ? dauerText(d) : 'keine gültige Dauer');
  const { werte } = live;
  const teile = [...vorweg];
  if (hier.start !== werte.start) teile.push(`Datum oben ${datum(werte.start)}, hier ${datum(hier.start)}`);
  if (text(hier.dauer) !== text(werte)) teile.push(`Dauer oben ${text(werte)}, hier ${text(hier.dauer)}`);
  if (stattKanton) teile.push(stattKanton);
  else if (hier.kanton !== werte.kanton) teile.push(`Kanton oben ${werte.kanton}, hier ${hier.kanton}`);
  if (teile.length === 0 && endeObenISO && hier.endeISO && hier.endeISO !== endeObenISO) {
    teile.push(`Fristende oben ${datum(endeObenISO)}, hier ${datum(hier.endeISO)}${
      hier.zusaetzlich.length ? ` (hier zusätzlich berücksichtigt: ${hier.zusaetzlich.join(', ')})` : ''}`);
  }
  if (teile.length === 0) return null;
  return (
    <p className="lc-notice text-body-s">
      Abweichend vom einfachen Rechner oben: {teile.join('; ')}. Hier gilt, was in diesem Formular steht.
    </p>
  );
}

export function AllgemeineFristForm({ live, obenLeer = false, onEigeneStpo, eigeneStpo = false }: {
  /** Live-Brücke des Tagerechners (Auftrag David 1.9.2026): die Werte des
   *  einfachen Rechners oben, damit der Rechenweg automatisch mitrechnet.
   *  `beruehrt`: die mit DIESER Meldung geänderten Felder. */
  live?: EinfacheFristMeldung;
  /** Oben steht gerade kein Ergebnis (`live` ist dann überholt). */
  obenLeer?: boolean;
  /** RV-104: meldet dem Tagerechner, ob hier von Hand oder per Link «StPO» gewählt ist … */
  onEigeneStpo?: (stpo: boolean) => void;
  /** … und erhält diese Wahl zurück, wenn ein Preset aus der Suche das Formular neu montiert (wie beim Chip). */
  eigeneStpo?: boolean;
} = {}) {
  const pk = usePaneKlasse();
  const [tab, setTab] = useState<'frist' | 'rueckwaerts' | 'zwischen'>('frist');
  // Preset-Index-Links: Fach-Preset (fp=) oder genau die Query eines Mechanik-Presets — dieselbe Wirkung wie der Chip.
  const [vorlage, setVorlage] = useState<Vorlage | null>(() => {
    try {
      const { search } = window.location;
      const fam = FAM_STATUS_PRESETS.find((p) => p.key === new URLSearchParams(search).get('fp'));
      const mechanik = MECHANIK_PRESETS.find((p) => mechanikPresetQuery(p.patch) === search);
      return fam ? famVorlage(fam) : mechanik ? mechanikVorlage(mechanik) : null;
    } catch { return null; }
  });
  // Permalink (P1.4): Eingaben werden beim ersten Render deterministisch aus der URL rekonstruiert (Lazy-Initializer
  // statt Effekt). Was ein Mechanik-Preset setzt, steht schon in `vorlage`.
  const [ausLink] = useState((): Partial<AllgFristInput> => {
    try { return vorlage && !vorlage.fam ? {} : fristQueryLesen(window.location.search) ?? {}; } catch { return {}; }
  });
  // Eigene Werte dieses Formulars: Permalink vor Standard-Kanton (Einstellungen) vor Beispielwerten.
  const [felder, setFelder] = useState<State>(() => ({
    ...DEFAULTS, kanton: getStandardKanton(), ...ausLink, ...(eigeneStpo ? { ...REGIME_GESETZLICH, kontext: 'stpo' as const } : {}),
  }));
  // Welche davon hier von Hand oder per Link gesetzt sind (nie der blosse Beispielwert).
  const [eigen, setEigen] = useState(() => ({
    start: ausLink.start !== undefined, kanton: ausLink.kanton !== undefined,
    laenge: !vorlage && ausLink.laenge !== undefined, einheit: !vorlage && ausLink.laenge !== undefined,
    regime: eigeneStpo || ausLink.wochenendeVerschieben !== undefined,
  }));
  // RV-104: Ein eigener Wert gilt, bis DASSELBE Feld oben geändert wird (Sync während des Renderns, Muster
  // «adjusting state»). Länge und Einheit sind dabei EIN Feld: die Dauer.
  const [letzterLive, setLetzterLive] = useState(live);
  if (live && live !== letzterLive) {
    setLetzterLive(live);
    const neu = (...k: EinfacheFristMeldung['beruehrt']) => k.some((x) => live.beruehrt.includes(x));
    // «Keine Ferien» lässt die Vertragsfrist stehen (auch Art. 77/78 OR); ZPO/SchKG/VwVG/BGG kennt dieses Formular nicht.
    const regimeNeu = live.ferien !== letzterLive?.ferien
      && (felder.kontext === 'stpo' ? live.ferien === 'keine' : live.ferien === 'stpo');
    setEigen({
      start: eigen.start && !neu('start'), kanton: eigen.kanton && !neu('kanton'),
      laenge: eigen.laenge && !neu('laenge', 'einheit'), einheit: eigen.einheit && !neu('laenge', 'einheit'),
      regime: eigen.regime && !regimeNeu,
    });
  }
  // Was hier gilt: Frist-Vorlage, soweit sie es festlegt, sonst eigener Wert, sonst der einfache Rechner oben. Eine
  // Vorlage ist nur gewählt, solange genau sie gerechnet wird: Wer hier etwas ändert, das sie festlegt, löst sie (`vonHand`).
  const ohneVorlage: State = {
    ...felder,
    ...(live && !eigen.start ? { start: live.werte.start } : {}),
    ...(live && !eigen.kanton ? { kanton: live.werte.kanton } : {}),
    ...(live && !eigen.laenge ? { laenge: live.werte.laenge } : {}),
    ...(live && !eigen.einheit ? { einheit: live.werte.einheit } : {}),
    ...(live && !eigen.regime ? { ...REGIME_GESETZLICH, kontext: live.ferien === 'stpo' ? 'stpo' : 'allgemein' } : {}),
  };
  const form: State = { ...ohneVorlage, ...vorlage?.dauer, ...vorlage?.regime };
  const set = (k: 'start' | 'kanton', v: string) => { setFelder((f) => ({ ...f, [k]: v })); setEigen((e) => ({ ...e, [k]: true })); };
  /** Dauer oder Regime von Hand. Legt die Frist-Vorlage das Geänderte fest, ist sie damit abgewählt; ihre übrigen Werte
   *  bleiben als eigene Eingaben stehen (das Regime nur, wenn ohne die Vorlage ein anderes gälte). */
  const vonHand = (neu: Partial<Dauer> & RegimeFelder) => {
    const inDauer = 'laenge' in neu || 'einheit' in neu;
    const loest = !!vorlage && (inDauer ? !!vorlage.dauer : weichtAb(vorlage.regime, { ...form, ...neu }));
    const dauer = inDauer || (loest && !!vorlage.dauer);
    const regime = !inDauer || (loest && weichtAb(vorlage.regime, ohneVorlage));
    const { laenge, einheit, kontext, fristart, wochenendeVerschieben, feiertageVerschieben } = form;
    setFelder((f) => ({
      ...f, ...(dauer ? { laenge, einheit } : {}), ...(regime ? { kontext, fristart, wochenendeVerschieben, feiertageVerschieben } : {}), ...neu,
    }));
    setEigen((e) => ({
      ...e, einheit: e.einheit || dauer, regime: e.regime || regime,
      // Nur die Einheit geändert, bevor oben etwas gilt: Die Länge ist weiter der Beispielwert und kommt noch von oben.
      laenge: e.laenge || (dauer && (loest || !!live || 'laenge' in neu)),
    }));
    if (loest) setVorlage(null);
  };
  /** Klick auf die gewählte Vorlage wählt sie ab: dann gilt wieder der einfache Rechner oben, eine vorher eigene Fristart bleibt. */
  const waehleVorlage = (v: Vorlage) => {
    if (vorlage?.key === v.key) { setVorlage(null); return; }
    setVorlage(v);
    if (v.dauer) setEigen((e) => ({ ...e, laenge: false, einheit: false }));
    else setFelder((f) => ({ ...f, einheit: 'tage' }));
  };
  const [von, setVon] = useState('2026-06-05');
  const [bis, setBis] = useState('2026-07-05');
  // P1.1 Rückwärtsmodus
  const [rueck, setRueck] = useState<{ stichtag: string; laenge: number; einheit: Einheit; verschiebung: RueckVerschiebung }>({
    stichtag: '2026-06-30', laenge: 20, einheit: 'tage', verschiebung: 'keine',
  });
  // P1.2 Zustell-Helfer (rein informativ)
  const [zustellArt, setZustellArt] = useState<ZustellArt | ''>('');
  const famHinweis = vorlage?.fam ? `${vorlage.fam.norm}: ${vorlage.fam.info}` : null;
  const [zustellDatum, setZustellDatum] = useState('');

  // RV-103: StPO-Modus (Art. 90 Abs. 2 StPO) — Anzeige-Weiche; gerechnet wird in lib/allgemeineFrist.ts.
  const stpo = form.kontext === 'stpo';
  // RV-104: Ohne die gewählte Vorlage gälte hier die StPO — die Umstellung steht sichtbar da.
  const vorlageGegenStpo = !stpo && ohneVorlage.kontext === 'stpo';
  const stpoEigen = felder.kontext === 'stpo' && eigen.regime;
  useEffect(() => {
    onEigeneStpo?.(stpoEigen);
    return () => onEigeneStpo?.(false);
  }, [onEigeneStpo, stpoEigen]);
  const waehleRegime = (r: Regime) => vonHand(r === 'stpo'
    ? { ...REGIME_GESETZLICH, kontext: 'stpo' } : { fristart: r, kontext: 'allgemein' });
  // Art. 142 Abs. 1bis ZPO (Gerichtsort) ist auf Strafverfahren nicht übertragbar: «A-Post Plus» entfällt dort.
  const zustellWahl: ZustellArt | '' = stpo && zustellArt === 'apostplus' ? '' : zustellArt;
  const frist = stpo
    ? { titel: 'Strafprozessuale Frist (Art. 90 StPO)', norm: 'Art. 90 StPO' }
    : { titel: 'Allgemeine Frist (Art. 77/78 OR)', norm: 'Art. 77/78 OR' };

  // RV-104: Regime-Teil des Abweichungs-Hinweises (Werte vergleicht AbweichungVonOben).
  const vorweg: string[] = [];
  if (live && live.ferien !== (stpo ? 'stpo' : 'keine')) {
    vorweg.push(`oben «${FERIEN_OPTIONEN.find((o) => o.code === live.ferien)!.label}», hier ${frist.norm}`);
  }
  if (form.fristart === 'vertraglich') vorweg.push('hier Vertragsfrist (Samstag verschiebt nicht)');

  // P1.3 Validierung (sichtbare Meldungen statt stillem Verhalten)
  const fehler: string[] = [];
  if (tab === 'frist') {
    if (!form.start) fehler.push('Startdatum angeben.');
    if (!Number.isInteger(form.laenge) || form.laenge <= 0) fehler.push('Fristlänge muss eine ganze Zahl grösser 0 sein.');
  }
  if (tab === 'rueckwaerts') {
    if (!rueck.stichtag) fehler.push('Stichtag angeben.');
    if (!Number.isInteger(rueck.laenge) || rueck.laenge <= 0) fehler.push('Fristlänge muss eine ganze Zahl grösser 0 sein.');
  }
  const bisVorVon = tab === 'zwischen' && von && bis && bis < von;

  // Live-Berechnung (rein; Fehler → keine Anzeige)
  const ergebnis: (Berechnungsergebnis & { resultat: AllgFristResult }) | null =
    (() => { try { return allgemeineFristErgebnis(form); } catch { return null; } })();

  const rueckErgebnis: (Berechnungsergebnis & { resultat: AllgFristResult }) | null =
    (() => {
      try {
        return rueckwaertsErgebnis({ ...rueck, feiertageBeruecksichtigen: rueck.verschiebung === 'vorverlegen', kanton: form.kanton });
      } catch { return null; }
    })();

  const zustell = (() => {
    if (!zustellWahl || !zustellDatum) return null;
    try { return zustellHinweis(zustellWahl, zustellDatum, form.kanton); } catch { return null; }
  })();

  const zwischen: { kalendertage: number; werktageMoFr: number } | null =
    (() => { try { return tageZwischen(von, bis); } catch { return null; } })();

  // FAHRPLAN-PRAXIS 1.2: Mandats-Referenz für den PDF-Kopf (optional).
  const [aktenzeichen, setAktenzeichen] = useState('');
  const pdfConfig: PdfDocConfig = {
    aktenzeichen: aktenzeichen.trim() || undefined,
    title: stpo ? 'Strafprozessuale Frist' : 'Allgemeine Frist',
    rechtsgrundlage: `Berechnung nach ${frist.norm}`,
    domain: 'allgemeine-frist',
    fileBase: 'Fristenrechner',
    inputs: {
      'Startdatum (Ereignis)': form.start.split('-').reverse().join('.'),
      'Fristlänge': dauerText(form),
      'Fristart': FRISTARTEN.find((f) => f.code === (stpo ? 'stpo' : form.fristart ?? 'gesetzlich'))!.label,
      'Wochenenden verschieben': form.wochenendeVerschieben ? 'ja' : 'nein',
      'Feiertage verschieben': form.feiertageVerschieben ? `ja (${form.kanton})` : 'nein',
    },
    hero: ergebnis ? {
      hauptlabel: 'Fristende (24.00 Uhr)',
      hauptwert: ergebnis.resultat.endDatum,
      nebenwerte: [{ label: 'Wochentag', wert: ergebnis.resultat.endWochentag }],
      kontext: `${dauerText(form)} ab ${form.start.split('-').reverse().join('.')}`,
    } : undefined,
    sections: ergebnis ? [{ titel: frist.titel, ergebnis }] : [],
    disclaimer: stpo ? DISCLAIMER_STPO : DISCLAIMER,
  };

  return (
    <BeruehrtRahmen>
    <div className="space-y-6 lc-rechner-spalten">
      <PflichtDisclaimer
        kurz={stpo
          ? 'Fristende nach Art. 90 StPO ab dem eingegebenen Startdatum; den Fristbeginn (Zustellung) bestimmt der Rechner nicht.'
          : 'Fristende nach Art. 77/78 OR ab dem eingegebenen Startdatum; Fristbeginn (Zustellung) und verfahrensrechtliche Stillstände bestimmt der Rechner nicht.'}
        text={stpo ? DISCLAIMER_STPO : DISCLAIMER} />

      {/* Tabs: Hauptmodus + informatives Hilfsmittel */}
      <Tabs
        items={[
          { code: 'frist', label: 'Fristende berechnen' },
          { code: 'rueckwaerts', label: 'Rückwärts (spätester Tag)' },
          { code: 'zwischen', label: 'Tage zwischen zwei Daten' },
        ] as const}
        value={tab}
        onChange={setTab}
      />

      <FehlerBox fehler={fehler} />

      {tab === 'frist' ? (
        <>
          {/* P1.2 Zustell-/Zugangs-Helfer – REIN INFORMATIV, keine Subsumtion */}
          <details className="lc-card p-4">
            {/* W2·29-WERKBANK-REST S3 (25.9.2026): die Summary ist seit der
                App-weiten Regel eine Flex-Zeile (index.css, `details > summary`)
                — Text und Klammer-Span waren darum ZWEI Flex-Kinder mit je
                eigener Mindestbreite («ausgelöst?» + «Zustellberechnung)»),
                @320 zusammen 214 px in 200 (R8 a, bisher als «::marker»
                allowgelistet — gemessen: es gibt keinen Marker mehr). Ein
                gemeinsamer Span bricht als EIN Absatz um. Text unverändert. */}
            <summary className="cursor-pointer text-body-s font-medium text-ink-700">
              <span className="min-w-0">Wie wurde die Frist ausgelöst? <span className="text-ink-500 font-normal">(optionaler Hinweis-Helfer – keine verbindliche Zustellberechnung)</span></span>
            </summary>
            <div className={pk('mt-3 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end', 'mt-3 grid grid-cols-1 @4xl/pane:grid-cols-[1fr_1fr_auto] gap-3 items-end')}>
              <Field label="Zustellart">
                <select className={inputCls} value={zustellWahl} onChange={(e) => setZustellArt(e.target.value as ZustellArt | '')}>
                  <option value="">– wählen –</option>
                  <option value="uebergabe">Persönliche Übergabe / Empfang</option>
                  <option value="einschreiben">Einschreiben – erfolgloser Zustellversuch</option>
                  {!stpo && <option value="apostplus">Gewöhnliche Post / A-Post Plus</option>}
                </select>
              </Field>
              <Field label={zustellArt === 'einschreiben' ? 'Datum des Zustellversuchs' : 'Zustell-/Empfangsdatum'}>
                <DatumsFeld value={zustellDatum} onChange={setZustellDatum} className={inputCls} />
              </Field>
              {zustell && (
                <button type="button" className="lc-btn-outline lc-btn-sm mb-0.5"
                  onClick={() => set('start', zustell.vorschlagISO)}>
                  Vorschlag übernehmen: {zustell.vorschlagFmt}
                </button>
              )}
            </div>
            {stpo && (
              <p className="mt-3 text-body-s text-ink-600">
                «Gewöhnliche Post / A-Post Plus» wird im Strafverfahren nicht angeboten: Der Helfer wendet dafür
                Art. 142 Abs. 1bis ZPO (Feiertage am Gerichtsort) an; eine entsprechende Regel für die StPO ist nicht abgebildet.
              </p>
            )}
            {zustell && (
              <div className="mt-3 space-y-1.5">
                {zustell.hinweise.map((h, i) => <p key={i} className="text-body-s text-ink-600"><NormText text={h} /></p>)}
              </div>
            )}
          </details>

          {/* Presets */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="lc-overline lc-overline-soft">Frist-Vorlage:</span>
            {mechanikPresetsFuer(form.kontext).map((p) => (
              // A1 (GP RV-103): im StPO-Modus bleiben die mit Art. 90 Abs. 2 StPO vereinbaren Presets im
              // Kontext (kein stiller Wechsel nach OR); der Preset ohne Verschiebung wird dort gar nicht
              // angeboten (mechanikPresetsFuer).
              <button type="button" key={p.label} onClick={() => waehleVorlage(mechanikVorlage(p))} aria-pressed={vorlage?.key === p.key}
                title={p.info} className="lc-chip lc-chip-wahl lc-hover-akzent">{p.label}</button>
            ))}
          </div>
          {/* Fach-Presets Familienrecht & Status (gebaut 10.6.2026, Bauspez.
              recherche/familienrecht-klagen-vorlagen.md): fixe gesetzliche
              Fristen ohne Sonderregime — Länge/Einheit + ehrlicher Kontext
              (§8) im Tooltip und nach Wahl als Hinweis. */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="lc-overline lc-overline-soft">Familienrecht &amp; Status:</span>
            {FAM_STATUS_PRESETS.map((p) => (
              <button type="button" key={p.label} onClick={() => waehleVorlage(famVorlage(p))} aria-pressed={vorlage?.key === p.key}
                title={`${p.norm} — ${p.info}`} className="lc-chip lc-chip-wahl lc-hover-akzent">{p.label}</button>
            ))}
          </div>
          {vorlageGegenStpo && (
            <p className="lc-notice text-body-s">
              Umgestellt auf Art. 77/78 OR: Die gewählte Frist-Vorlage rechnet nicht nach der StPO.
              Für eine Frist im Strafverfahren unter «Fristart» wieder «Strafprozessuale Frist (StPO)» wählen.
              {live?.ferien === 'stpo' && !obenLeer && ' Der einfache Rechner oben rechnet weiter nach der StPO.'}
            </p>
          )}
          {live && (
            <AbweichungVonOben live={live} obenLeer={obenLeer} vorweg={vorweg}
              hier={{ start: form.start, dauer: form, kanton: form.kanton, zusaetzlich: [] }}
              stattKanton={form.feiertageVerschieben ? undefined
                : form.wochenendeVerschieben ? 'hier ohne Verschiebung bei Feiertagen' : 'hier ohne Verschiebung auf den nächsten Werktag'} />
          )}
          {famHinweis && (
            <p className="lc-notice text-body-s">{famHinweis}</p>
          )}
          {/* FE-4: deterministisches Abzweigungs-Signal (Einheit Jahre ohne
              gewählten Fach-Preset) — reiner Hinweis, keine Auto-Navigation. */}
          {form.einheit === 'jahre' && !famHinweis && (
            <p className="lc-notice text-body-s text-ink-600">
              Geht es um eine <span className="font-medium text-ink-900">Verjährungsfrist</span>?
              Dieser Rechner zählt nur Kalenderjahre – Unterbrechung (Art. 135 ff. OR) und
              Stillstand (Art. 134 OR) rechnet der{' '}
              <Link to="/rechner/verjaehrung"
                className="font-medium text-brass-700 hover:text-brass-600 lc-link whitespace-nowrap">
                Verjährungsrechner →
              </Link>
            </p>
          )}

          <div className={pk('grid grid-cols-1 sm:grid-cols-2 gap-4', 'grid grid-cols-1 @lg/pane:grid-cols-2 gap-4')}>
            <Field label="Startdatum (auslösendes Ereignis)" hint={stpo ? 'zählt nicht mit – dies a quo non computatur (Art. 90 Abs. 1 StPO)' : 'zählt nicht mit – dies a quo non computatur (Art. 77 OR)'}>
              <DatumsFeld value={form.start} onChange={(v) => set('start', v)} className={inputCls} />
            </Field>
            <div className="grid grid-cols-[7rem_1fr] gap-3">
              <Field label="Länge">
                {/* Feld leerbar: bei ungültigem/leerem Wert bleibt es LEER (statt
                    sichtbar auf «0» zu schnappen); die >0-Prüfung läuft über die
                    FehlerBox (fehler-Validierung oben) – konsistent zum Rückwärts-Tab,
                    statt im onChange hart auf 1 zu klammern. */}
                <input type="number" inputMode="decimal" min={1} step={1} className={inputCls + ' num'}
                  value={form.laenge > 0 ? form.laenge : ''}
                  aria-invalid={!Number.isInteger(form.laenge) || form.laenge <= 0}
                  onChange={(e) => vonHand({ laenge: Number(e.target.value) })} />
              </Field>
              <Field label="Einheit">
                <select className={inputCls} value={form.einheit} onChange={(e) => vonHand({ einheit: e.target.value as Einheit })}>
                  {EINHEITEN.map((e) => <option key={e.code} value={e.code}>{e.label}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Fristart" hint={stpo
              ? 'Art. 90 Abs. 2 StPO: Samstag, Sonntag und anerkannte Feiertage verschieben zwingend; keine Gerichtsferien (Art. 89 Abs. 2 StPO)'
              : 'Samstag verschiebt nur gesetzliche/behördliche Fristen (SR 173.110.3)'}>
              <select className={inputCls} value={stpo ? 'stpo' : form.fristart ?? 'gesetzlich'}
                onChange={(e) => waehleRegime(e.target.value as Regime)}>
                {FRISTARTEN.map((f) => <option key={f.code} value={f.code}>{f.label}</option>)}
              </select>
            </Field>
            <Field label="Fristende verschieben" hint={stpo ? 'zwingend – nicht abwählbar (Art. 90 Abs. 2 StPO)' : undefined}>
              <div className="space-y-1.5 pt-1">
                {/* Rechtlich EINE Operation «nächster Werktag»: Feiertage
                    implizieren die Wochenend-Verschiebung (gekoppelt) */}
                <Checkbox checked={form.wochenendeVerschieben || form.feiertageVerschieben} disabled={stpo}
                  onChange={(v) => vonHand({ wochenendeVerschieben: v, feiertageVerschieben: v && form.feiertageVerschieben })}
                  label={stpo
                    ? 'Samstag/Sonntag → nächster Werktag (Art. 90 Abs. 2 StPO)'
                    : form.fristart === 'vertraglich'
                      ? 'Sonntag → nächster Werktag (Art. 78 OR)'
                      : 'Samstag/Sonntag → nächster Werktag (Art. 78 OR; SR 173.110.3)'} />
                <Checkbox checked={form.feiertageVerschieben} disabled={stpo}
                  onChange={(v) => vonHand({ feiertageVerschieben: v, wochenendeVerschieben: form.wochenendeVerschieben || v })}
                  label={stpo
                    ? 'zusätzlich vom Bundes- oder kantonalen Recht anerkannte Feiertage (Art. 90 Abs. 2 StPO)'
                    : 'zusätzlich gesetzliche Feiertage (kantonal)'} />
              </div>
            </Field>
            {form.feiertageVerschieben && (
              <Field label={`Kanton (${stpo ? KANTON_ANKNUEPFUNG.stpo : 'Erfüllungsort'})`} hint="Feiertage nach EJPD-Verzeichnis, Stand 2011; regionale Besonderheiten im Einzelfall prüfen">
                <select className={inputCls + ' sm:max-w-[9rem]'} value={form.kanton} onChange={(e) => set('kanton', e.target.value)}>
                  {KANTONE.map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              </Field>
            )}
          </div>

          {ergebnis && (
            <ErgebnisBlock id="lc-ergebnis-allgemein">
              {/* Prominente Eckdaten (Angleichung an ZPO/SchKG) */}
              <div className="lc-kachelraster">
                {[
                  { label: 'Ereignistag (zählt nicht)', val: ergebnis.resultat.startISO.split('-').reverse().join('.') },
                  { label: 'Fristbeginn (dies a quo)', val: ergebnis.resultat.fristbeginnISO!.split('-').reverse().join('.') },
                  { label: 'Fristende (dies ad quem)', val: `${ergebnis.resultat.endDatum} · 24.00 Uhr`, akzent: true },
                ].map((c) => (
                  <EckdatenKachel key={c.label} label={c.label} wert={c.val} num akzent={c.akzent} />
                ))}
              </div>
              <ErgebnisAnzeige titel={frist.titel} ergebnis={ergebnis} />
              <FristenKalender
                ereignisISO={ergebnis.resultat.startISO}
                aQuoISO={ergebnis.resultat.fristbeginnISO!}
                adQuemISO={ergebnis.resultat.endDatumISO}
                kanton={form.kanton}
                stillstandAktiv={false}
                feiertagsKontext={stpo ? 'stpo' : 'allgemein'}
              />
              {/* Fristbeginn-Baustein wie ZPO/SchKG (Code-Review #5, 7.6.2026):
                  Norm aus der Engine (Art. 77 OR), bei Rückwärtsfrist ohne
                  Beginn entfällt der Satz ersatzlos. */}
              <BegruendungSlot ergebnis={ergebnis} zusatz={fristbeginnZusatz(ergebnis.resultat.fristbeginnISO, ergebnis.normverweise[0]?.artikel)} />
              <ErgebnisExport aktenzeichen={aktenzeichen} onAktenzeichen={setAktenzeichen} pdf={pdfConfig}
                query={() => `?${fristQueryKodieren(form)}`}
                ics={[{ endISO: ergebnis.resultat.endDatumISO,
                  titel: `Fristende – ${form.laenge} ${EINHEITEN.find((e) => e.code === form.einheit)?.label}${stpo ? ' (StPO)' : ''}`,
                  beschreibung: `Fristende: ${ergebnis.ergebnis} (${frist.norm}).` }]} />
              {/* QS-UI 8b (B2): Abgrenzungshinweis lief über die volle Kartenbreite —
                  gemessen 910 px gegen die 640-px-Lesespalte. Nur Breite; Wortlaut
                  und Links unverändert (Text aus lib/allgemeineFrist.ts, §5). */}
              {!stpo && <p className="text-body-s text-ink-500 max-w-reading-s">
                {ALLG_FRIST_HINWEIS.replace(' den ZPO-Fristenrechner, für betreibungsrechtliche den SchKG-Fristenrechner verwenden.', ':')}{' '}
                <Link to="/rechner/zpo-fristen" className="text-brass-700 lc-link hover:text-brass-600">ZPO-Fristen →</Link>{' · '}
                <Link to="/rechner/schkg-fristen" className="text-brass-700 lc-link hover:text-brass-600">SchKG-Fristen →</Link>
              </p>}
            </ErgebnisBlock>
          )}
        </>
      ) : tab === 'rueckwaerts' ? (
        <div className="space-y-4">
          <p className="lc-notice text-body-s">
            Rückwärtsfrist: ermittelt den SPÄTESTEN Handlungstag, damit zwischen Handlung und Stichtag
            die volle Frist liegt (z. B. «Einberufung mindestens 20 Tage vor der Generalversammlung»,
            Art. 700 Abs. 1 OR). Keine automatische Verschiebung – die Verschiebungsrichtung bei
            Wochenend-/Feiertagskollision ist höchstrichterlich ungeklärt.
          </p>
          {stpo && (
            <p className="lc-notice text-body-s">
              Die gewählte Fristart «Strafprozessuale Frist (StPO)» wirkt hier nicht: Rückwärts wird nach
              Art. 77 OR gezählt, nicht nach Art. 90 StPO.
            </p>
          )}
          <div className={pk('grid grid-cols-1 sm:grid-cols-2 gap-4', 'grid grid-cols-1 @lg/pane:grid-cols-2 gap-4')}>
            <Field label="Stichtag / Termin" hint="bis zu dem die Frist gewahrt sein muss">
              <DatumsFeld value={rueck.stichtag} onChange={(v) => setRueck((r) => ({ ...r, stichtag: v }))} className={inputCls} />
            </Field>
            <div className="grid grid-cols-[7rem_1fr] gap-3">
              <Field label="Länge">
                <input type="number" inputMode="decimal" min={1} step={1} className={inputCls + ' num'} value={rueck.laenge}
                  aria-invalid={!Number.isInteger(rueck.laenge) || rueck.laenge <= 0}
                  onChange={(e) => setRueck((r) => ({ ...r, laenge: Number(e.target.value) }))} />
              </Field>
              <Field label="Einheit">
                <select className={inputCls} value={rueck.einheit} onChange={(e) => setRueck((r) => ({ ...r, einheit: e.target.value as Einheit }))}>
                  {EINHEITEN.map((e) => <option key={e.code} value={e.code}>{e.label}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Bei Wochenende/Feiertag" hint="Vorverlegung ist in der Schweiz höchstrichterlich ungeklärt – zu verifizieren">
              <select className={inputCls} value={rueck.verschiebung}
                onChange={(e) => setRueck((r) => ({ ...r, verschiebung: e.target.value as RueckVerschiebung }))}>
                <option value="keine">Keine Verschiebung (Standard – im Zweifel früher handeln)</option>
                <option value="vorverlegen">Vorverlegen auf den vorangehenden Werktag (Option, mit Vorbehalt)</option>
              </select>
            </Field>
            {rueck.verschiebung === 'vorverlegen' && (
              <Field label="Kanton (Feiertage)">
                <select className={inputCls + ' sm:max-w-[9rem]'} value={form.kanton} onChange={(e) => set('kanton', e.target.value)}>
                  {KANTONE.map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              </Field>
            )}
          </div>
          {rueckErgebnis && (
            <ErgebnisBlock id="lc-ergebnis-allgemein">
              <div className={pk('grid grid-cols-1 sm:grid-cols-2 gap-3', 'grid grid-cols-1 @lg/pane:grid-cols-2 gap-3')}>
                {[
                  { label: 'Spätester Handlungstag', val: `${rueckErgebnis.resultat.endWochentag}, ${rueckErgebnis.resultat.endDatum}`, akzent: true },
                  { label: 'Stichtag / Termin', val: rueckErgebnis.resultat.startISO.split('-').reverse().join('.') },
                ].map((c) => (
                  <EckdatenKachel key={c.label} label={c.label} wert={c.val} num akzent={c.akzent} />
                ))}
              </div>
              <ErgebnisAnzeige titel="Rückwärtsfrist – spätester Handlungstag" ergebnis={rueckErgebnis} />
              {/* Band läuft vom Handlungstag zum Stichtag; Ereignis-Marker =
                  Handlungstag (brass), Stichtag als Endmarker (sage). */}
              <FristenKalender
                ereignisISO={rueckErgebnis.resultat.endDatumISO}
                aQuoISO={rueckErgebnis.resultat.endDatumISO}
                adQuemISO={rueckErgebnis.resultat.startISO}
                kanton={form.kanton}
                stillstandAktiv={false}
                labels={{ ereignis: 'Spätester Handlungstag', aquo: 'Spätester Handlungstag', adquem: 'Stichtag / Termin' }}
              />
              <div className="flex flex-wrap items-center gap-3">
                <IcsExportButton endISO={rueckErgebnis.resultat.endDatumISO} titel="Spätester Handlungstag"
                  aktenzeichen={aktenzeichen}
                  beschreibung={`Spätester Handlungstag: ${rueckErgebnis.ergebnis} (Rückwärtsfrist, Art. 77/78 OR).`} />
              </div>
            </ErgebnisBlock>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <p className="lc-notice text-body-s">
            Reines Zählwerkzeug ohne Rechtsbezug – für Fristen den Tab «Fristende berechnen» verwenden.
          </p>
          {bisVorVon && (
            <p className="lc-notice-warn text-body-s" role="alert">
              «Bis» liegt vor «Von» – angezeigt wird der Abstand als Betrag.
            </p>
          )}
          <div className={pk('grid grid-cols-1 sm:grid-cols-2 gap-4', 'grid grid-cols-1 @lg/pane:grid-cols-2 gap-4')}>
            <Field label="Von"><DatumsFeld value={von} onChange={setVon} className={inputCls} /></Field>
            <Field label="Bis"><DatumsFeld value={bis} onChange={setBis} className={inputCls} /></Field>
          </div>
          {zwischen && (
            <div className={pk('grid grid-cols-1 sm:grid-cols-2 gap-3 lc-reveal', 'grid grid-cols-1 @lg/pane:grid-cols-2 gap-3 lc-reveal')}>
              <div className="lc-tile">
                <p className="lc-overline mb-1">Kalendertage</p>
                <p className="num text-h2 leading-none font-medium text-ink-900">{zwischen.kalendertage}</p>
              </div>
              <div className="lc-tile">
                <p className="lc-overline mb-1">Werktage (Mo–Fr, informativ)</p>
                <p className="num text-h2 leading-none font-medium text-ink-900">{zwischen.werktageMoFr}</p>
                <p className="text-xs text-ink-500 mt-1">ohne Feiertagsbezug – kein rechtlicher Fristbegriff</p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
    </BeruehrtRahmen>
  );
}
