import { describe, it, expect, vi, afterEach } from 'vitest';
import { quelltreueAbschnitte } from '../../scripts/normtext/quelltreue';
import { holeEntscheidOCL, mappeEntscheidOCL, teileDispositiv, type OclDecision } from '../../scripts/normtext/adapter-entscheide';
import { erkenneGuardBefunde } from '../../scripts/rechtsprechung/wochenlauf-kern';

// Auszüge echter OCL-Antworten (Volltext + /structure, 26.12.2026), auf das Fehlermuster gekürzt.
type Marken = [string, string][];
const lauf = (volltext: string, s: Marken, court = '', docket_number = '') => {
  const r = quelltreueAbschnitte({ full_text: volltext, court, docket_number }, s.map(([e_number, text]) => ({ e_number, text })), teileDispositiv);
  if (!r.abschnitte) return { stand: 'nicht aufgenommen', erw: [], disp: [], sv: '', grund: r.grund, befunde: [] as string[], entfernt: [] as string[] };
  const bl = (typ: string) => r.abschnitte.filter((a) => a.typ === typ).flatMap((a) => a.bloecke);
  return { stand: r.gliederung, erw: bl('erwaegung'), disp: bl('dispositiv'), sv: bl('sachverhalt').map((b) => b.text).join(' '), svTitel: r.abschnitte.find((a) => a.typ === 'sachverhalt')?.titel, grund: r.seitenBelassen ?? '', befunde: r.befunde, entfernt: r.entfernt };
};
const ENDE = '\nEs wird erkannt:\n1. Die Beschwerde wird abgewiesen.\n2. Es werden keine Kosten erhoben.';

const FALSCH: { fall: string; q: string; s: Marken; az?: string }[] = [
  { fall: 'ZH LF260089: zitierte Anträge als Marken, nach Nummer sortiert',
    q: 'Erwägungen:\n1.\n1.1. Dagegen erhob die Berufungsklägerin Berufung und stellte die folgenden Anträge:\n"1. Es sei das Urteil des Bezirksgerichts vollumfänglich aufzuheben.\n2. Es sei der Berufung gegen das Urteil die aufschiebende Wirkung zu erteilen."\n1.2. Die vorinstanzlichen Akten wurden von Amtes wegen beigezogen.\n2.\n2.1. Bei diesem Ausgang des Verfahrens fällt die Entscheidgebühr ausser Ansatz.',
    s: [['1.1', 'Dagegen erhob die Berufungsklägerin Berufung und stellte die folgenden Anträge:\n"1. Es sei das Urteil des Bezirksgerichts vollumfänglich aufzuheben.'], ['1.2', 'Die vorinstanzlichen Akten wurden von Amtes wegen beigezogen.'], ['2', 'Es sei der Berufung gegen das Urteil die aufschiebende Wirkung zu erteilen."'], ['2.1', 'Bei diesem Ausgang des Verfahrens fällt die Entscheidgebühr ausser Ansatz.']] },
  { fall: 'ZH LB260022: «8.1 %» als E. 8.1',
    q: 'Erwägungen:\n1. Da beide Parteien einen Zuschlag beantragt haben, wird ein Zuschlag von\n8.1 % dazuzuschlagen sein.\n2. Die Vorinstanz wird in ihrem Entscheid die Kosten zu verlegen haben.',
    s: [['1', 'Da beide Parteien einen Zuschlag beantragt haben, wird ein Zuschlag von'], ['2', 'Die Vorinstanz wird in ihrem Entscheid die Kosten zu verlegen haben.'], ['8.1', '% dazuzuschlagen sein.']] },
  { fall: 'GR SR2 26 41: «Art. 385 Abs. 1» als E. 1',
    q: 'Erwägungen\n1.1.\nGemäss Art. 393 StPO kann Beschwerde geführt werden. Auf die i.S.v. Art.\n385\nAbs.\n1\nStPO\nformgerecht\nerhobene Rechtsverzögerungsbeschwerde ist einzutreten.\n1.2.\nDas Obergericht verfügt über eine umfassende Prüfungsbefugnis.',
    s: [['1', 'StPO\nformgerecht\nerhobene Rechtsverzögerungsbeschwerde ist einzutreten.'], ['1.1', 'Gemäss Art. 393 StPO kann Beschwerde geführt werden. Auf die i.S.v. Art.\n385\nAbs.'], ['1.2', 'Das Obergericht verfügt über eine umfassende Prüfungsbefugnis.']] },
  { fall: 'BE 200 2025 687: Satz zerrissen, Datumsrest am Schluss',
    q: 'Erwägungen:\n1.\n1.1\nDiese wurde noch in den Verfügungen vom 7. September 2023 und\n7. Juni 2024 (act. II 59 f.) sowie im Schreiben vom 28. März 2025 berücksichtigt.\n1.2\nDie Ehefrau selig war bis zu ihrem Hinschied Eigentümerin einer Wohnung.',
    s: [['1.1', 'Diese wurde noch in den Verfügungen vom 7. September 2023 und'], ['1.2', 'Die Ehefrau selig war bis zu ihrem Hinschied Eigentümerin einer Wohnung.'], ['7', 'Juni 2024 (act. II 59 f.) sowie im Schreiben vom 28. März 2025 berücksichtigt.']] },
  { fall: 'BE 200 2026 682: Anfang verloren',
    q: 'Der Einzelrichter zieht in Erwägung:\n–\nMit Eingabe vom\n24. Juli\n2026\nerhob A.________ Rechtsverzögerungsbeschwerde bei der Regierungsstatthalterin.',
    s: [['24', 'Juli\n2026\nerhob A.________ Rechtsverzögerungsbeschwerde bei der Regierungsstatthalterin.']] },
  { fall: 'BE 200 2025 573: Lücke, Diagnosezeile als Marke',
    q: 'Erwägungen:\n1.\nDen Akten lassen sich folgende Diagnosen entnehmen:\n1. Karpaltunnelsyndrom beidseits\n2. OU exzessive Myopie mit Netzhautatrophie\nDie Beschwerdeführerin benötigt Lupenvergrösserung für das Lesen.\n2.\nDie Verfügung ist teilweise aufzuheben.',
    s: [['1', 'Den Akten lassen sich folgende Diagnosen entnehmen:\n1. Karpaltunnelsyndrom beidseits'], ['2', 'OU exzessive Myopie mit Netzhautatrophie'], ['2', 'Die Verfügung ist teilweise aufzuheben.']] },
  { fall: 'BE 200 2026 572: Dispositivziffern als Erwägungen',
    q: 'Erwägungen:\n1.\nDie Beschwerde wurde verspätet eingereicht.\n2.\n2.1\nEs sind keine Verfahrenskosten zu erheben.',
    s: [['1', 'Die Beschwerde wurde verspätet eingereicht.'], ['2', 'Es werden keine Kosten erhoben.'], ['2.1', 'Es sind keine Verfahrenskosten zu erheben.\nEs wird erkannt:\n1. Die Beschwerde wird abgewiesen.']] },
  { fall: 'ZH PQ260060: Lücke in den Erwägungen',
    q: 'Erwägungen:\n1. Am 17. Juni 2026 erhob der Beschwerdeführer Beschwerde.\n4. Die vorinstanzlichen Akten wurden beigezogen. Das Verfahren ist spruchreif.\n5. Die Beschwerde ist abzuweisen.',
    s: [['1', 'Am 17. Juni 2026 erhob der Beschwerdeführer Beschwerde.'], ['5', 'Die Beschwerde ist abzuweisen.']] },
  { fall: 'BStGer RR.2026.114: Begründung ohne Nummern fehlt, Seitenzahl 3 als Marke',
    az: 'RR.2026.114', q: 'RR.2026.114\n\n2\nLa Cour des plaintes, vu:\n\n-\nle recours daté du 16 septembre 2026,\n\net considérant que:\n\nla Cour des plaintes est compétente pour connaître des recours;\n\nRR.2026.114\n\n3\nle délai de recours est de trente jours, si bien que le recours est tardif;',
    s: [['3', 'le délai de recours est de trente jours, si bien que le recours est tardif;']] },
  { fall: 'BPatGer S2026_003: Gliederung beginnt zu spät',
    q: 'Le président considère :\n1.\nPar requête datée du 10 juillet 2026, la demanderesse a demandé des mesures.\n2.\nLe Tribunal fédéral des brevets est compétent.\n3.\nLa demanderesse est une société active dans le domaine.',
    s: [['3', 'La demanderesse est une société active dans le domaine.']] },
  { fall: 'ZH PP260018: zitiertes Dispositiv der Vorinstanz als E. 2',
    q: 'Erwägungen:\n1. a) Die Vorinstanz erliess am 29. Januar 2026 folgende Verfügung:\n"1. Das Verfahren wird als gegenstandslos abgeschrieben.\n2. Die Entscheidgebühr wird festgesetzt auf Fr. 250.–."\nb) Hiergegen erhob der Kläger Beschwerde.\n2. Auf die Beschwerde ist mangels Begründung nicht einzutreten.',
    s: [['1', 'a) Die Vorinstanz erliess am 29. Januar 2026 folgende Verfügung:\n"1. Das Verfahren wird als gegenstandslos abgeschrieben.'], ['1a', 'Die Vorinstanz erliess am 29. Januar 2026 folgende Verfügung:\n"1. Das Verfahren wird als gegenstandslos abgeschrieben.'], ['2', 'Die Entscheidgebühr wird festgesetzt auf Fr. 250.–."\nb) Hiergegen erhob der Kläger Beschwerde.\n2. Auf die Beschwerde ist mangels Begründung nicht einzutreten.']] },
  { fall: 'BE 200 2025 186: Zitat «E. 5.2 S. 220» als Marke',
    q: 'Erwägungen:\n1.\n1.1\nDas spielt praktisch keine Rolle (BGE 149 V 218 E.\n5.2 S. 220).\nObjektivierbar sind Untersuchungsergebnisse, die reproduzierbar sind.\n1.2\nZur Beurteilung bedarf es verlässlicher Entscheidungsgrundlagen.',
    s: [['1.1', 'Das spielt praktisch keine Rolle (BGE 149 V 218 E.'], ['1.2', 'Zur Beurteilung bedarf es verlässlicher Entscheidungsgrundlagen.'], ['5.2', 'S. 220).\nObjektivierbar sind Untersuchungsergebnisse, die reproduzierbar sind.']] },
  { fall: 'GR SBK 26 16: Seitenzahl «5 / 5» als E. 5',
    q: '2 / 5\nSachverhalt\nA.\n\n3 / 5\nText.\n\n4 / 5\nErwägungen\n4.\nDer Pfändungsvollzug wurde in Bezug auf das Kontoguthaben\n\n5 / 5\nbei der E._____ im Umfang von CHF 3\'200.00 beurkundet.',
    s: [['4', 'Der Pfändungsvollzug wurde in Bezug auf das Kontoguthaben'], ['5', '/ 5\nbei der E._____ im Umfang von CHF 3\'200.00 beurkundet.']] },
  { fall: 'GR ZR1 26 142: «4. Aufl. 2024» als E. 4 — in der richtigen Reihenfolge',
    q: 'Erwägungen\n1.1.\nWird der Vorschuss nicht geleistet, ist nicht einzutreten (Basler Kommentar,\n4. Aufl. 2024, Art. 101 N. 1).',
    s: [['1.1', 'Wird der Vorschuss nicht geleistet, ist nicht einzutreten (Basler Kommentar,'], ['4', 'Aufl. 2024, Art. 101 N. 1).']] },
];

describe('Quelltreue: falsche OCL-Gliederung wird erkannt, der Volltext trägt das Urteil', () => {
  const wort = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  it.each(FALSCH)('$fall', ({ q, s, az }) => {
    const r = lauf(q + ENDE, s, '', az);
    expect(r.stand).toBe('ungegliedert');
    expect(r.erw.every((b) => b.marke === null)).toBe(true);
    // Ganzer Erwägungsteil in Quellreihenfolge, ohne Seitenköpfe und nackten Titel; ein Titel mit Inhalt bleibt.
    const titel = /(?:^|\n)([^\n]*(?:Erwägung(?:en)?|considère|considérant que)\s?:?)\n/.exec(q)!;
    const soll = (/^Erwägungen/.test(titel[1]) ? '' : titel[1]) + q.slice(titel.index + titel[0].length).replace(/\n5 \/ 5\n|\nRR\.2026\.114\n\n3\n/g, ' ');
    expect(wort(r.erw.map((b) => b.text).join(' '))).toBe(wort(soll));
    expect(r.disp.map((b) => b.text)).toEqual(['Es wird erkannt:', 'Die Beschwerde wird abgewiesen.', 'Es werden keine Kosten erhoben.']);
  });
  it('Sachverhalt «vu» kommt aus dem Volltext', () => {
    expect(lauf(FALSCH[8].q + ENDE, FALSCH[8].s, '', FALSCH[8].az).sv).toContain('le recours daté du 16 septembre 2026');
  });
});

describe('Quelltreue: richtige Gliederung bleibt stehen', () => {
  const GUT: { fall: string; q: string; s: Marken; disp: string; az?: string; vorweg?: string }[] = [
    { fall: 'BPatGer O2024_008', az: 'O2024_008', vorweg: 'Le Tribunal fédéral des brevets considère:', disp: '\nLe Tribunal fédéral des brevets décide :\n1. La demande est rejetée.\n2. Les frais sont mis à sa charge.',
      q: 'O2024_008\nPage 2\nLe Tribunal fédéral des brevets considère :\n1.\nLe 23 août 2024, la demanderesse a déposé sa demande avec les\n\n\nO2024_008\nPage 3\nconclusions suivantes : « (1) Ordonner à la Défenderesse de cesser. »\n2.\nLa défenderesse a conclu au rejet\nde la demande.',
      s: [['1', 'Le 23 août 2024, la demanderesse a déposé sa demande avec les\n\n\nO2024_008\nPage 3\nconclusions suivantes : « (1) Ordonner à la Défenderesse de cesser. »'], ['2', 'La défenderesse a conclu au rejet\nde la demande.\nLe Tribunal fédéral des brevets décide :\n1. La demande est rejetée.\n2. Les frais sont mis à sa charge.']] },
    { fall: 'BVGer A-1238/2026', vorweg: 'Das Bundesverwaltungsgericht zieht in Erwägung:', disp: '\nDemnach erkennt das Bundesverwaltungsgericht:\n1. Die Beschwerde wird abgewiesen.\n2. Dieses Urteil geht an die Parteien.',
      q: 'Sachverhalt:\nA.\nDie A._______ GmbH bezweckt den Handel.\nDas Bundesverwaltungsgericht zieht in Erwägung:\n1.\n1.1 Gemäss Art. 31 VGG beurteilt das Gericht Beschwerden.\n1.2 Die Beschwerdeführerin ist legitimiert.\n2.\n2.1 Streitig ist die Nachforderung.',
      s: [['1.1', 'Gemäss Art. 31 VGG beurteilt das Gericht Beschwerden.'], ['1.2', 'Die Beschwerdeführerin ist legitimiert.'], ['2.1', 'Streitig ist die Nachforderung.']] },
    { fall: 'GR SV2 26 36', disp: ENDE,
      q: '2 / 4\nSachverhalt\nA.\nA._____ ist Geschäftsführer.\n\n3 / 4\nErwägungen\n1.\nDas Obergericht ist zuständig.\n2.1.\nDer Arbeitgeber haftet für den\n\n4 / 4\nverursachten Schaden.\n2.2.\nGrobfahrlässig handelt, wer elementare Vorsicht missachtet.',
      s: [['1', 'Das Obergericht ist zuständig.'], ['2.1', 'Der Arbeitgeber haftet für den\n\n4 / 4\nverursachten Schaden.'], ['2.2', 'Grobfahrlässig handelt, wer elementare Vorsicht missachtet.']] },
    { fall: 'BGer 5A_678/2025', disp: '\n\nDemnach erkennt das Bundesgericht:\n\n1.\n\nAuf die Beschwerde wird nicht eingetreten.\n\n2.\n\nEs werden keine Kosten erhoben.\n\nLausanne, 3. September 2025',
      q: 'Sachverhalt:\n\nA.\n\nDas Betreibungsamt pfändete den Lohn.\n\nErwägungen:\n\n1.\n\n1.1.\nEntscheide kantonaler Aufsichtsbehörden unterliegen der Beschwerde (\nArt. 72 Abs. 2 lit. a BGG\n).\n\n1.2.\nDie Beschwerde ist zu begründen.',
      s: [['1.1', 'Entscheide kantonaler Aufsichtsbehörden unterliegen der Beschwerde (\nArt. 72 Abs. 2 lit. a BGG\n).'], ['1.2', 'Die Beschwerde ist zu begründen.']] },
  ];
  it.each(GUT)('$fall', ({ q, s, disp, az, vorweg }) => {
    const r = lauf(q + disp, s, '', az);
    expect(r.befunde).toEqual([]);
    expect(r.stand).toBe('am-volltext-geprueft');
    if (vorweg) expect(r.erw.shift()).toEqual({ marke: null, text: vorweg });
    expect(r.erw.map((b) => b.marke)).toEqual(s.map(([n]) => `E. ${n}`));
    expect(r.erw.map((b) => b.text).join(' ')).not.toMatch(/Page 3|4 \/ 4|décide/);
    expect(r.disp.slice(0, 3).map((b) => b.marke)).toEqual([null, '1.', '2.']);
  });
  it('BGE-Sammlung: einzelne Erwägungen ab consid. 3 mit Sprung sind dort richtig, im Urteil nicht', () => {
    const q = 'Erwägungen\nBGE 149 III 12 S. 15\nAus den Erwägungen:\n3.\nDie Beschwerdeführer rügen die Verletzung des Grundsatzes von Treu und Glauben.\n7.\nDie Klagebewilligung ist gültig.';
    const s: Marken = [['3', 'Die Beschwerdeführer rügen die Verletzung des Grundsatzes von Treu und Glauben.'], ['7', 'Die Klagebewilligung ist gültig.']];
    expect(lauf(q, s, 'bge', '149 III 12').stand).toBe('am-volltext-geprueft');
    expect(lauf(q, s).stand).toBe('ungegliedert');
  });
});

describe('Spruchformel, Dispositiv und Urteile ohne Begründung', () => {
  const E = 'Erwägungen:\n1. Die Beschwerde ist unbegründet und abzuweisen.';
  it.each([
    'Demnach entscheidet das Verwaltungsgericht:', 'Demnach entscheidet der Einzelrichter:', 'Demnach erkennt die Beschwerdekammer:', 'Demnach verfügt das Bundesverwaltungsgericht:',
    'Es wird erkannt:', 'wird erkannt:', 'Es wird beschlossen und erkannt:', 'Das Bundespatentgericht beschliesst:', 'Die Kammer für Kindes- und Erwachsenenschutz entscheidet:', 'verfügt die Einzelrichterin:',
    'Par ces motifs, la Cour des plaintes prononce:', 'le Tribunal administratif fédéral prononce :', 'Le président décide :', 'Le président reconnaît :', 'Per questi motivi, la Corte dei reclami penali pronuncia:',
  ])('erkennt «%s»', (formel) => {
    const r = lauf(`${E}\n${formel}\n1. Erstens.\n2. Zweitens.`, [['1', `Die Beschwerde ist unbegründet und abzuweisen.\n${formel}\n1. Erstens.\n2. Zweitens.`]]);
    expect([r.stand, r.erw[0].text, ...r.disp.map((b) => b.text)]).toEqual(['am-volltext-geprueft', 'Die Beschwerde ist unbegründet und abzuweisen.', formel.replace(/\s:$/, ':'), 'Erstens.', 'Zweitens.']);
  });
  it('SG: «Entscheid / im Zirkulationsverfahren …» vor Ziff. 1; ohne jede Spruchformel keine Gliederung', () => {
    const tail = 'Entscheid \nim Zirkulationsverfahren gemäss Art. 39 VRP \n1. \n \nDie Klage wird gutgeheissen.';
    const r = lauf(`${E}\n${tail}`, [['1', `Die Beschwerde ist unbegründet und abzuweisen.\n${tail}`]]);
    expect([r.stand, r.erw.length, r.disp.map((b) => b.text).join(' ')]).toEqual(['am-volltext-geprueft', 1, 'Entscheid im Zirkulationsverfahren gemäss Art. 39 VRP 1. Die Klage wird gutgeheissen.']);
    expect(lauf(E, [['1', 'Die Beschwerde ist unbegründet und abzuweisen.']]).stand).toBe('ungegliedert');
  });
  it('Beschluss und Urteil in einem: das Dispositiv beginnt beim Beschluss; ein Zitat der Vorinstanz nicht', () => {
    const r = lauf(`Erwägungen:\n1. Das Bezirksgericht entschied:\nEs wird erkannt:\n1. Die Klage wird abgewiesen.\n1.1. Dagegen richtet sich die Berufung.\nEs wird beschlossen:\n1. Das Gesuch wird abgewiesen.\nEs wird erkannt:\n1. Die Berufung wird abgewiesen.`, []);
    expect(r.erw.map((b) => b.text).join(' ')).toContain('Dagegen richtet sich die Berufung');
    expect(r.disp.map((b) => b.text).join(' ')).toMatch(/^Es wird beschlossen: 1\. Das Gesuch wird abgewiesen\..*Die Berufung wird abgewiesen\.$/);
  });
  it('Dispositiv über 4000 Zeichen geht nicht verloren', () => {
    const r = lauf(`${E}\nEs wird erkannt:\n1. Es wird angeordnet: ${'Die Rückführung ist zu vollziehen. '.repeat(150)}\n2. Schluss.`, [['1', 'Die Beschwerde ist unbegründet und abzuweisen.']]);
    expect(r.disp.map((b) => b.text).join(' ').length).toBeGreaterThan(5000);
  });
  it('Rechtsmittelbelehrung gehört nicht zur letzten Ziffer; Adresse «1000 Lausanne 14» bleibt ganz', () => {
    const r = lauf(`${E}\nEs wird erkannt:\n1. Die Beschwerde wird abgewiesen.\n2. Beschwerde ist beim Bundesgericht, 1000 Lausanne 14, einzureichen.\nRechtsmittelbelehrung\nGegen dieses Urteil kann Beschwerde geführt werden.`, []);
    expect(r.disp[2].text).toBe('Beschwerde ist beim Bundesgericht, 1000 Lausanne 14, einzureichen.');
    expect(r.disp[3]).toMatchObject({ marke: null });
  });
  it.each([
    ['GR ZR1 26 155', 'Entscheid vom 6. Oktober 2026\nohne schriftliche Begründung mitgeteilt am 6. Oktober 2026\nParteien\nA._____\n\n2 / 2\nEs wird erkannt:\n1.\nDie Beschwerde wird gutgeheissen.\n2.\nDie Kosten gehen zu Lasten des Kantons.'],
    ['ZH NH260004', 'Beschluss vom 18. September 2026\nsowie\n1. C._____,\n2. D._____,\nVerfahrensbeteiligte\nEs wird beschlossen:\n1. Das Verfahren wird abgeschrieben.\n2. Dieser Entscheid erwächst in Rechtskraft, wenn nicht innert 10 Tagen eine Begründung verlangt wird.'],
  ])('%s: ohne Begründung ausgewiesen, keine erfundenen Erwägungen, Dispositiv einmal', (_f, q) => {
    const r = lauf(q, [['1', 'C._____,'], ['2', 'D._____, Verfahrensbeteiligte']]);
    expect([r.stand, r.erw.length, r.disp.length]).toEqual(['ohne-begruendung', 0, 3]);
  });
  it('weder Erwägungsteil noch Vermerk ⇒ nicht aufgenommen, mit Grund', () => {
    const r = lauf('St.Gallen Verwaltungsgericht 23.10.2024 B 2024/120\nDas Verwaltungsgericht weist die Beschwerde ab.', []);
    expect(r).toMatchObject({ stand: 'nicht aufgenommen', grund: 'nur Zusammenfassung in der Quelle' });
    expect(lauf(`Urteil\nParteien\n${'Der Kläger hat Anspruch auf Ersatz, weil der Vertrag verletzt ist. '.repeat(60)}`, []).grund).toContain('kein Erwägungsteil');
  });
});

describe('Adapter: Kennzeichen, dispositivOrders, Meldung im Wochenlauf', () => {
  const det = (full_text: string): OclDecision => ({ decision_id: 'bger_1', court: 'bger', canton: 'CH', language: 'de', docket_number: '5A_1/2025', decision_date: '2025-01-10', full_text });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  it('Snapshot trägt das Ergebnis; dispositivOrders nur aus dem angezeigten Dispositiv', () => {
    const q = 'Erwägungen:\n1. Die Beschwerde ist unbegründet und abzuweisen.' + ENDE;
    const s = mappeEntscheidOCL(det(q), { erwaegungen_paragraphs: [{ e_number: '1', text: 'Die Beschwerde ist unbegründet und abzuweisen.' }], dispositiv_orders: ['Text, den kein Leser sieht'] }, '2026-01-01')!;
    expect(s.gliederung).toBe('am-volltext-geprueft');
    expect(s.dispositivOrders).toEqual(['Die Beschwerde wird abgewiesen.', 'Es werden keine Kosten erhoben.']);
    // Ohne Volltext kein Abgleich — also auch kein Kennzeichen.
    expect(mappeEntscheidOCL(det(''), { erwaegungen_paragraphs: [{ e_number: '1', text: 'Text.' }] }, '2026-01-01')!.gliederung).toBeUndefined();
  });
  it('holeEntscheidOCL meldet das nicht aufgenommene Urteil; der Wochenlauf-Bericht erkennt die Zeile', async () => {
    vi.stubGlobal('fetch', async (u: string) => new Response(JSON.stringify(u.includes('/decisions/') ? det('Nur eine Zusammenfassung.') : {}), { status: 200 }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const gemeldet: string[] = [];
    expect(await holeEntscheidOCL('bger_1', '2026-01-01', { nichtQuelltreu: (z) => gemeldet.push(z.nummer) })).toBeNull();
    expect(gemeldet).toEqual(['5A_1/2025']);
    const log = `....${warn.mock.calls.map((c) => String(c[0])).join('\n')}\n`;
    expect(erkenneGuardBefunde(log).map((g) => g.zeile)).toEqual(['[quelltreue] nicht aufgenommen: bger 5A_1/2025 (bger_1) — nur Zusammenfassung in der Quelle']);
  });
});
