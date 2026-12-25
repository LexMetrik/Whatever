import { KANTONE } from '../../lib/kantone';
import { BeruehrtRahmen, Checkbox, EckdatenKachel, FehlerBox, Field, GruppenTitel, inputCls } from '../vorlagen/ui';
import { ErgebnisBlock } from '../ErgebnisBlock';
import { Tabs } from '../ui/Tabs';
import { useState } from 'react';
import { parseISO } from 'date-fns';
import { formatDatum } from '../../lib/datumsUtils';
import type { Kanton } from '../../types/legal';
import type { SchkgInput, SchkgModus, SchkgFristnatur, SchkgEinheit, SchkgErgebnis, SchkgHemmungNorm } from '../../types/schkg';
import { berechneSchkgFrist } from '../../lib/schkgFristen';
import { HEMMUNG_REGELN, PHASEN_SCHKG, PRESETS_SCHKG, SCHKG_DISCLAIMER, type SchkgPhase, type SchkgPreset } from '../../lib/schkgPresets';
import { rechtsprechung, VERIFIKATION } from '../../data/verifikation';
import type { PdfDocConfig } from '../../lib/pdf/pdfModel';
import { ErgebnisAnzeige } from '../ErgebnisAnzeige';
import { PflichtDisclaimer } from '../PflichtDisclaimer';
import { DatumsFeld } from '../DatumsFeld';
import { sansAmp } from '../typografie';
import { ErgebnisExport } from '../ErgebnisExport';
import { LinkTeilenButton } from '../LinkTeilenButton';
import { BegruendungSlot } from '../BegruendungSlot';
import { fristbeginnZusatz } from '../../lib/begruendung';
import { permalinkKodieren } from '../../lib/permalink';
import { usePermalinkFelder } from '../../hooks/usePermalinkFelder';
import { useAdresseOhneErgebnis } from '../../hooks/useAdresseOhneErgebnis';
import { SCHKG_LINK_SPEC, type SchkgLink } from '../../lib/rechnerPermalinks';
import { IcsExportButton } from '../IcsExportButton';
import { FristenKalender } from '../FristenKalender';
import { getStandardKanton } from '../../lib/einstellungen';
import { usePaneKlasse } from '../layout/PaneKontext';
import type { PresetIndexEintrag } from '../../lib/presetIndex';
import { regimeSatz, vorlagePasst, type EinfacheFristEingaben } from './einfacheFristTexte';


const EINHEITEN: { code: SchkgEinheit; label: string }[] = [
  { code: 'tage', label: 'Tage' },
  { code: 'monate', label: 'Monate' },
  { code: 'jahre', label: 'Jahre' },
];

const MODI: { code: SchkgModus; label: string }[] = [
  { code: 'schkg_betreibungsferien', label: 'SchKG-Betreibungsferien (Art. 56/63) – kein Ruhen' },
  { code: 'zpo_stillstand', label: 'ZPO-Stillstand (gerichtliche Klage, Art. 56 Abs. 2 SchKG)' },
  { code: 'kein', label: 'Kein Stillstand' },
  { code: 'schkg_wechsel', label: 'Wechselbetreibung – keine Betreibungsferien, Rechtsstillstand (Art. 56 Ziff. 3/63)' },
];

const NATUREN: { code: SchkgFristnatur; label: string }[] = [
  { code: 'frist', label: 'Frist' },
  { code: 'verwirkung', label: 'Verwirkungsfrist' },
  { code: 'wartefrist', label: 'Wartefrist (frühestens)' },
  { code: 'beschwerdefrist', label: 'Beschwerdefrist' },
  { code: 'klagefrist', label: 'Klagefrist' },
  { code: 'ordnungsfrist', label: 'Ordnungsfrist' },
];

const NATUR_BADGE: Partial<Record<SchkgFristnatur, { cls: string; label: string }>> = {
  verwirkung: { cls: 'lc-badge-danger', label: 'Verwirkung' },
  wartefrist: { cls: 'lc-badge-warn', label: 'Wartefrist' },
  ordnungsfrist: { cls: 'lc-badge-soft', label: 'Ordnung' },
};

type FormState = {
  ereignis: string;
  einheit: SchkgEinheit;
  laenge: number;
  modus: SchkgModus;
  fristnatur: SchkgFristnatur;
  kanton: Kanton;
  ausloeser: string;
  /** Welche Stillstands-Regel unten angeboten wird (Beschriftung nennt die Norm); ohne Angabe Art. 88/166 SchKG. */
  hemmungNorm?: SchkgHemmungNorm;
};

const DEFAULTS: FormState = {
  ereignis: '2025-07-15',
  einheit: 'tage',
  laenge: 10,
  modus: 'schkg_betreibungsferien',
  fristnatur: 'frist',
  kanton: 'ZH',
  ausloeser: 'Zustellung Zahlungsbefehl',
};


// Permalink (FAHRPLAN-PRAXIS 1.3): Form + Phase/Preset + Hemmung/Rechtsstillstand.
// Spec seit FE-3 in lib/rechnerPermalinks.ts (eine Spec, zwei Nutzer: die
// Form liest/teilt, der Preset-Index des Tagerechners baut dieselben Links).

/** Dauer-, Regime- und Naturfelder, an denen eine Vorlage erkennbar ist. Von «frühestens/spätestens» steht die
 *  Verwirkungsfrist in den Feldern; eine Info-Vorlage rechnet nichts und gibt darum nichts vor. */
const vorgabe = (p: SchkgPreset): Partial<FormState> => (p.infoOnly ? {} : {
  modus: p.modus, fristnatur: p.fristnatur,
  ...(p.verwirkung ?? { einheit: p.einheit!, laenge: p.laenge! }),
});
const geladen = (p: SchkgPreset): Partial<FormState> => ({
  modus: p.modus, fristnatur: p.fristnatur, ...vorgabe(p), ausloeser: p.ausloeser, hemmungNorm: p.hemmungNorm,
});
/** Drei Vorlagen-Arten lassen das Regime offen: umstrittene Summarsache («Override»), «Betreibungshandlung ja/nein» und
 *  «frühestens/spätestens» (Art. 88, 116 und 154 SchKG geben beide Fristen vor, gleich welcher Stillstand gilt). */
const regimePasst = (p: SchkgPreset, modus: SchkgModus) => p.modusUmstritten || p.wartefrist || modus === p.modusBeiBetreibungshandlung;

export function SchkgFristenForm({ oben, wahl }: {
  /** Tagerechner: Eingaben des einfachen Rechners. Nur beim Öffnen gelesen, danach wirkt oben nichts mehr. */
  oben?: EinfacheFristEingaben;
  /** Tagerechner: in der Suche gewählte Vorlage (je Wahl ein neues Objekt); wirkt wie die Wahl im Feld «Frist-Vorlage». */
  wahl?: PresetIndexEintrag;
} = {}) {
  const ausLink = usePermalinkFelder(SCHKG_LINK_SPEC);
  const linkPreset = PRESETS_SCHKG.find((x) => x.key === (ausLink.presetKey ?? ausLink.presetKeyAlt));
  // Vorlage mit zwei Fristen: Ältere Links tragen daneben eine nie sichtbare Dauer und Natur.
  const linkDauer = !linkPreset?.verwirkung;
  const [form, setForm] = useState<FormState>(() => ({
    ...DEFAULTS,
    kanton: getStandardKanton(), // Standard-Kanton (Einstellungen); Permalink unten geht vor
    // Dieses Formular führt keine Wochen: dieselbe Dauer in Kalendertagen.
    ...(oben ? { ereignis: oben.start, kanton: oben.kanton,
      ...(oben.einheit === 'wochen' ? { laenge: 7 * oben.laenge, einheit: 'tage' } : { laenge: oben.laenge, einheit: oben.einheit }) } : {}),
    ...(linkPreset ? geladen(linkPreset) : {}),
    ...(ausLink.ereignis ? { ereignis: ausLink.ereignis } : {}),
    ...(ausLink.einheit && linkDauer ? { einheit: ausLink.einheit as FormState['einheit'] } : {}),
    ...(ausLink.laenge != null && linkDauer ? { laenge: ausLink.laenge } : {}),
    ...(ausLink.modus ? { modus: ausLink.modus as FormState['modus'] } : {}),
    ...(ausLink.override && linkPreset?.modusUmstritten ? { modus: ausLink.override as FormState['modus'] } : {}),
    ...(ausLink.fristnatur && linkDauer ? { fristnatur: ausLink.fristnatur as FormState['fristnatur'] } : {}),
    ...(ausLink.kanton ? { kanton: ausLink.kanton as FormState['kanton'] } : {}),
    ...(ausLink.ausloeser ? { ausloeser: ausLink.ausloeser } : {}),
    ...(ausLink.hemmungNorm ? { hemmungNorm: ausLink.hemmungNorm as FormState['hemmungNorm'] } : {}),
  }));
  const [phase, setPhase] = useState<SchkgPhase>(() => (ausLink.phase as SchkgPhase | undefined) ?? linkPreset?.phase ?? 'einleitung');
  const [presetKey, setPresetKey] = useState(linkPreset?.key ?? '');
  const [hemmung, setHemmung] = useState<{ an: boolean; von: string; bis: string; von2: string; bis2: string }>({
    // RL-19 / F2-06: Ein Link kann keine Hemmung einschalten, die die Vorlage nicht kennt (z. B. Art. 116 SchKG).
    an: !!ausLink.hemmungAn && (!linkPreset || !!linkPreset.hemmungMoeglich), von: ausLink.hemmungVon ?? '', bis: ausLink.hemmungBis ?? '',
    von2: ausLink.hemmung2Von ?? '', bis2: ausLink.hemmung2Bis ?? '',
  });
  const [rechtsstillstand, setRechtsstillstand] = useState<{ an: boolean; von: string; bis: string }>({ an: ausLink.rsAn ?? false, von: ausLink.rsVon ?? '', bis: ausLink.rsBis ?? '' });

  // Mehrere Vorlagen geben dieselben Werte vor, darum bleibt die zuletzt gewählte benannt (`presetKey`). Ob sie gilt,
  // sagen allein die Feldwerte; sonst wird mit den sichtbaren Feldern gerechnet.
  const aktiv = PRESETS_SCHKG.find((p) => p.key === presetKey
    && vorlagePasst({ ...vorgabe(p), ...(regimePasst(p, form.modus) ? { modus: form.modus } : {}) }, form)
    && (!hemmung.an || p.hemmungMoeglich || p.infoOnly)) ?? null;

  const pk = usePaneKlasse();
  const presetsDerPhase = PRESETS_SCHKG.filter((p) => p.phase === phase);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const ladePreset = (p: SchkgPreset) => {
    setPhase(p.phase);
    setPresetKey(p.key);
    setHemmung({ an: false, von: '', bis: '', von2: '', bis2: '' });
    setForm((f) => ({ ...f, ...geladen(p) }));
  };
  const [letzteWahl, setLetzteWahl] = useState(wahl); // beim Öffnen steht die Vorlage schon im Link
  if (wahl !== letzteWahl) {
    setLetzteWahl(wahl);
    const p = PRESETS_SCHKG.find((x) => wahl?.key === `schkg:${x.key}`);
    if (p) ladePreset(p);
  }

  /** Vorlage abwählen: Die Werte bleiben stehen; die Hemmungs-Regel auch, solange dort etwas eingegeben ist. */
  const ohneVorlage = () => {
    setPresetKey('');
    if (!hemmung.an) set('hemmungNorm', undefined);
  };
  const wechslePhase = (code: SchkgPhase) => { setPhase(code); ohneVorlage(); };

  // Gemeinsame Eingabe-Basis
  // Der Override IST das Regime-Feld: Er zeigt nur, dass es bei einer umstrittenen Vorlage von deren Voreinstellung abweicht.
  const override = aktiv?.modusUmstritten && form.modus !== aktiv.modus ? form.modus : undefined;

  // RL-19 / F2-06: Die Hemmung wird nur angeboten, wo das Gesetz sie vorsieht — bei
  // Presets mit `hemmungMoeglich` (oder ohne Preset, manueller Weg).
  const hemmungErlaubt = !aktiv || !!aktiv.hemmungMoeglich;
  const hemmungRegel = HEMMUNG_REGELN[form.hemmungNorm ?? 'standard'];
  const hemmungAn = hemmungErlaubt && hemmung.an;
  /** Die Hemmung, wie sie dasteht. Engine und Link lesen nur dies, nie einen zugeklappten Wert. */
  const hemmungSichtbar: Pick<SchkgInput, 'hemmungVon' | 'hemmungBis' | 'hemmung2Von' | 'hemmung2Bis'> = hemmungAn ? {
    hemmungVon: hemmung.von || undefined, hemmungBis: hemmung.bis || undefined,
    ...(hemmungRegel.zeitraum2 ? { hemmung2Von: hemmung.von2 || undefined, hemmung2Bis: hemmung.bis2 || undefined } : {}),
  } : {};

  const basis = (einheit: SchkgEinheit, laenge: number, fristnatur: SchkgFristnatur, mitHemmung: boolean): SchkgInput => ({
    ereignis: form.ereignis,
    einheit,
    laenge,
    modus: override ? aktiv!.modus : form.modus,
    fristnatur,
    kanton: form.kanton,
    ausloeser: form.ausloeser,
    modusOverride: override,
    ...(mitHemmung ? hemmungSichtbar : {}),
    hemmungNorm: form.hemmungNorm,
    rechtsstillstandVon: rechtsstillstand.an ? rechtsstillstand.von : undefined,
    rechtsstillstandBis: rechtsstillstand.an ? rechtsstillstand.bis : undefined,
  });

  const istDual = !!(aktiv?.wartefrist && aktiv?.verwirkung);
  const istInfo = !!aktiv?.infoOnly;

  const fehler: string[] = [];
  if (!form.ereignis) fehler.push('Bitte ein auslösendes Ereignis (Datum) angeben.');
  if (hemmungAn && (!hemmung.von || !hemmung.bis)) fehler.push('Hemmung: Start- und Enddatum des hemmenden Verfahrens angeben.');
  if (!hemmungSichtbar.hemmung2Von !== !hemmungSichtbar.hemmung2Bis) fehler.push('Hemmung, 2. Zeitraum: Start- und Enddatum angeben oder beide leer lassen.');
  if (rechtsstillstand.an && (!rechtsstillstand.von || !rechtsstillstand.bis)) fehler.push('Rechtsstillstand: Start- und Enddatum angeben.');

  // Berechnung
  type Ausgabe = { titel: string; natur: SchkgFristnatur; ergebnis: SchkgErgebnis };
  const ausgaben: Ausgabe[] = [];
  if (fehler.length === 0 && !istInfo) {
    try {
      if (istDual && aktiv) {
        // RL-19 / F2-06: Art. 154 Abs. 1 SchKG — «diese Fristen» stehen still,
        // auch die frühestens-Frist (HEMMUNG_REGELN.auchWartefrist).
        // EIN push: Scheitert eine der beiden, steht neben der Fehlermeldung nicht die andere allein da.
        ausgaben.push(
          { titel: 'Wartefrist (frühestens)', natur: 'wartefrist', ergebnis: berechneSchkgFrist(basis(aktiv.wartefrist!.einheit, aktiv.wartefrist!.laenge, 'wartefrist', hemmungRegel.auchWartefrist)) },
          { titel: 'Verwirkungsfrist (spätestens)', natur: 'verwirkung', ergebnis: berechneSchkgFrist(basis(aktiv.verwirkung!.einheit, aktiv.verwirkung!.laenge, 'verwirkung', true)) },
        );
      } else {
        ausgaben.push({ titel: 'SchKG-Fristberechnung', natur: form.fristnatur, ergebnis: berechneSchkgFrist(basis(form.einheit, form.laenge, form.fristnatur, true)) });
      }
    } catch (err) {
      fehler.push((err as Error).message);
    }
  }

  const verweise = (aktiv?.verweise ?? []).filter((k) => k in VERIFIKATION).map((k) => rechtsprechung(k as keyof typeof VERIFIKATION));

  // RL-17 / W-09: Schalter «Angefochten ist eine Betreibungshandlung». Kein
  // eigener State — der Schalter IST das Regime des Presets (`modus` = «nein»,
  // `modusBeiBetreibungshandlung` = «ja»); Permalink und PDF tragen ihn so über
  // das Stillstand-Regime mit, ohne zweite Quelle.
  const bhModus = aktiv?.modusBeiBetreibungshandlung;
  const bhJa = bhModus !== undefined && form.modus === bhModus;

  const eingaben: Record<string, string> = {
    'Auslösendes Ereignis': form.ereignis,
    'Auslöser': form.ausloeser,
    'Stillstand-Regime': MODI.find((m) => m.code === form.modus)?.label ?? form.modus,
    'Kanton': form.kanton,
    ...(istDual ? {} : { 'Frist': `${form.laenge} ${form.einheit}`, 'Rechtsnatur': form.fristnatur }),
    ...(bhModus !== undefined ? { 'Angefochten ist eine Betreibungshandlung': bhJa ? 'ja' : 'nein' } : {}),
  };

  // FAHRPLAN-PRAXIS 1.2: Mandats-Referenz für den PDF-Kopf (optional).
  const [aktenzeichen, setAktenzeichen] = useState('');
  // EINE Quelle für Teilen-Link UND .ics-Rücklinks (§5; Bug-Check 7.6.2026 N-2): genau das, was dasteht.
  const schkgQuery = () => permalinkKodieren(SCHKG_LINK_SPEC, {
    ...form, ...(istDual || istInfo ? { einheit: undefined, laenge: undefined, fristnatur: undefined } : {}),
    modus: override ? aktiv!.modus : form.modus, phase, presetKey: aktiv?.key, override,
    ...hemmungSichtbar, hemmungAn, hemmungNorm: hemmungErlaubt ? form.hemmungNorm : undefined,
    rsAn: rechtsstillstand.an, ...(rechtsstillstand.an ? { rsVon: rechtsstillstand.von, rsBis: rechtsstillstand.bis } : {}),
  } as SchkgLink & Record<string, unknown>);

  const pdfConfig: PdfDocConfig = {
    aktenzeichen: aktenzeichen.trim() || undefined,
    title: 'SchKG-Fristberechnung',
    domain: 'schkg-fristen',
    fileBase: 'SchKG-Fristen',
    inputs: eingaben,
    sections: ausgaben.map((a) => ({ titel: a.titel, ergebnis: a.ergebnis })),
    notes: aktiv?.hinweis ? [`${aktiv.label} (${aktiv.norm}): ${aktiv.hinweis}`] : undefined,
    disclaimer: SCHKG_DISCLAIMER,
  };

  const [obenRegime] = useState(oben?.ferien ?? null); // beim Öffnen; danach wirkt oben nicht mehr
  const satz = regimeSatz(obenRegime, istInfo ? null : form.modus === 'zpo_stillstand' ? 'schkg_zpo' : 'schkg');
  // Ohne Datum oder gültige Länge gibt es keinen Link, der diesen Stand wiedergibt; alles andere trägt er samt Fehlermeldung.
  const darstellbar = form.ereignis && (istDual || istInfo || (Number.isInteger(form.laenge) && form.laenge > 0));
  useAdresseOhneErgebnis(fehler.length === 0 ? null : darstellbar ? schkgQuery() : '');

  return (
    <BeruehrtRahmen>
    {satz && <p role="status" className="lc-notice text-body-s text-ink-600 mb-5">{satz}</p>}
    <div className="space-y-6 lc-rechner-spalten">
      {/* Pflicht-Disclaimer */}
      <PflichtDisclaimer kurz="Rechnerische Orientierung (Art. 31/56/63 SchKG, Schnittstelle Art. 145 ZPO). Betreibungsferien ≠ Gerichtsferien." text={SCHKG_DISCLAIMER} />

      {/* Verfahrensphase */}
      <div className="space-y-2">
        <GruppenTitel>Verfahrensphase wählen</GruppenTitel>
        <Tabs items={PHASEN_SCHKG.map((p) => ({ code: p.code, label: p.label }))} value={phase} onChange={wechslePhase} mode="pressed" ariaLabel="Verfahrensphase" />
      </div>

      {/* Frist-Preset — PRIMÄRWEG (UX B11): die Vorlage setzt alle Parameter;
          die manuellen Felder darunter sind der Kontroll-/Sonderfall-Weg. */}
      <div className={pk(' border border-brass-500 bg-brass-100 p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end', ' border border-brass-500 bg-brass-100 p-4 grid grid-cols-1 @lg/pane:grid-cols-2 gap-4 items-end')}>
        <Field label="Frist-Vorlage (empfohlener Einstieg)" hint="Setzt Stillstand-Regime, Rechtsnatur, Länge und Auslöser automatisch — manuelle Felder unten nur für Sonderfälle">
          <select value={aktiv?.key ?? ''} onChange={(e) => { const p = presetsDerPhase.find((x) => x.key === e.target.value); if (p) ladePreset(p); else ohneVorlage(); }} className={inputCls}>
            <option value="">– Vorlage wählen (oder manuell unten) –</option>
            {presetsDerPhase.map((p) => <option key={p.key} value={p.key}>{p.label} · {p.norm}</option>)}
          </select>
        </Field>
        {aktiv?.hinweis && (
          <div className="lc-notice"><p className="text-body-s text-ink-600">{aktiv.hinweis}</p></div>
        )}
      </div>

      {verweise.length > 0 && (
        <div className="lc-panel p-3 space-y-1">
          <p className="lc-overline">Rechtsprechung (zu verifizieren)</p>
          {verweise.map((r) => (
            <p key={r.aktenzeichen} className="text-body-s text-ink-600">
              <span className="lc-badge lc-badge-warn mr-1.5">{r.verifiziert ? 'verifiziert' : 'zu verifizieren'}</span>
              <strong>{r.aktenzeichen}</strong> – {r.aussage}
            </p>
          ))}
        </div>
      )}

      {/* Eingaben */}
      <div className={pk('grid grid-cols-1 sm:grid-cols-2 gap-4', 'grid grid-cols-1 @lg/pane:grid-cols-2 gap-4')}>
        <Field label="Auslösendes Ereignis (Datum)" hint={form.ausloeser}>
          <DatumsFeld value={form.ereignis} onChange={(v) => set('ereignis', v)} className={inputCls} />
        </Field>

        {/* ZWEI Controls in EINEM Field: die sichtbare Beschriftung «Fristtyp
            & Länge» steht über beiden und kann darum keinem von beiden per
            `htmlFor` gehören (ein `label` beschriftet genau ein Control).
            Beide bekommen deshalb einen eigenen zugänglichen Namen — sonst
            sind sie für Screenreader und Sprachsteuerung namenlos (gemessen
            am Flächen-Tor 5.9.2026: `label` + `select-name`, beide critical).
            Die Namen wiederholen das Sichtbare und ergänzen die Rolle, damit
            «Länge» und «Einheit» unterscheidbar bleiben. */}
        {!istDual && !istInfo && (
          <Field label="Fristtyp & Länge">
            <div className="flex gap-2">
              <input type="number" inputMode="decimal" min={1} step={1} value={form.laenge} onChange={(e) => set('laenge', Number(e.target.value))} className={inputCls + ' w-24'} aria-label="Länge der Frist (Anzahl)" />
              <select value={form.einheit} onChange={(e) => set('einheit', e.target.value as SchkgEinheit)} className={inputCls} aria-label="Einheit der Frist">
                {EINHEITEN.map((u) => <option key={u.code} value={u.code}>{u.label}</option>)}
              </select>
            </div>
          </Field>
        )}

        <Field label="Stillstand-Regime" hint="Betreibungshandlung → SchKG; gerichtliche Klage → ZPO-Stillstand">
          <select value={form.modus} onChange={(e) => set('modus', e.target.value as SchkgModus)} className={inputCls}>
            {MODI.map((m) => <option key={m.code} value={m.code}>{m.label}</option>)}
          </select>
        </Field>

        {!istDual && !istInfo && (
          <Field label="Rechtsnatur" hint="Steuert Anzeige und Warnhinweise">
            <select value={form.fristnatur} onChange={(e) => set('fristnatur', e.target.value as SchkgFristnatur)} className={inputCls}>
              {NATUREN.map((n) => <option key={n.code} value={n.code}>{n.label}</option>)}
            </select>
          </Field>
        )}

        <Field label="Kanton" hint="Staatlich anerkannte Feiertage (Art. 31 i.V.m. Art. 142 Abs. 3 ZPO)">
          <select value={form.kanton} onChange={(e) => set('kanton', e.target.value as Kanton)} className={inputCls}>
            {KANTONE.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </Field>

        {aktiv?.modusUmstritten && (
          <Field label="Override (umstrittene Summarsache, Art. 251 ZPO)" hint="Voreinstellung ergibt das frühere, sichere Datum; die spätere Lesart ist hier wählbar (siehe Hinweis)">
            <select value={override ?? ''} onChange={(e) => set('modus', (e.target.value || aktiv.modus) as SchkgModus)} className={inputCls}>
              <option value="">Kein Override (Default: {MODI.find((m) => m.code === aktiv.modus)?.label ?? aktiv.modus})</option>
              {MODI.map((m) => <option key={m.code} value={m.code}>{m.label}</option>)}
            </select>
          </Field>
        )}
      </div>

      {/* RL-17 / W-09: nur bei Presets, deren Gegenstand eine Betreibungshandlung
          sein kann (Art. 17 SchKG); Voreinstellung «nein» (Preset-Regime). */}
      {aktiv && bhModus !== undefined && (
        <Checkbox checked={bhJa} onChange={(v) => set('modus', v ? bhModus : aktiv.modus)}
          label="Angefochten ist eine Betreibungshandlung (Art. 56 SchKG)"
          hint="Nur bei einer Betreibungshandlung verlängert Art. 63 SchKG eine Frist, deren Ende in die Betreibungsferien fällt (BGE 149 III 179 E. 4.1). Voreinstellung «nein» ergibt das frühere, sichere Datum." />
      )}

      {/* Optionale Sonderlogik */}
      {hemmungErlaubt && (
        <div className="space-y-2">
          <Checkbox checked={hemmung.an} onChange={(v) => setHemmung((s) => ({ ...s, an: v }))}
            label={hemmungRegel.label} />
          {hemmungAn && (
            <div className="flex flex-wrap gap-2 items-center pl-6">
              <span className="text-body-s text-ink-500">{hemmungRegel.zeitraum1}</span>
              <DatumsFeld value={hemmung.von} onChange={(v) => setHemmung((s) => ({ ...s, von: v }))} className={inputCls} wrapperClassName="w-full sm:w-44" />
              <span className="text-body-s text-ink-500">bis</span>
              <DatumsFeld value={hemmung.bis} onChange={(v) => setHemmung((s) => ({ ...s, bis: v }))} className={inputCls} wrapperClassName="w-full sm:w-44" />
            </div>
          )}
          {hemmungAn && hemmungRegel.zeitraum2 && (
            <div className="flex flex-wrap gap-2 items-center pl-6">
              <span className="text-body-s text-ink-500">{hemmungRegel.zeitraum2}</span>
              <DatumsFeld value={hemmung.von2} onChange={(v) => setHemmung((s) => ({ ...s, von2: v }))} className={inputCls} wrapperClassName="w-full sm:w-44" />
              <span className="text-body-s text-ink-500">bis</span>
              <DatumsFeld value={hemmung.bis2} onChange={(v) => setHemmung((s) => ({ ...s, bis2: v }))} className={inputCls} wrapperClassName="w-full sm:w-44" />
            </div>
          )}
        </div>
      )}

      <div className="space-y-2">
        <Checkbox checked={rechtsstillstand.an} onChange={(v) => setRechtsstillstand((s) => ({ ...s, an: v }))}
          label="Schuldnerbezogener Rechtsstillstand (Art. 57–62 SchKG)" />
        {rechtsstillstand.an && (
          <div className="flex flex-wrap gap-2 items-center pl-6">
            <span className="text-body-s text-ink-500">von</span>
            <DatumsFeld value={rechtsstillstand.von} onChange={(v) => setRechtsstillstand((s) => ({ ...s, von: v }))} className={inputCls} wrapperClassName="w-full sm:w-44" />
            <span className="text-body-s text-ink-500">bis</span>
            <DatumsFeld value={rechtsstillstand.bis} onChange={(v) => setRechtsstillstand((s) => ({ ...s, bis: v }))} className={inputCls} wrapperClassName="w-full sm:w-44" />
          </div>
        )}
      </div>

      {/* R9-2 (6.9.2026): `role="status"`, nicht `role="alert"`. Die Meldung
          antwortet nicht auf einen Eingabefehler, sondern beschreibt eine
          ABDECKUNGSGRENZE des Rechners (§8) — es gibt nichts zu beheben, also
          unterbricht sie auch nichts. Die Blocker- und Mängellisten der Vorlagen
          tragen aus demselben Grund `role="alert"`. Wächter:
          `src/tests/design-r9-fehlerbox-baustein.test.ts`. */}
      {istInfo && aktiv && (
        <div role="status" className="lc-notice-danger">
          <p className="lc-overline text-danger-700 mb-1">Keine berechenbare Frist – {aktiv.norm}</p>
          <p className="text-body-s text-danger-700">{aktiv.hinweis}</p>
        </div>
      )}
      {istInfo && fehler.length === 0 && <LinkTeilenButton query={schkgQuery} />}

      <FehlerBox fehler={fehler} />

      {ausgaben.length > 0 && (
        <ErgebnisBlock id="lc-ergebnis-schkg">
          {ausgaben.map((a) => {
            const e = a.ergebnis;
            const badge = NATUR_BADGE[a.natur];
            return (
              <div key={a.titel} className="space-y-4">
                <div className="flex items-center gap-2">
                  <h3 className="text-h3 font-display font-semibold text-ink-900">{sansAmp(a.titel)}</h3>
                  {badge && <span className={`lc-badge ${badge.cls}`}>{badge.label}</span>}
                </div>
                <div className="lc-kachelraster">
                  {[
                    // RL-18 (F2-03): Weicht der massgebliche Ereignistag von der
                    // Zustellung ab (Zustellung in den Betreibungsferien, BGE
                    // 121 III 284), zeigt die Kachel den Wirkungstag unter
                    // eigenem Namen; die Zustellung bleibt im Kalender markiert.
                    formatDatum(parseISO(e.ereignisISO)) === e.massgeblicherEreignistag
                      ? { label: 'Auslösendes Ereignis', val: e.massgeblicherEreignistag }
                      : { label: 'Zustellung wirkt ab', val: e.massgeblicherEreignistag },
                    { label: 'Fristbeginn (dies a quo)', val: e.diesAQuo },
                    { label: 'Fristende (dies ad quem)', val: `${e.diesAdQuem} · 24.00 Uhr`, akzent: true },
                  ].map((c) => (
                    <EckdatenKachel key={c.label} label={c.label} wert={c.val} num akzent={c.akzent} />
                  ))}
                </div>
                <ErgebnisAnzeige titel={a.titel} ergebnis={e} />
                <FristenKalender
                  ereignisISO={e.ereignisISO}
                  aQuoISO={e.diesAQuoISO}
                  adQuemISO={e.diesAdQuemISO}
                  kanton={form.kanton}
                  stillstandAktiv={e.ruhenAnzeige}
                  feiertagsKontext="schkg"
                  labels={{ ereignis: 'Auslösendes Ereignis', aquo: 'Fristbeginn', adquem: 'Fristende' }}
                />
                {/* Fristbeginn-Norm aus der Engine (§5): normverweise[1] ist
                    Art. 142 Abs. 1 (Tagesfrist) bzw. Abs. 2 (Monats-/Jahres-
                    frist). Deploy-Bug-Check 7.6.2026 (HOCH): war hartcodiert. */}
                <BegruendungSlot ergebnis={e} zusatz={fristbeginnZusatz(e.diesAQuoISO, e.fristbeginnNorm)} />
                {/* ── LM-196 (W2·17-UI-BEFUNDE/B14) · EINE FORM JE ROLLE ────────
                    Der Kalender-Export tritt in zwei Rollen auf, und die Rolle
                    bestimmt die Stelle: SEITEN-Aktion (genau EIN Fristende je
                    Seite → in der Aktionszeile neben «PDF-Rechenbericht», so in
                    Verjährung, Erbfristen, BGG, Allgemeine Frist) und FRIST-Aktion
                    (mehrere Fristenden gleichzeitig → bei SEINER Frist, so hier und
                    in `EreignisFristen`). Die Positionsabweichung, die LM-196
                    beobachtet, ist damit strukturell begründet: eine gemeinsame
                    Seiten-Aktionszeile könnte nicht sagen, WELCHE der Fristen sie
                    exportiert. Nicht begründet war die FORM — die Frist-Aktion
                    stand hier auf dem vollen `lc-btn-outline`, in `EreignisFristen`
                    auf `lc-btn-outline lc-btn-sm`. Angeglichen auf die kleine
                    Variante: dieselbe Rolle, dieselbe Form (Muster-Konsistenz). */}
                <IcsExportButton endISO={e.diesAdQuemISO} titel={`Fristende – ${a.titel}`}
                  aktenzeichen={aktenzeichen}
                  query={schkgQuery} className="lc-btn-outline lc-btn-sm"
                  beschreibung={e.ergebnis} dateiName="SchKG-Frist.ics" />
              </div>
            );
          })}
          <ErgebnisExport aktenzeichen={aktenzeichen} onAktenzeichen={setAktenzeichen} pdf={pdfConfig} query={schkgQuery} />
        </ErgebnisBlock>
      )}
    </div>
    </BeruehrtRahmen>
  );
}
