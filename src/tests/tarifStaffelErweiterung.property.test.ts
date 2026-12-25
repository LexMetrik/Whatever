// ─── Property-Tests RL-27: Staffel-Primitiv, Opt-in-Erweiterungen ────────────
//
// Ergänzt tarifStaffelErweiterung.test.ts (Beispielfälle) um zufallsgetriebene
// Eigenschaften mit festem Seed (§2). Der Opt-out-Test prüft nur, dass für jede
// real geladene Tarifregel explizit gesetzte, aber leere Optionen (`undefined`)
// dasselbe liefern wie fehlende Felder (inkl. schritte/hinweis). Das ist KEIN
// Neutralitätsbeweis gegen den Stand vor RL-27 (er vergleicht die neue
// Implementierung mit sich selbst); diesen Beweis tragen die byte-gleichen
// Golden-Outputs (npm run golden:vergleich) und die unveränderten Bestandstests. Die übrigen Eigenschaften nutzen synthetische Regeln mit
// RAPPEN-GANZZAHLIGEN Eingaben und einem unabhängigen Ganzzahl-Orakel
// (keine Wiederverwendung der Implementierung im Erwartungswert).
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { auswertenTarif, type Rundung, type TarifRegel, type TarifErgebnis } from '../lib/tarif/staffel';
import * as beurkundung from '../data/tarif/beurkundung';
import * as gerichtskosten from '../data/tarif/gerichtskosten';
import * as notariat from '../data/tarif/notariat-grundbuch';
import * as parteientschaedigung from '../data/tarif/parteientschaedigung';
import * as nv from '../data/tarif/nicht-vermoegensrechtlich';
import * as schlichtung from '../data/tarif/schlichtung';
import * as bger from '../data/tarif/bundesgericht';
import * as grundbuch from '../data/tarif/grundbuch';

fc.configureGlobal({ seed: 20261015, numRuns: 300 });

// ─── Korpus: ALLE Tarifregeln aller Datenmodule (generisch eingesammelt) ──────
// Je Regel mit Fundort «modul.EXPORT.…KANTON», damit das Options-Inventar am Kanton hängt.
interface Fund { pfad: string; regel: TarifRegel }
function sammle(v: unknown, pfad: string, out: Fund[], tiefe = 0): void {
  if (!v || typeof v !== 'object' || tiefe > 4) return;
  const o = v as Record<string, unknown>;
  const r = o.regel as { typ?: unknown } | undefined;
  if (r && typeof r === 'object' && typeof r.typ === 'string') out.push({ pfad, regel: r as TarifRegel });
  for (const k of Object.keys(o)) if (k !== 'regel') sammle(o[k], `${pfad}.${k}`, out, tiefe + 1);
}
const FUNDE: Fund[] = [];
for (const [modul, m] of Object.entries({ beurkundung, gerichtskosten, notariat, parteientschaedigung, nv, schlichtung, bger, grundbuch })) {
  for (const [name, v] of Object.entries(m)) sammle(v, `${modul}.${name}`, FUNDE);
}
const KORPUS: TarifRegel[] = FUNDE.map((f) => f.regel);

const rappen = (max: number) => fc.integer({ min: 0, max });
const chfVon = (r: number) => r / 100;

describe('Opt-out-Pfad — identisch mit Default-Pfad', () => {
  it('Korpus ist nicht leer (Sicherung gegen leeres Einsammeln)', () => {
    expect(KORPUS.length).toBeGreaterThan(200);
  });

  // Regeln, die eine Option tragen (hier: die Basisrundung der Pfandsumme im Eintragsteil
  // BS/AG/VS, V EG ZGB BS § 51 Abs. 1 lit. b, GBAG AG § 4 Abs. 1, OcRF VS Art. 32 al. 3; RL-28), sind vom Opt-out-
  // Vergleich ausgenommen: Das Überschreiben mit `undefined` würde die Datenoption löschen
  // und eine andere Regel vergleichen. Sie werden gezählt und als Liste fixiert.
  const hatOption = (r: TarifRegel): boolean => {
    const o = r as { basisRundung?: unknown; ergebnisRundung?: unknown; streitwertFaktor?: unknown };
    // RV-21: der Richtpunkt (`interpoliert`, TG AnwT § 5 Abs. 2) ist ebenfalls eine RL-27-Option (je Band)
    const interpoliert = r.typ === 'staffel_rahmen' && r.baender.some((b) => b.interpoliert);
    // DEKLARIERTE ÄNDERUNG (RV-22, 25.12.2026, §6.3): RV-18-Rest, Prozentzuschlag auf die feste Obergrenze (SO, BL)
    const zuschlag = r.typ === 'staffel_rahmen' && r.baender.some((b) => b.maxZuschlagProzent !== undefined);
    return interpoliert || zuschlag || o.basisRundung !== undefined || o.ergebnisRundung !== undefined || o.streitwertFaktor !== undefined;
  };
  const OHNE_OPTION = KORPUS.filter((r) => !hatOption(r));
  /** Alle gesetzten Optionen einer Regel als Text (Teil des Inventars). */
  const optionen = (r: TarifRegel): string => {
    const o = r as { basisRundung?: Rundung; ergebnisRundung?: Rundung; streitwertFaktor?: unknown };
    const baender = r.typ === 'staffel_rahmen' ? r.baender.filter((b) => b.interpoliert).map((b) => b.grenzeChf) : [];
    return [
      o.basisRundung && `basis ${o.basisRundung.richtung} ${o.basisRundung.schrittChf}`,
      o.ergebnisRundung && `ergebnis ${o.ergebnisRundung.richtung} ${o.ergebnisRundung.schrittChf}`,
      o.streitwertFaktor !== undefined && `faktor ${JSON.stringify(o.streitwertFaktor)}`,
      baender.length > 0 && `interpoliert bis ${baender.join('/')}`,
      ...(r.typ === 'staffel_rahmen' ? r.baender.filter((b) => b.maxZuschlagProzent !== undefined).map((b) => `Obergrenze ${b.maxChf} plus ${b.maxZuschlagProzent} % ab Band ${b.grenzeChf}`) : []),
    ].filter(Boolean).join(' + ');
  };

  // DEKLARIERTE VERSCHÄRFUNG (RV-21 Nachzug, 24.12.2026, §6.3): vorher zählte das Inventar
  // nur Regeltyp + Basisrundung; eine Option am falschen Kanton blieb grün. Jetzt steht
  // je Fundort (Modul, Export, Kanton) genau, welche Option gesetzt ist.
  it('Inventar: jede gesetzte Option steht am richtigen Tarif und Kanton', () => {
    const ist = Object.fromEntries(FUNDE.filter((f) => hatOption(f.regel)).map((f) => [f.pfad, `${f.regel.typ}${f.regel.typ === 'promille' ? ` ${f.regel.promille}` : ''}: ${optionen(f.regel)}`]));
    expect(ist).toEqual({
      // SZ: SRSZ 213.512 § 5 Abs. 1 Nr. 1/2 («bzw. Bruchteile davon»), GRUNDSTUECKKAUF_BEURKUNDUNG ist Alias von NOTARIAT
      'notariat.NOTARIAT.SZ': 'staffel_sockel_prozent: basis auf 50000',
      'beurkundung.GRUNDSTUECKKAUF_BEURKUNDUNG.SZ': 'staffel_sockel_prozent: basis auf 50000',
      'beurkundung.SONDERTARIFE.schuldbrief.SZ': 'staffel_sockel_prozent: basis auf 50000',
      // DEKLARIERTE ÄNDERUNG (RV-97, 25.12.2026, §6.3): übrige SZ-Posten nach Nr. 1 und 2; Stockwerkeigentum auf 70 % (50’000 ÷ 0,7).
      'beurkundung.SONDERTARIFE.baurecht.SZ': 'staffel_sockel_prozent: basis auf 50000',
      'beurkundung.SONDERTARIFE.vorkaufsrecht.SZ': 'staffel_sockel_prozent: basis auf 50000',
      'beurkundung.SONDERTARIFE.dienstbarkeit.SZ': 'staffel_sockel_prozent: basis auf 50000',
      'beurkundung.SONDERTARIFE.schenkung.SZ': 'staffel_sockel_prozent: basis auf 50000',
      'grundbuch.GRUNDBUCH_EINTRAG.grundpfand.SZ': 'staffel_sockel_prozent: basis auf 50000',
      'grundbuch.GRUNDBUCH_EINTRAG.stockwerkeigentum.SZ': `staffel_sockel_prozent: basis auf ${50000 / 0.7}`,
      // Eigentum Kauf (RL-29 T3); GRUNDBUCH_EIGENTUM_KAUF ist Alias von GRUNDBUCH.
      // BS V EG ZGB § 51 Abs. 1 lit. b · AG GBAG § 4 Abs. 1 · VS OcRF Art. 32 al. 3
      'notariat.GRUNDBUCH.BS': 'promille 1: basis auf 1000',
      'grundbuch.GRUNDBUCH_EIGENTUM_KAUF.BS': 'promille 1: basis auf 1000',
      'notariat.GRUNDBUCH.AG': 'promille 4: basis naechste 1000',
      'grundbuch.GRUNDBUCH_EIGENTUM_KAUF.AG': 'promille 4: basis naechste 1000',
      'notariat.GRUNDBUCH.VS': 'promille 2: basis auf 1000',
      'grundbuch.GRUNDBUCH_EIGENTUM_KAUF.VS': 'promille 2: basis auf 1000',
      // Grundpfand (RL-28), dieselben Normen
      'grundbuch.GRUNDBUCH_EINTRAG.grundpfand.BS': 'promille 1: basis auf 1000',
      'grundbuch.GRUNDBUCH_EINTRAG.grundpfand.AG': 'promille 1.5: basis naechste 1000',
      'grundbuch.GRUNDBUCH_EINTRAG.grundpfand.VS': 'promille 1: basis auf 1000',
      // DEKLARIERTE ÄNDERUNG (RV-97, 25.12.2026, §6.3): übrige Eintragungsarten derselben Erlasse
      'grundbuch.GRUNDBUCH_EINTRAG.eigentum_erbgang.AG': 'promille 2: basis naechste 1000',
      'grundbuch.GRUNDBUCH_EINTRAG.dienstbarkeit.AG': 'promille 1: basis naechste 1000',
      'grundbuch.GRUNDBUCH_EINTRAG.baurecht.AG': 'promille 2.5: basis naechste 1000',
      'grundbuch.GRUNDBUCH_EINTRAG.vormerkung.AG': 'promille 1: basis naechste 1000',
      'grundbuch.GRUNDBUCH_EINTRAG.stockwerkeigentum.AG': 'promille 2: basis naechste 1000',
      'grundbuch.GRUNDBUCH_EINTRAG.parzellierung.AG': 'promille 1: basis naechste 1000',
      'grundbuch.GRUNDBUCH_EINTRAG.eigentum_erbgang.BS': 'promille 0.5: basis auf 1000',
      'grundbuch.GRUNDBUCH_EINTRAG.baurecht.BS': 'promille 0.25: basis auf 1000',
      'grundbuch.GRUNDBUCH_EINTRAG.stockwerkeigentum.BS': 'promille 0.25: basis auf 1000',
      'grundbuch.GRUNDBUCH_EINTRAG.eigentum_erbgang.VS': 'promille 2: basis auf 1000',
      // NE LERF RSN 215.411.6 Art. 3 al. 1 («arrondis au franc supérieur») und al. 2 («tranche de 1000 francs supérieure»)
      'notariat.GRUNDBUCH.NE': 'staffel_sockel_prozent: basis auf 1000 + ergebnis auf 1',
      'grundbuch.GRUNDBUCH_EIGENTUM_KAUF.NE': 'staffel_sockel_prozent: basis auf 1000 + ergebnis auf 1',
      'grundbuch.GRUNDBUCH_EINTRAG.eigentum_erbgang.NE': 'staffel_sockel_prozent: basis auf 1000 + ergebnis auf 1',
      'grundbuch.GRUNDBUCH_EINTRAG.grundpfand.NE': 'staffel_sockel_prozent: basis auf 1000 + ergebnis auf 1',
      // DEKLARIERTE ÄNDERUNG (25.12.2026, §6.3): Baurecht NE nach dem Wert (Arrêté RSN 215.411.60 Art. 20), vorher fest 170
      'grundbuch.GRUNDBUCH_EINTRAG.baurecht.NE': 'staffel_sockel_prozent: basis auf 1000 + ergebnis auf 1',
      // GE REmORFDIT RSG E 1 50.06 Art. 1 al. 5 («arrondi au millier de francs supérieur»)
      'notariat.GRUNDBUCH.GE': 'promille 2.1: basis auf 1000',
      'grundbuch.GRUNDBUCH_EIGENTUM_KAUF.GE': 'promille 2.1: basis auf 1000',
      'grundbuch.GRUNDBUCH_EINTRAG.grundpfand.GE': 'promille 0.85: basis auf 1000',
      // Handänderungssteuer: GE LDE Art. 8 («de 10 en 10 francs … sans fraction»), VS LDM Art. 14 al. 2
      'notariat.HANDAENDERUNGSSTEUER.GE': 'promille 30: basis auf 10',
      'notariat.HANDAENDERUNGSSTEUER.VS': 'staffel_voll_prozent: basis auf 100',
      // RV-21: NE LTFrais Art. 12 al. 1 «arrondi à la dizaine inférieure»
      'gerichtskosten.GERICHTSKOSTEN.NE': 'staffel_sockel_prozent: ergebnis ab 10',
      // RV-21 (25.12.2026): Obergrenze nach Streitwert, SG Art. 11 GKV, AI Art. 15 GGV (Deckel Art. 45 Abs. 2 GOG), AR Art. 20 GebO
      ...Object.fromEntries((['SG', 'AI', 'AR'] as const).map((k) => [`gerichtskosten.GERICHTSKOSTEN.${k}`,
        `rahmen: faktor {"stufen":[{"ueberChf":50000,"faktor":2},{"ueberChf":100000,"faktor":3},{"ueberChf":250000,"faktor":3}],"jeWeitereChf":250000,"plusFaktor":1,"stufenZaehlung":"angefangen","seite":"bis"${k === 'AI' ? ',"hoechstChf":360000' : ''}}`])),
      // RV-21: TG AnwT § 5 Abs. 2 «nach dem Streitwert interpoliert»; oberstes Band offen, ohne Richtpunkt
      'parteientschaedigung.PARTEIENTSCHAEDIGUNG.TG': 'staffel_rahmen: interpoliert bis 2000/5000/10000/30000/100000/500000/2000000',
      // RV-18-Rest: SO § 145 Abs. 2 GT (über 1 Mio), BL § 7 Abs. 1 Tarifordnung (über 2 Mio)
      'gerichtskosten.GERICHTSKOSTEN.SO': 'staffel_rahmen: Obergrenze 50000 plus 1 % ab Band Infinity',
      'parteientschaedigung.PARTEIENTSCHAEDIGUNG.BL': 'staffel_rahmen: Obergrenze 75000 plus 2 % ab Band Infinity',
    });
  });

  it('jede reale Regel ohne gesetzte Option: explizit leere Optionen (undefined) == Regel ohne diese Felder (strikt, inkl. schritte)', () => {
    fc.assert(
      fc.property(fc.nat({ max: OHNE_OPTION.length - 1 }), rappen(10_000_000_000), (i, r) => {
        const regel = OHNE_OPTION[i];
        const x = chfVon(r);
        const mitLeer = { ...regel, basisRundung: undefined, ergebnisRundung: undefined, streitwertFaktor: undefined } as TarifRegel;
        const a = auswertenTarif(regel, x);
        const b = auswertenTarif(mitLeer, x);
        expect(b).toStrictEqual(a);
        expect(JSON.stringify(b)).toBe(JSON.stringify(a));
        expect('richtpunktChf' in a).toBe(false);
      }),
    );
  });
});

// ─── basisRundung ────────────────────────────────────────────────────────────
describe('basisRundung — Eigenschaften', () => {
  const schritt = fc.constantFrom(10, 50, 1000, 50_000);
  const richtung = fc.constantFrom('auf', 'ab', 'naechste') as fc.Arbitrary<'auf' | 'ab' | 'naechste'>;
  /** Ganzzahl-Orakel in Rappen (exakt): gerundeter Wert in CHF. */
  const orakel = (r: number, s: number, d: 'auf' | 'ab' | 'naechste'): number => {
    const m = s * 100;
    const q = Math.floor(r / m);
    const rest = r - q * m;
    const n = rest === 0 ? q : d === 'auf' ? q + 1 : d === 'ab' ? q : rest * 2 >= m ? q + 1 : q;
    return n * s;
  };
  const promille = (s: number, d: 'auf' | 'ab' | 'naechste'): TarifRegel => ({ typ: 'promille', promille: 2, basisRundung: { schrittChf: s, richtung: d } });
  const ohne: TarifRegel = { typ: 'promille', promille: 2 };

  it('f_mit(x) == f_ohne(rund(x)) (unabhängiges Orakel)', () => {
    fc.assert(fc.property(rappen(10_000_000_000), schritt, richtung, (r, s, d) => {
      const mit = auswertenTarif(promille(s, d), chfVon(r));
      const erwartet = auswertenTarif(ohne, orakel(r, s, d));
      expect(mit.deterministisch && mit.betragChf).toBe(erwartet.deterministisch && erwartet.betragChf);
    }));
  });
  it('Idempotenz an Vielfachen und |rund(x) − x| < Schritt; auf ≥ x, ab ≤ x', () => {
    fc.assert(fc.property(rappen(10_000_000_000), schritt, richtung, (r, s, d) => {
      const g = orakel(r, s, d);
      expect(Math.abs(g - chfVon(r))).toBeLessThan(s);
      if (d === 'auf') expect(g).toBeGreaterThanOrEqual(chfVon(r));
      if (d === 'ab') expect(g).toBeLessThanOrEqual(chfVon(r));
      expect(g % s).toBe(0);
      const a = auswertenTarif(promille(s, d), g);
      const b = auswertenTarif(ohne, g);
      expect(a.deterministisch && a.betragChf).toBe(b.deterministisch && b.betragChf);
    }));
  });
  it('Monotonie: x1 ≤ x2 ⇒ f(x1) ≤ f(x2)', () => {
    fc.assert(fc.property(rappen(10_000_000_000), rappen(10_000_000_000), schritt, richtung, (r1, r2, s, d) => {
      const [lo, hi] = r1 <= r2 ? [r1, r2] : [r2, r1];
      const a = auswertenTarif(promille(s, d), chfVon(lo));
      const b = auswertenTarif(promille(s, d), chfVon(hi));
      expect((a.deterministisch && a.betragChf) as number).toBeLessThanOrEqual((b.deterministisch && b.betragChf) as number);
    }));
  });
  it('wirkt auch vor der Bandwahl (Staffel): Band = Band von rund(x)', () => {
    const baender = [{ bisChf: 100_000, chf: 1 }, { bisChf: 500_000, chf: 2 }, { bisChf: Infinity, chf: 3 }];
    fc.assert(fc.property(rappen(100_000_000), richtung, (r, d) => {
      const mit = auswertenTarif({ typ: 'staffel_inklusiv', baender, basisRundung: { schrittChf: 1000, richtung: d } }, chfVon(r));
      const erwartet = auswertenTarif({ typ: 'staffel_inklusiv', baender }, orakel(r, 1000, d));
      expect(mit.deterministisch && mit.betragChf).toBe(erwartet.deterministisch && erwartet.betragChf);
    }));
  });
});

// ─── ergebnisRundung ─────────────────────────────────────────────────────────
describe('ergebnisRundung — Eigenschaften', () => {
  const richtung = fc.constantFrom('auf', 'ab') as fc.Arbitrary<'auf' | 'ab'>;
  const schritt = fc.constantFrom(5, 10, 50, 1000);
  const basisRegel: TarifRegel = { typ: 'sockel_prozent', prozent: 13, maxChf: 300_000 };
  // DEKLARIERTE ÄNDERUNG (RV-21 Nachzug, 24.12.2026, §6.3): der Vergleichswert war der bereits
  // auf Rappen gerundete Betrag und trug damit die Zwischenrundung mit, die NE Art. 12 al. 1
  // verletzt (4379.998 → 4380.00 → «ab» 4380 statt 4370). Jetzt exaktes Ganzzahl-Orakel in 1/10’000 CHF.
  it('Ergebnis = einmalige Rundung des exakten Betrags (Ganzzahl-Orakel), nie über (gerundetem) Deckel', () => {
    fc.assert(fc.property(rappen(10_000_000_000), schritt, richtung, (r, s, d) => {
      const rund = auswertenTarif({ ...basisRegel, ergebnisRundung: { schrittChf: s, richtung: d } } as TarifRegel, chfVon(r));
      if (!rund.deterministisch) throw new Error('erwartet deterministisch');
      const roh = Math.min(r * 13, 300_000 * 10_000); // Rappen × 13 % = 1/10’000 CHF, exakt
      const m = s * 10_000;
      const q = Math.floor(roh / m);
      expect(rund.betragChf).toBe((d === 'auf' && roh % m !== 0 ? q + 1 : q) * s);
      if (300_000 % s === 0) expect(rund.betragChf).toBeLessThanOrEqual(300_000);
    }));
  });
  it('Nachzug A2: gerundetes Ergebnis liegt immer in [min, max] (auch wenn die Grenzen keine Vielfachen des Schritts sind)', () => {
    const mmArb = fc.tuple(fc.integer({ min: 0, max: 200_000 }), fc.integer({ min: 0, max: 200_000 })).map(([a, b]) => [Math.min(a, b) / 100, Math.max(a, b) / 100] as const);
    fc.assert(fc.property(rappen(10_000_000), mmArb, schritt, richtung, (r, [mn, mx], s, d) => {
      const reg = { typ: 'promille', promille: 3, minChf: mn, maxChf: mx, ergebnisRundung: { schrittChf: s, richtung: d } } as TarifRegel;
      const e = auswertenTarif(reg, chfVon(r));
      if (!e.deterministisch) throw new Error('erwartet deterministisch');
      expect(e.betragChf).toBeGreaterThanOrEqual(mn - 1e-9);
      expect(e.betragChf).toBeLessThanOrEqual(mx + 1e-9);
    }));
  });
  it('Monotonie bleibt erhalten', () => {
    fc.assert(fc.property(rappen(10_000_000_000), rappen(10_000_000_000), schritt, richtung, (r1, r2, s, d) => {
      const [lo, hi] = r1 <= r2 ? [r1, r2] : [r2, r1];
      const reg = { ...basisRegel, ergebnisRundung: { schrittChf: s, richtung: d } } as TarifRegel;
      const a = auswertenTarif(reg, chfVon(lo));
      const b = auswertenTarif(reg, chfVon(hi));
      expect((a.deterministisch && a.betragChf) as number).toBeLessThanOrEqual((b.deterministisch && b.betragChf) as number);
    }));
  });
  it('exakte Vielfache bleiben unverändert (kein Kippen durch Gleitkomma)', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 1_000_000 }), schritt, richtung, (n, s, d) => {
      const reg: TarifRegel = { typ: 'summe', teile: [{ etikett: 'A', regel: { typ: 'fix', chf: n * s - 0.1 } }, { etikett: 'B', regel: { typ: 'fix', chf: 0.1 } }], ergebnisRundung: { schrittChf: s, richtung: d } };
      const e = auswertenTarif(reg, 0);
      expect(e.deterministisch && e.betragChf).toBe(n * s);
    }));
  });
});

// ─── summe ───────────────────────────────────────────────────────────────────
describe('summe — Eigenschaften', () => {
  const teilArb = fc.oneof(
    fc.record({ typ: fc.constant('fix' as const), chf: fc.integer({ min: 0, max: 1_000_000 }).map((c) => c / 100) }),
    fc.record({ typ: fc.constant('promille' as const), promille: fc.constantFrom(0.5, 1, 1.5, 2, 4), maxChf: fc.option(fc.integer({ min: 100, max: 50_000 }), { nil: undefined }) }),
  ) as fc.Arbitrary<TarifRegel>;
  const teile = fc.array(teilArb, { minLength: 1, maxLength: 4 });
  const mitEtikett = (rs: TarifRegel[]) => rs.map((regel, i) => ({ etikett: `T${i + 1}`, regel }));
  const wert = (e: TarifErgebnis): number => (e.deterministisch ? e.betragChf : NaN);

  it('Σ-Gleichheit und Reihenfolge-Invarianz (deterministische Teile)', () => {
    fc.assert(fc.property(teile, rappen(10_000_000_000), (rs, r) => {
      const x = chfVon(r);
      const summe = auswertenTarif({ typ: 'summe', teile: mitEtikett(rs) }, x);
      const einzeln = rs.map((t) => wert(auswertenTarif(t, x)));
      const erwartet = Math.round(einzeln.reduce((a, b) => a + Math.round(b * 100), 0)) / 100;
      expect(wert(summe)).toBe(erwartet);
      const umgekehrt = auswertenTarif({ typ: 'summe', teile: mitEtikett([...rs].reverse()) }, x);
      expect(wert(umgekehrt)).toBe(wert(summe));
    }));
  });
  it('Deckel der Summe nie überschritten, Mindestbetrag nie unterschritten', () => {
    fc.assert(fc.property(teile, rappen(10_000_000_000), fc.integer({ min: 0, max: 5000 }), fc.integer({ min: 5000, max: 80_000 }), (rs, r, min, max) => {
      const e = auswertenTarif({ typ: 'summe', teile: mitEtikett(rs), minChf: min, maxChf: max }, chfVon(r));
      expect(wert(e)).toBeLessThanOrEqual(max);
      expect(wert(e)).toBeGreaterThanOrEqual(min);
    }));
  });
  it('Additivität der Spannen: von = Σ von, bis = Σ bis; Rahmen-Teil macht Spanne', () => {
    fc.assert(fc.property(
      teile,
      fc.integer({ min: 0, max: 100_000 }), fc.integer({ min: 0, max: 100_000 }),
      rappen(10_000_000_000),
      (rs, a, b, r) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        const x = chfVon(r);
        const e = auswertenTarif({ typ: 'summe', teile: [...mitEtikett(rs), { etikett: 'R', regel: { typ: 'rahmen', vonChf: lo, bisChf: hi } }] }, x);
        const basis = rs.map((t) => wert(auswertenTarif(t, x)));
        const s = Math.round(basis.reduce((acc, v) => acc + Math.round(v * 100), 0));
        expect(e.deterministisch).toBe(false);
        if (e.deterministisch) return;
        expect(e.vonChf).toBe((s + lo * 100) / 100);
        expect(e.bisChf).toBe((s + hi * 100) / 100);
        expect(e.vonChf as number).toBeLessThanOrEqual(e.bisChf as number);
      },
    ));
  });
  it('ein formel_extern-Teil ⇒ nie ein Betrag oder eine Grenze', () => {
    fc.assert(fc.property(teile, rappen(10_000_000_000), (rs, r) => {
      const e = auswertenTarif({ typ: 'summe', teile: [...mitEtikett(rs), { etikett: 'X', regel: { typ: 'formel_extern', hinweis: 'Nach Aufwand' } }] }, chfVon(r));
      expect(e.deterministisch).toBe(false);
      if (e.deterministisch) return;
      expect(e.vonChf).toBeUndefined();
      expect(e.bisChf).toBeUndefined();
      expect(e.hinweis.endsWith('.')).toBe(true);
    }));
  });
});

// ─── streitwertFaktor ────────────────────────────────────────────────────────
describe('streitwertFaktor — Eigenschaften', () => {
  const stufen = [{ ueberChf: 50_000, faktor: 2 }, { ueberChf: 100_000, faktor: 3 }, { ueberChf: 250_000, faktor: 3 }];
  const regel = (z: 'angefangen' | 'voll', hoechst?: number): TarifRegel => ({
    typ: 'rahmen', vonChf: 500, bisChf: 6000,
    streitwertFaktor: { stufen, jeWeitereChf: 250_000, plusFaktor: 1, stufenZaehlung: z, seite: 'bis', hoechstChf: hoechst },
  });
  /** Faktor-Orakel in Rappen-Ganzzahlen (exakt). */
  const faktorOrakel = (r: number, z: 'angefangen' | 'voll'): number => {
    if (r <= 5_000_000) return 1;
    if (r <= 10_000_000) return 2;
    if (r <= 25_000_000) return 3;
    const rest = r - 25_000_000;
    const n = z === 'voll' ? Math.floor(rest / 25_000_000) : Math.ceil(rest / 25_000_000);
    return 3 + n;
  };
  const zaehlung = fc.constantFrom('angefangen', 'voll') as fc.Arbitrary<'angefangen' | 'voll'>;

  it('Untergrenze konstant; Obergrenze = Grund × Faktor (Orakel), ≤ Höchstgrenze', () => {
    fc.assert(fc.property(rappen(10_000_000_000), zaehlung, fc.option(fc.integer({ min: 6000, max: 200_000 }), { nil: undefined }), (r, z, h) => {
      const e = auswertenTarif(regel(z, h), chfVon(r));
      if (e.deterministisch) throw new Error('erwartet Spanne');
      expect(e.vonChf).toBe(500);
      const roh = 6000 * faktorOrakel(r, z);
      expect(e.bisChf).toBe(h !== undefined ? Math.min(roh, h) : roh);
      if (h !== undefined) expect(e.bisChf as number).toBeLessThanOrEqual(h);
    }));
  });
  it('Obergrenze ist in x nicht fallend und nie unter dem Grundrahmen', () => {
    fc.assert(fc.property(rappen(10_000_000_000), rappen(10_000_000_000), zaehlung, (r1, r2, z) => {
      const [lo, hi] = r1 <= r2 ? [r1, r2] : [r2, r1];
      const a = auswertenTarif(regel(z), chfVon(lo));
      const b = auswertenTarif(regel(z), chfVon(hi));
      if (a.deterministisch || b.deterministisch) throw new Error('erwartet Spanne');
      expect(a.bisChf as number).toBeLessThanOrEqual(b.bisChf as number);
      expect(a.bisChf as number).toBeGreaterThanOrEqual(6000);
    }));
  });
  it('angefangen ≥ voll, Differenz höchstens eine Tranche', () => {
    fc.assert(fc.property(rappen(10_000_000_000), (r) => {
      const a = auswertenTarif(regel('angefangen'), chfVon(r));
      const v = auswertenTarif(regel('voll'), chfVon(r));
      if (a.deterministisch || v.deterministisch) throw new Error('erwartet Spanne');
      const d = (a.bisChf as number) - (v.bisChf as number);
      expect(d === 0 || d === 6000).toBe(true);
    }));
  });
});

// ─── Richtpunkt ──────────────────────────────────────────────────────────────
describe('interpolierter Richtpunkt — Eigenschaften', () => {
  const tg: TarifRegel = {
    typ: 'staffel_rahmen',
    baender: [
      { grenzeChf: 30_000, minChf: 2000, maxChf: 5000 },
      { grenzeChf: 100_000, minChf: 5000, maxChf: 10_000, interpoliert: true },
      { grenzeChf: 500_000, minChf: 10_000, maxChf: 30_000, interpoliert: true },
      { grenzeChf: 2_000_000, minChf: 30_000, maxChf: 60_000, interpoliert: true },
      { grenzeChf: Infinity, minChf: 60_000, maxChf: 120_000 },
    ],
  };
  const imRahmen = (e: TarifErgebnis) => {
    if (e.deterministisch) throw new Error('erwartet Spanne');
    return e;
  };
  it('von ≤ Richtpunkt ≤ bis in jedem interpolierten Band', () => {
    fc.assert(fc.property(fc.integer({ min: 3_000_001, max: 200_000_000 }), (r) => {
      const e = imRahmen(auswertenTarif(tg, chfVon(r)));
      expect(typeof e.richtpunktChf).toBe('number');
      expect(e.richtpunktChf as number).toBeGreaterThanOrEqual(e.vonChf as number);
      expect(e.richtpunktChf as number).toBeLessThanOrEqual(e.bisChf as number);
    }));
  });
  it('monoton in x und stetig über Bandgrenzen (max_i == min_{i+1})', () => {
    fc.assert(fc.property(fc.integer({ min: 3_000_001, max: 200_000_000 }), fc.integer({ min: 3_000_001, max: 200_000_000 }), (r1, r2) => {
      const [lo, hi] = r1 <= r2 ? [r1, r2] : [r2, r1];
      expect(imRahmen(auswertenTarif(tg, chfVon(lo))).richtpunktChf as number)
        .toBeLessThanOrEqual(imRahmen(auswertenTarif(tg, chfVon(hi))).richtpunktChf as number);
    }));
    for (const g of [100_000, 500_000]) {
      const unten = imRahmen(auswertenTarif(tg, g)).richtpunktChf as number;
      const oben = imRahmen(auswertenTarif(tg, g + 0.01)).richtpunktChf as number;
      expect(oben - unten).toBeGreaterThanOrEqual(0);
      expect(oben - unten).toBeLessThan(0.1);
    }
  });
  it('an der oberen Bandgrenze = Obergrenze', () => {
    expect(imRahmen(auswertenTarif(tg, 100_000)).richtpunktChf).toBe(10_000);
    expect(imRahmen(auswertenTarif(tg, 2_000_000)).richtpunktChf).toBe(60_000);
  });
});
