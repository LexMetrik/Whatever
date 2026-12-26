import { describe, it, expect } from 'vitest';
import { BETREIBUNGSAEMTER } from '../data/betreibungsaemter';
import { BETREIBUNGSAMT_KANTONE, betreibungsamtFuer } from '../data/betreibung/amtAufloesung';
import karten from '../data/betreibung/aemterKantone.json';
import plzVerzeichnis from '../data/plz/plzVerzeichnis.json';
import { KANTONE } from '../lib/kantone';
import type { Kanton } from '../types/legal';

// Akzeptanztests Betreibungsämter-Schicht (Auftrag David 7.6.2026:
// Betreibungsamt-Finder). Quelle: zweifach geprüftes Dossier
// bibliothek/behoerden/betreibungskreise-kantone.md (52 Agents, 7.6.2026).

describe('Betreibungsämter — Vollständigkeit & Integrität', () => {
  it('alle 26 Kantone tragen eine Auflösung mit Quelle und Stand', () => {
    for (const k of KANTONE) {
      const e = BETREIBUNGSAEMTER[k];
      expect(e, k).toBeDefined();
      expect(e.quelle.length, k).toBeGreaterThan(5);
      expect(e.stand, k).toBe(k === 'ZH' ? '26.12.2026' : '7.6.2026');
      expect(['einheitsamt', 'kreise', 'verzeichnis']).toContain(e.aufloesung.modus);
    }
  });
  it('Einheitsämter tragen volle Adresse; Kreise sind nie leer; Verzeichnisse https', () => {
    for (const k of KANTONE) {
      const a = BETREIBUNGSAEMTER[k].aufloesung;
      if (a.modus === 'einheitsamt') {
        expect(a.amt.strasse.length, k).toBeGreaterThan(3);
        expect(a.amt.plzOrt, k).toMatch(/^\d{4} /);
      }
      if (a.modus === 'kreise') {
        expect(a.aemter.length, k).toBeGreaterThan(1);
        for (const amt of a.aemter) {
          expect(amt.strasse.length, `${k}: ${amt.name}`).toBeGreaterThan(3);
          expect(amt.plzOrt, `${k}: ${amt.name}`).toMatch(/^\d{4} /);
        }
      }
      if (a.modus === 'verzeichnis') expect(a.url, k).toMatch(/^https:\/\//);
      const url = BETREIBUNGSAEMTER[k].url;
      if (url) expect(url, k).toMatch(/^https:\/\//);
    }
  });
});

describe('Betreibungsämter — Stichproben (dossier-verifizierte Werte)', () => {
  it('die 10 Einheitsamt-Kantone des Dossiers sind als Einheitsamt erfasst', () => {
    for (const k of ['BS', 'BL', 'SH', 'AI', 'NE', 'GE', 'JU', 'GL', 'OW', 'NW'] as const) {
      expect(BETREIBUNGSAEMTER[k].aufloesung.modus, k).toBe('einheitsamt');
    }
  });
  it('BS: Aeschenvorstadt 56 (Abteilung Betreibungen, staatskalender-geprüft)', () => {
    const a = BETREIBUNGSAEMTER.BS.aufloesung;
    if (a.modus === 'einheitsamt') {
      expect(a.amt.strasse).toBe('Aeschenvorstadt 56');
      expect(a.amt.plzOrt).toBe('4051 Basel');
    }
  });
  it('SH ist Einheitsamt SEIT 1.1.2025 (SHR 281.101; VOBA aufgehoben)', () => {
    const a = BETREIBUNGSAEMTER.SH.aufloesung;
    if (a.modus === 'einheitsamt') expect(a.amt.plzOrt).toBe('8200 Schaffhausen');
    expect(BETREIBUNGSAEMTER.SH.quelle).toContain('1.1.2025');
  });
  it('AI: Oberegg integriert (1.6.2024) — genau EIN Amt, Marktgasse 2', () => {
    const a = BETREIBUNGSAEMTER.AI.aufloesung;
    expect(a.modus).toBe('einheitsamt');
    if (a.modus === 'einheitsamt') expect(a.amt.strasse).toBe('Marktgasse 2');
  });
  it('SZ/AG-Verzeichnisse legen die Verbands- bzw. Erreichbarkeits-Lage offen (§8)', () => {
    expect(BETREIBUNGSAEMTER.SZ.quelle.toLowerCase()).toContain('verband');
    expect(BETREIBUNGSAEMTER.AG.quelle).toContain('nicht erreichbar');
  });
});

describe('Betreibungsämter — Kreis-Kantone (Etappen 2+3, Extraktion 7.6.2026)', () => {
  const ERWARTET: Partial<Record<Kanton, number>> = { ZH: 54, BE: 8, FR: 7, SO: 5, AR: 3, GR: 11, TG: 5, TI: 8, VD: 10, VS: 5, ZG: 7, UR: 2, SZ: 11 };
  it('Ämterzahlen entsprechen den amtlich verifizierten Strukturen', () => {
    for (const [k, n] of Object.entries(ERWARTET)) {
      const a = BETREIBUNGSAEMTER[k as Kanton].aufloesung;
      expect(a.modus, k).toBe('kreise');
      if (a.modus === 'kreise') expect(a.aemter.length, k).toBe(n);
    }
  });
  it('Gemeinde-Karten: Indizes gültig, alle Schlüssel sind AKTUELLE Gemeinden (swisstopo)', () => {
    const aktuelle = new Map<string, Set<string>>();
    for (const treffer of Object.values(plzVerzeichnis as unknown as Record<string, [string, string, number][]>)) {
      for (const [g, k] of treffer) {
        if (!aktuelle.has(k)) aktuelle.set(k, new Set());
        aktuelle.get(k)!.add(g);
      }
    }
    for (const [k, karte] of Object.entries(karten as Record<string, { gemeinden: Record<string, number> }>)) {
      const a = BETREIBUNGSAEMTER[k as Kanton].aufloesung;
      expect(a.modus, k).toBe('kreise');
      if (a.modus !== 'kreise') continue;
      for (const [g, idx] of Object.entries(karte.gemeinden)) {
        expect(idx, `${k}: ${g}`).toBeGreaterThanOrEqual(0);
        expect(idx, `${k}: ${g}`).toBeLessThan(a.aemter.length);
        expect(aktuelle.get(k)!.has(g), `${k}: «${g}» nicht im amtlichen Gemeinderegister`).toBe(true);
      }
    }
  });
  it('Abdeckung: ZH 158 (+2 Städte) · SO 104 · AR 20 · GR 100 · TG 80 · VD 300 · ZG 11 · UR 19 · SZ 30', () => {
    const K = karten as Record<string, { gemeinden: Record<string, number> }>;
    expect(Object.keys(K.ZH.gemeinden).length).toBe(158);
    expect(Object.keys(K.SO.gemeinden).length).toBe(104);
    expect(Object.keys(K.AR.gemeinden).length).toBe(20);
    expect(Object.keys(K.GR.gemeinden).length).toBe(100);
    expect(Object.keys(K.TG.gemeinden).length).toBe(80);
    expect(Object.keys(K.VD.gemeinden).length).toBe(300);
    expect(Object.keys(K.ZG.gemeinden).length).toBe(11);
    expect(Object.keys(K.UR.gemeinden).length).toBe(19);
    expect(Object.keys(K.SZ.gemeinden).length).toBe(30);
  });
  it('LU/AG/SG bleiben Verzeichnis-Link (Etappe-3-Befund: keine belastbare Gesamtliste, §8)', () => {
    for (const k of ['LU', 'AG', 'SG'] as const) {
      expect(BETREIBUNGSAEMTER[k].aufloesung.modus, k).toBe('verzeichnis');
      expect(BETREIBUNGSAMT_KANTONE).not.toContain(k);
    }
  });
});

describe('Betreibungsämter — Gemeinde-Auflösung (Goldwerte aus den Prüf-Stichproben)', () => {
  it('SO: amtlich bestätigte Zuordnungen (Dornach/Olten/Solothurn/Balsthal)', async () => {
    for (const [g, amt] of [['Dornach', 'Dorneck-Thierstein'], ['Olten', 'Olten'], ['Solothurn', 'Solothurn'], ['Balsthal', 'Thal-Gäu']] as const) {
      const t = await betreibungsamtFuer('SO', g);
      expect(t?.art, g).toBe('amt');
      if (t?.art === 'amt') expect(t.amt.name, g).toContain(amt);
    }
  });
  it('TI: Chiasso→Mendrisio · Airolo→Leventina · Biasca→Riviera (amtliche elenco-Stichproben)', async () => {
    for (const [g, ort] of [['Chiasso', 'Mendrisio'], ['Airolo', 'Leventina'], ['Biasca', 'Riviera']] as const) {
      const t = await betreibungsamtFuer('TI', g);
      expect(t?.art, g).toBe('amt');
      if (t?.art === 'amt') expect(t.amt.name + ' ' + (t.amt.zustaendigFuer ?? ''), g).toContain(ort);
    }
  });
  it('ZH: Elgg→Seuzach-Kreis und Wald (ZH)→Rüti (Live-Struktur, prüfer-bestätigt)', async () => {
    const elgg = await betreibungsamtFuer('ZH', 'Elgg');
    expect(elgg?.art).toBe('amt');
    if (elgg?.art === 'amt') expect(elgg.amt.zustaendigFuer ?? elgg.amt.name).toContain('Elgg');
    const wald = await betreibungsamtFuer('ZH', 'Wald (ZH)');
    expect(wald?.art).toBe('amt');
    if (wald?.art === 'amt') expect((wald.amt.zustaendigFuer ?? '') + wald.amt.name).toContain('Wald');
  });
  it('ZH: Kreis Thalwil umfasst seit 1.9.2026 auch Adliswil und Langnau a. A.; Amt Sihltal aufgehoben (RRB 687/2026)', async () => {
    for (const g of ['Adliswil', 'Langnau am Albis', 'Kilchberg (ZH)', 'Rüschlikon', 'Thalwil']) {
      const t = await betreibungsamtFuer('ZH', g);
      expect(t?.art, g).toBe('amt');
      if (t?.art === 'amt') {
        expect(t.amt.name, g).toBe('Betreibungs- und Gemeindeammannamt Thalwil');
        expect(`${t.amt.strasse}, ${t.amt.plzOrt}`, g).toBe('Gotthardstrasse 11, 8800 Thalwil');
      }
    }
    const a = BETREIBUNGSAEMTER.ZH.aufloesung;
    expect(a.modus).toBe('kreise');
    if (a.modus === 'kreise') {
      expect(a.aemter.length).toBe(54); // RRB 906/2026: «Zurzeit bestehen im Kanton Zürich 54 Betreibungskreise.»
      expect(a.aemter.filter((x) => x.name.includes('Sihltal'))).toEqual([]);
    }
  });
  it('ZH: Zuordnung per Index trifft auch nach dem Wegfall eines Amts (Nachbarn, letzte Einträge, Stadtkreise)', async () => {
    for (const [g, amt] of [['Horgen', 'Horgen'], ['Seuzach', 'Seuzach'], ['Uster', 'Uster'], ['Volketswil', 'Volketswil'], ['Wädenswil', 'Wädenswil'], ['Wallisellen', 'Wallisellen-Dietlikon'], ['Wetzikon (ZH)', 'Wetzikon'], ['Brütten', 'Winterthur-Stadt'], ['Turbenthal', 'Zell-Turbenthal']] as const) {
      const t = await betreibungsamtFuer('ZH', g);
      expect(t?.art === 'amt' ? t.amt.name : null, g).toMatch(new RegExp(` ${amt}$`));
    }
    const namen = async (stadt: string) => {
      const t = await betreibungsamtFuer('ZH', stadt);
      return t?.art === 'stadtkreise' ? t.aemter.map((x) => x.name.replace('Betreibungs- und Stadtammannamt ', '')) : null;
    };
    expect(await namen('Zürich')).toEqual(Array.from({ length: 12 }, (_, i) => `Zürich ${i + 1}`));
    expect(await namen('Winterthur')).toEqual(['Oberwinterthur', 'Winterthur-Stadt', 'Winterthur-Wülflingen']);
  });
  // Soll maschinell aus der Ämterliste des Betreibungsinspektorats ZH erzeugt, nicht aus dem Code
  // (https://www.betreibungsinspektorat-zh.ch/deu/documents/Aemterliste_002.pdf, Dateistand 18.6.2026,
  // abgerufen 26.12.2026); aufgehobene Gemeinden nach den Fussnoten 16–25 zum EG SchKG entfernt.
  // Gegenprobe: Anhang EG SchKG (LS 281, Nachtrag 134) ergibt dieselben Kreise; einzig den Bezirk
  // Andelfingen führt er in zwei Gruppen (ein Amt). Schreibweise der Amtsnamen: Detailseiten geo_det.php.
  const ZH_SOLL: readonly (readonly [string, readonly string[]])[] = [
    ['Affoltern am Albis', ['Affoltern am Albis', 'Obfelden', 'Ottenbach']],
    ['Andelfingen', ['Andelfingen', 'Benken (ZH)', 'Berg am Irchel', 'Buch am Irchel', 'Dachsen', 'Dorf', 'Feuerthalen', 'Flaach', 'Flurlingen', 'Henggart', 'Kleinandelfingen', 'Laufen-Uhwiesen', 'Marthalen', 'Ossingen', 'Rheinau', 'Stammheim', 'Thalheim an der Thur', 'Truttikon', 'Trüllikon', 'Volken']],
    ['Bassersdorf-Nürensdorf', ['Bassersdorf', 'Nürensdorf']],
    ['Birmensdorf', ['Aesch (ZH)', 'Birmensdorf (ZH)', 'Uitikon']],
    ['Bonstetten', ['Bonstetten', 'Hedingen', 'Stallikon', 'Wettswil am Albis']],
    ['Bülach', ['Bachenbülach', 'Bülach', 'Hochfelden', 'Höri', 'Winkel']],
    ['Dielsdorf - Nord', ['Bachs', 'Dielsdorf', 'Neerach', 'Niederweningen', 'Oberweningen', 'Regensberg', 'Schleinikon', 'Schöfflisdorf', 'Stadel', 'Steinmaur', 'Weiach']],
    ['Dietikon', ['Dietikon']],
    ['Dübendorf', ['Dübendorf', 'Wangen-Brüttisellen']],
    ['Embrachertal', ['Embrach', 'Freienstein-Teufen', 'Lufingen', 'Oberembrach', 'Rorbas']],
    ['Engstringen', ['Oberengstringen', 'Unterengstringen']],
    ['Fällanden', ['Fällanden', 'Maur', 'Schwerzenbach']],
    ['Furttal', ['Boppelsen', 'Buchs (ZH)', 'Dällikon', 'Dänikon', 'Hüttikon', 'Otelfingen']],
    ['Geroldswil - Oetwil an der Limmat - Weiningen', ['Geroldswil', 'Oetwil an der Limmat', 'Weiningen (ZH)']],
    ['Hausen am Albis', ['Aeugst am Albis', 'Hausen am Albis', 'Kappel am Albis', 'Knonau', 'Maschwanden', 'Mettmenstetten', 'Rifferswil']],
    ['Hinwil', ['Gossau (ZH)', 'Grüningen', 'Hinwil']],
    ['Horgen', ['Horgen', 'Oberrieden']],
    ['Illnau-Effretikon', ['Illnau-Effretikon', 'Lindau']],
    ['Kloten', ['Kloten']],
    ['Küsnacht-Zollikon-Zumikon', ['Küsnacht (ZH)', 'Zollikon', 'Zumikon']],
    ['Meilen-Herrliberg-Erlenbach', ['Erlenbach (ZH)', 'Herrliberg', 'Meilen']],
    ['Mittleres Tösstal', ['Bauma', 'Wila', 'Wildberg']],
    ['Niederhasli-Niederglatt', ['Niederglatt', 'Niederhasli']],
    ['Opfikon', ['Opfikon']],
    ['Pfäffikon', ['Fehraltorf', 'Hittnau', 'Pfäffikon', 'Russikon', 'Weisslingen']],
    ['Pfannenstiel', ['Hombrechtikon', 'Männedorf', 'Oetwil am See', 'Stäfa', 'Uetikon am See']],
    ['Rafzerfeld', ['Eglisau', 'Glattfelden', 'Hüntwangen', 'Rafz', 'Wasterkingen', 'Wil (ZH)']],
    ['Regensdorf', ['Regensdorf']],
    ['Rümlang-Oberglatt', ['Oberglatt', 'Rümlang']],
    ['Rüti', ['Bubikon', 'Dürnten', 'Fischenthal', 'Rüti (ZH)', 'Wald (ZH)']],
    ['Schlieren/Urdorf', ['Schlieren', 'Urdorf']],
    ['Seuzach', ['Altikon', 'Dinhard', 'Dägerlen', 'Dättlikon', 'Elgg', 'Ellikon an der Thur', 'Elsau', 'Hagenbuch', 'Hettlingen', 'Neftenbach', 'Pfungen', 'Rickenbach (ZH)', 'Schlatt (ZH)', 'Seuzach', 'Wiesendangen']],
    ['Thalwil', ['Adliswil', 'Kilchberg (ZH)', 'Langnau am Albis', 'Rüschlikon', 'Thalwil']],
    ['Uster', ['Egg', 'Greifensee', 'Mönchaltorf', 'Uster']],
    ['Volketswil', ['Volketswil']],
    ['Wädenswil', ['Richterswil', 'Wädenswil']],
    ['Wallisellen-Dietlikon', ['Dietlikon', 'Wallisellen']],
    ['Wetzikon', ['Bäretswil', 'Seegräben', 'Wetzikon (ZH)']],
    ['Winterthur-Stadt', ['Brütten']],
    ['Zell-Turbenthal', ['Turbenthal', 'Zell (ZH)']],
  ];
  it('ZH-Volltest: alle 158 Gemeinden treffen ihr Amt gemäss amtlicher Ämterliste', async () => {
    const ist: Record<string, string | null> = {};
    const soll: Record<string, string> = {};
    for (const [amt, gemeinden] of ZH_SOLL) {
      for (const g of gemeinden) {
        const t = await betreibungsamtFuer('ZH', g);
        ist[g] = t?.art === 'amt' ? t.amt.name.replace(/^Betreibungs- und (Gemeinde|Stadt)ammannamt /, '') : null;
        soll[g] = amt;
      }
    }
    expect(Object.keys(soll).length).toBe(158);
    expect(ist).toEqual(soll);
  });
  it('ZH: «zuständig für» nennt nur Gemeinden des eigenen Amts, keine aufgehobenen (Hirzel, Kyburg …)', () => {
    const REGIONEN = ['Bezirk Andelfingen', 'Dielsdorf-Nord', 'Embrachertal', 'Furttal', 'Region Hausen am Albis', 'Knonauer Amt Süd', 'Mittleres Tösstal', 'Pfannenstiel', 'Rafzerfeld', 'Seuzach-Region', 'Elgg-Region'];
    const STADTKREIS = /^(Stadt (Zürich|Winterthur)|Kreis \d+|Kreis Oberwinterthur|Kreise Stadt\/Mattenbach\/Seen\/Töss|Kreise Wülflingen\/Veltheim)$/;
    const soll = new Map(ZH_SOLL);
    const a = BETREIBUNGSAEMTER.ZH.aufloesung;
    const aemter = a.modus === 'kreise' ? a.aemter : [];
    expect(aemter.length).toBe(54);
    const fremd = aemter.flatMap((amt) => {
      const gemeinden = soll.get(amt.name.replace(/^Betreibungs- und (Gemeinde|Stadt)ammannamt /, '')) ?? [];
      const teile = (amt.zustaendigFuer ?? '(leer)')
        .replace(/ u\.a\./g, '').replace(/a\.A\./g, 'am Albis').replace(/a\.S\./g, 'am See').replace(/a\.d\./g, 'an der').replace(/ ZH\b/g, '')
        .split(/[,;:()]| sowie | bis | u\. /).map((x) => x.trim()).filter(Boolean);
      // Kurzformen («Aeugst», «Wald») treffen den Anfang des amtlichen Namens bis zur Wortgrenze.
      return teile
        .filter((x) => !REGIONEN.includes(x) && !STADTKREIS.test(x) && !gemeinden.some((g) => g === x || g.startsWith(`${x} `)))
        .map((x) => `${amt.name}: ${x}`);
    });
    expect(fremd).toEqual([]);
  });
  it('ZH: Adressen Zürich 1 (umgezogen), 2 und 5 (Besuchsadresse mit Strassen-PLZ, nicht Postfach-PLZ 8027/8031)', async () => {
    // stadt-zuerich.ch, Seiten Betreibungsamt Zürich 1 und 2; Zürich 1 ebenso geo_det.php?amt_search=160;
    // Zürich 5: Bundes-Adressregister «Fabrikstrasse 3 8005 Zürich» (api3.geo.admin.ch); abgerufen 26.12.2026
    const t = await betreibungsamtFuer('ZH', 'Zürich');
    const adressen = t?.art === 'stadtkreise' ? [0, 1, 4].map((i) => t.aemter[i]).map((a) => `${a.strasse}, ${a.plzOrt}`) : null;
    expect(adressen).toEqual(['Werdmühleplatz 3 / Amtshaus V, 8001 Zürich', 'Ulmbergstrasse 1, 8002 Zürich', 'Fabrikstrasse 3, 8005 Zürich']);
  });
  it('ZH: genau die Ämter mit Postfach unter anderer PLZ tragen den Postadress-Hinweis', () => {
    // «Briefadresse» aller 54 Detailseiten (betreibungsinspektorat-zh.ch, geo_det.php), abgerufen 26.12.2026;
    // Zürich 2, 3, 5, 6 und 8 gleich auf stadt-zuerich.ch, Zürich 1 dort ohne Postadresse. Winterthur-Stadt bewusst
    // ohne Hinweis: Detailseite «Neustadtgasse 17, 8403», Stadt Winterthur 8400, beide ohne Postfach.
    const SOLL = {
      'Zürich 1': 'Postadresse: Postfach, 8021 Zürich',
      'Zürich 2': 'Postadresse: Postfach, 8027 Zürich',
      'Zürich 3': 'Postadresse: Postfach, 8036 Zürich',
      'Zürich 5': 'Postadresse: Postfach, 8031 Zürich',
      'Zürich 6': 'Postadresse: Postfach, 8042 Zürich',
      'Zürich 8': 'Postadresse: Postfach, 8034 Zürich',
    };
    const a = BETREIBUNGSAEMTER.ZH.aufloesung;
    const aemter = a.modus === 'kreise' ? a.aemter : [];
    const ist = aemter.filter((x) => /Postadresse|Postfach/.test(x.hinweis ?? ''))
      .map((x) => [x.name.replace(/^Betreibungs- und (Gemeinde|Stadt)ammannamt /, ''), x.hinweis]);
    expect(Object.fromEntries(ist)).toEqual(SOLL);
  });
  it('ZH-Städte lösen auf Stadtkreis-Ämter auf (Zürich 12, Winterthur 3)', async () => {
    const zh = await betreibungsamtFuer('ZH', 'Zürich');
    expect(zh?.art).toBe('stadtkreise');
    if (zh?.art === 'stadtkreise') expect(zh.aemter.length).toBe(12);
    const w = await betreibungsamtFuer('ZH', 'Winterthur');
    expect(w?.art).toBe('stadtkreise');
    if (w?.art === 'stadtkreise') expect(w.aemter.length).toBe(3);
  });
  it('Fusions-Nachfolger: Stammheim (ZH), Verzasca/Tresa (TI), Crans (VD) — abgeleitet per Vorgänger-Konsens', async () => {
    expect((await betreibungsamtFuer('ZH', 'Stammheim'))?.art).toBe('amt');
    expect((await betreibungsamtFuer('TI', 'Verzasca'))?.art).toBe('amt');
    expect((await betreibungsamtFuer('TI', 'Tresa'))?.art).toBe('amt');
    expect((await betreibungsamtFuer('VD', 'Crans (VD)'))?.art).toBe('amt');
  });
  it('BE/VS ohne Gemeinde-Karte: Auflösung gibt null (Dienststellen-Liste in der UI, §8)', async () => {
    expect(BETREIBUNGSAMT_KANTONE).not.toContain('BE');
    expect(await betreibungsamtFuer('BE', 'Bern')).toBeNull();
    expect(await betreibungsamtFuer('VS', 'Sion')).toBeNull();
  });
  it('Etappe 3: ZG/UR/SZ lösen gemeindescharf auf (amtlich/gegengeprüft)', async () => {
    const baar = await betreibungsamtFuer('ZG', 'Baar');
    expect(baar?.art).toBe('amt');
    if (baar?.art === 'amt') expect(baar.amt.name).toContain('Baar');
    // ZG-Zusammenlegung: Walchwil → Betreibungsamt Zug (seit 1.1.2023)
    const walchwil = await betreibungsamtFuer('ZG', 'Walchwil');
    expect(walchwil?.art).toBe('amt');
    if (walchwil?.art === 'amt') expect(walchwil.amt.name).toContain('Zug');
    // ZG Menzingen UND Neuheim → ein gemeinsames Amt
    const neuheim = await betreibungsamtFuer('ZG', 'Neuheim');
    expect(neuheim?.art).toBe('amt');
    if (neuheim?.art === 'amt') expect(neuheim.amt.name).toContain('Menzingen / Neuheim');
    // SZ Schreibvariante mit Kantonszusatz
    const wangen = await betreibungsamtFuer('SZ', 'Wangen (SZ)');
    expect(wangen?.art).toBe('amt');
    // UR: beide Kreise erreichbar
    const altdorf = await betreibungsamtFuer('UR', 'Altdorf (UR)');
    expect(altdorf?.art).toBe('amt');
  });
  it('Einheitsamt-Kantone: Auflösung nicht nötig (null) — Adresse kommt direkt aus der Stammschicht', async () => {
    expect(await betreibungsamtFuer('BS', 'Basel')).toBeNull();
  });
});
