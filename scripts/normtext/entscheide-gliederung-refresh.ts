// ─── --gliederung-refresh: Bestand über den Volltext-Abgleich neu erzeugen ──────────
//
// `npm run entscheide -- --datum=… --gliederung-refresh [--dazu=<Datei mit OCL-ids>]` (QS-KORPUS, 26.12.2026):
// holt jedes OCL-Urteil des Bestands OHNE Kennzeichen `gliederung` (ausser BGE, eigener Weg über
// `holeBgeLeitentscheid`) über denselben `holeEntscheidOCL` wie der Wochenlauf und übernimmt daraus Text,
// Gliederung und was daraus abgeleitet ist. Identität und Metadaten bleiben, wie sie im Bestand stehen;
// jede Abweichung der Quelle steht im Protokoll. Einträge, die bei der Quelle kein einzelnes Urteil sind
// (`KEIN_URTEIL`), verlassen den Bestand. Alles andere, was sich nicht auflösen oder nicht quelltreu abbilden
// lässt, bricht den Lauf ab, bevor etwas geschrieben ist (fail-closed, wie --kopfdatum-refresh).
// `--dazu` nimmt zusätzlich die genannten Urteile auf, nach den Aufnahmeregeln des additiven Laufs; fällt eines aus,
// bricht der Lauf ebenfalls vor dem Schreiben ab (schon Vorhandenes wird nur gemeldet).

import { existsSync, readFileSync } from 'node:fs';
import type { EntscheidSnapshot } from '../../src/lib/rechtsprechung/typen';
import type { Rechtsgebiet } from '../../src/lib/normtext/register-typen';
import { erstesAktenzeichen } from '../../src/lib/rechtsprechung/verbundene-verfahren';
import { holeEntscheidOCL, type NichtQuelltreu } from './adapter-entscheide';
import { holeKantonDecisionOcl } from './entscheide-kopfdatum-refresh';
import { normKeysVonSnapshot } from './entscheide-mapping';
import { ladeBestandSnapshots, schreibeKorpus } from './entscheide-schreiben';
import { KEIN_URTEIL } from './quelltreue';

/** Ergebnis eines Abrufs: der frische Snapshot, der Grund der Nichtaufnahme oder keines von beiden (nicht geholt). */
export interface Frisch { snap: EntscheidSnapshot | null; grund?: string }
export interface GliederungRefresh {
  basis: EntscheidSnapshot[];
  entfernt: { id: string; nummer: string; grund: string }[];
  /** Felder, die die Quelle anders liefert als der Bestand; der Bestand gilt weiter, ausser `uebernommen`. */
  abweichungen: { id: string; feld: string; bestand: unknown; quelle: unknown; uebernommen: boolean }[];
  erneuert: number;
}

export const brauchtRefresh = (s: EntscheidSnapshot): boolean => s.quelle === 'opencaselaw' && s.gericht !== 'bge' && !s.gliederung;

/** Aus dem frischen Abruf: Text, Gliederung und Provenienz des Texts. */
const TEXTFELDER = ['abschnitte', 'gliederung', 'dispositivOrders', 'abgerufen', 'fassungsToken', 'sha'] as const;
/** Nicht verglichen: aus Text und Metadaten abgeleitet bzw. vom Schreiber gesetzt. */
const ABGELEITET = new Set<string>([...TEXTFELDER, 'normKeys', 'ecli']);

/** Kein Link auf die blosse Startseite eines Portals (GR SR2 26 44: «https://entscheidsuche.gr.ch/»); GR nennt den Entscheid in `dec=`. */
export function zeigtAufEntscheid(url: unknown): boolean {
  if (typeof url !== 'string' || !URL.canParse(url)) return false;
  const { hostname, pathname, searchParams } = new URL(url);
  return hostname === 'entscheidsuche.gr.ch' ? !!searchParams.get('dec') : pathname !== '/' || searchParams.size > 0;
}

/**
 * Sachgebiet, am Urteilskopf geprüft (26.12.2026): alle Urteile, bei denen Bestand und Quelle abwichen, ausser ZH NE260004
 * (Art. 85a SchKG, II. Zivilkammer: Bestand «privat» stimmt).
 */
export const SACHGEBIET_BELEGT: Readonly<Record<string, Rechtsgebiet>> = {
  'kanton/GR/gr_gerichte/ZR12026112': 'privat', // Eheschutz, Erste zivilrechtliche Kammer
  'kanton/GR/gr_gerichte/ZR12024196': 'privat', // Nebenfolgen der Ehescheidung, Erste zivilrechtliche Kammer
  'kanton/GR/gr_gerichte/SV120269': 'oeffentlich', // Sozialhilfe (keine Sozialversicherung)
  'kanton/ZH/zh_obergericht/PQ260063': 'privat', // Kindesschutz (KESB), II. Zivilkammer
  'bund/bstger/RH_2026_8': 'straf', // Auslieferungshaft, «Entraide judiciaire internationale en matière pénale»
  'kanton/BE/be_verwaltungsgericht/2002025648': 'sozialversicherung', // Ergänzungsleistungen; Bestand und Quelle falsch
};

/**
 * Belegt überholte Metadaten (Messung 26.12.2026), die der Abruf ersetzt: der Quellen-Link, wenn der neue auf den
 * Entscheid zeigt (GR: die alten Sitzungs-Links antworten mit 403), der Hinweis auf ein abweichendes Datum der Plattform (sie führt heute das des
 * Urteilskopfs) und eine Abteilung, der die Quelle widerspricht (BGer 7B «I.» statt «II. strafrechtliche Abteilung»).
 */
const ueberholt = (feld: string, bestand: unknown, quelle: unknown): boolean =>
  (feld === 'quelleUrl' && zeigtAufEntscheid(quelle)) || feld === 'datumPortal' || (feld === 'abteilung' && bestand !== null && quelle !== null);

export async function gliederungRefresh(basis: readonly EntscheidSnapshot[], hole: (s: EntscheidSnapshot) => Promise<Frisch>): Promise<GliederungRefresh> {
  const out: GliederungRefresh = { basis: [], entfernt: [], abweichungen: [], erneuert: 0 };
  const ungeloest: string[] = [];
  for (const alt of basis) {
    if (!brauchtRefresh(alt)) { out.basis.push(alt); continue; }
    const { snap: neu, grund } = await hole(alt);
    if (!neu) {
      if (grund && KEIN_URTEIL.includes(grund)) out.entfernt.push({ id: alt.id, nummer: alt.nummer, grund });
      else ungeloest.push(`${alt.id} (${grund ?? 'nicht geholt'})`);
      continue;
    }
    if (neu.id !== alt.id || !neu.gliederung) { ungeloest.push(`${alt.id} (geholt: ${neu.id}, Gliederung ${neu.gliederung ?? 'nicht abgeglichen'})`); continue; }
    const snap: EntscheidSnapshot = { ...alt, ...Object.fromEntries(TEXTFELDER.map((f) => [f, neu[f]])) };
    for (const feld of new Set([...Object.keys(alt), ...Object.keys(neu)])) {
      const [bestand, quelle] = [alt, neu].map((s) => (s as unknown as Record<string, unknown>)[feld] ?? null);
      if (ABGELEITET.has(feld) || JSON.stringify(bestand) === JSON.stringify(quelle)) continue;
      const uebernommen = ueberholt(feld, bestand, quelle);
      if (uebernommen) Object.assign(snap, { [feld]: quelle ?? undefined });
      out.abweichungen.push({ id: alt.id, feld, bestand, quelle, uebernommen });
    }
    snap.sachgebiet = SACHGEBIET_BELEGT[alt.id] ?? snap.sachgebiet;
    snap.normKeys = normKeysVonSnapshot(snap);
    out.basis.push(snap);
    out.erneuert++;
  }
  if (ungeloest.length) throw new Error(`[gliederung-refresh] ABBRUCH, nichts geändert — ${ungeloest.length} Urteil(e) ungelöst: ${ungeloest.join('; ')}`);
  return out;
}

/** OCL-id zum Bestandsurteil: kantonal per Suche mit exaktem Aktenzeichen, Bund aus Gericht und (erstem) Aktenzeichen. */
export async function oclId(s: EntscheidSnapshot): Promise<string | null> {
  if (s.kanton !== 'CH') return String((await holeKantonDecisionOcl(s))?.decision_id ?? '') || null;
  // Leerzeichen nur beim Bundesgericht («1B 278/2022»); das BPatGer führt verbundene Verfahren als «O2023_002, O2023_008».
  return `${s.gericht}_${erstesAktenzeichen(s.nummer).replace(s.gericht === 'bger' ? /[/ ]/g : /\//g, '_')}`;
}

/** CLI-Lauf: Netz (seriell), Protokoll, ein Schreibvorgang. */
export async function gliederungRefreshLauf(datum: string, dazuDatei: string | null, sachgebietHint: Readonly<Record<string, Rechtsgebiet>>): Promise<void> {
  const ids = dazuDatei && existsSync(dazuDatei) ? readFileSync(dazuDatei, 'utf8').split('\n').map((z) => z.trim()).filter(Boolean) : [];
  if (dazuDatei && !ids.length) throw new Error(`[gliederung-refresh] ABBRUCH — keine ids in ${dazuDatei}`);
  let grund: string | undefined;
  const nichtQuelltreu = (z: NichtQuelltreu) => { grund = z.grund; };
  const r = await gliederungRefresh(ladeBestandSnapshots(), async (s) => {
    const id = await oclId(s);
    grund = undefined;
    const snap = id ? await holeEntscheidOCL(id, datum, { sprache: null, sachgebietHint: sachgebietHint[s.gericht] ?? null, nichtQuelltreu }) : null;
    process.stdout.write(snap ? '.' : 'x');
    return { snap, grund };
  });
  console.log(`\n[gliederung-refresh] erneuert: ${r.erneuert} · entfernt: ${r.entfernt.length} · abweichende Metadaten der Quelle: ${r.abweichungen.length}`);
  for (const e of r.entfernt) console.log(`[gliederung-refresh] entfernt: ${e.id} — ${e.grund}`);
  for (const a of r.abweichungen) console.log(`[gliederung-refresh] abweichend, ${a.feld === 'sachgebiet' && SACHGEBIET_BELEGT[a.id] ? `am Urteil belegt ${SACHGEBIET_BELEGT[a.id]}` : a.uebernommen ? 'Quelle übernommen' : 'Bestand behalten'}: ${a.id}\t${a.feld}\t${JSON.stringify(a.bestand)?.slice(0, 300)}\t${JSON.stringify(a.quelle)?.slice(0, 300)}`);

  let dazu = 0;
  const ausfall: string[] = [];
  const da = new Set(r.basis.map((s) => s.id));
  for (const id of ids) {
    const court = Object.keys(sachgebietHint).find((c) => id.startsWith(`${c}_`));
    const kantonal = !/^b(?:ger|vger|stger|patger)_/.test(id);
    grund = undefined;
    const neu = await holeEntscheidOCL(id, datum, {
      sprache: kantonal ? 'de' : null, nurMitAmtlichemKopf: kantonal, sachgebietHint: court ? sachgebietHint[court] : null,
      nichtQuelltreu, zurueckgehalten: (z) => { grund = z.grund; },
    });
    if (!neu) { ausfall.push(`${id} (${grund ?? 'nicht geholt'})`); continue; }
    if (da.has(neu.id)) { console.log(`\n[gliederung-refresh] dazu, schon im Bestand: ${id}`); continue; }
    da.add(neu.id);
    r.basis.push(neu);
    dazu++;
    process.stdout.write('+');
  }
  if (ausfall.length) throw new Error(`[gliederung-refresh] ABBRUCH, nichts geändert — ${ausfall.length} zusätzliche(s) Urteil(e) nicht aufgenommen: ${ausfall.join('; ')}`);
  // Wird der Bestand kleiner, verlangt `schreibeKorpus` LEXMETRIK_ERLAUBE_ABGANG=1 (Abgänge stehen oben).
  const res = schreibeKorpus(r.basis, datum);
  console.log(`\n[gliederung-refresh] geschrieben: ${res.anzahl} Manifest-Einträge, ${res.normBuckets} Norm-Buckets, neu aufgenommen ${dazu}.`);
}
