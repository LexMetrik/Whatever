// scripts/entstehung/artikelnummer.ts
// Die amtliche ARTIKELNUMMER (`<num>`) als Gegenprobe zur Kennung (`eId`) — für den
// Synopse-Generator (Paarung) und für `check:entstehung` (Wächter). REIN (§2).
//
// WARUM: Fedlex vergibt die eId nicht in jeder Konsolidierung gleich. BankG
// (`cc/51/117_121_129`) führt im Stand 1.1.2024 `art_1_bis` = «Art. 1a», `art_1_a` =
// «Art. 1b», `art_1_b` = «Art. 1bis»; davor und ab 1.10.2026 stimmen Kennung und Nummer
// überein. Wer nur nach eId paart, stellt an Art. 1a den Wortlaut von Art. 1b gegenüber,
// obwohl alle drei Artikel zeichengleich blieben (Gegenprüfung PR #1462, 24.12.2026).
import type { ArtikelFassung } from './synopse.ts';
import type { SynopseShard } from '../../src/lib/entstehung/synopse.ts';

/** Ordnungs-Suffix, das die Quelle an den Anfang der Sachüberschrift statt ins `<num>`
 *  setzt (RPV Art. 32bis, Stand 1.1.2026: `<num>Art. 32</num><heading>bis Bündelung …`). */
const SUFFIX_IM_TITEL = /^(bis|ter|quater|quinquies|sexies|septies|octies|novies)\s/;

/** «Art. 37gbis» → «37gbis», «Art. 648 und 649»/«Art. 648–649» → «648_649»; '' = keine. */
export function artikelNummer(label: string, ueberschrift = ''): string {
  // «Art. 92bund 92c» (KVV) steht so in der Quelle: das «und» klebt an der Nummer.
  const teile = [...label.toLowerCase().replace(/und/g, ' ').matchAll(/\d+[a-z]*/g)].map((m) => m[0]);
  return teile.length ? teile.join('_') + (SUFFIX_IM_TITEL.exec(ueberschrift)?.[1] ?? '') : '';
}

/** Nummer samt Geltungsbereich: «art_1» im Haupttext ist nicht «art_1» eines Anhangs. */
function schluessel(a: ArtikelFassung): string {
  return `${a.eId.replace(/[^/]*$/, '')}${artikelNummer(a.label, a.ueberschrift)}`;
}

/**
 * Trägt eine Kennung in `alt` eine andere Artikelnummer als in `neu`, bekommen die
 * betroffenen Artikel von `alt` die Kennung, unter der `neu` DIESELBE Nummer führt.
 * Ohne Nummern-Konflikt bleibt `alt` unverändert.
 *
 * ALLES ODER NICHTS: führt `neu` eine der Nummern gar nicht oder mehrfach oder fiele eine
 * Kennung doppelt an, wird nichts umgeschrieben (nie raten, §1) — dann meldet
 * `nummernKonflikte` den Fall.
 */
export function gleicheKennungenAn(
  alt: Map<string, ArtikelFassung>,
  neu: Map<string, ArtikelFassung>,
): Map<string, ArtikelFassung> {
  const konflikt = [...alt.values()].filter((a) => {
    const n = neu.get(a.eId);
    return n && artikelNummer(a.label) && artikelNummer(n.label) && schluessel(a) !== schluessel(n);
  });
  if (konflikt.length === 0) return alt;
  const ziel = new Map(konflikt.map((a) => {
    const treffer = [...neu.values()].filter((n) => schluessel(n) === schluessel(a));
    return [a.eId, treffer.length === 1 ? treffer[0].eId : undefined];
  }));
  const out = new Map<string, ArtikelFassung>();
  for (const a of alt.values()) {
    const eId = ziel.has(a.eId) ? ziel.get(a.eId) : a.eId;
    if (!eId || out.has(eId)) return alt;
    out.set(eId, { ...a, eId });
  }
  return out;
}

/**
 * WÄCHTER: Kennungen, die im Shard verschiedene Artikelnummern tragen — über alle
 * Alt-Blöcke und das Etikett der geltenden Fassung (`geltendLabel`). Der Leser paart je
 * Kennung; zwei Nummern heissen darum: er stellt zwei verschiedene Artikel gegenüber.
 */
export function nummernKonflikte(
  shard: SynopseShard,
  geltendLabel: (token: string) => string | undefined,
): { eId: string; nummern: string[] }[] {
  const je = new Map<string, Map<string, string>>();
  const merke = (eId: string, nummer: string, wo: string): void => {
    if (!nummer) return;
    if (!je.has(eId)) je.set(eId, new Map());
    if (!je.get(eId)!.has(nummer)) je.get(eId)!.set(nummer, wo);
  };
  for (const s of shard.schritte) {
    for (const a of s.artikel) {
      merke(a.eId, artikelNummer(a.label, a.ueberschrift), `«${a.label}» im Stand ${s.von}`);
      const geltend = a.token ? geltendLabel(a.token) : undefined;
      if (geltend) merke(a.eId, artikelNummer(geltend), `«${geltend}» geltend`);
    }
  }
  return [...je].filter(([, n]) => n.size > 1).map(([eId, n]) => ({ eId, nummern: [...n.values()] }));
}
