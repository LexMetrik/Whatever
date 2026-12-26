import { describe, it, expect } from 'vitest';
import {
  erhebe, erhebeLauf, abstraktEli, isoAusToken, deDatum,
  baueAutoBlock, schreibeVerfallMd, currencyJson,
  type ErlassBasis,
} from '../../scripts/fedlex-wiedervorlage-generieren';
import { lesePinsVoll } from '../../scripts/fedlex-pins';
import { sammleTermine } from '../../scripts/verfall-parse';
import { istRisikoPfad } from '../../scripts/gegenpruefung/kern';

// Fedlex-SPARQL-Antwort nachbilden (nur die genutzten Felder). `noLonger`
// (jolux:dateNoLongerInForce, Ganz-Aufhebung) optional je Zeile.
function fakeFetch(bindings: Array<{ eli: string; date: string; noLonger?: string }>): typeof fetch {
  return (async () => ({
    ok: true,
    json: async () => ({
      results: {
        bindings: bindings.map((b) => ({
          abstract: { value: `https://fedlex.data.admin.ch/eli/${b.eli}` },
          date: { value: `${b.date}T00:00:00` },
          ...(b.noLonger ? { noLonger: { value: `${b.noLonger}T00:00:00` } } : {}),
        })),
      },
    }),
  })) as unknown as typeof fetch;
}

const erlass = (p: Partial<ErlassBasis>): ErlassBasis => ({
  key: 'X', sr: '1', kuerzel: 'X', ebene: 'bund', status: 'snapshot',
  quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/1/1/de', fassungsToken: '20260101', ...p,
});

describe('reine Helfer', () => {
  it('abstraktEli strippt Domain + /de', () => {
    expect(abstraktEli('https://www.fedlex.admin.ch/eli/cc/24/233_245_233/de')).toBe('cc/24/233_245_233');
    expect(abstraktEli('https://www.fedlex.admin.ch/eli/cc/1999/359/fr')).toBe('cc/1999/359');
    expect(abstraktEli('https://example.org/foo')).toBeNull();
  });
  it('isoAusToken + deDatum', () => {
    expect(isoAusToken('20260701')).toBe('2026-07-01');
    expect(deDatum('2026-10-01')).toBe('1.10.2026');
    expect(deDatum('2026-07-04')).toBe('4.7.2026');
  });
});

describe('erhebe()', () => {
  const erlasse: ErlassBasis[] = [
    erlass({ key: 'AAA', sr: '1', kuerzel: 'AAA', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/1/1/de', fassungsToken: '20260101' }),
    erlass({ key: 'BBB', sr: '2', kuerzel: 'BBB', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/2/2/de', fassungsToken: '20240101' }),
    erlass({ key: 'CCC', sr: '3', kuerzel: 'CCC', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/3/3/de', fassungsToken: '20250101' }),
    erlass({ key: 'KAN', ebene: 'kanton', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/9/9/de' }),
  ];
  const fetchImpl = fakeFetch([
    { eli: 'cc/1/1', date: '2026-01-01' }, { eli: 'cc/1/1', date: '2026-10-01' }, // AAA: aktuell + künftig
    { eli: 'cc/2/2', date: '2026-07-01' },                                        // BBB: überholt (pin 2024)
    { eli: 'cc/3/3', date: '2025-01-01' },                                        // CCC: aktuell, keine künftige
  ]);

  it('leitet Wiedervorlage/Currency/Überholt korrekt ab', async () => {
    const r = await erhebe(erlasse, '2026-07-04', fetchImpl);
    // AAA: aktuell + künftig 2026-10-01
    expect(r.currency.AAA).toEqual({ geprueftAm: '2026-07-04', naechsteFassungAb: '2026-10-01' });
    expect(r.wiedervorlage.find((w) => w.key === 'AAA')?.naechste).toBe('2026-10-01');
    // BBB: überholt → KEIN geprüft-Chip, dafür das Datum der ersten neueren Fassung (§8, 26.12.2026)
    expect(r.currency.BBB).toEqual({ neuereFassungSeit: '2026-07-01' });
    expect(r.ueberholt).toContainEqual({ key: 'BBB', gepinnt: '2024-01-01', geltend: '2026-07-01' });
    // CCC: aktuell, keine künftige → geprüft ohne naechsteFassungAb, nicht in Wiedervorlage
    expect(r.currency.CCC).toEqual({ geprueftAm: '2026-07-04' });
    expect(r.wiedervorlage.find((w) => w.key === 'CCC')).toBeUndefined();
    // Kanton wird ignoriert (nur bund/snapshot)
    expect(r.currency.KAN).toBeUndefined();
  });

  it('G-AUFH (#259): ganz aufgehobener Erlass wird Aufhebungs-Posten, kein geprüft-Chip', async () => {
    // BMV-Fall: latzte Konsolidierung == Pin (nicht überholt), aber ganz
    // aufgehoben (dateNoLongerInForce ≤ Laufdatum). Darf NIE als geprüft gelten.
    const erl: ErlassBasis[] = [
      erlass({ key: 'BMV', sr: '412.103.1', kuerzel: 'BMV', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/2009/423/de', fassungsToken: '20160823' }),
      erlass({ key: 'AAA', sr: '1', kuerzel: 'AAA', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/1/1/de', fassungsToken: '20260101' }),
    ];
    const f = fakeFetch([
      { eli: 'cc/2009/423', date: '2016-08-23', noLonger: '2026-03-01' }, // BMV aufgehoben
      { eli: 'cc/1/1', date: '2026-01-01' },                              // AAA lebt
    ]);
    const r = await erhebe(erl, '2026-07-18', f);
    // #287-Nachzug: cc/2009/423 IST in aufhebungen.ts deklariert (Datum identisch,
    // bereits wirksam) ⇒ anerkannt + Nachfolger aus der SSoT. Die Erwartung wurde
    // mit der deklarierten Verhaltensänderung mitgeführt (§6.3: kein Refactoring,
    // sondern eine fachliche Änderung in eigenem Schritt).
    expect(r.aufhebungen).toEqual([
      {
        key: 'BMV', sr: '412.103.1', kuerzel: 'BMV', gepinnt: '2016-08-23',
        aufgehobenSeit: '2026-03-01', kuenftig: false, anerkannt: true,
        nachfolger: { sr: '412.103.1', eli: 'cc/2025/408' },
      },
    ]);
    // §8: kein geprüft-Chip, nicht in Frische-Wiedervorlage, nicht als «überholt».
    expect(r.currency.BMV).toBeUndefined();
    expect(r.wiedervorlage.find((w) => w.key === 'BMV')).toBeUndefined();
    expect(r.ueberholt.find((u) => u.key === 'BMV')).toBeUndefined();
    // Nicht-aufgehobener Erlass bleibt unberührt.
    expect(r.currency.AAA).toEqual({ geprueftAm: '2026-07-18' });

    // AUTO-Block: Aufhebungs-Posten sichtbar; erfolgte Aufhebung landet in
    // verfall-parse NICHT als «verfallen» (letzte Spalte ohne Datum → manuell).
    const block = baueAutoBlock(r.wiedervorlage, '2026-07-18', r.aufhebungen);
    expect(block).toContain('Aufgehoben (anerkannt): BMV (SR 412.103.1)');
    expect(block).toContain('aufgehoben seit 1.3.2026');
    // §5: nachgeführt ⇒ KEINE offene Pflicht behaupten (check:fedlex-versionen
    // führt denselben Erlass zeitgleich als «OK (aufgehoben)»).
    expect(block).toContain('Nachgeführt: als historische Fassung geführt (§8)');
    expect(block).toContain('Nachfolger SR 412.103.1');
    expect(block).not.toContain('Aufhebung erfolgt — Massnahme nötig');
    const { termine, manuell } = sammleTermine(block);
    expect(termine.some((t) => t.label.includes('BMV'))).toBe(false); // kein Termin
    expect(manuell.some((m) => m.includes('BMV'))).toBe(true);        // manueller Eintrag
  });

  it('G-AUFH/#287: UNDEKLARIERTER Repeal bleibt roh und laut («Massnahme nötig»)', async () => {
    // Der Sinn des SSoT-Filters ist die Unterscheidung, nicht das Stummschalten:
    // ein Erlass, der amtlich aufgehoben ist, aber NICHT in aufhebungen.ts steht,
    // muss unverändert als offene Massnahme erscheinen. Ohne diesen Fall könnte
    // der Filter alle Aufhebungen stillschweigend als erledigt zeigen (§6.7).
    const erl: ErlassBasis[] = [
      erlass({ key: 'XXX', sr: '999.9', kuerzel: 'XXX', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/9/9/de', fassungsToken: '20200101' }),
    ];
    const f = fakeFetch([{ eli: 'cc/9/9', date: '2020-01-01', noLonger: '2026-01-01' }]);
    const r = await erhebe(erl, '2026-07-18', f);
    expect(r.aufhebungen[0]).toMatchObject({ key: 'XXX', kuenftig: false, anerkannt: false });
    expect(r.aufhebungen[0].nachfolger).toBeUndefined();
    const block = baueAutoBlock(r.wiedervorlage, '2026-07-18', r.aufhebungen);
    expect(block).toContain('Aufgehoben: XXX (SR 999.9)');
    expect(block).toContain('Aufhebung erfolgt — Massnahme nötig');
    expect(block).not.toContain('Aufgehoben (anerkannt): XXX');
  });

  // ─── Anerkennungs-Guards einzeln gebunden (Gegenprüfungs-Befund #422) ───────
  // Die Bedingung in erhebe() lautet: deklariert UND bereits wirksam UND
  // datumsgleich. Der Undeklariert-Test oben bindet nur den ERSTEN Guard —
  // Mutationen, die `!kuenftig` bzw. die Datums-Identität entfernen, blieben
  // grün. Die beiden folgenden Fälle binden die zwei übrigen Guards; sie
  // spiegeln die Tor-Seite (src/tests/fedlex-versionen-aufhebung.test.ts), damit
  // beide Seiten dieselbe Anerkennungs-Semantik beweisen (§5).

  it('R4/#422: deklariert, aber Aufhebung noch KÜNFTIG ⇒ nicht anerkannt (bindet `!kuenftig`)', async () => {
    // Identität wie die echte Deklaration (cc/2009/423, seit 2026-03-01), aber
    // Laufdatum VOR dem Aufhebungsdatum: der Erlass gilt noch. Ihn hier schon als
    // «nachgeführt/erledigt» zu zeigen, hiesse einen geltenden Erlass als
    // historisch auszugeben (§8) — im Tor ist genau das ROT.
    const erl: ErlassBasis[] = [
      erlass({ key: 'BMV', sr: '412.103.1', kuerzel: 'BMV', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/2009/423/de', fassungsToken: '20160823' }),
    ];
    const f = fakeFetch([{ eli: 'cc/2009/423', date: '2016-08-23', noLonger: '2026-03-01' }]);
    const r = await erhebe(erl, '2026-02-01', f); // Laufdatum VOR der Aufhebung
    expect(r.aufhebungen[0]).toMatchObject({ key: 'BMV', kuenftig: true, anerkannt: false });
    expect(r.aufhebungen[0].nachfolger).toBeUndefined();
    expect(r.currency.BMV).toBeUndefined(); // §8: kein geprüft-Chip
    const block = baueAutoBlock(r.wiedervorlage, '2026-02-01', r.aufhebungen);
    expect(block).toContain('Aufhebung angekündigt: BMV (SR 412.103.1)');
    expect(block).not.toContain('Aufgehoben (anerkannt): BMV');
  });

  it('R5/#422: deklariert, aber Fedlex-Datum WEICHT AB ⇒ nicht anerkannt (bindet Datums-Identität)', async () => {
    // Deklaration sagt 2026-03-01, Fedlex meldet 2026-04-01. Dann ist die
    // Deklaration nachzuführen — im Tor ROT («nachführen!»). Hier darf die Zeile
    // deshalb NICHT als erledigt erscheinen, sonst deckte das Register einen
    // Deklarations-Drift zu, den das Tor gleichzeitig anschreit (§5).
    const erl: ErlassBasis[] = [
      erlass({ key: 'BMV', sr: '412.103.1', kuerzel: 'BMV', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/2009/423/de', fassungsToken: '20160823' }),
    ];
    const f = fakeFetch([{ eli: 'cc/2009/423', date: '2016-08-23', noLonger: '2026-04-01' }]);
    const r = await erhebe(erl, '2026-07-18', f);
    expect(r.aufhebungen[0]).toMatchObject({ key: 'BMV', kuenftig: false, anerkannt: false });
    expect(r.aufhebungen[0].nachfolger).toBeUndefined();
    expect(r.currency.BMV).toBeUndefined(); // §8: kein geprüft-Chip
    const block = baueAutoBlock(r.wiedervorlage, '2026-07-18', r.aufhebungen);
    expect(block).toContain('Aufgehoben: BMV (SR 412.103.1)');
    expect(block).toContain('Aufhebung erfolgt — Massnahme nötig');
    expect(block).not.toContain('Aufgehoben (anerkannt): BMV');
  });

  it('G-AUFH: künftig angekündigte Aufhebung trägt terminiertes Datum (Vorwarnung)', async () => {
    const erl: ErlassBasis[] = [
      erlass({ key: 'FUT', sr: '9', kuerzel: 'FUT', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/5/5/de', fassungsToken: '20260101' }),
    ];
    const f = fakeFetch([{ eli: 'cc/5/5', date: '2026-01-01', noLonger: '2027-09-01' }]);
    const r = await erhebe(erl, '2026-07-18', f);
    expect(r.aufhebungen[0]).toMatchObject({ key: 'FUT', kuenftig: true, aufgehobenSeit: '2027-09-01' });
    expect(r.currency.FUT).toBeUndefined(); // §8: kein Chip trotz künftigem Repeal
    const block = baueAutoBlock(r.wiedervorlage, '2026-07-18', r.aufhebungen);
    const { termine } = sammleTermine(block);
    expect(termine.find((t) => t.label.includes('FUT'))?.datum).toBe('2027-09-01');
  });

  it('sortiert Wiedervorlage nach Datum, dann SR', async () => {
    const zwei: ErlassBasis[] = [
      erlass({ key: 'SPÄT', sr: '9', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/1/1/de' }),
      erlass({ key: 'FRÜH', sr: '1', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/2/2/de' }),
    ];
    const f = fakeFetch([
      { eli: 'cc/1/1', date: '2027-01-01' },
      { eli: 'cc/2/2', date: '2026-08-01' },
    ]);
    const r = await erhebe(zwei, '2026-07-04', f);
    expect(r.wiedervorlage.map((w) => w.key)).toEqual(['FRÜH', 'SPÄT']);
  });
});

// ─── Kanonik als zweite Ausschluss-Dimension (QS-CURRENCY-TESTS) ─────────────
//
// ANLASS. Gegenprüfung zu PR #420, Befund 1 (TESTLÜCKE): die mit #414/Befund 4
// eingebaute Kanonik-Dimension (`&& !kanonikBefund` in erhebe()) hing an KEINEM
// Test — wer sie entfernt hätte, hätte kein Tor rot gemacht (§6.7).
//
// WAS SIE ABWEHRT. Ein Pin auf einer NICHT-KANONISCHEN html-Manifestation
// (Alias-URL / Alt-Revision DESSELBEN Konsolidierungsdatums) ist datumsmässig
// aktuell. Ohne die Dimension trüge er den Frische-Chip «geltend geprüft»,
// während `check:fedlex-versionen` denselben Pin zeitgleich ROT meldet — zwei
// Wahrheiten über denselben Erlass (§5), und die falsche steht im UI (§8).
//
// Die Kanonik-Wahrheit wird INJIZIERT (Map Abstract-ELI → gepinnt/kanonisch),
// nicht hier aufgelöst: kein Netz, kein Pin wird berührt.
describe('erhebe() — Kanonik-Ausschluss', () => {
  const AAA = erlass({ key: 'AAA', sr: '1', kuerzel: 'AAA', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/1/1/de', fassungsToken: '20260101' });
  const fetchAktuell = fakeFetch([{ eli: 'cc/1/1', date: '2026-01-01' }]); // geltend == Pin

  it('datumsaktuell, aber nicht-kanonisch ⇒ KEIN geprüft-Chip, dafür gelistet', async () => {
    const kanonik = new Map([['cc/1/1', { gepinntN: 5, kanonischN: 9 }]]); // fza-Muster (§17)
    const r = await erhebe([AAA], '2026-08-15', fetchAktuell, kanonik);
    expect(r.currency.AAA).toBeUndefined();
    expect(r.nichtKanonisch).toEqual([{ key: 'AAA', gepinntN: 5, kanonischN: 9 }]);
    // Es ist NICHT die Überholt-Dimension, die hier greift — sonst wäre der
    // Fall auch ohne die Kanonik-Zeile rot und bewiese nichts.
    expect(r.ueberholt).toEqual([]);
  });

  it('Gegenprobe: derselbe Erlass OHNE Kanonik-Eintrag trägt den Chip', async () => {
    const r = await erhebe([AAA], '2026-08-15', fetchAktuell, new Map());
    expect(r.currency.AAA).toEqual({ geprueftAm: '2026-08-15' });
    expect(r.nichtKanonisch).toEqual([]);
  });

  it('Randfall: überholt UND nicht-kanonisch ⇒ kein Chip, in BEIDEN Listen, sortiert', async () => {
    const zwei: ErlassBasis[] = [
      erlass({ key: 'ZWEI', sr: '2', kuerzel: 'ZWEI', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/2/2/de', fassungsToken: '20240101' }),
      erlass({ key: 'EINS', sr: '1', kuerzel: 'EINS', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/1/1/de', fassungsToken: '20260101' }),
    ];
    const f = fakeFetch([
      { eli: 'cc/1/1', date: '2026-01-01' }, // EINS: aktuell
      { eli: 'cc/2/2', date: '2026-07-01' }, // ZWEI: überholt (Pin 2024)
    ]);
    const kanonik = new Map([
      ['cc/1/1', { gepinntN: 5, kanonischN: 9 }],
      ['cc/2/2', { gepinntN: 3, kanonischN: 6 }],
    ]);
    const r = await erhebe(zwei, '2026-08-15', f, kanonik);
    expect(r.currency).toEqual({ ZWEI: { neuereFassungSeit: '2026-07-01' } });
    expect(r.ueberholt.map((u) => u.key)).toEqual(['ZWEI']);
    // Die Doppel-Betroffenheit verschwindet nicht in der Überholt-Liste, und die
    // Ausgabe ist deterministisch nach key sortiert (§2).
    expect(r.nichtKanonisch.map((k) => k.key)).toEqual(['EINS', 'ZWEI']);
  });

  it('Randfall: Ganz-Aufhebung hat Vorrang — der Erlass wird nicht zusätzlich als nicht-kanonisch geführt', async () => {
    // Ein aufgehobener Erlass verlässt die Schleife vor der Kanonik-Prüfung. Er
    // darf nicht doppelt gemeldet werden («re-pinnen!» für etwas, das gar nicht
    // mehr gilt) — die Massnahme ist die Aufhebung, nicht der Re-Pin.
    const erl: ErlassBasis[] = [
      erlass({ key: 'BMV', sr: '412.103.1', kuerzel: 'BMV', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/2009/423/de', fassungsToken: '20160823' }),
    ];
    const f = fakeFetch([{ eli: 'cc/2009/423', date: '2016-08-23', noLonger: '2026-03-01' }]);
    const r = await erhebe(erl, '2026-07-18', f, new Map([['cc/2009/423', { gepinntN: 1, kanonischN: 4 }]]));
    expect(r.aufhebungen[0]).toMatchObject({ key: 'BMV', anerkannt: true });
    expect(r.nichtKanonisch).toEqual([]);
    expect(r.currency.BMV).toBeUndefined();
  });

  it('Randfall: der Join läuft über den Abstract-ELI, nicht über den Erlass-Key', async () => {
    // WATCH aus der Gegenprüfung zu #420: liefe die Map versehentlich auf
    // Erlass-Keys statt ELIs (Schlüsselraum-Drift register.json ↔ cache.sh),
    // wäre die ganze Dimension ein STILLER No-op. Dieser Fall pinnt den
    // Schlüsselraum fest: ein Key-Eintrag greift nachweislich NICHT.
    const r = await erhebe([AAA], '2026-08-15', fetchAktuell, new Map([['AAA', { gepinntN: 5, kanonischN: 9 }]]));
    expect(r.nichtKanonisch).toEqual([]);
    expect(r.currency.AAA).toEqual({ geprueftAm: '2026-08-15' });
  });
});

describe('AUTO-Block ist Verfall-grammatik-konform', () => {
  it('erzeugt parsbare Termine (letzte Spalte = künftiges Datum)', () => {
    const block = baueAutoBlock(
      [{ key: 'OR', sr: '220', kuerzel: 'OR', gepinnt: '2026-01-01', naechste: '2026-10-01' }],
      '2026-07-04',
    );
    const { termine } = sammleTermine(block);
    const t = termine.find((x) => x.label.includes('OR'));
    expect(t?.datum).toBe('2026-10-01'); // aus der letzten Spalte «1.10.2026»
    // Header-Zeile («Nächste Prüfung») darf NICHT als Termin auftauchen
    expect(termine.some((x) => x.label.includes('Nächste Prüfung'))).toBe(false);
  });
});

describe('Fassung ohne HTML (26.12.2026): sichtbar im Register statt verschwunden', () => {
  const erlasse = [
    erlass({ key: 'VEV', sr: '142.204', kuerzel: 'VEV', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/2018/493/de', fassungsToken: '20261001' }),
    erlass({ key: 'MEPV', sr: '812.213', kuerzel: 'MepV', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/2020/552/de', fassungsToken: '20260701' }),
  ];
  const f = fakeFetch([{ eli: 'cc/2018/493', date: '2027-01-15' }, { eli: 'cc/2020/552', date: '2027-01-15' }]);
  const stand = (kons: string) => ({ kons, file: 'x' });

  it('Zeile mit Vermerk und Termin + 7 Tage; mit vorliegendem HTML keine Zeile', async () => {
    const r = await erhebe(erlasse, '2027-01-18', f, new Map(), new Map([
      ['cc/2018/493', [stand('2026-10-01')]],
      ['cc/2020/552', [stand('2026-07-01'), stand('2027-01-15')]],
    ]));
    expect(r.ohneHtml.map((o) => o.key)).toEqual(['VEV']);
    // Für den Leser gleich, ob mit oder ohne HTML: überholt, kein geprüft-Chip (§8).
    expect(r.currency).toEqual({ VEV: { neuereFassungSeit: '2027-01-15' }, MEPV: { neuereFassungSeit: '2027-01-15' } });
    const { termine } = sammleTermine(baueAutoBlock(r.wiedervorlage, '2027-01-18', [], r.ohneHtml));
    expect(termine).toHaveLength(1);
    expect(termine[0]).toMatchObject({ label: 'Fassung ohne HTML: VEV (SR 142.204)', datum: '2027-01-25' });
    expect(termine[0].wert).toContain('Fedlex führt die Fassung 15.1.2027 als geltend, liefert sie aber noch nicht als HTML (geprüft 18.1.2027); unser Text ist seit 15.1.2027 überholt');
  });

  it('zwei neuere Fassungen (VZAE): der Leser erfährt die ERSTE, gleich wie das Register', async () => {
    const vzae = erlass({ key: 'VZAE', sr: '142.201', kuerzel: 'VZAE', quelleUrl: 'https://www.fedlex.admin.ch/eli/cc/2007/759/de', fassungsToken: '20261001' });
    const zwei = fakeFetch(['2026-10-01', '2027-01-01', '2027-01-15'].map((date) => ({ eli: 'cc/2007/759', date })));
    const r = await erhebe([vzae], '2027-01-18', zwei, new Map(), new Map([['cc/2007/759', [stand('2026-10-01')]]]));
    expect(r.currency).toEqual({ VZAE: { neuereFassungSeit: '2027-01-01' } });
    expect(r.ohneHtml[0]).toMatchObject({ seit: '2027-01-01', geltend: '2027-01-15' });
  });

  // Der ganze Weg, den main() schreibt: Pins → html-Abfrage → Erhebung → AUTO-Block.
  it.each([undefined, '2028-01-01'])('erhebeLauf verdrahtet bis zur Register-Zeile (angekündigte Aufhebung: %s)', async (noLonger) => {
    const pins = lesePinsVoll('  "vev|cc/2018/493|20261001|1|art_1|142.204"\n  "mepv|cc/2020/552|20260701|2|art_1|812.213"\n');
    const zeile = (eli: string, date: string, mehr = {}) => ({ abstract: { value: `https://fedlex.data.admin.ch/eli/${eli}` }, date: { value: date }, ...mehr });
    const file = (n: number) => ({ file: { value: `https://x.test/a-de-html-${n}.html` } });
    const netz = (async (_u: unknown, init?: RequestInit) => new Response(JSON.stringify({ results: { bindings:
      decodeURIComponent(String(init?.body)).includes('isExemplifiedBy')
        ? [zeile('cc/2018/493', '2026-10-01', file(1)), zeile('cc/2020/552', '2026-07-01', file(2)), zeile('cc/2020/552', '2027-01-15', file(1))]
        : [zeile('cc/2018/493', '2026-10-01'), zeile('cc/2018/493', '2027-01-15', noLonger ? { noLonger: { value: noLonger } } : {}),
          zeile('cc/2020/552', '2026-07-01'), zeile('cc/2020/552', '2027-01-15')],
    } }), { headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;
    const { block, erhebung } = await erhebeLauf(erlasse, pins, '2027-01-18', netz);
    const labels = sammleTermine(block).termine.map((t) => t.label);
    expect(labels).toContain('Fassung ohne HTML: VEV (SR 142.204)');
    expect(labels.some((l) => l.includes('MepV'))).toBe(false);
    expect(labels.some((l) => l.startsWith('Aufhebung angekündigt: VEV'))).toBe(!!noLonger);
    expect(erhebung.currency).toEqual({ VEV: { neuereFassungSeit: '2027-01-15' }, MEPV: { neuereFassungSeit: '2027-01-15' } });
  });
});

describe('schreibeVerfallMd idempotent', () => {
  const md = 'Kopf\n\n## Konventionen\n1. x\n';
  it('fügt vor «## Konventionen» ein und ersetzt beim zweiten Lauf (nie appenden)', () => {
    const b1 = baueAutoBlock([{ key: 'A', sr: '1', kuerzel: 'A', gepinnt: '2026-01-01', naechste: '2026-09-01' }], '2026-07-04');
    const eins = schreibeVerfallMd(md, b1);
    const b2 = baueAutoBlock([{ key: 'A', sr: '1', kuerzel: 'A', gepinnt: '2026-01-01', naechste: '2026-12-01' }], '2026-07-05');
    const zwei = schreibeVerfallMd(eins, b2);
    expect((zwei.match(/AUTO fedlex-wiedervorlage -->/g) ?? []).length).toBe(2); // genau EIN Block (Start+Ende)
    expect(zwei).toContain('1.12.2026');
    expect(zwei).not.toContain('1.9.2026'); // alter Block ersetzt, nicht dupliziert
    expect(zwei).toContain('## Konventionen');
  });
});

describe('currencyJson ist deterministisch sortiert', () => {
  it('sortiert Schlüssel + endet mit Newline', () => {
    const j = currencyJson({ ZGB: { geprueftAm: '2026-07-04' }, OR: { geprueftAm: '2026-07-04', naechsteFassungAb: '2026-10-01' } });
    expect(j.endsWith('\n')).toBe(true);
    expect(j.indexOf('"OR"')).toBeLessThan(j.indexOf('"ZGB"'));
  });
});

describe('istRisikoPfad deckt scripts/fedlex-* (Gegenprüfungs-Glob)', () => {
  it('triggert für die Wurzel-Fedlex-Skripte', () => {
    expect(istRisikoPfad('scripts/fedlex-cache.sh')).toBe(true);
    expect(istRisikoPfad('scripts/fedlex-wiedervorlage-generieren.ts')).toBe(true);
    expect(istRisikoPfad('scripts/fedlex-sparql.ts')).toBe(true);
    expect(istRisikoPfad('scripts/fedlex-pins.ts')).toBe(true);
    // currency.json ist über die public/normtext-Regel bereits Risiko-Pfad
    expect(istRisikoPfad('public/normtext/currency.json')).toBe(true);
    // Gegenprobe: fremdes Skript bleibt aussen vor
    expect(istRisikoPfad('scripts/plz-generieren.ts')).toBe(false);
  });
});
