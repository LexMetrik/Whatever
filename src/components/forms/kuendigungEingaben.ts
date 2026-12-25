import type { SperrfristenInput } from '../../types/legal';
import { adressTeil, istISO, permalinkKodieren, permalinkLesen } from '../../lib/permalink';
import { KSP_LINK_SPEC } from '../../lib/rechnerPermalinks';
import { berechneSperrfristen } from '../../lib/sperrfristen';
import { STANDARD_ARBEITSTAGE } from '../../lib/kuendigungsfristProbezeit';
import { MIT_NIEDERKUNFT } from './sperrereignisseShared';

// ─── Eingabeprüfung der Reiter «Kündigung» und «Kombiniert» ─────────────────
// Nur die Eingabe (§3): Womit die Engine nicht genau rechnen kann, wird gemeldet statt still gerundet.
// Eigene Datei: Komponenten-Dateien exportieren nur Komponenten (react-refresh).

/** Beispielwerte der beiden Reiter, bis etwas erfasst ist. */
export const KSP_VORGABE: SperrfristenInput = {
  vertragsbeginn: '2020-01-01',
  zugangKuendigung: '2025-04-15',
  kuendigendePartei: 'arbeitgeber',
  probezeitMonate: 1,
  kuendigungsterminMonatsende: true,
  // wirkt erst, wenn eine abweichende Frist erfasst ist
  abweichendeFristFormGueltig: true,
  // RL-16b: Standard Mo–Fr (Art. 335b Abs. 3 OR, BGE 148 III 126)
  arbeitstageWoche: [...STANDARD_ARBEITSTAGE],
  sperrereignisse: [],
};

/** Meldungen je Zahlenfeld; sie stehen am Feld und in der Fehlerbox. */
export function zahlenFehler(f: SperrfristenInput): { probezeit?: string; frist?: string; urlaub?: string } {
  const { probezeitMonate: pm, abweichendeFristMonate: af, vaterschaftsurlaubResttage: vu } = f;
  return {
    ...(Number.isInteger(pm) && pm >= 0 ? {} : { probezeit: 'Probezeit: nur ganze Monate, 0 oder mehr.' }),
    ...(af == null || (Number.isInteger(af * 2) && af >= 0) ? {} : { frist: 'Abweichende Frist: nur ganze oder halbe Monate, 0 oder mehr (Art. 77 Abs. 1 Ziff. 3 OR).' }),
    ...(vu == null || f.kuendigendePartei !== 'arbeitgeber' || (Number.isInteger(vu) && vu >= 0) ? {} : { urlaub: 'Nicht bezogene Urlaubstage: nur ganze Tage, 0 oder mehr.' }),
  };
}

export function kuendigungFehler(f: SperrfristenInput): string[] {
  const fehler: string[] = [];
  if (!istISO(f.vertragsbeginn)) fehler.push('Vertragsbeginn: Bitte ein Datum angeben.');
  if (!istISO(f.zugangKuendigung)) fehler.push('Zugang der Kündigung: Bitte ein Datum angeben.');
  if (fehler.length === 0 && f.zugangKuendigung < f.vertragsbeginn) fehler.push('Zugang der Kündigung liegt vor dem Vertragsbeginn.');
  (f.sperrereignisse ?? []).forEach((e, i) => {
    if (!istISO(e.von) || !istISO(e.bis)) fehler.push(`Sperrereignis ${i + 1}: Bitte «Von» und «Bis» angeben.`);
    else if (e.bis < e.von) fehler.push(`Sperrereignis ${i + 1}: «Bis» liegt vor «Von».`);
    if (MIT_NIEDERKUNFT.includes(e.typ) && e.niederkunft && !istISO(e.niederkunft)) fehler.push(`Sperrereignis ${i + 1}: Das Datum der Niederkunft gibt es nicht.`);
  });
  return [...fehler, ...Object.values(zahlenFehler(f))];
}

/** Hinweis unter dem Feld; über drei Monaten rechnet die Engine mit drei. */
export const probezeitHinweis = (monate: number) => (monate > 3
  ? 'Gerechnet wird mit 3 Monaten, dem Höchstmass (Art. 335b Abs. 2 OR)'
  : '0 = keine Probezeit, max. 3 Monate');

/** Die Eingaben, wie sie dastehen: Ein ausgeblendetes Feld zählt weder für die Rechnung noch für die Adresse. */
export function sichtbareEingaben<T extends SperrfristenInput>(f: T): T {
  return {
    ...f,
    ...(f.probezeitMonate > 0 ? {} : { arbeitstageWoche: [...STANDARD_ARBEITSTAGE] }),
    ...(f.abweichendeFristMonate != null ? {} : { abweichendeFristFormGueltig: true, abweichendeFristQuelleGAV: undefined }),
    ...(f.kuendigendePartei === 'arbeitgeber' ? {} : { vaterschaftsurlaubResttage: undefined }),
    sperrereignisse: (f.sperrereignisse ?? []).map((e) => (MIT_NIEDERKUNFT.includes(e.typ) || !e.niederkunft ? e : { ...e, niederkunft: undefined })),
  };
}

/** Der Zugang aus dem Beispiel steht nicht in der Adresse, bis er erfasst ist: So rechnet der Block 336b nie mit einem
 *  Datum, das niemand eingegeben hat, auch nicht nach Reiterwechsel oder Neuladen. */
export const fuerAdresse = <T extends SperrfristenInput>(f: T, zugangErfasst: boolean) =>
  ({ ...f, zugangKuendigung: zugangErfasst ? f.zugangKuendigung : undefined });

/** Kündigung laut Seiten-Adresse: ihre Angaben und das Ende, das die Reiter dafür zeigen (nur Arbeitgeberkündigung, sonst
 *  `null`). Ohne Zugang (`z`) in der Adresse ist keine Kündigung erfasst, der Reiter zeigt sein Beispiel: `angaben` leer. */
export function kuendigungAusAdresse(search: string): { angaben: string; ende: string | null } {
  const query = adressTeil(search, 'formular');
  const ausLink = permalinkLesen(KSP_LINK_SPEC, query);
  if (ausLink.zugangKuendigung === undefined) return { angaben: '', ende: null };
  const f = sichtbareEingaben({ ...KSP_VORGABE, ...ausLink });
  const angaben = permalinkKodieren(KSP_LINK_SPEC, f as SperrfristenInput & Record<string, unknown>);
  if (f.kuendigendePartei !== 'arbeitgeber' || kuendigungFehler(f).length > 0) return { angaben, ende: null };
  try {
    const e = berechneSperrfristen(f);
    return { angaben, ende: e.status === 'nichtig' ? null : e.beendigungISO ?? null };
  } catch { return { angaben, ende: null }; }
}
