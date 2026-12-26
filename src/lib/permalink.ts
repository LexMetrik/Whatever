// ─── Permalink-Codec — geteilter Baustein (FAHRPLAN-PRAXIS 1.3) ─────────────
//
// Verallgemeinert das Tagerechner-Muster (fristQueryKodieren/Lesen): Jede
// Rechner-Form deklariert nur noch eine Spec (Feld → kurzer Query-Param +
// Typ + optionale Validierung); Kodieren/Lesen laufen hier. Deterministisch,
// kein Tracking, rein lokal (§2/§8). Beim Lesen wird typgeprüft und
// validiert — Ungültiges wird stillschweigend weggelassen (die Engines
// validieren ohnehin erneut).

import { ISO_DATUM_RE } from './datumsUtils';

type PermalinkFeld<V> =
  // leer: '' wird als «p=» geschrieben (geleertes Feld), sonst fehlte es und beim Öffnen stünde der Vorgabewert da.
  | { p: string; typ: 'str'; gueltig?: (v: string) => boolean; leer?: boolean }
  | { p: string; typ: 'num'; gueltig?: (v: number) => boolean }
  | { p: string; typ: 'bool' }
  // json: für kleine Arrays/Objekte (z. B. Sperrereignisse, Stillstände).
  | { p: string; typ: 'json'; gueltig?: (v: V) => boolean };

export type PermalinkSpec<T> = { [K in keyof T & string]?: PermalinkFeld<T[K]> };

/** Format UND Kalender-Plausibilität (Ultra-Review NIEDRIG 7.6.2026:
 *  «2026-02-30» passierte den Wächter). Logik lebt in datumsUtils
 *  (/simplify Reuse#3) — hier nur der Spec-übliche Name. */
export { istGueltigesISO as istISO } from './datumsUtils';

/** Datumseingabe eines Formulars, auch eine unmögliche («2026-02-31»): Das Feld meldet sie beim Neuladen wieder. */
export const istDatumsEingabe = (v: string) => ISO_DATUM_RE.test(v);

const KANTONE_GUELTIG = new Set(['AG', 'AI', 'AR', 'BE', 'BL', 'BS', 'FR', 'GE', 'GL', 'GR', 'JU', 'LU', 'NE', 'NW', 'OW', 'SG', 'SH', 'SO', 'SZ', 'TG', 'TI', 'UR', 'VD', 'VS', 'ZG', 'ZH']);
export const istKanton = (v: string) => KANTONE_GUELTIG.has(v);

/** Erzeugt einen Wertelisten-Wächter (Select-Felder: nur bekannte Codes). */
export const einerVon = (...werte: string[]) => {
  const set = new Set(werte);
  return (v: string) => set.has(v);
};

export function permalinkKodieren<T extends Record<string, unknown>>(spec: PermalinkSpec<T>, werte: T): string {
  const p = new URLSearchParams();
  for (const [feld, def] of Object.entries(spec) as [string, PermalinkFeld<unknown>][]) {
    const v = werte[feld];
    if (v == null) continue;
    switch (def.typ) {
      case 'str':
        if (typeof v === 'string' && (v !== '' || def.leer)) p.set(def.p, v);
        break;
      case 'num':
        if (typeof v === 'number' && Number.isFinite(v)) p.set(def.p, String(v));
        break;
      case 'bool':
        // Explizit '1'/'0': false kann vom Default abweichen und muss den
        // Link überleben (z. B. gerichtshinweisStillstand, Art. 145 Abs. 3).
        if (typeof v === 'boolean') p.set(def.p, v ? '1' : '0');
        break;
      case 'json':
        if (Array.isArray(v) ? v.length > 0 : typeof v === 'object') p.set(def.p, JSON.stringify(v));
        break;
    }
  }
  const s = p.toString();
  return s ? `?${s}` : '';
}

export function permalinkLesen<T extends Record<string, unknown>>(spec: PermalinkSpec<T>, query: string): Partial<T> {
  const p = new URLSearchParams(query);
  const aus: Record<string, unknown> = {};
  for (const [feld, def] of Object.entries(spec) as [string, PermalinkFeld<unknown>][]) {
    const roh = p.get(def.p);
    if (roh == null) continue;
    switch (def.typ) {
      case 'str':
        if (!def.gueltig || def.gueltig(roh) || (def.leer && roh === '')) aus[feld] = roh;
        break;
      case 'num': {
        // Bug-Check 10.6.2026 (NIEDRIG): Number('') === 0 — ein vorhandener,
        // aber leerer Parameter ('?z=') injizierte sonst die 0 statt (wie
        // jeder andere ungültige Wert) wegzufallen.
        if (roh.trim() === '') break;
        const n = Number(roh);
        if (Number.isFinite(n) && (!def.gueltig || def.gueltig(n))) aus[feld] = n;
        break;
      }
      case 'bool':
        if (roh === '1' || roh === '0') aus[feld] = roh === '1';
        break;
      case 'json':
        try {
          const v = JSON.parse(roh);
          if (!def.gueltig || def.gueltig(v)) aus[feld] = v;
        } catch { /* ungültig → weglassen */ }
        break;
    }
  }
  return aus as Partial<T>;
}

// ─── Zwei Werkzeuge auf einer Seite (RV-156) ────────────────────────────────
// Vier Seiten zeigen unter dem Formular den Block «Ereignis-Fristen». In der Seiten-Adresse steht das Formular ohne
// Vorsatz (wie auf Seiten mit einem Werkzeug), der Block mit `ef.`. Sein geteilter Link trägt keinen Vorsatz und ist
// an `ev` erkennbar, das nur er kennt: Eine solche Adresse gehört ganz dem Block, das Formular liest sie nicht.

export type AdressTeil = 'formular' | 'block';
const VORSATZ = 'ef.';

function zerlege(search: string): Record<AdressTeil, string[]> {
  const paare = search.replace(/^\?/, '').split('&').filter(Boolean);
  if (paare.some((x) => x.startsWith('ev='))) return { formular: [], block: paare.filter((x) => !x.startsWith(VORSATZ)) };
  return {
    formular: paare.filter((x) => !x.startsWith(VORSATZ)),
    block: paare.filter((x) => x.startsWith(VORSATZ)).map((x) => x.slice(VORSATZ.length)),
  };
}
const alsSearch = (paare: string[]) => (paare.length ? `?${paare.join('&')}` : '');

/** Der Teil der Seiten-Adresse, der diesem Werkzeug gehört, ohne Vorsatz. */
export const adressTeil = (search: string, teil: AdressTeil): string => alsSearch(zerlege(search)[teil]);

/** Seiten-Adresse mit neuem Stand (`query`) des einen Werkzeugs; der Teil des anderen bleibt.
 *  `fremd`: Parameter der übrigen Reiter desselben Formulars; sie bleiben hinter dem eigenen Stand stehen. */
export function adresseMitTeil(search: string, teil: AdressTeil, query: string, fremd?: ReadonlySet<string>): string {
  const teile = zerlege(search);
  const bleibt = teile[teil].filter((x) => fremd?.has(x.split('=')[0]));
  teile[teil] = [...query.replace(/^\?/, '').split('&').filter(Boolean), ...bleibt];
  return alsSearch([...teile.formular, ...teile.block.map((x) => VORSATZ + x)]);
}
