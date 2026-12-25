import { parseISO, addDays, differenceInCalendarDays } from 'date-fns';
import type { Berechnungsergebnis, Normverweis, Rechenschritt } from '../types/legal';
import { formatDatum, istGueltigesISO } from './datumsUtils';
import { rechtsprechung } from '../data/verifikation';

// ─── Verzugszins (Art. 104 OR) – praxistaugliche, event-basierte Berechnung ──
//
// Art. 104 fixiert den ZINSSATZ (Abs. 1: 5%/Jahr dispositiv; Abs. 2: höher vertraglich;
// Abs. 3: kaufmännischer Diskonto), NICHT die Tageszählung. Eingebaut sind ferner:
//  • Anrechnung von Teilzahlungen Kosten/Zinsen vor Kapital (Art. 85 OR);
//  • Zinseszinsverbot (Art. 105 Abs. 3 OR): aufgelaufene Zinsen werden NIE verzinst;
//  • Verzugsbeginn nach Art. 102 (Mahnung / Verfalltag) bzw. Klagezustellung: der
//    Zins läuft ab dem FOLGETAG (BGer 4A_58/2019 E. 4.1);
//  • Zins-, Renten- und Schenkungsforderungen (Art. 105 Abs. 1 OR): Zins erst vom
//    Tag der Anhebung der Betreibung oder Klage an, dieser Tag eingeschlossen.
//  • letzter Zinstag ist der Stichtag bzw. der Tag der Zahlung, er zählt mit
//    (Entscheid 25.12.2026; keine Norm und kein Urteil zum letzten Tag gefunden).
//    Eine Teilzahlung wirkt darum ab dem Folgetag, eine Satzänderung ab ihrem Tag.
// Gerechnet wird exakt (Brüche in Rappen), gerundet kaufmännisch und erst am Schluss.
// Normtexte: OR, Fassung 1.10.2026 (Fedlex, 25.12.2026).

export type VerzugszinsMethode = 'act365' | 'act360' | '30E360';
// 'klage' = Zustellung (Art. 102); 'anhebung' = Einreichung (nur Art. 105 Abs. 1).
export type VerzugsbeginnTyp = 'mahnung' | 'verfalltag' | 'klage' | 'anhebung';
export type SatzGrund = 'gesetzlich' | 'vertraglich' | 'kaufmaennisch';

export type VzEreignis =
  | { typ: 'teilzahlung'; datum: string; betrag: number }
  | { typ: 'satzaenderung'; datum: string; satz: number };

export type VerzugszinsInput = {
  kapital: number;                 // CHF, > 0 (geschuldeter Betrag)
  verzugsbeginn: string;           // yyyy-MM-dd – Eintreffen der Mahnung, Zustellung, Verfalltag oder Anhebung
  beginnTyp?: VerzugsbeginnTyp;    // default 'mahnung'
  stichtag: string;                // yyyy-MM-dd – letzter Zinstag, zählt mit (Zahlung / Urteilstag / heute)
  zinssatzProzent?: number;        // Anfangssatz, default 5
  satzGrund?: SatzGrund;
  methode?: VerzugszinsMethode;    // default 'act365'
  ereignisse?: VzEreignis[];       // Teilzahlungen + Satzänderungen
  rueckstaendigeZinsforderung?: boolean; // Art. 105 Abs. 1 (Zinsen, Renten, geschenkte Summe)
};

// `von` und `bis` sind beide Zinstage (bis und mit).
type VzSegment = {
  von: string; bis: string; tage: number; kapital: number; satz: number; zins: number;
};

export type VerzugszinsErgebnis = Berechnungsergebnis & {
  ersterZinstag: string;
  stichtag: string;
  methode: VerzugszinsMethode;
  tageTotal: number;
  segmente: VzSegment[];
  zinsTotal: number;     // gesamter aufgelaufener Verzugszins
  zinsGetilgt: number;   // durch Teilzahlungen getilgte Zinsen
  zinsOffen: number;     // noch offener Verzugszins
  kapitalOffen: number;  // offenes Restkapital
  totalOffen: number;    // kapitalOffen + zinsOffen
  // formatiert (CHF)
  zinsTotalCHF: string;
  zinsOffenCHF: string;
  kapitalOffenCHF: string;
  totalOffenCHF: string;
  /** Nur bei fehlendem oder unmöglichem Datum: Meldung je Feld (`ereignisse` wie in der Eingabe). */
  datumFehler?: { verzugsbeginn?: string; stichtag?: string; ereignisse: (string | undefined)[] };
};

// ─── Normverweise ─────────────────────────────────────────────────────────

const N_104_1: Normverweis = { artikel: 'Art. 104 Abs. 1 OR', bemerkung: '5 % pro Jahr (dispositiv)' };
const N_104_2: Normverweis = { artikel: 'Art. 104 Abs. 2 OR', bemerkung: 'höherer vertraglicher Zins' };
const N_104_3: Normverweis = { artikel: 'Art. 104 Abs. 3 OR', bemerkung: 'kaufmännischer Bankdiskonto' };
const N_102:   Normverweis = { artikel: 'Art. 102 OR', bemerkung: 'Verzug: Mahnung / Verfalltag' };
const N_85:    Normverweis = { artikel: 'Art. 85 OR', bemerkung: 'Anrechnung: Zinsen/Kosten vor Kapital' };
const N_105_1: Normverweis = { artikel: 'Art. 105 Abs. 1 OR', bemerkung: 'Zinsen, Renten, geschenkte Summe: ab Anhebung der Betreibung/Klage' };
const N_105_3: Normverweis = { artikel: 'Art. 105 Abs. 3 OR', bemerkung: 'Zinseszinsverbot' };
const N_106:   Normverweis = { artikel: 'Art. 106 OR', bemerkung: 'weiterer Verzugsschaden' };

// ─── Helfer ────────────────────────────────────────────────────────────────

// Exakte Rechnung: gekürzte Brüche in Rappen (BigInt). Gleitkomma verfehlt halbe Rappen
// (1'058.50 zu 5 % für einen Tag = 0.145 → 0.15, nicht 0.14).
type Q = { z: bigint; n: bigint };
const q = (z: bigint, n = 1n): Q => {
  let a = z < 0n ? -z : z;
  let b = n;
  while (b) [a, b] = [b, a % b];
  return a ? { z: z / a, n: n / a } : { z: 0n, n: 1n };
};
const plus = (a: Q, b: Q): Q => q(a.z * b.n + b.z * a.n, a.n * b.n);
const minus = (a: Q, b: Q): Q => q(a.z * b.n - b.z * a.n, a.n * b.n);
const kleiner = (a: Q, b: Q): boolean => a.z * b.n < b.z * a.n;
/** Kaufmännisch auf ganze Rappen, ab einem halben Rappen auf (nur Werte ≥ 0). */
const rund = (a: Q): bigint => (2n * a.z + a.n) / (2n * a.n);
const inCHF = (rp: bigint): number => Number(rp) / 100;
/** Dezimaleingabe in ganze 10^-stellen, über die Dezimaldarstellung statt über ein Gleitkomma-Produkt. */
const ganzzahlig = (x: number, stellen: number): bigint =>
  BigInt(Math.round(x < 1e15 ? Number(`${x.toFixed(6)}e${stellen}`) : x * 10 ** stellen));
const inRappen = (chf: number): bigint => ganzzahlig(chf, 2);
const tageText = (n: number): string => `${n} ${n === 1 ? 'Tag' : 'Tage'}`;

/** Schweizer Betragsformat mit Tausender-Apostroph: 1'234.50 */
export function formatCHF(x: number): string {
  const [ganz, dez] = Math.abs(x).toFixed(2).split('.');
  const gruppiert = ganz.replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  return `${x < 0 ? '-' : ''}${gruppiert}.${dez}`;
}

const fmt = formatDatum;

// 30E/360 («Eurobond Basis»), ISDA 2006 Definitions Ziff. 4.16(g):
// 360 × (Y2 − Y1) + 30 × (M2 − M1) + (D2 − D1); D1 = erster Tag der Periode, D2 = Tag NACH
// ihrem letzten Tag, je 31 → 30. Aneinandergrenzende Perioden teilen sich den Grenztag und
// addieren sich darum lückenlos. Das Februarende bleibt, wie es ist; auf den 30. setzt es
// nur die Variante «30E/360 (ISDA)», Ziff. 4.16(h).
// https://www.isda.org/a/smMDE/Blackline-2000-v-2006-ISDA-Definitions.pdf (25.12.2026)
function tage30E360(von: Date, bis: Date): number {
  const d1 = Math.min(von.getDate(), 30);
  const d2 = Math.min(bis.getDate(), 30);
  return 360 * (bis.getFullYear() - von.getFullYear())
    + 30 * (bis.getMonth() - von.getMonth())
    + (d2 - d1);
}

const METHODE_LABEL: Record<VerzugszinsMethode, string> = {
  act365: 'tatsächliche Tage / 365 (wie Zürcher Gerichtsrechner)',
  act360: 'tatsächliche Tage / 360 (Bankusanz)',
  '30E360': '30E/360 (kaufmännisch)',
};

// `von` = letzter bereits verzinster Tag (Vortag der Periode), `bis` = ihr letzter Zinstag.
function segmentTageBasis(methode: VerzugszinsMethode, von: Date, bis: Date): { tage: number; basis: number } {
  switch (methode) {
    case 'act360': return { tage: differenceInCalendarDays(bis, von), basis: 360 };
    case '30E360': return { tage: tage30E360(addDays(von, 1), addDays(bis, 1)), basis: 360 };
    case 'act365':
    default:       return { tage: differenceInCalendarDays(bis, von), basis: 365 };
  }
}

// ─── Hauptfunktion ───────────────────────────────────────────────────────────

export function berechneVerzugszins(input: VerzugszinsInput): VerzugszinsErgebnis {
  const methode = input.methode ?? 'act365';
  const startSatz = input.zinssatzProzent ?? 5;
  const grund: SatzGrund = input.satzGrund ?? 'gesetzlich';
  const beginnTyp = input.beginnTyp ?? 'mahnung';

  const rechenweg: Rechenschritt[] = [];
  const annahmen: string[] = [];
  const warnungen: string[] = [];

  const leer = {
    ersterZinstag: '', stichtag: input.stichtag, methode, tageTotal: 0, segmente: [] as VzSegment[],
    zinsTotal: 0, zinsGetilgt: 0, zinsOffen: 0, kapitalOffen: input.kapital || 0, totalOffen: input.kapital || 0,
    zinsTotalCHF: formatCHF(0), zinsOffenCHF: formatCHF(0),
    kapitalOffenCHF: formatCHF(input.kapital || 0), totalOffenCHF: formatCHF(input.kapital || 0),
  };

  // Validierung
  if (!(input.kapital > 0) || !Number.isFinite(input.kapital)) {
    return {
      ergebnis: 'Kein Verzugszins: Der geschuldete Betrag muss grösser als 0 sein.',
      status: 'kein_anspruch', rechenweg, annahmen,
      warnungen: ['Verzugszins kann nur auf einem tatsächlich geschuldeten Betrag anfallen (BGer 4A_117/2014).'],
      normverweise: [N_104_1], ...leer,
    };
  }

  // Ohne gültiges Datum keine Zahl: ein leeres Ereignisdatum ergab still CHF 0.00.
  const datumText = (iso: string) => (istGueltigesISO(iso) ? undefined : 'Datum fehlt oder ist ungültig.');
  const datumFehler = {
    verzugsbeginn: datumText(input.verzugsbeginn),
    stichtag: datumText(input.stichtag),
    ereignisse: (input.ereignisse ?? []).map((e) => datumText(e.datum)),
  };
  const ohneDatum = [
    ...(datumFehler.verzugsbeginn ? ['Verzugsbeginn'] : []),
    ...(datumFehler.stichtag ? ['Stichtag'] : []),
    ...(input.ereignisse ?? []).flatMap((e, i) => (
      datumFehler.ereignisse[i] ? [`${e.typ === 'teilzahlung' ? 'Teilzahlung' : 'Satzänderung'} ${i + 1}`] : [])),
  ];
  if (ohneDatum.length > 0) {
    return {
      ergebnis: `Kein Ergebnis: Datum fehlt oder ist ungültig (${ohneDatum.join(', ')}).`,
      status: 'unzulaessig', rechenweg, annahmen,
      warnungen: ['Bitte das Datum prüfen.'],
      normverweise: [N_104_1], ...leer, datumFehler,
    };
  }

  const saetze = [startSatz, ...(input.ereignisse ?? []).map((e) => (e.typ === 'satzaenderung' ? e.satz : 0))];
  const zahlungen = (input.ereignisse ?? []).map((e) => (e.typ === 'teilzahlung' ? e.betrag : 0));
  if (![...saetze, ...zahlungen].every((x) => x >= 0 && Number.isFinite(x))) {
    return {
      ergebnis: 'Kein Ergebnis: Zinssatz und Teilzahlungen müssen angegeben sein und dürfen nicht negativ sein.',
      status: 'unzulaessig', rechenweg, annahmen,
      warnungen: ['Bitte Zinssatz und Teilzahlungen prüfen.'],
      normverweise: [N_104_1], ...leer,
    };
  }

  // Art. 105 Abs. 1 OR: Mahnung, Verfalltag und Zustellung lösen auf Zinsen, Renten und
  // geschenkten Summen keinen Verzugszins aus. Der Tag der Anhebung muss eingegeben sein.
  const rueckstand = input.rueckstaendigeZinsforderung === true;
  if (rueckstand && beginnTyp !== 'anhebung') {
    return {
      ergebnis: 'Kein Ergebnis: Auf Zinsen, Renten und geschenkten Summen läuft der Verzugszins erst vom Tag an, an dem die Betreibung oder die Klage angehoben wurde (Art. 105 Abs. 1 OR), nicht ab Mahnung, Verfalltag oder Zustellung.',
      status: 'unzulaessig', rechenweg, annahmen,
      warnungen: ['Bitte als Verzugsbeginn «Anhebung der Betreibung oder Klage» wählen und diesen Tag eingeben.'],
      normverweise: [N_105_1], ...leer,
    };
  }
  if (!rueckstand && beginnTyp === 'anhebung') {
    return {
      ergebnis: 'Kein Ergebnis: Der Tag der Anhebung ist nur bei Zinsen, Renten und geschenkten Summen massgebend (Art. 105 Abs. 1 OR). Bei anderen Forderungen beginnt der Verzug mit der Mahnung, dem Verfalltag oder der Zustellung (Art. 102 OR).',
      status: 'unzulaessig', rechenweg, annahmen,
      warnungen: ['Bitte die Art des Verzugsbeginns prüfen.'],
      normverweise: [N_102, N_105_1], ...leer,
    };
  }

  // Erster Zinstag. Art. 102 OR: Folgetag von Eintreffen/Zustellung (BGer 4A_58/2019 E. 4.1)
  // bzw. des Verfalltags (Abs. 2 «mit Ablauf dieses Tages»). Art. 105 Abs. 1 OR: «vom Tage
  // der Anhebung … an», also dieser Tag selbst.
  const eingabeBeginn = parseISO(input.verzugsbeginn);
  const ersterZinstag = beginnTyp === 'anhebung' ? eingabeBeginn : addDays(eingabeBeginn, 1);
  const stichtag = parseISO(input.stichtag);

  // Stichtag = Tag der Mahnung, der Zustellung oder Verfalltag: noch kein Zinstag, Zins 0.
  if (differenceInCalendarDays(stichtag, eingabeBeginn) < 0) {
    return {
      ergebnis: 'Ungültiger Zeitraum: Der Stichtag liegt vor dem Verzugsbeginn.',
      status: 'unzulaessig', rechenweg, annahmen,
      warnungen: ['Bitte Verzugsbeginn/Verfalltag und Stichtag prüfen.'],
      normverweise: [N_104_1], ...leer,
    };
  }

  // ── Schritt 1: Voraussetzungen ──
  rechenweg.push({
    beschreibung: 'Schritt 1 – Voraussetzungen des Verzugszinses (Art. 104 Abs. 1 OR)',
    zwischenergebnis: 'Verzugszins setzt Fälligkeit der Geldforderung und Inverzugsetzung voraus; kein Schaden- oder Verschuldensnachweis nötig.',
    normen: [N_104_1, N_102],
    rechtsprechung: [rechtsprechung('BGE_130_III_591')],
  });

  // ── Schritt 2: Verzugsbeginn ──
  const beginnText =
    beginnTyp === 'verfalltag'
      ? `Bestimmter Verfalltag am ${fmt(eingabeBeginn)} (Art. 102 Abs. 2 OR): Verzug ohne Mahnung; der Zins läuft ab dem Folgetag ${fmt(ersterZinstag)}.`
      : beginnTyp === 'klage'
        ? `Klage oder Betreibung, zugestellt am ${fmt(eingabeBeginn)}: Sie wirkt wie eine Mahnung (Art. 102 Abs. 1 OR); der Zins läuft ab dem Folgetag ${fmt(ersterZinstag)}.`
        : beginnTyp === 'anhebung'
          ? `Betreibung oder Klage, angehoben am ${fmt(eingabeBeginn)}: Auf Zinsen, Renten und geschenkten Summen läuft der Zins von diesem Tag an (Art. 105 Abs. 1 OR).`
          : `Mahnung, eingetroffen am ${fmt(eingabeBeginn)} (Art. 102 Abs. 1 OR): der Zins läuft ab dem Folgetag ${fmt(ersterZinstag)}.`;
  rechenweg.push({
    beschreibung: 'Schritt 2 – Beginn des Zinsenlaufs',
    zwischenergebnis: beginnText,
    // Audit-Fix 6.6.2026 (deklarierte fachliche Änderung): Der Verfalltag-Verzug
    // folgt aus Art. 102 Abs. 2 OR; Art. 108 OR betrifft die Entbehrlichkeit der
    // NACHFRIST beim Rücktritt (Ziff. 3: Verfalltag-Geschäft), nicht den Verzugseintritt —
    // der frühere Verweis auf «Art. 108 Ziff. 1» war dogmatisch unzutreffend.
    normen: beginnTyp === 'verfalltag' ? [N_102] : beginnTyp === 'anhebung' ? [N_105_1] : [N_102, N_104_1],
    rechtsprechung: beginnTyp === 'verfalltag'
      ? undefined
      : beginnTyp === 'anhebung' ? [rechtsprechung('BGE_145_III_345')]
      : beginnTyp === 'klage' ? [rechtsprechung('BGer_4A_58_2019'), rechtsprechung('BGer_4A_282_2017')]
      : [rechtsprechung('BGer_4A_58_2019')],
  });

  // ── Schritt 3: Satz ──
  // Präjudizien-Abgleich-Fix 10.6.2026 (NIEDRIG, Normklammer): Ein vertraglich
  // VEREINBARTER Satz UNTER 5 % ist zulässig, ruht aber auf der Dispositivität
  // von Art. 104 Abs. 1 OR (BGE 117 V 349 E. 3b) — Abs. 2 erfasst nur HÖHERE
  // Zinsen. Vorher zitierte der Rechenweg auch für tiefere Sätze Abs. 2.
  const vertraglichUnterGesetzlich = grund === 'vertraglich' && startSatz < 5;
  const satzNormen =
    grund === 'vertraglich'
      ? (vertraglichUnterGesetzlich ? [N_104_1] : [N_104_2])
      : grund === 'kaufmaennisch' ? [N_104_3] : [N_104_1];
  const satzText =
    grund === 'vertraglich'
      ? (vertraglichUnterGesetzlich
          ? `Vertraglich vereinbarter Verzugszins von ${startSatz} % unter dem gesetzlichen Satz: zulässig kraft Dispositivität von Art. 104 Abs. 1 OR (Abs. 2 erfasst nur höhere Zinsen); Beweislast für die Vereinbarung beim Gläubiger.`
          : `Vertraglich vereinbarter Verzugszins von ${startSatz} % (Art. 104 Abs. 2 OR); Beweislast für die Vereinbarung beim Gläubiger.`)
      : grund === 'kaufmaennisch'
        ? `Kaufmännischer Verzugszins von ${startSatz} % (Art. 104 Abs. 3 OR): nur im objektiv kaufmännischen Verkehr, soweit der übliche Bankdiskonto (Privatdiskontsatz) 5 % übersteigt.`
        : startSatz === 5
          ? 'Gesetzlicher Verzugszins von 5 % pro Jahr (Art. 104 Abs. 1 OR).'
          : `Gerechnet mit dem eingegebenen Satz von ${startSatz} %. Gesetzlich sind 5 % pro Jahr (Art. 104 Abs. 1 OR); ein anderer Satz braucht eine eigene Grundlage.`;
  rechenweg.push({
    beschreibung: 'Schritt 3 – Massgebender Zinssatz',
    zwischenergebnis: satzText,
    normen: satzNormen,
    rechtsprechung: grund === 'vertraglich'
      ? [rechtsprechung(vertraglichUnterGesetzlich ? 'BGE_117_V_349' : 'BGE_137_III_453')]
      : grund === 'kaufmaennisch' ? [rechtsprechung('BGE_116_II_140')]
      : startSatz !== 5 ? [rechtsprechung('BGE_117_V_349')] : undefined,
  });

  // ── Event-Timeline aufbauen ──
  // `nach` = letzter Tag, an dem noch der alte Stand gilt: bei der Teilzahlung der Zahlungstag
  // selbst, bei der Satzänderung der Vortag. `am` = Tag des Ereignisses. Was vor dem ersten
  // Zinstag liegt (Tag der Mahnung, der Zustellung, Verfalltag), wirkt von Beginn an.
  const vortag = addDays(ersterZinstag, -1);
  type Ev = { nach: Date; am: Date } & ({ typ: 'teilzahlung'; betrag: number } | { typ: 'satzaenderung'; satz: number });
  const events: Ev[] = [];
  (input.ereignisse ?? []).forEach((e) => {
    const d = parseISO(e.datum);
    if (differenceInCalendarDays(d, eingabeBeginn) < 0 || differenceInCalendarDays(stichtag, d) < 0) {
      warnungen.push(`Ereignis vom ${fmt(d)} liegt ausserhalb des Zeitraums (${fmt(eingabeBeginn)}–${fmt(stichtag)}) und wird ignoriert.`);
      return;
    }
    const letzterAlterTag = e.typ === 'teilzahlung' ? d : addDays(d, -1);
    const nach = letzterAlterTag < vortag ? vortag : letzterAlterTag;
    events.push(e.typ === 'teilzahlung'
      ? { nach, am: d, typ: 'teilzahlung', betrag: e.betrag }
      : { nach, am: d, typ: 'satzaenderung', satz: e.satz });
  });
  events.sort((a, b) => a.am.getTime() - b.am.getTime());

  // Grenzen = letzte Tage der Perioden (Ereignisse + Stichtag, in Reihenfolge)
  const grenzen: Date[] = [];
  events.forEach((e) => { if (!grenzen.some((g) => +g === +e.nach)) grenzen.push(e.nach); });
  if (!grenzen.some((g) => +g === +stichtag)) grenzen.push(stichtag);
  grenzen.sort((a, b) => a.getTime() - b.getTime());

  // ── Timeline ablaufen (Zinseszinsverbot: aufgelaufeneZinsen werden NIE verzinst) ──
  // Alle Werte exakt in Rappen; gerundet wird erst das Ergebnis (RV-80, RV-35).
  let kapital = q(inRappen(input.kapital));
  let satz = startSatz;
  let aufgelaufen = q(0n);
  let total = q(0n);
  let getilgt = q(0n);
  const segmente: VzSegment[] = [];
  let bisher = vortag; // letzter bereits verzinster Tag
  // 30E/360 zählt am 30. vor einem 31. keinen Tag. Fällt eine Periode nur auf diesen Tag, wird
  // sie mit 0 Tagen geführt, sonst fehlten Zahlung oder Satzwechsel an ihrer Grenze im Zeitstrahl.
  const hatZinstage = segmentTageBasis(methode, vortag, stichtag).tage > 0;

  for (const g of grenzen) {
    const { tage, basis } = segmentTageBasis(methode, bisher, g);
    if (hatZinstage && differenceInCalendarDays(g, bisher) > 0 && kapital.z > 0n) {
      const zins = q(kapital.z * ganzzahlig(satz, 6) * BigInt(tage), kapital.n * 100_000_000n * BigInt(basis));
      const von = fmt(addDays(bisher, 1));
      segmente.push({ von, bis: fmt(g), tage, kapital: inCHF(rund(kapital)), satz, zins: inCHF(rund(zins)) });
      aufgelaufen = plus(aufgelaufen, zins);
      total = plus(total, zins);
      rechenweg.push({
        beschreibung: `Zins vom ${von} bis und mit ${fmt(g)} (${tageText(tage)})`,
        zwischenergebnis: `CHF ${formatCHF(inCHF(rund(kapital)))} × ${satz} % × ${tage}/${basis} = CHF ${formatCHF(inCHF(rund(zins)))} (${METHODE_LABEL[methode]}).`,
        normen: [N_104_1],
      });
    }
    // Ereignisse an dieser Grenze anwenden (Teilzahlung zuerst, dann Satzänderung)
    const evHier = events.filter((e) => +e.nach === +g);
    for (const e of evHier.filter((e) => e.typ === 'teilzahlung') as Extract<Ev, { typ: 'teilzahlung' }>[]) {
      // Bezahlt werden kann nur auf den Rappen genau: wer die gerundete Schuld zahlt, tilgt sie ganz.
      const betrag = inRappen(e.betrag);
      const schuld = rund(plus(kapital, aufgelaufen));
      const volltilgung = betrag >= schuld;
      const tilgtZins = volltilgung || !kleiner(q(betrag), aufgelaufen) ? aufgelaufen : q(betrag);
      const tilgtKapital = volltilgung ? kapital : minus(q(betrag), tilgtZins);
      // Angezeigt wird die Differenz der gerundeten Stände: so ergeben Zins- und Kapitalteil
      // genau die Zahlung, und die Zeilen gehen bis zum Total auf.
      const zinsVorher = rund(getilgt);
      const kapitalVorher = rund(kapital);
      aufgelaufen = minus(aufgelaufen, tilgtZins);
      getilgt = plus(getilgt, tilgtZins);
      kapital = minus(kapital, tilgtKapital);
      if (betrag > schuld) warnungen.push(`Teilzahlung vom ${fmt(e.am)} übersteigt die Restschuld; der Überschuss bleibt unberücksichtigt.`);
      rechenweg.push({
        beschreibung: `Teilzahlung CHF ${formatCHF(inCHF(betrag))} am ${fmt(e.am)} (Art. 85 OR)`,
        zwischenergebnis:
          `Anrechnung zuerst auf aufgelaufene Zinsen (CHF ${formatCHF(inCHF(rund(getilgt) - zinsVorher))}), dann auf das Kapital (CHF ${formatCHF(inCHF(kapitalVorher - rund(kapital)))}). ` +
          `Restkapital neu: CHF ${formatCHF(inCHF(rund(kapital)))}. Aufgelaufene Zinsen werden nicht verzinst (Art. 105 Abs. 3 OR).`,
        normen: [N_85, N_105_3],
        rechtsprechung: [rechtsprechung('BGer_4A_514_2007')],
      });
    }
    for (const e of evHier.filter((e) => e.typ === 'satzaenderung') as Extract<Ev, { typ: 'satzaenderung' }>[]) {
      satz = e.satz;
      rechenweg.push({
        beschreibung: `Zinssatz-Änderung ab ${fmt(e.am)}`,
        zwischenergebnis: `Neuer Verzugszinssatz: ${satz} %.`,
        normen: [N_104_1],
      });
    }
    bisher = g;
    if (kapital.z === 0n && aufgelaufen.z === 0n) break;
  }

  // Rundung auf den Rappen, einmal am Schluss. Der offene Zins ist die Differenz der
  // gerundeten Werte, damit Kapital + offener Zins = Total und getilgt + offen = gesamt aufgehen.
  const zinsTotal = inCHF(rund(total));
  const zinsGetilgt = inCHF(rund(getilgt));
  const zinsOffen = inCHF(rund(total) - rund(getilgt));
  const kapitalOffen = inCHF(rund(kapital));
  const totalOffen = inCHF(rund(kapital) + rund(total) - rund(getilgt));
  // B8-Fix 6.6.2026: tageTotal = Summe der tatsächlich verzinsten Segment-Tage.
  // Vorher wurde die volle Spanne ersterZinstag–Stichtag gemeldet, auch wenn das
  // Kapital durch Teilzahlungen vorher vollständig getilgt war (Kennzahl ≠ Rechnung).
  const tageTotal = segmente.reduce((s, x) => s + x.tage, 0);

  // ── Schritt: Gesamtaufstellung ──
  const summePerioden = inCHF(segmente.reduce((s, x) => s + inRappen(x.zins), 0n));
  rechenweg.push({
    beschreibung: 'Ergebnis – Aufstellung',
    zwischenergebnis:
      `Aufgelaufener Verzugszins gesamt: CHF ${formatCHF(zinsTotal)}` +
      (zinsGetilgt > 0 ? `, davon durch Teilzahlungen getilgt CHF ${formatCHF(zinsGetilgt)}, offen CHF ${formatCHF(zinsOffen)}.` : '.') +
      ` Offenes Kapital: CHF ${formatCHF(kapitalOffen)}. Total offen: CHF ${formatCHF(totalOffen)}.` +
      ' Gerechnet wird mit ungerundeten Zwischenwerten; erst das Ergebnis wird kaufmännisch auf den Rappen gerundet (ab einem halben Rappen auf).' +
      (summePerioden !== zinsTotal ? ` Die einzeln gerundeten Zinsen der Perioden ergeben darum zusammen CHF ${formatCHF(summePerioden)}.` : ''),
    normen: [N_104_1, N_85],
  });

  // ── Hinweise ──
  warnungen.push(
    `Tageszählung (${METHODE_LABEL[methode]}) ist nicht durch Art. 104 OR vorgegeben, sondern eine methodische Annahme; eine zwingende bundesgerichtliche Methode ist nicht belegt – im Einzelfall zu prüfen.`,
    'Teilzahlungen werden zuerst auf Zinsen/Kosten, dann auf das Kapital angerechnet (Art. 85 OR; Reihenfolge Kosten→Zinsen→Kapital nach Lehre/Praxis).',
    'Zinseszinsverbot: Auf aufgelaufene Verzugszinsen werden keine weiteren Verzugszinsen berechnet (Art. 105 Abs. 3 OR).',
    'Über den Verzugszins hinausgehender Schaden bleibt vorbehalten und ist gesondert nachzuweisen (Art. 106 OR).',
    // Präjudizien-Abgleich-Fix 10.6.2026 (MITTEL, fehlender Warnhinweis):
    // Kumulationsverbot Schadenszins/Verzugszins.
    'Bei Schadenersatzforderungen: Schadenszins (ab schädigendem Ereignis) und Verzugszins sind nicht kumulierbar, und auf dem Schadenszinsbetrag läuft kein Verzugszins – auch nicht ab Urteilstag (BGE 122 III 53; BGE 131 III 12, zu verifizieren).',
    // Präjudizien-Abgleich-Fix 10.6.2026 (NIEDRIG, Geltungsbereich):
    'Dieser Rechner gilt für privatrechtliche Geldforderungen; für öffentlich-rechtliche Forderungen gilt der 5-%-Satz von Art. 104 Abs. 1 OR nicht ohne Weiteres (marktangepasster Satz; Sozialversicherung nur bei gesetzlicher Grundlage).',
  );
  if (grund === 'vertraglich') warnungen.push(vertraglichUnterGesetzlich
    ? 'Vertraglicher Zinssatz unter 5 %: Er gilt nur, wenn er auch für den Verzug vereinbart ist (Art. 104 Abs. 1 OR).'
    : 'Höherer vertraglicher Zinssatz (Art. 104 Abs. 2 OR): Beweislast für die Vereinbarung beim Gläubiger.');
  if (grund === 'kaufmaennisch') warnungen.push('Art. 104 Abs. 3 OR gilt nur im objektiv kaufmännischen Verkehr; der Privatdiskontsatz am Zahlungsort ist nachzuweisen.');
  // Präjudizien-Abgleich-Fix 10.6.2026 (MITTEL): Abs. 3 greift nur, SOWEIT der
  // Diskonto 5 % übersteigt — ein kaufmännischer Satz ≤ 5 % unterschritte still
  // das Minimum, das Abs. 1 dem Gläubiger garantiert (analog zur bestehenden
  // Guard-Warnung für `gesetzlich` ≠ 5 %). Gerechnet wird mit der Eingabe.
  if (grund === 'kaufmaennisch' && startSatz <= 5) warnungen.push(
    `Der eingegebene kaufmännische Satz von ${startSatz} % übersteigt 5 % nicht: Art. 104 Abs. 3 OR greift nur, soweit der übliche Bankdiskonto 5 % übersteigt – Abs. 1 garantiert dem Gläubiger mindestens 5 %. Das Ergebnis unterschreitet das gesetzliche Minimum; Satzwahl prüfen.`,
  );
  if (grund === 'gesetzlich' && startSatz !== 5) warnungen.push('Art. 104 Abs. 1 OR ist dispositiv; ein abweichender Satz bedarf einer Grundlage (Vereinbarung/Reglement/Sondergesetz).');
  if (rueckstand) warnungen.push(
    'Zinsen, Renten (auch familienrechtliche Unterhaltsbeiträge) und geschenkte Summen: Massgebend ist der Tag, an dem das Betreibungsbegehren gestellt (Postaufgabe) oder die Klage erhoben wurde, nicht die Zustellung (Art. 105 Abs. 1 OR; BGE 145 III 345 E. 4.4). Der eingegebene Betrag darf nur enthalten, was an diesem Tag bereits fällig war.',
    'Auf Verzugszinsen selbst fällt nie Verzugszins an (Art. 105 Abs. 3 OR). Eine abweichende Vereinbarung wird nach den Grundsätzen über die Konventionalstrafe beurteilt (Art. 105 Abs. 2 OR); der Rechner bildet sie nicht ab.',
  );

  annahmen.push(
    `Erster Zinstag: ${fmt(ersterZinstag)}. Letzter Zinstag: der Stichtag bzw. der Tag der Zahlung; er zählt mit. Das Gesetz regelt die Zählung des letzten Tages nicht ausdrücklich.`,
    ...((input.ereignisse ?? []).length > 0 ? ['Am Tag einer Teilzahlung läuft der Zins noch auf dem bisherigen Kapital, ab dem Folgetag auf dem Restkapital. Ein neuer Zinssatz gilt ab dem angegebenen Tag.'] : []),
    ...(methode === '30E360' ? [
      '30E/360 (ISDA 2006, Ziff. 4.16(g)): Das Jahr zählt 360 Tage, jeder volle Kalendermonat 30. Gerechnet wird vom ersten Zinstag bis zum Tag nach dem letzten Zinstag; fällt einer dieser beiden Tage auf den 31., gilt er als 30.',
      'Bei angebrochenen Monaten kann die Zahl deshalb von den Kalendertagen abweichen: In Monaten mit 31 Tagen kommt am 30. kein Tag dazu, am letzten Februartag sind es drei (im Schaltjahr zwei). Die Variante «30E/360 (ISDA)», die das Februarende auf den 30. setzt, rechnet der Rechner nicht.',
    ] : []),
    'Geschuldeter Kapitalbetrag als Zinsbasis; aufgelaufene Zinsen werden separat geführt und nicht verzinst.',
  );

  const ergebnisText = zinsGetilgt > 0 || (input.ereignisse ?? []).length > 0
    ? `Offener Verzugszins: CHF ${formatCHF(zinsOffen)}; offenes Kapital: CHF ${formatCHF(kapitalOffen)}; Total offen: CHF ${formatCHF(totalOffen)}. Aufgelaufener Verzugszins gesamt: CHF ${formatCHF(zinsTotal)}.`
    : `Verzugszins: CHF ${formatCHF(zinsTotal)} (${startSatz} % auf CHF ${formatCHF(input.kapital)} für ${tageText(tageTotal)}). Total inkl. Kapital: CHF ${formatCHF(totalOffen)}.`;

  const normverweise = [
    N_104_1,
    ...(grund === 'vertraglich' && !vertraglichUnterGesetzlich ? [N_104_2] : []),
    ...(grund === 'kaufmaennisch' ? [N_104_3] : []),
    N_102, N_85, ...(rueckstand ? [N_105_1] : []), N_105_3, N_106,
  ];

  return {
    ergebnis: ergebnisText,
    status: 'ok',
    rechenweg,
    annahmen,
    warnungen,
    normverweise,
    ersterZinstag: fmt(ersterZinstag),
    stichtag: fmt(stichtag),
    methode,
    tageTotal,
    segmente,
    zinsTotal,
    zinsGetilgt,
    zinsOffen,
    kapitalOffen,
    totalOffen,
    zinsTotalCHF: formatCHF(zinsTotal),
    zinsOffenCHF: formatCHF(zinsOffen),
    kapitalOffenCHF: formatCHF(kapitalOffen),
    totalOffenCHF: formatCHF(totalOffen),
  };
}
