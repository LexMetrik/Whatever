// Tages-Orakel zum SchKG-Fristenrechner (RV-63, 25.12.2026): rechnet jede Frist
// Tag für Tag mit eigener Kalender-Arithmetik (UTC-Tagnummern) und eigenen
// Oster-, Ferien- und Feiertagsdaten (ZH) — ohne Import aus src/lib oder src/data.
// Soll-Quellen: SchKG Art. 31, 56, 63 (Fedlex SR 281.1, 1.1.2026), ZPO Art. 142,
// 145, 146 (SR 272, 1.7.2026), BGE 121 III 284 E. 2, 138 III 610 E. 2.8, 150 III 367 E. 5.

const TAG = 86_400_000;
export const nr = (iso: string): number => Date.parse(iso + 'T00:00:00Z') / TAG;
export const iso = (n: number): string => new Date(n * TAG).toISOString().slice(0, 10);

const OSTERN: Record<number, string> = {
  2023: '2023-04-09', 2024: '2024-03-31', 2025: '2025-04-20', 2026: '2026-04-05', 2027: '2027-03-28',
  2028: '2028-04-16', 2029: '2029-04-01', 2030: '2030-04-21', 2031: '2031-04-13', 2032: '2032-03-28',
};
type Zeit = [number, number];
const BF: Zeit[] = [];
const GF: Zeit[] = [];
const FEIERTAG = new Set<number>();
for (const [jahr, tag] of Object.entries(OSTERN)) {
  const o = nr(tag);
  const y = Number(jahr);
  BF.push([o - 7, o + 7], [nr(`${y}-07-15`), nr(`${y}-07-31`)], [nr(`${y}-12-18`), nr(`${y + 1}-01-01`)]);
  GF.push([o - 7, o + 7], [nr(`${y}-07-15`), nr(`${y}-08-15`)], [nr(`${y}-12-18`), nr(`${y + 1}-01-02`)]);
  // ZH: Ruhetagsgesetz § 1 und GOG § 122 (Berchtoldstag).
  for (const f of ['01-01', '01-02', '05-01', '08-01', '12-25', '12-26']) FEIERTAG.add(nr(`${y}-${f}`));
  for (const d of [-2, 1, 39, 50]) FEIERTAG.add(o + d);
}
const zeit = (z: Zeit[], n: number) => z.find(([a, b]) => n >= a && n <= b);
const frei = (n: number) => FEIERTAG.has(n) || [0, 6].includes(new Date(n * TAG).getUTCDay());

export type Fall = {
  ereignis: string; einheit: 'tage' | 'monate' | 'jahre'; laenge: number;
  modus: 'schkg_betreibungsferien' | 'zpo_stillstand' | 'kein';
  fristnatur: 'frist' | 'wartefrist'; urkunde: boolean; hemmung?: [string, string];
};
export type Soll = { beginn: string; ende: string; andere: string[] };

/** Gleichbezeichneter Tag, sonst Monatsletzter (Art. 142 Abs. 2 ZPO). */
function gleicherTag(n: number, monate: number): number {
  const d = new Date(n * TAG);
  const m = d.getUTCFullYear() * 12 + d.getUTCMonth() + monate;
  const letzter = new Date(Date.UTC(Math.floor(m / 12), (m % 12) + 1, 0)).getUTCDate();
  return Date.UTC(Math.floor(m / 12), m % 12, Math.min(d.getUTCDate(), letzter)) / TAG;
}

/** Eine Zählweise: ab `anker` (zählt nicht mit) so viele Lauftage, wie die Frist hat. */
function zaehle(f: Fall, anker: number, beginnKalender: number, ruhen: boolean): { beginn: number; ende: number } {
  const hem: Zeit[] = f.hemmung ? [[nr(f.hemmung[0]), nr(f.hemmung[1])]] : [];
  const dauer = f.einheit === 'tage' ? f.laenge : gleicherTag(anker, f.laenge * (f.einheit === 'jahre' ? 12 : 1)) - anker;
  let tag = anker;
  let erster = 0;
  for (let rest = dauer; rest > 0;) {
    tag++;
    if (ruhen && zeit(GF, tag)) continue;
    erster ||= tag;
    if (zeit(hem, tag)) continue;
    rest--;
  }
  // Die Hemmung hält die Frist an, sie verschiebt ihren Beginn nicht (Art. 88 Abs. 2 SchKG).
  const beginn = f.einheit === 'tage' ? erster : beginnKalender;
  if (f.fristnatur === 'wartefrist') {
    // Frühester Handlungstag: Tag nach dem Ablauf, auf einen Werktag gelegt.
    tag++;
    while (frei(tag) || (f.modus === 'zpo_stillstand' && zeit(GF, tag))) tag++;
    return { beginn, ende: tag };
  }
  for (;;) {
    const bf = f.modus === 'schkg_betreibungsferien' ? zeit(BF, tag) : undefined;
    if (bf) { // Art. 63 SchKG: dritter Tag nach den Ferien, ohne Sa/So/Feiertage
      tag = bf[1];
      for (let k = 0; k < 3;) { tag++; if (!frei(tag)) k++; }
    } else if (frei(tag) || (f.modus === 'zpo_stillstand' && zeit(GF, tag))) tag++;
    else return { beginn, ende: tag };
  }
}

export function orakel(f: Fall): Soll {
  const e = nr(f.ereignis);
  const bf = f.urkunde && f.modus === 'schkg_betreibungsferien' ? zeit(BF, e) : undefined;
  const gf = f.modus === 'zpo_stillstand' && f.einheit !== 'tage' ? zeit(GF, e) : undefined;
  const ruhen = f.modus === 'zpo_stillstand';
  const zu = bf ?? gf;
  const lesarten = zu
    ? [zaehle(f, zu[1], zu[1] + 1, ruhen), zaehle(f, zu[1] + 1, zu[1] + 1, ruhen)]
    : [zaehle(f, e, e, ruhen)];
  if (ruhen && f.einheit === 'jahre') lesarten.push(zaehle(f, e, e, false));
  const w = f.fristnatur === 'wartefrist';
  const haupt = lesarten.reduce((h, l) => ((w ? l.ende > h.ende : l.ende < h.ende) ? l : h));
  return {
    beginn: iso(haupt.beginn), ende: iso(haupt.ende),
    andere: [...new Set(lesarten.map((l) => iso(l.ende)))].filter((x) => x !== iso(haupt.ende)),
  };
}

/** Alle Zustelltage von `von` bis `bis` × Fristen, Regime, Fristnatur. */
export function* raster(von: string, bis: string, schritt = 1): Generator<Fall> {
  const fristen: [Fall['einheit'], number][] = [['tage', 5], ['tage', 10], ['tage', 20], ['monate', 1], ['monate', 6], ['monate', 15], ['jahre', 1], ['jahre', 2]];
  for (let n = nr(von); n <= nr(bis); n += schritt) {
    for (const [einheit, laenge] of fristen) {
      for (const fristnatur of ['frist', 'wartefrist'] as const) {
        const b = { ereignis: iso(n), einheit, laenge, fristnatur };
        yield { ...b, modus: 'schkg_betreibungsferien', urkunde: true };
        yield { ...b, modus: 'schkg_betreibungsferien', urkunde: false };
        yield { ...b, modus: 'zpo_stillstand', urkunde: false };
        yield { ...b, modus: 'kein', urkunde: false };
        // Verfahren nach Rechtsvorschlag: ab Zustelltag, 2 bzw. 30 Tage danach.
        for (const d of [0, 2, 30]) yield { ...b, modus: 'schkg_betreibungsferien', urkunde: true, hemmung: [iso(n + d), iso(n + d + 60)] };
      }
    }
  }
}
