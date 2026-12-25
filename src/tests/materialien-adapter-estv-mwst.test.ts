import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest';
import {
  ESTV_MWST_BEREICHE,
  menuUrl, tocUrl, kurzUrl, urlBasis,
  parseMenu, parseTocBaum, tocDriftToken,
  parseZifferSeite, fundstelleVonLabel, baueDokUndKanten, istFehlerSeite,
  crawleEstvMwst, inventarEstvMwst, type MwstPortion,
  type MenuEintrag, type ZifferMitBefund,
} from '../../scripts/materialien/adapter-estv-mwst';
import { istStoerung } from '../../scripts/materialien/adapter-typen';
import { mwstAntwort, type MwstZustand } from './materialien-ersatzserver';

// E6a M1: reine Extraktions-/Gate-Funktionen des ESTV-MWST-Adapters (§3 Q1). Kein Netz.
// Die HTML-Snippets sind VERBATIM aus den Live-Proben vom 4.7.2026 abgeleitet
// (taxInfos-Menü, ToC publicationId=1010164, cipherDisplay componentId=1010261).

const TAX = ESTV_MWST_BEREICHE[0]; // taxInfos / MI
const SECTOR = ESTV_MWST_BEREICHE[1]; // sectorInfos / MBI

// ── Menü (linke Navigation, live-Struktur) ────────────────────────────────────
const MENU_HTML = `
<ul class="nav nav-indented nav-bordered" data-provides="activable" role="menubar">
  <li role="presentation"><a href="/mwst-webpublikationen/public/pages/taxInfos/tableOfContent.xhtml?publicationId=1248491"> Abk&#252;rzungen und Akronyme</a></li>
  <li role="presentation"><a href="/mwst-webpublikationen/public/pages/taxInfos/tableOfContent.xhtml?publicationId=1038520">01 MWST in K&#252;rze und &#220;bergangsinfo</a></li>
  <li role="presentation"><a href="/mwst-webpublikationen/public/pages/taxInfos/tableOfContent.xhtml?publicationId=1010164">02 Steuerpflicht</a></li>
  <li role="presentation"><a href="/mwst-webpublikationen/public/pages/taxInfos/tableOfContent.xhtml?publicationId=1014743">09 Vorsteuerabzug</a></li>
</ul>`;

describe('parseMenu', () => {
  const eintraege = parseMenu(MENU_HTML, TAX);
  it('nummerierte Publikationen mit publicationId + Nummer + Titel', () => {
    expect(eintraege).toHaveLength(3);
    expect(eintraege[0]).toEqual({ publicationId: '1038520', nummer: '01', navTitel: 'MWST in Kürze und Übergangsinfo' });
    expect(eintraege[1]).toEqual({ publicationId: '1010164', nummer: '02', navTitel: 'Steuerpflicht' });
  });
  it('nummernloses Glossar («Abkürzungen und Akronyme») bewusst übersprungen', () => {
    expect(eintraege.some((e) => e.publicationId === '1248491')).toBe(false);
  });
  it('falscher Bereich matcht nicht (Pfad-Bindung)', () => {
    expect(parseMenu(MENU_HTML, SECTOR)).toHaveLength(0);
  });
});

// ── ToC-Baum (PrimeFaces-Tree, live-Struktur) ─────────────────────────────────
const VS = '<input type="hidden" name="javax.faces.ViewState" id="javax.faces.ViewState" value="-597050:-84985" autocomplete="off" />';
const TOC_HTML = `<div id="treeBox"><div class="treeBox"><ul class="ui-tree-container">
<li data-nodetype="coverType"><a href="cipherDisplay.xhtml?publicationId=1010164&amp;componentId=1010158" style="text-decoration: none"> MWST-Info 02 Steuerpflicht</a></li>
<li data-nodetype="leadingType"><a href="cipherDisplay.xhtml?publicationId=1010164&amp;componentId=1010170">Vorbemerkungen</a></li>
<li data-nodetype="cipherType"><a href="cipherDisplay.xhtml?publicationId=1010164&amp;componentId=1010261">1.1 Betreiben eines Unternehmens</a></li>
<li data-nodetype="cipherType"><a href="cipherDisplay.xhtml?publicationId=1010164&amp;componentId=1268985">1.3 Sitz, Wohnsitz oder Betriebsst&#228;tte im Inland</a></li>
</ul></div></div>${VS}`;

describe('parseTocBaum', () => {
  const baum = parseTocBaum(TOC_HTML);
  it('alle Knoten in Dokument-Reihenfolge, Volltitel = Cover-Label', () => {
    expect(baum.publicationId).toBe('1010164');
    expect(baum.volltitel).toBe('MWST-Info 02 Steuerpflicht');
    expect(baum.knoten.map((k) => k.componentId)).toEqual(['1010158', '1010170', '1010261', '1268985']);
    expect(baum.knoten[3].label).toBe('1.3 Sitz, Wohnsitz oder Betriebsstätte im Inland');
  });
  it('leerer Baum wirft (Struktur-Bruch, §8)', () => {
    expect(() => parseTocBaum('<html><body>kein Baum</body></html>')).toThrow(/ToC-Baum leer/);
  });
  it('Teil-Kontext im Dokumentfluss (Ziffern-Zählung startet je Teil neu, live MI 06)', () => {
    const html = `<div id="treeBox">
      <a href="cipherDisplay.xhtml?publicationId=9&amp;componentId=1">MWST-Info 06 Ort</a>
      <a href="cipherDisplay.xhtml?publicationId=9&amp;componentId=2">Vorbemerkungen</a>
      <a href="cipherDisplay.xhtml?publicationId=9&amp;componentId=3">Teil I Dienstleistungen</a>
      <a href="cipherDisplay.xhtml?publicationId=9&amp;componentId=4">1 Grundsatz</a>
      <a href="cipherDisplay.xhtml?publicationId=9&amp;componentId=5">Teil II Lieferungen</a>
      <a href="cipherDisplay.xhtml?publicationId=9&amp;componentId=6">1 Grundsatz</a>
    </div>`;
    const b = parseTocBaum(html);
    expect(b.knoten.map((k) => k.teil)).toEqual([
      null, null, null, 'Teil I Dienstleistungen', null, 'Teil II Lieferungen',
    ]);
  });
});

describe('ToC-Drift-Arbiter (§3 Q1): ViewState-Normalisierung', () => {
  it('zwei Fetches mit unterschiedlichem ViewState ⇒ gleicher Token', () => {
    const a = TOC_HTML;
    const b = TOC_HTML.replace('-597050:-84985', '111111:222222');
    expect(a).not.toBe(b);
    expect(tocDriftToken(a)).toBe(tocDriftToken(b));
  });
  it('inhaltliche ToC-Änderung (componentId-Wechsel) kippt den Token', () => {
    const c = TOC_HTML.replace('1268985', '1399999');
    expect(tocDriftToken(TOC_HTML)).not.toBe(tocDriftToken(c));
  });
  // §17-Wurzel-Fix 30.8.2026 (QS-MONITOR-ROT): die JSF-Navigation markiert je
  // Sitzung ein anderes <li role="presentation"> mit class="main-active" — vor
  // dem Fix kippte genau diese eine Zeile den Token (flaky Tor, 6 Läufe, 6
  // Rotmengen). Rot-Beweis: mit der alten Normalisierung schlug dieser Test fehl.
  it('sitzungsabhängiges main-active auf <li> ⇒ gleicher Token', () => {
    // Live-Diff-Beleg 30.8.2026: dieselbe Seite kommt mal mit, mal ohne die
    // Navigations-Markierung — das Nav-<li> steht auf der Seite VOR dem Baum.
    const nav = (klasse: string) => `<ul><li role="presentation"${klasse}><a href="#">01 MWST</a></li></ul>`;
    const ohne = nav('') + TOC_HTML;
    const mit = nav(' class="main-active"') + TOC_HTML;
    expect(mit).not.toBe(ohne);
    expect(tocDriftToken(mit)).toBe(tocDriftToken(ohne));
  });
  // §17-Wurzel-Fix 1.9.2026 (QS-MONITOR-ROT, Spec FAHRPLAN-OFFENE-BEFUNDE §2): der Token
  // hängt nur noch an den cipherDisplay-Ankern (publicationId · componentId · Label), nicht
  // mehr am kompletten XHTML. Seitenrahmen-Rauschen ausserhalb der Anker — Nav-Klassen,
  // PrimeFaces-Hover-Zustände, Script-Nonces — kippt den Token NICHT mehr. Die frühere
  // Zusicherung «andere-klasse kippt den Token» war das Gegenteil des Ziels: sie bewachte
  // das Rauschen. Rot-Beweis: mit dem Hash über das normalisierte Voll-XHTML (Stand 31.8.)
  // schlug dieser Test fehl (Kommando + Ausgabe im PR-Body).
  it('JSF-Rauschen ausserhalb der Anker (Nav-Klasse, Hover, Nonce) ⇒ gleicher Token', () => {
    const nav = (klasse: string) => `<ul><li role="presentation"${klasse}><a href="#">01 MWST</a></li></ul>`;
    const basis = tocDriftToken(nav('') + TOC_HTML);
    expect(tocDriftToken(nav(' class="andere-klasse"') + TOC_HTML)).toBe(basis);
    expect(tocDriftToken(nav('') + TOC_HTML.replace('data-nodetype="cipherType"', 'data-nodetype="cipherType" class="ui-state-hover"'))).toBe(basis);
    expect(tocDriftToken(nav('') + TOC_HTML + '<script nonce="abc123"></script>')).toBe(basis);
  });
  it('Label-Änderung einer Ziffer (Inhalt) kippt den Token', () => {
    expect(tocDriftToken(TOC_HTML.replace('1.1 Betreiben eines Unternehmens', '1.1 Betreiben eines Betriebs')))
      .not.toBe(tocDriftToken(TOC_HTML));
  });
  it('leeres ToC (Shell-Fetch) bekommt KEINEN Token, sondern wirft', () => {
    expect(() => tocDriftToken('<html><body>Casemates</body></html>')).toThrow(/ToC-Baum leer/);
  });
});

// ── Ziffer-Seite (cipherDisplay, live-Struktur) ───────────────────────────────
const ZIFFER_HTML = `
<div><label>Publiziert am:</label> <div class="divider"></div>12.01.2018 </div>
<p>Als Steuersubjekt gilt, wer ein Unternehmen betreibt
(<a href="https://www.fedlex.admin.ch/eli/cc/2009/615/de#art_10">Art. 10 MWSTG</a>); vgl. auch
<a href="https://www.fedlex.admin.ch/eli/cc/2009/828/de#art_9_a">Art. 9a MWSTV</a> und
<a href="https://www.fedlex.admin.ch/eli/cc/220/de#art_530">Art. 530 OR</a>.</p>`;

describe('parseZifferSeite', () => {
  const befund = parseZifferSeite(ZIFFER_HTML);
  it('«Publiziert am» → ISO', () => {
    expect(befund.publiziertAm).toBe('2018-01-12');
  });
  it('nur MWST-Fedlex-Anker invertiert (OR verworfen)', () => {
    expect(befund.fedlex.map((f) => `${f.erlass}:${f.artikel}`)).toEqual(['MWSTG:10', 'MWSTV:9_a']);
  });
  it('Seite ohne Datum → null (Aufrufer entscheidet fail-closed)', () => {
    expect(parseZifferSeite('<p>nichts</p>').publiziertAm).toBeNull();
  });
});

describe('fundstelleVonLabel', () => {
  it('Ziffern-Label → «Ziff. N.N»', () => {
    expect(fundstelleVonLabel('1.1 Betreiben eines Unternehmens')).toBe('Ziff. 1.1');
    expect(fundstelleVonLabel('6.10 Sonderfall')).toBe('Ziff. 6.10');
  });
  it('Teil-Label → «Teil X»; auch römisch (live MI 06 «Teil II Lieferungen»); sonst verbatim', () => {
    expect(fundstelleVonLabel('Teil A Allgemeine Steuerpflicht')).toBe('Teil A');
    expect(fundstelleVonLabel('Teil II Lieferungen')).toBe('Teil II');
    expect(fundstelleVonLabel('Vorbemerkungen')).toBe('Vorbemerkungen');
  });
});

// ── URL-Helfer + Fehlerseiten-Arbiter ─────────────────────────────────────────
describe('URL-Helfer', () => {
  it('Kurz-URL je Bereich (live bestätigt: MI/02, MBI/08)', () => {
    expect(kurzUrl(TAX, '02')).toBe('https://www.gate.estv.admin.ch/mwst-webpublikationen/public/MI/02');
    expect(kurzUrl(SECTOR, '08')).toBe('https://www.gate.estv.admin.ch/mwst-webpublikationen/public/MBI/08');
  });
  it('url_basis trägt die publicationId, Kante nur das componentId-Suffix (§0/A11)', () => {
    expect(urlBasis(TAX, '1010164')).toBe(
      'https://www.gate.estv.admin.ch/mwst-webpublikationen/public/pages/taxInfos/cipherDisplay.xhtml?publicationId=1010164',
    );
  });
  it('menu/toc-URLs', () => {
    expect(menuUrl(TAX)).toContain('/pages/taxInfos/tableOfContent.xhtml?label=true');
    expect(tocUrl(SECTOR, '42')).toContain('/pages/sectorInfos/tableOfContent.xhtml?publicationId=42');
  });
});

describe('istFehlerSeite (Soft-404, §Skill)', () => {
  it('messageKey-error in url_effective ⇒ Fehlerseite', () => {
    expect(istFehlerSeite('https://…/search.xhtml?messageKey=page.not.found.error', '<html>…</html>')).toBe(true);
  });
  it('normale Ziffer-Seite ⇒ ok', () => {
    expect(istFehlerSeite('https://…/cipherDisplay.xhtml?publicationId=1&componentId=2', ZIFFER_HTML)).toBe(false);
  });
});

// ── Dokument + Kanten (baueDokUndKanten) ──────────────────────────────────────
function ziffer(componentId: string, label: string, html: string, teil: string | null = null): ZifferMitBefund {
  return { knoten: { componentId, label, teil }, befund: parseZifferSeite(html) };
}
const EINTRAG: MenuEintrag = { publicationId: '1010164', nummer: '02', navTitel: 'Steuerpflicht' };

describe('baueDokUndKanten', () => {
  const ziffern = [
    ziffer('1010158', 'MWST-Info 02 Steuerpflicht', '<div><label>Publiziert am:</label><div class="divider"></div>05.03.2025</div>'),
    ziffer('1010261', '1.1 Betreiben eines Unternehmens', ZIFFER_HTML),
  ];
  const { dok, kanten } = baueDokUndKanten(EINTRAG, TAX, 'MWST-Info 02 Steuerpflicht', TOC_HTML, ziffern, '2026-07-04');

  it('Dokument: ID/Nummer/Doktyp/Stand/§7-Felder', () => {
    expect(dok.id).toBe('ESTV-MWST-INFO-02');
    expect(dok.doktyp).toBe('mwst-info');
    expect(dok.nummer).toBe('Nr. 02');
    expect(dok.titel).toBe('MWST-Info 02 Steuerpflicht');
    expect(dok.stand).toBe('2025-03-05'); // jüngstes «Publiziert am»
    expect(dok.stand_quelle).toBe('ziffer-datum');
    expect(dok.quelle_url).toBe('https://www.gate.estv.admin.ch/mwst-webpublikationen/public/MI/02');
    expect(dok.drift_token).toBe(tocDriftToken(TOC_HTML));
    expect(dok.quell_ids).toMatchObject({ publication_id: '1010164', bereich: 'taxInfos' });
    expect(dok.normKeys).toEqual(['MWSTG', 'MWSTV']);
  });
  it('Kanten: artikelscharf amtlich, Ziffer-Stand, Suffix-fundstelle_url', () => {
    expect(kanten).toHaveLength(2);
    const k10 = kanten.find((k) => k.artikel === '10')!;
    expect(k10.erlass_key).toBe('MWSTG');
    expect(k10.quelle).toBe('amtlich');
    expect(k10.konfidenz).toBe('regex-hoch');
    expect(k10.stand).toBe('2018-01-12'); // Ziffer-Stand, nicht Dokument-Stand (§2.4 Cutoff-Semantik)
    expect(k10.fundstelle).toBe('Ziff. 1.1');
    expect(k10.fundstelle_url).toBe('&componentId=1010261');
    expect(k10.roh_zitat).toContain('fedlex.admin.ch');
    const k9a = kanten.find((k) => k.erlass_key === 'MWSTV')!;
    expect(k9a.artikel).toBe('9_a');
  });
  it('Publikation ohne Fedlex-Anker → EINE kuratierte Erlass-Ebene-Kante MWSTG', () => {
    const leer = [ziffer('1', 'Nur Text', '<div><label>Publiziert am:</label><div class="divider"></div>01.02.2024</div>')];
    const r = baueDokUndKanten(EINTRAG, TAX, 'T', TOC_HTML, leer, '2026-07-04');
    expect(r.kanten).toHaveLength(1);
    expect(r.kanten[0]).toMatchObject({ erlass_key: 'MWSTG', artikel: '', quelle: 'kuratiert', konfidenz: 'regex-niedrig' });
    expect(r.dok.normKeys).toEqual(['MWSTG']);
  });
  it('Teil-Kontext trennt gleichnamige Ziffern (§2.1, Gegenprüfungs-Befund 4.7.): BEIDE Kanten überleben mit eigenem Stand + URL', () => {
    // Der Wurzelfall des widerlegten Merges: «1 …» unter Teil I (2018) UND Teil II (2025), beide
    // zitieren MWSTG Art. 10. Früher frass der min-stand-Merge den 2025er-Anker (Cutoff-Downgrade
    // = Drop). Jetzt: Teil-Präfix ⇒ zwei distinkte Fundstellen, KEIN Verlust.
    const html = (datum: string) =>
      `<div><label>Publiziert am:</label><div class="divider"></div>${datum}</div>` +
      '<a href="https://www.fedlex.admin.ch/eli/cc/2009/615/de#art_10">Art. 10</a>';
    const zwei = [
      ziffer('100', '1 Allgemeines', html('05.03.2025'), 'Teil I Dienstleistungen'),
      ziffer('200', '1 Allgemeines', html('12.01.2018'), 'Teil II Lieferungen'),
    ];
    const r = baueDokUndKanten(EINTRAG, TAX, 'T', TOC_HTML, zwei, '2026-07-04');
    const a10 = r.kanten.filter((k) => k.artikel === '10');
    expect(a10).toHaveLength(2);
    expect(a10.map((k) => [k.fundstelle, k.stand, k.fundstelle_url])).toEqual([
      ['Teil I · Ziff. 1', '2025-03-05', '&componentId=100'],
      ['Teil II · Ziff. 1', '2018-01-12', '&componentId=200'],
    ]);
    expect(r.disambiguiert).toBe(0);
  });
  it('Rest-Kollision OHNE Teil-Kontext → deterministisches (n)-Suffix statt Merge (kein Verlust)', () => {
    const html = (datum: string) =>
      `<div><label>Publiziert am:</label><div class="divider"></div>${datum}</div>` +
      '<a href="https://www.fedlex.admin.ch/eli/cc/2009/615/de#art_10">Art. 10</a>';
    const zwei = [
      ziffer('100', '2 X', html('05.03.2025')),
      ziffer('200', '2 X', html('12.01.2018')),
    ];
    const r = baueDokUndKanten(EINTRAG, TAX, 'T', TOC_HTML, zwei, '2026-07-04');
    const a10 = r.kanten.filter((k) => k.artikel === '10');
    expect(a10).toHaveLength(2);
    expect(a10.map((k) => [k.fundstelle, k.stand])).toEqual([
      ['Ziff. 2', '2025-03-05'],
      ['Ziff. 2 (2)', '2018-01-12'],
    ]);
    expect(r.disambiguiert).toBe(1);
  });
  it('gleicher Artikel zweimal in derselben Ziffer → dedupe', () => {
    const doppel = [ziffer('7', '2.1 X', ZIFFER_HTML.replace('</p>', ' nochmals <a href="https://www.fedlex.admin.ch/eli/cc/2009/615/de#art_10">Art. 10</a></p>'))];
    const r = baueDokUndKanten(EINTRAG, TAX, 'T', TOC_HTML, doppel, '2026-07-04');
    expect(r.kanten.filter((k) => k.artikel === '10')).toHaveLength(1);
  });
  it('keine Ziffer mit Datum → wirft (kein stilles Falsch-Datum, §8)', () => {
    expect(() => baueDokUndKanten(EINTRAG, TAX, 'T', TOC_HTML, [ziffer('9', 'X', '<p>ohne Datum</p>')], '2026-07-04'))
      .toThrow(/keine Ziffer trägt/);
  });
  it('BI-Rang nach MI-Rang (Register-Sortierung)', () => {
    const bi = baueDokUndKanten({ publicationId: '9', nummer: '08', navTitel: 'X' }, SECTOR, 'MWST-Branchen-Info 08 …', TOC_HTML,
      [ziffer('1', 'Y', '<div><label>Publiziert am:</label><div class="divider"></div>01.01.2025</div>')], '2026-07-04');
    expect(bi.dok.id).toBe('ESTV-MWST-BRANCHEN-INFO-08');
    expect(bi.dok.doktyp).toBe('mwst-branchen-info');
    expect(bi.dok.rang).toBeGreaterThan(dok.rang);
  });
});

// MONITOR 25.12.2026 (Lauf 43880908675): der Vollabruf braucht über zwei Stunden und wurde vom
// Schritt-Timeout ganz verworfen. Hier gegen einen Ersatz-Server: 22 MI + 27 MBI, je zwei Ziffern.
describe('crawleEstvMwst — Portionen', () => {
  // netz-retry wartet zwischen den Versuchen echt (3,5 s je toter Seite) — hier ohne Wartezeit.
  beforeAll(() => {
    const echt = globalThis.setTimeout;
    vi.stubGlobal('setTimeout', (f: () => void) => echt(f, 0));
  });
  afterAll(() => vi.unstubAllGlobals());
  function server(z: MwstZustand = {}) {
    const abrufe: string[] = [];
    const fetchImpl = (async (u: string | URL | Request) => {
      abrufe.push(String(u));
      return mwstAntwort(String(u), z);
    }) as typeof fetch;
    return { abrufe, fetchImpl };
  }
  const crawle = (s: ReturnType<typeof server>, portion?: MwstPortion) =>
    crawleEstvMwst({ abgerufen: '2026-12-25', fetchImpl: s.fetchImpl, delayMs: 0, warte: async () => {} }, portion);

  it('ohne Portion: alle 48 (MI/09 kuratiert), nichts offen', async () => {
    const e = await crawle(server());
    expect(e.dokumente).toHaveLength(48);
    expect(e.offen).toEqual([]);
    expect(e.nichtGeladen).toEqual([]);
  });
  it('Zeitbudget: Drift zuerst, nur ganze Publikationen, Rest steht in offen (Ausgabe in Menü-Reihenfolge)', async () => {
    const s = server();
    const e = await crawle(s, { zuerst: ['ESTV-MWST-BRANCHEN-INFO-24'], zeitUm: () => s.abrufe.length >= 2 + 4 + 4 + 2 });
    expect(e.dokumente.map((d) => d.id)).toEqual(['ESTV-MWST-INFO-01', 'ESTV-MWST-BRANCHEN-INFO-24']);
    expect(e.offen).toHaveLength(46);
    expect(e.offen).toContain('ESTV-MWST-INFO-02'); // angefangen, nicht fertig ⇒ verworfen und offen
    expect(e.offen!.at(-1)).toBe('ESTV-MWST-INFO-02');
    expect([...e.nichtGeladen!].sort()).toEqual([...e.offen!].sort());
  });
  it('Fortsetzung ohne neue Drift: nur der Rest, in seiner Reihenfolge; Übrige gelten als live, aber nicht als offen', async () => {
    const s = server();
    const e = await crawle(s, { zuerst: ['ESTV-MWST-INFO-02'], rest: ['ESTV-MWST-INFO-05', 'ESTV-MWST-INFO-02', 'ESTV-MWST-INFO-99'] });
    expect(s.abrufe.filter((u) => /public\/M/.test(u)).map((u) => u.slice(-5))).toEqual(['MI/05', 'MI/02']);
    expect(e.dokumente.map((d) => d.id)).toEqual(['ESTV-MWST-INFO-02', 'ESTV-MWST-INFO-05']);
    expect(e.offen).toEqual([]);
    expect(e.nichtGeladen).toHaveLength(46);
  });
  it('neue Drift neben einem Rest: Drift, Rest, dann alles Übrige (neuer Vollabruf)', async () => {
    const s = server();
    const e = await crawle(s, { zuerst: ['ESTV-MWST-INFO-07'], rest: ['ESTV-MWST-INFO-05'] });
    expect(s.abrufe.filter((u) => /public\/M/.test(u)).slice(0, 3).map((u) => u.slice(-5))).toEqual(['MI/07', 'MI/05', 'MI/01']);
    expect(e.dokumente).toHaveLength(48);
  });
  it('gestörte Publikation (Netz oder Umbau): gemeldet, hinten in offen, die übrigen werden geladen', async () => {
    const gemeldet: string[] = [];
    const s = server({ tot: new Set(['ESTV-MWST-INFO-02']), umgebaut: new Set(['ESTV-MWST-INFO-03']) });
    const e = await crawle(s, { gestoert: (id, g) => gemeldet.push(`${id}: ${g}`), zeitUm: () => s.abrufe.some((u) => u.endsWith('MBI/26')) });
    expect(e.dokumente).toHaveLength(44);
    expect(e.offen).toEqual(['ESTV-MWST-BRANCHEN-INFO-27', 'ESTV-MWST-INFO-02', 'ESTV-MWST-INFO-03', 'ESTV-MWST-BRANCHEN-INFO-26']);
    expect(gemeldet).toHaveLength(2);
    expect(gemeldet[0]).toMatch(/^ESTV-MWST-INFO-02: .*HTTP 503/);
    expect(gemeldet[1]).toMatch(/^ESTV-MWST-INFO-03: .*keine Ziffer trägt/);
  });
  // MI/09 ist kuratiert und wird nie abgerufen: 21 gestörte.
  const ALLE_MI = new Set(Array.from({ length: 22 }, (_, i) => `ESTV-MWST-INFO-${String(i + 1).padStart(2, '0')}`));
  /** Server, der nach `n` Abrufen ganz ausfällt. */
  const faelltAus = (s: ReturnType<typeof server>, n: number) =>
    ({ ...s, fetchImpl: (async (u: string) => (s.abrufe.length < n ? s.fetchImpl(u) : (s.abrufe.push(u), mwstAntwort(u, { weg: true })))) as unknown as typeof fetch });
  it('Server fällt aus: nach fünf Störungen hintereinander antwortet auch kein Menü ⇒ Schluss', async () => {
    const gemeldet: string[] = [];
    const s = server();
    const e = await crawle(faelltAus(s, 2), { gestoert: (id) => gemeldet.push(id) });
    expect(gemeldet).toHaveLength(5);
    expect(s.abrufe).toHaveLength(2 + 5 * 4 + 2); // vier Versuche je Kurz-URL, dann ein Versuch je Menü
    expect(e.offen).toHaveLength(48);
    expect(e.offen!.slice(-5)).toEqual(gemeldet);
  });
  it('M1: ein ganzer Bereich gestört, Server antwortet ⇒ die 27 Branchen-Infos werden fertig; ab der sechsten Störung ein Versuch je Seite', async () => {
    const s = server({ tot: ALLE_MI });
    const e = await crawle(s, { gestoert: () => {} });
    expect(e.dokumente).toHaveLength(27);
    expect(e.offen).toHaveLength(21);
    const ziffern = (nr: string) => s.abrufe.filter((u) => u.includes(`publicationId=10${nr}&componentId`)).length;
    expect([ziffern('01'), ziffern('05'), ziffern('06'), ziffern('22')]).toEqual([8, 8, 2, 2]);
    expect(s.abrufe.filter((u) => u.endsWith('label=true'))).toHaveLength(2 + 4); // Menü-Probe nach 5, 10, 15, 20
  });
  it('M1: antwortet eine Publikation nach fünf Störungen wieder, verwirft ein einzelner Aussetzer sie nicht', async () => {
    const s = server({ tot: new Set([...ALLE_MI].slice(0, 5)) });
    let dritte = 0;
    const f = async (u: string): Promise<Response> => {
      if (/publicationId=1006&componentId=10063$/.test(u) && dritte++ === 0) return new Response('', { status: 503 });
      const r = await s.fetchImpl(u);
      return /tableOfContent.*=1006$/.test(u) ? new Response((await r.text()) + '<a href="cipherDisplay.xhtml?publicationId=1006&amp;componentId=10063">3 Z</a>', r) : r;
    };
    const e = await crawle({ ...s, fetchImpl: f as unknown as typeof fetch }, { gestoert: () => {} });
    expect(dritte).toBe(2);
    expect(e.offen).toEqual([...ALLE_MI].slice(0, 5));
  });
  it('Programmfehler bricht ganz ab und gilt nicht als Störung', async () => {
    const f = (async () => new Response(null, { status: 302 })) as unknown as typeof fetch;
    await expect(crawle({ abrufe: [], fetchImpl: f })).rejects.toThrow(/HTTP 302/); // Menü unlesbar: kein Abruf
    const s = server();
    const e = crawle({ ...s, fetchImpl: ((u: string) => (/cipherDisplay/.test(u) ? Promise.resolve({ ok: true, headers: null }) : s.fetchImpl(u))) as unknown as typeof fetch });
    await expect(e).rejects.toThrow(TypeError);
  });
  it('mit Empfänger `defekt`: die Publikation bleibt offen, die übrigen werden geladen; scheitert es an jeder, ist nach zweimal fünf Schluss', async () => {
    const kaputt = (re: RegExp, s: ReturnType<typeof server>) =>
      ({ ...s, fetchImpl: ((u: string) => (re.test(u) ? (s.abrufe.push(u), Promise.resolve({ ok: true, headers: null })) : s.fetchImpl(u))) as unknown as typeof fetch });
    const defekt: string[] = [], gestoert: string[] = [];
    const e = await crawle(kaputt(/publicationId=1002&componentId/, server()), { defekt: (id) => defekt.push(id), gestoert: (id) => gestoert.push(id) });
    expect([defekt, gestoert, e.offen]).toEqual([['ESTV-MWST-INFO-02'], [], ['ESTV-MWST-INFO-02']]);
    expect(e.dokumente).toHaveLength(47);
    const s = server();
    const alle = await crawle(kaputt(/componentId/, s), { defekt: (id) => defekt.push(id) });
    expect(defekt).toHaveLength(1 + 10);
    expect(new Set(defekt.slice(1)).size).toBe(10);
    expect(alle.offen).toHaveLength(48);
    expect(s.abrufe).toHaveLength(2 + 10 * 4);
  });
  it('Programmfehler geht einer gleichzeitigen Störung derselben Publikation vor', async () => {
    const s = server();
    const f = (u: string) => (/publicationId=1002&componentId=10021$/.test(u) ? Promise.resolve(new Response('', { status: 404 }))
      : /publicationId=1002&componentId=10022$/.test(u) ? Promise.resolve({ ok: true, headers: null }) : s.fetchImpl(u));
    const defekt: string[] = [], gestoert: string[] = [];
    await crawle({ ...s, fetchImpl: f as unknown as typeof fetch }, { defekt: (id) => defekt.push(id), gestoert: (id) => gestoert.push(id) });
    expect([defekt, gestoert]).toEqual([['ESTV-MWST-INFO-02'], []]);
  });
  it('istStoerung: Netz, HTTP-Status und Umbau ja; Schlüssel-Kollision und Programmfehler nein', () => {
    expect(istStoerung(new DOMException('x', 'TimeoutError'))).toBe(true);
    for (const m of [
      'fetchMitWiederholung: 4 Versuche erschöpft für https://a — x', 'adapter-estv-mwst: u HTTP 503.', 'adapter-seco: u HTTP 404.', 'terminated',
      'adapter-estv-mwst: ToC-Baum leer', 'adapter-edoeb: Sektion «X» nur 3 PDF-Dokumente (< 5) — Quell-Bruch? Snapshot NICHT schreiben.',
    ]) expect(istStoerung(new Error(m)), m).toBe(true);
    for (const m of ["adapter-estv-ks: Key-Kollision 'X'", "adapter-edoeb: Key-Kollision 'X'", "Cannot read properties of null (reading 'get')", 'soft-law-zustand Z.3: kein gültiges JSON.', '']) {
      expect(istStoerung(new Error(m)), m).toBe(false);
    }
    expect(istStoerung(null)).toBe(false);
  });
  it('Inventar: ein totes Inhaltsverzeichnis wird gemeldet und fehlt, die übrigen stehen; nichts lesbar oder Server weg wirft', async () => {
    const inventar = (z: MwstZustand, gemeldet: string[]) =>
      inventarEstvMwst({ abgerufen: '2026-12-25', fetchImpl: server(z).fetchImpl, delayMs: 0, warte: async () => {} }, (id) => gemeldet.push(id));
    const g: string[] = [];
    const inv = await inventar({ tocTot: new Set(['ESTV-MWST-INFO-02']) }, g);
    expect(g).toEqual(['ESTV-MWST-INFO-02']);
    expect(inv.size).toBe(47);
    expect(inv.has('ESTV-MWST-INFO-02')).toBe(false);
    const bereich: string[] = [];
    expect((await inventar({ tocTot: ALLE_MI }, bereich)).size).toBe(27); // M1: ein toter Bereich verdeckt den anderen nicht
    expect(bereich).toHaveLength(21);
    const alle = new Set([...ALLE_MI, ...Array.from({ length: 27 }, (_, i) => `ESTV-MWST-BRANCHEN-INFO-${String(i + 1).padStart(2, '0')}`)]);
    await expect(inventar({ tocTot: alle }, [])).rejects.toThrow(/HTTP 503/);
    // Verstreute Störungen zählen nicht zusammen: keine Menü-Probe, jede mit vier Versuchen.
    const verstreut = server({ tocTot: new Set(['02', '04', '06', '08', '11', '13', '15'].map((n) => `ESTV-MWST-INFO-${n}`)) });
    await inventarEstvMwst({ abgerufen: '2026-12-25', fetchImpl: verstreut.fetchImpl, delayMs: 0, warte: async () => {} }, () => {});
    expect(verstreut.abrufe).toHaveLength(2 + 41 + 7 * 4);
    const s = server(), g2: string[] = [];
    await expect(inventarEstvMwst({ abgerufen: '2026-12-25', fetchImpl: faelltAus(s, 3).fetchImpl, delayMs: 0, warte: async () => {} }, (id) => g2.push(id))).rejects.toThrow(/HTTP 503/);
    expect(g2).toHaveLength(4);
    expect(s.abrufe).toHaveLength(3 + 5 * 4 + 2);
  });
  it('Inventar: auch die Menü-Probe nach je fünf Störungen hält den 300-ms-Abstand (A5)', async () => {
    const s = server({ tocTot: ALLE_MI });
    const ablauf: string[] = [];
    const fetchImpl = (async (u: string | URL | Request) => { ablauf.push(String(u)); return s.fetchImpl(u); }) as typeof fetch;
    await inventarEstvMwst({ abgerufen: '2026-12-25', fetchImpl, warte: async (ms) => { ablauf.push(`pause ${ms}`); } }, () => {});
    const menues = ablauf.flatMap((x, i) => (x.endsWith('label=true') ? [ablauf[i - 1]] : []));
    expect(menues).toEqual([undefined, ...Array.from({ length: 4 + 1 }, () => 'pause 300')]); // Menü 1 · 4 Proben · Menü 2
  });
});
