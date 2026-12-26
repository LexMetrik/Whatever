import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { quelltreueAbschnitte } from '../../scripts/normtext/quelltreue';
import { holeBgeLeitentscheid, holeEntscheidOCL, mappeEntscheidOCL, teileDispositiv, type OclDecision } from '../../scripts/normtext/adapter-entscheide';
import { aufAuszugZurueck } from '../../scripts/normtext/clir-auszug';
import { fuehreAdditivZusammen, gerichtOhneErgebnis } from '../../scripts/normtext/entscheide-additiv';
import { erkenneAusfaelle, erkenneGuardBefunde, kantonalAusfall } from '../../scripts/rechtsprechung/wochenlauf-kern';

// Auszüge echter OCL-Antworten (Volltext + /structure, 26.12.2026), auf das Fehlermuster gekürzt.
type Marken = [string, string][];
const lauf = (volltext: string, s: Marken, court = '', docket_number = '') => {
  const r = quelltreueAbschnitte({ full_text: volltext, court, docket_number }, s.map(([e_number, text]) => ({ e_number, text })), teileDispositiv);
  if (!r.abschnitte) return { stand: 'nicht aufgenommen', erw: [], disp: [], sv: '', grund: r.grund, befunde: [] as string[], entfernt: [] as string[] };
  const bl = (typ: string) => r.abschnitte.filter((a) => a.typ === typ).flatMap((a) => a.bloecke);
  return { stand: r.gliederung, erw: bl('erwaegung'), disp: bl('dispositiv'), sv: bl('sachverhalt').map((b) => b.text).join(' '), svTitel: r.abschnitte.find((a) => a.typ === 'sachverhalt')?.titel, grund: r.seitenBelassen ?? '', befunde: r.befunde, entfernt: r.entfernt };
};
// Eine Seite Text im Rubrum (nur Unterstriche, darum nicht angezeigt): Seitenzahlen gelten nur mit Text dazwischen.
const SEITE = `${'_'.repeat(900)}\n`;
// Portalkopf der SG-Kurzfassungen (B 2024/120).
const SG_KOPF = (nr: string) => ['St.Gallen', 'Saint-Gall', 'San Gallo'].map((o) => `${o} Verwaltungsgericht 23.10.2024 ${nr}`).join('\n');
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
    az: 'RR.2026.114', q: 'RR.2026.114\n\n2\n' + SEITE + 'La Cour des plaintes, vu:\n\n-\nle recours daté du 16 septembre 2026,\n\net considérant que:\n\nla Cour des plaintes est compétente pour connaître des recours;\n\nRR.2026.114\n\n3\nle délai de recours est de trente jours, si bien que le recours est tardif;',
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
    q: '2 / 5\n' + SEITE + 'Sachverhalt\nA.\n\n3 / 5\nText.\n\n4 / 5\nErwägungen\n4.\nDer Pfändungsvollzug wurde in Bezug auf das Kontoguthaben\n\n5 / 5\nbei der E._____ im Umfang von CHF 3\'200.00 beurkundet.',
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
      q: 'O2024_008\nPage 2\n' + SEITE + 'Le Tribunal fédéral des brevets considère :\n1.\nLe 23 août 2024, la demanderesse a déposé sa demande avec les\n\n\nO2024_008\nPage 3\nconclusions suivantes : « (1) Ordonner à la Défenderesse de cesser. »\n2.\nLa défenderesse a conclu au rejet\nde la demande.',
      s: [['1', 'Le 23 août 2024, la demanderesse a déposé sa demande avec les\n\n\nO2024_008\nPage 3\nconclusions suivantes : « (1) Ordonner à la Défenderesse de cesser. »'], ['2', 'La défenderesse a conclu au rejet\nde la demande.\nLe Tribunal fédéral des brevets décide :\n1. La demande est rejetée.\n2. Les frais sont mis à sa charge.']] },
    { fall: 'BVGer A-1238/2026', vorweg: 'Das Bundesverwaltungsgericht zieht in Erwägung:', disp: '\nDemnach erkennt das Bundesverwaltungsgericht:\n1. Die Beschwerde wird abgewiesen.\n2. Dieses Urteil geht an die Parteien.',
      q: 'Sachverhalt:\nA.\nDie A._______ GmbH bezweckt den Handel.\nDas Bundesverwaltungsgericht zieht in Erwägung:\n1.\n1.1 Gemäss Art. 31 VGG beurteilt das Gericht Beschwerden.\n1.2 Die Beschwerdeführerin ist legitimiert.\n2.\n2.1 Streitig ist die Nachforderung.',
      s: [['1.1', 'Gemäss Art. 31 VGG beurteilt das Gericht Beschwerden.'], ['1.2', 'Die Beschwerdeführerin ist legitimiert.'], ['2.1', 'Streitig ist die Nachforderung.']] },
    { fall: 'GR SV2 26 36', disp: ENDE,
      q: '2 / 4\n' + SEITE + 'Sachverhalt\nA.\nA._____ ist Geschäftsführer.\n\n3 / 4\nErwägungen\n1.\nDas Obergericht ist zuständig.\n2.1.\nDer Arbeitgeber haftet für den\n\n4 / 4\nverursachten Schaden.\n2.2.\nGrobfahrlässig handelt, wer elementare Vorsicht missachtet.',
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
    const sg = (text: string, s: Marken = []) => lauf(`${SG_KOPF('B 2024/120')}\n${text}`, s, 'sg_gerichte', 'B 2024/120').grund;
    expect(sg('Das Verwaltungsgericht weist die Beschwerde ab.')).toBe('nur Zusammenfassung in der Quelle');
    // Eng: ohne Portalkopf, mit Erwägungs-Absätzen oder als langer Text ist es keine Zusammenfassung.
    expect(lauf('Das Verwaltungsgericht weist die Beschwerde ab.', [], 'sg_gerichte', 'B 2024/120').grund).toContain('kein Erwägungsteil');
    expect(sg('Das Verwaltungsgericht weist die Beschwerde ab.', [['1', 'Text.']])).toContain('kein Erwägungsteil');
    expect(sg('Der Kläger hat Anspruch auf Ersatz, weil der Vertrag verletzt ist. '.repeat(40))).toContain('kein Erwägungsteil');
    expect(lauf(`Urteil\nParteien\n${'Der Kläger hat Anspruch auf Ersatz, weil der Vertrag verletzt ist. '.repeat(60)}`, []).grund).toContain('kein Erwägungsteil');
  });
});

// Gegenprüfung #1517 (26.12.2026): Befunde S1–S3, M1–M4, N1–N5 und die Gegenfälle G1–G10.
describe('Paginierung: nur belegte Seitenzeilen fallen weg (S1)', () => {
  const text = (r: ReturnType<typeof lauf>) => [r.sv, ...[...r.erw, ...r.disp].map((b) => b.text)].join(' ').replace(/\s+/g, ' ');
  it('GR VR1 2026 31: Tabellenwerte «3 / 60» bleiben, Seitenzahlen «n / N» gehen', () => {
    const e = 'Preis (60 %)\n\n0.15 / 9\n3 / 180\n\n3 / 4\nOrganisation (20 %)\n\n3 / 60\n3 / 60\nReferenzen (5 %)\n\n3 / 15\n1 / 5\nDas Kriterium «Preis» war ausschlaggebend.';
    const r = lauf(`2 / 4\n${SEITE}Sachverhalt\nA.\nVergabe.\nErwägungen\n1.\n${e}\n\n4 / 4${ENDE}`, [['1', e]]);
    expect(r.stand).toBe('am-volltext-geprueft');
    expect(text(r)).toContain('0.15 / 9 3 / 180 Organisation (20 %) 3 / 60 3 / 60 Referenzen (5 %) 3 / 15 1 / 5 Das');
    expect(r.entfernt).toEqual(['3 / 4', '4 / 4']);
  });
  it('BPatGer: zitiertes Urteil, BVGer-Nummer, Patentnummer und Bruch bleiben, der eigene Kopf geht', () => {
    const e = 'Vgl. TFB, arrêt\nO2016_009\ndu 18 décembre 2018; BVGer, Urteil\nB-4371/2019\nvom 4. August 2020;\nWO 2011/069218\nzu je\n1/2\ngemäss\n\nO2024_008\nPage 3\nder Akten.';
    const r = lauf(`O2024_008\nPage 2\n${SEITE}Erwägungen:\n1.\n${e}${ENDE}`, [['1', e]], 'bpatger', 'O2024_008');
    expect(r.stand).toBe('am-volltext-geprueft');
    expect(text(r)).toContain('arrêt O2016_009 du 18 décembre 2018; BVGer, Urteil B-4371/2019 vom 4. August 2020; WO 2011/069218 zu je 1/2 gemäss der Akten.');
    expect(r.entfernt).toEqual(['O2024_008', 'Page 3']);
  });
  it('BE: Kopf mit eigener Nummer geht, das Zitat «Urteil des Verwaltungsgerichts … vom …, wonach …» bleibt (G1)', () => {
    const kopf = (n: number) => `Urteil des Verwaltungsgerichts des Kantons Bern vom 29. Sept. 2026, IV 200 2025 573\n- ${n} -\n`;
    const zitat = 'Vgl. (\nUrteil des Verwaltungsgerichts des Kantons Bern vom 3. Mai 2024, IV 200 2023 11\nwonach der Anspruch verwirkt ist.';
    const r = lauf(`${kopf(2)}${SEITE}Erwägungen:\n1.\n${zitat}\n${kopf(3)}Weiter im Text.${ENDE}`, [['1', `${zitat}\n${kopf(3)}Weiter im Text.`]], 'be_verwaltungsgericht', '200 2025 573');
    expect(text(r)).toContain('vom 3. Mai 2024, IV 200 2023 11 wonach der Anspruch verwirkt ist. Weiter im Text.');
    expect(text(r)).not.toContain('IV 200 2025 573');
  });
  it('AG «n von N» geht (N5), eine lückenhafte oder mehrdeutige Folge bleibt stehen', () => {
    const q = (a: string, b: string) => lauf(`2 von 4\n${SEITE}Erwägungen:\n1.\nErster Satz.\n${a}\nZweiter Satz.\n${b}\nDritter Satz.${ENDE}`, []);
    expect(text(q('3 von 4', '4 von 4'))).not.toContain('von 4');
    expect(text(q('3 von 4', '3 von 4'))).toContain('3 von 4');
    // «1 / 4» steht in einer Tabelle, passt aber nicht in die Folge 2, 3, 4.
    const t = lauf(`2 / 4\n${SEITE}Erwägungen:\n1.\nPreis\n1 / 4\nund\n\n3 / 4\nweiter.\n\n4 / 4${ENDE}`, []);
    expect([t.entfernt, text(t).includes('Preis 1 / 4 und weiter.')]).toEqual([['3 / 4', '4 / 4'], true]);
    // «3 / 4» kommt zweimal vor: welche Zeile die Seitenzahl ist, ist offen. Alles bleibt, ohne Gliederung, gemeldet.
    const d = lauf(`2 / 4\n${SEITE}Erwägungen:\n1.\nPreis\n3 / 4\nund\n\n3 / 4\nweiter.\n\n4 / 4${ENDE}`, [['1', 'Preis\n3 / 4\nund\n\n3 / 4\nweiter.']]);
    expect([d.stand, d.entfernt, text(d).includes('Preis 3 / 4 und 3 / 4 weiter. 4 / 4')]).toEqual(['ungegliedert', [], true]);
    expect(d.grund).toContain('Seitenzahlen nicht lückenlos: 2, 4');
  });
  // Gegenprüfung Runde 2, P1–P7: Texte ohne echte Seitenzählung (die Zeilen stehen im Satz oder in einer Tabelle).
  const FERN = `${'Die Vorinstanz hat den Sachverhalt richtig festgestellt. '.repeat(8)}\n`;
  it.each([
    ['P1 Notenreihe 2/5 … 5/5', 'Preis\n2 / 5\nQualität\n3 / 5\nTermine\n4 / 5\nReferenzen\n5 / 5\nDamit ist der Zuschlag begründet.'],
    ['P2 1/3, 2/3, 3/3', 'Die Noten lauten:\n1 / 3\nfür den Preis,\n2 / 3\nfür die Qualität,\n3 / 3\nfür die Termine.'],
    ['P3 einzelne «2 / 2»', 'Der Beschwerdeführer erhielt die volle Note\n2 / 2\nim Kriterium Preis.'],
    ['P3 «1 / 2» und «2 / 2» weit auseinander', `Note Preis\n1 / 2\n${FERN}Note Termin\n2 / 2\nerreicht.`],
    ['P4 «1 / 1»', 'Die Erbin ist Alleineigentümerin zu\n1 / 1\nam Grundstück.'],
    ['P5 einzelne «- 2 -»', 'Geschuldet sind folgende Posten:\n- 2 -\nStunden zu je Fr. 300.'],
    ['P6 zitierte Seite 2, 3, 4', 'Vgl. die Klageantwort,\nSeite 2\n, und die Replik,\nSeite 3\n, ferner die Duplik,\nSeite 4\nunten.'],
    ['P7 eigenes Aktenzeichen und nackte Zahl', 'Wie festgehalten (Urteil\nXY.2026.1\n2\nSeite) ist die Sache spruchreif.'],
    ['Notenreihe mit nur einem langen Abstand', `Preis\n2 / 5\n${FERN}Qualität\n3 / 5\nTermine\n4 / 5\nReferenzen\n5 / 5\nerfüllt.`],
    ['Reihe endet nicht bei N', `Preis\n2 / 9\n${FERN}Qualität\n3 / 9\nerfüllt.`],
    ['nackte Zahlen ohne eigenes Aktenzeichen', `Geschuldet sind Franken\n2\n${FERN}und Franken\n3\nZins.`],
  ])('%s bleibt stehen', (_f, e) => {
    const r = lauf(`Sachverhalt:\nA.\nKlage.\nErwägungen:\n1.\n${e}${ENDE}`, [['1', e]], 'zh_obergericht', 'XY.2026.1');
    expect(r.entfernt).toEqual([]);
    expect(text(r)).toContain(e.replace(/\s+/g, ' ').replace(/ ,/g, ','));
  });
  it('Seitenumbruch: mitten im Satz läuft er weiter, nach einem Satzende beginnt ein Absatz', () => {
    const q = (vor: string) => lauf(`2 / 4\n${SEITE}Erwägungen:\n1.\n${vor}\n\n3 / 4\nder Vertrag verletzt.\n\n4 / 4${ENDE}`, []).erw.map((b) => b.text);
    expect(q('Damit ist')).toEqual(['1. Damit ist der Vertrag verletzt.']);
    expect(q('So ist es.')).toEqual(['1. So ist es.', 'der Vertrag verletzt.']);
  });
  it('zitierte Webadresse «<https://…>» bleibt (N1)', () => {
    const e = 'Vgl. <https://www.post.ch/agb> [besucht am 19. Oktober 2026].';
    expect(text(lauf(`Erwägungen:\n1.\n${e}${ENDE}`, [['1', e]]))).toContain('https://www.post.ch/agb');
  });
});

describe('Spruchformel: kein erfundenes Dispositiv (S2, S3)', () => {
  it('BGE 147 III 561: «Demnach ist … zu entscheiden:» im Sammlungsauszug bleibt Erwägung, auch eine zitierte Formel (G5b)', () => {
    const a = 'Demnach ist das aufgeworfene Rechtsproblem auf folgende Weise zu entscheiden:\nDie positive Beschlussfeststellungsklage ist zulässig.';
    const b = 'Das Handelsgericht erkennt:\n1. Die Klage wird gutgeheissen.';
    const r = lauf(`Erwägungen\nAus den Erwägungen:\n6.5.4\n${a}\n6.6\n${b}`, [['6.5.4', a], ['6.6', b]], 'bge', '147 III 561');
    expect([r.stand, r.disp, r.erw.map((x) => x.marke)]).toEqual(['am-volltext-geprueft', [], ['E. 6.5.4', 'E. 6.6']]);
  });
  it('G9: «Demnach ergibt sich folgende Abrechnung:» gehört zur Erwägung', () => {
    const e = 'Die Parteikosten sind zu verlegen.\nDemnach ergibt sich folgende Abrechnung:\n1. Honorar Fr. 2000.-\n2. Auslagen Fr. 100.-';
    const r = lauf(`Erwägungen:\n1.\n${e}\nDemnach erkennt das Gericht:\n1. Die Klage wird abgewiesen.`, [['1', e]]);
    expect(r.erw.map((b) => b.text).join(' ')).toMatch(/folgende Abrechnung:\s+1\. Honorar Fr\. 2000\.-\s+2\. Auslagen Fr\. 100\.-$/);
    expect(r.disp.map((b) => b.text)).toEqual(['Demnach erkennt das Gericht:', '1. Die Klage wird abgewiesen.']);
  });
  it('«Demnach …:» ohne Spruch-Verb ist auch dann keine Formel, wenn die echte fehlt', () => {
    const r = lauf('Erwägungen:\n1.\nKosten.\nDemnach ergibt sich folgende Abrechnung:\n1. Honorar Fr. 2000.-\n2. Auslagen Fr. 100.-', []);
    expect([r.stand, r.disp]).toEqual(['ungegliedert', []]);
  });
  it('G5a: zitierte Formel der Vorinstanz schneidet die Erwägungen nicht ab', () => {
    const q = (formel: string) => `Erwägungen:\n1.\nDie Vorinstanz hat erkannt. \nDas Bezirksgericht erkennt:\n1. Die Klage wird gutgeheissen.\n2.\nDas trifft nicht zu, die Berufung ist abzuweisen.\n${formel}\n1. Die Berufung wird abgewiesen.`;
    const r = lauf(q('Demnach erkennt das Gericht'), []);
    expect(r.erw.map((b) => b.text).join(' ')).toContain('Das trifft nicht zu');
    expect(r.disp.map((b) => b.text)).toEqual(['Demnach erkennt das Gericht', '1. Die Berufung wird abgewiesen.']);
    // Nur das Zitat, echte Formel unbekannt: kein Dispositiv, keine Gliederung, nichts verloren.
    const s = lauf(q('Und nun der Spruch').replace('gutgeheissen.\n2.', 'gutgeheissen.\n1.1.\nDagegen die Berufung.\n2.'), []);
    expect([s.stand, s.disp]).toEqual(['ungegliedert', []]);
    expect(s.erw.map((b) => b.text).join(' ')).toContain('Die Berufung wird abgewiesen.');
  });
});

describe('Beschluss und Urteil in einem: nur zurück, wenn dazwischen Dispositiv steht', () => {
  const q = (formel: string, zwischen: string) => `Erwägungen:\n1.\nDas Bezirksgericht entschied wie folgt.\n${formel}\n1.\nDie Klage wird abgewiesen.\n${zwischen}Es wird erkannt:\n1. Die Berufung wird abgewiesen.\n2. Kostenlos.`;
  const teile = (r: ReturnType<typeof lauf>) => [r.erw, r.disp].map((x) => x.map((b) => b.text).join(' ').replace(/\s+/g, ' '));
  const FLIESS = 'Dies ist nach dem Gesagten nicht zu beanstanden.\n';
  it('F1: zitiertes «Es wird erkannt:» in der letzten Erwägung bleibt samt Würdigung dort', () => {
    for (const zwischen of [FLIESS, '']) {
      const [erw, disp] = teile(lauf(q('Es wird erkannt:', zwischen), []));
      expect(erw).toContain(`Es wird erkannt: 1. Die Klage wird abgewiesen.${zwischen && ` ${zwischen.trim()}`}`);
      expect(disp).toBe('Es wird erkannt: Die Berufung wird abgewiesen. Kostenlos.');
    }
  });
  it.each([
    ['Es wird verfügt:', 'Es wird sodann erkannt:'],
    ['Das Einzelgericht verfügt:', 'Das Einzelgericht erkennt:'],
  ])('Verfügung und Urteil in einem: «%s» … «%s» sind zusammen das Dispositiv', (a, b) => {
    const e = 'Die Berufung ist unbegründet.';
    const r = lauf(`Erwägungen:\n1.\n${e}\n${a}\n1. Das Gesuch wird abgewiesen.\n2. Mitteilung.\n${b}\n1. Die Berufung wird abgewiesen.\n2. Kostenlos.`, [['1', e]]);
    expect([r.stand, teile(r)[0]]).toEqual(['am-volltext-geprueft', e]);
    const disp = teile(r)[1];
    expect([disp.startsWith(a), disp.indexOf('Das Gesuch wird abgewiesen.') < disp.indexOf(b), disp.endsWith('Kostenlos.')]).toEqual([true, true, true]);
  });
  it('«Es wird beschlossen:» mit Fliesstext danach: offen, ob zitiert — ohne Gliederung, nichts verschoben', () => {
    const r = lauf(q('Es wird beschlossen:', FLIESS), []);
    expect([r.stand, r.befunde[0]]).toEqual(['ungegliedert', 'zwischen Beschluss und Urteil steht Fliesstext']);
    expect(teile(r)[1]).toBe('Es wird erkannt: Die Berufung wird abgewiesen. Kostenlos.');
    // Ohne Fliesstext gehört der Beschluss zum Dispositiv, auch wenn ein Satz über die Zeile läuft.
    expect(teile(lauf(q('Es wird beschlossen:', '2. Mitteilung gemäss Art.\nZPO mit nachfolgendem\nErkenntnis.\n'), []))[1]).toMatch(/^Es wird beschlossen: .*Erkenntnis\. Es wird erkannt:/);
  });
});

describe('Aargauer Sammlungsseiten (AGVE) werden nicht aufgenommen', () => {
  const FALL = (nr: string) => `Art. 12 BGFA\nAus dem Entscheid der Anwaltskommission vom 22. Juli 2020\n(${nr}), i.S. Aufsichtsanzeige\nAus den Erwägungen\n2.\nDie Anzeige ist begründet.\n`;
  const grund = (q: string, az = 'AVV.2019.45', court = 'ag_gerichte') => lauf(q, [['2', 'Die Anzeige ist begründet.']], court, az).grund;
  const S = 'Sammlungsseite mit mehreren Fällen';
  const A = 'Auszug aus der Aargauer Sammlung (AGVE), kein einzelnes Urteil der Quelle';
  it.each([
    ['AVV.2019.45: Kolumnentitel zuoberst', `2020\n \nAnwaltsrecht\n525\n2'600.00 in monatlichen Raten zahlt.\n${FALL('AVV.2019.45')}`, undefined, S],
    ['Kolumnentitel in einer Zeile', `2020 Anwaltsrecht 525\nzahlt.\n${FALL('AVV.2019.45')}`, undefined, S],
    ['linke Seite: Seite, Titel, Jahr', `526\nAnwaltskommission\n2020\nzahlt.\n${FALL('AVV.2019.45')}`, undefined, S],
    ['zwei Fallköpfe mit verschiedenen Nummern', `${FALL('AVV.2019.45')}${FALL('AVV.2020.54')}`, undefined, S],
    ['AGVE 2019 17: Bandzeile', `Aargau Verwaltungsgericht 03.10.2019\nBaubewilligungsgebühr\nAGVE 2019 - Band 17\n${FALL('WBE.2018.1')}`, 'WBE.2018.1', A],
    ['AGVE 2019 30: Kennung', FALL('WBE.2018.1'), 'AGVE 2019 30', A],
  ])('%s', (_f, q, az, soll) => { expect(grund(q, az)).toBe(soll); });
  it('eng: Tabelle «2019 / Einkommen / 30» im Text, ein Fallkopf und ein zitierter Entscheid genügen nicht', () => {
    expect(grund(`3 Kammer für Zivilsachen 2020 bis 2024\n${FALL('AVV.2019.45')}`)).not.toBe(S);
    expect(grund(`Obergericht\n${FALL('AVV.2019.45')}2019\nEinkommen\n30\n2020\nEinkommen\n31`)).not.toBe(S);
    expect(grund(`Obergericht\nErwägungen:\n2.\nAus dem Entscheid des Bezirksgerichts vom 3. Mai\nfolgt nichts. Ebenso\nAus dem Urteil des Bundesgerichts\nvom 4. Juni.${ENDE}`)).not.toBe(S);
  });
  it('gilt nur für die Aargauer Gerichte: ein Zürcher Urteil mit zwei zitierten Urteilen und ein BGE-Auszug werden aufgenommen', () => {
    const e = 'Aus dem Urteil des Bundesgerichts vom 3. Mai\n(5A_1/2020) folgt nichts.\nAus dem Urteil des Bundesgerichts vom 4. Juni\n(5A_2/2021) ebenso.';
    expect(lauf(`Erwägungen:\n1.\n${e}${ENDE}`, [['1', e]], 'zh_obergericht', 'LF260001').stand).toBe('am-volltext-geprueft');
    expect(lauf(`2020\nAnwaltsrecht\n525\nErwägungen\n1.\n${e}`, [['1', e]], 'bge', '149 III 12').stand).toBe('am-volltext-geprueft');
  });
});

describe('Ohne Begründung, Titel, Marken, Vorspann (M1, M2, M4, N2, N3)', () => {
  const DP = '\nDemnach erkennt das Gericht:\n1. Die Klage wird abgewiesen.';
  it('G6b, G10, «Erwägung:»: ein begründetes Urteil gilt nie als «ohne Begründung»', () => {
    const b = 'Die Beschwerde ist begründet, weil die Vorinstanz das Recht verletzte.';
    for (const kopf of ['I. Prozessgeschichte\nDas Urteil erging ohne schriftliche Begründung.\n\nII. Begründung', 'Sachverhalt:\nDie Partei hat keine Begründung verlangt.\n\nBegründung:', 'Sachverhalt:\nEr hat eine Begründung verlangt.\n\nErwägung:']) {
      const r = lauf(`${kopf}\n1.\n${b}${DP}`, [['1', b]]);
      expect([r.stand, r.erw.at(-1)?.marke, r.erw.at(-1)?.text]).toEqual(['am-volltext-geprueft', 'E. 1', b]);
    }
    // Titel unbekannt, langer Text vor dem Spruch, Vermerk vorhanden: nicht aufnehmen statt «ohne Begründung».
    expect(lauf(`Urteil\nmitgeteilt ohne schriftliche Begründung\nbetreffend Forderung\nZur Sache\n${`${b}\n`.repeat(12)}${DP}`, []).stand).toBe('nicht aufgenommen');
    // Titel unbekannt, kurz, aber ohne Vermerk: ebenso.
    expect(lauf(`Urteil\nbetreffend Forderung\nZur Sache${DP}`, []).stand).toBe('nicht aufgenommen');
  });
  it('G7: umbrochenes «droit» ist kein Erwägungstitel', () => {
    const r = lauf('Faits :\nA. Le recourant soutient que la décision viole le\ndroit\net demande son annulation.\n\nConsidérant en droit :\n1.\nLe recours est recevable.\nPar ces motifs, le Tribunal prononce :\n1. Le recours est rejeté.', [['1', 'Le recours est recevable.']]);
    expect([r.stand, r.erw.length]).toEqual(['am-volltext-geprueft', 1]);
    expect(r.sv).toContain('viole le droit et demande son annulation.');
    const de = lauf(`Sachverhalt:\nA. Auf die Rechtsschriften wird in den nachstehenden\nErwägungen\neingegangen.\nErwägungen:\n1.\nZulässig.${DP}`, [['1', 'Zulässig.']]);
    expect([de.erw.length, de.sv]).toEqual([1, 'A. Auf die Rechtsschriften wird in den nachstehenden Erwägungen eingegangen.']);
  });
  it.each([
    ['G2 Zahl im Satz als «E. 3»', '1.\nDie Frist ist gewahrt.\n2.\nDer Zuschlag beträgt\n3. Säule inbegriffen zehn Franken.', [['1', 'Die Frist ist gewahrt.'], ['2', 'Der Zuschlag beträgt'], ['3', 'Säule inbegriffen zehn Franken.']]],
    ['G3 verschluckte Überschrift «3.»', '1.\nDie Frist ist gewahrt.\n2.\nIn der Sache.\n3.\nKosten trägt sie.', [['1', 'Die Frist ist gewahrt.'], ['2', 'In der Sache.\n3.\nKosten trägt sie.']]],
    ['G8 «45000» vor der Marke', '1.\nDer Schaden beträgt Franken\n45000\n2.\nDieser Betrag ist geschuldet.', [['1', 'Der Schaden beträgt Franken'], ['2', 'Dieser Betrag ist geschuldet.']]],
  ] as [string, string, Marken][])('%s ⇒ ungegliedert, kein Zeichen verloren', (_f, e, s) => {
    const r = lauf(`Erwägungen:\n${e}${DP}`, s);
    expect([r.stand, r.grund]).toEqual(['ungegliedert', '']); // schon der Beleg der Marken schlägt an, nicht erst der Verlust-Abgleich
    expect(r.erw.map((b) => b.text).join(' ').replace(/\s+/g, '')).toBe(e.replace(/\s+/g, ''));
  });
  it('ZH NE260004: Rechtsbegehren und Urteil der Vorinstanz vor «Erwägungen» werden gezeigt, ohne Marken', () => {
    const vor = 'betreffend negative Feststellungsklage\nRechtsbegehren:\n1. Es sei festzustellen, dass die Schuld nicht besteht.\nUrteil der Vorinstanz:\n1. Die Klage wird abgewiesen.';
    const r = lauf(`Obergericht\nMitwirkend: X\n${vor}\nErwägungen:\n1.\nDie Berufung ist zulässig.${DP}`, [['1', 'Die Berufung ist zulässig.']]);
    expect([r.stand, r.svTitel]).toEqual(['am-volltext-geprueft', 'Gegenstand und Anträge']);
    expect(r.sv.replace(/\s+/g, ' ')).toBe(vor.replace(/\s+/g, ' '));
    // Beginnt der Text nicht mit Gegenstand oder Anträgen, verspricht der Titel es nicht; ein Antragswort genügt.
    const titel = (kopf: string) => lauf(`${kopf}\n${'Die Parteien stritten über den Vertrag und seine Folgen. '.repeat(8)}\nErwägungen:\n1.\nZulässig.${DP}`, []).svTitel;
    expect([titel('Leitsatz der Sammlung'), titel('Rechtsbegehren:'), titel('betreffend Forderung\nBerufungsanträge'), titel('betreffend Antrag auf Entlassung')])
      .toEqual(['Text vor den Erwägungen', 'Gegenstand und Anträge', 'Gegenstand und Anträge', 'Text vor den Erwägungen']);
    // Dasselbe vor einem Sachverhalts-Titel, sobald es mehr als ein Rubrum ist.
    const lang = lauf(`Obergericht\nbetreffend Forderung\nAnträge\n${'Es sei die Klage gutzuheissen und Ersatz zu leisten. '.repeat(15)}\nSachverhalt:\nA. Vertrag.\nErwägungen:\n1.\nZulässig.${DP}`, []);
    expect(lang.sv).toMatch(/^betreffend Forderung.*Ersatz zu leisten\..*Sachverhalt: A\. Vertrag\.$/s);
  });
});

describe('Verlust-Abgleich als eigene Sicherung', () => {
  const q = `Erwägungen:\n1.\nDie Klage ist verjährt.${ENDE}`;
  const mit = (teile: typeof teileDispositiv) => quelltreueAbschnitte({ full_text: q }, [{ e_number: '1', text: 'Die Klage ist verjährt.' }], teile);
  it('jede Umstellung im Text ⇒ nicht aufgenommen (hier: `bereinigeFliesstext` zieht ein Zitat vor das Normzitat)', () => {
    expect(lauf(`Erwägungen:\n1.\nSo schon Art. 19 BGE 120 II 5 S. 8 OR.${ENDE}`, [])).toMatchObject({ stand: 'nicht aufgenommen', grund: expect.stringContaining('Verlust-Abgleich') });
  });
  it('fremdes «BGE … S. n» im Sachverhalt bleibt, der eigene Kolumnentitel der Sammlung geht', () => {
    const r = lauf('Sachverhalt\nab Seite 13\nBGE 149 III 12 S. 13\nA.\nDie Klägerin beruft sich auf BGE 120 II 5 S. 8.\nErwägungen\n3.\nText.', [['3', 'Text.']], 'bge', '149 III 12');
    expect([r.stand, r.sv]).toEqual(['am-volltext-geprueft', expect.stringMatching(/^(?:A\. )?Die Klägerin beruft sich auf BGE 120 II 5 S\. 8\.$/)]);
  });
  it('ein Zerleger, der Text verliert oder erfindet, wird nicht verwendet', () => {
    for (const falsch of [[{ marke: '1.', text: 'Die Beschwerde wird abgewiesen.' }], [{ marke: '1.', text: 'Die Beschwerde wird gutgeheissen.' }, { marke: '2.', text: 'Es werden keine Kosten erhoben.' }]]) {
      const r = mit(() => falsch);
      expect(r.abschnitte!.at(-1)!.bloecke.map((b) => b.text).join(' ')).toBe('Es wird erkannt: 1. Die Beschwerde wird abgewiesen.\n\n2. Es werden keine Kosten erhoben.'.replace('\n\n', ' '));
    }
  });
});

describe('Adapter: Kennzeichen, dispositivOrders, Meldung im Wochenlauf', () => {
  const det = (full_text: string): OclDecision => ({ decision_id: 'bger_1', court: 'bger', canton: 'CH', language: 'de', docket_number: '5A_1/2025', decision_date: '2025-01-10', source_url: 'https://search.bger.ch/x?highlight_docid=5A_1-2025', full_text });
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
    vi.stubGlobal('fetch', async (u: string) => new Response(JSON.stringify(u.includes('/decisions/') ? { ...det(`${SG_KOPF('5A_1/2025')}\nNur eine Zusammenfassung.`) } : {}), { status: 200 }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const gemeldet: string[] = [];
    expect(await holeEntscheidOCL('bger_1', '2026-01-01', { nichtQuelltreu: (z) => gemeldet.push(z.nummer) })).toBeNull();
    expect(gemeldet).toEqual(['5A_1/2025']);
    const log = `....${warn.mock.calls.map((c) => String(c[0])).join('\n')}\n`;
    expect(erkenneGuardBefunde(log).map((g) => g.zeile)).toEqual(['[quelltreue] nicht aufgenommen: bger 5A_1/2025 (bger_1) — nur Zusammenfassung in der Quelle']);
  });
  it('ohne Link auf den Entscheid nicht aufgenommen (GR SR2 26 44, OCL-Antwort 26.12.2026); mit `dec=` schon', async () => {
    const sr2 = (source_url?: string) => ({ decision_id: 'gr_gerichte_SR2 2026 44', court: 'gr_gerichte', canton: 'GR', language: 'de', docket_number: 'SR2 2026 44', decision_date: '2026-09-14', source_url, pdf_url: null, canonical_url: 'https://mcp.opencaselaw.ch/entscheid/gr_gerichte_SR2%202026%2044',
      full_text: `Obergericht des Kantons Graubünden\nBeschluss vom 14. September 2026\nmitgeteilt am 15. September 2026\nReferenz\nSR2 26 44\nInstanz\nZweite strafrechtliche Kammer\nErwägungen\n1.\nAuf die Beschwerde ist einzutreten.${ENDE}` });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const hole = async (url?: string) => {
      const gruende: string[] = [];
      vi.stubGlobal('fetch', async (u: string) => new Response(JSON.stringify(u.includes('/decisions/') ? sr2(url) : {}), { status: 200 }));
      const e = await holeEntscheidOCL('gr_gerichte_SR2 2026 44', '2026-12-26', { nurMitAmtlichemKopf: true, nichtQuelltreu: (z) => gruende.push(z.grund) });
      return [e?.id ?? null, gruende];
    };
    const grund = 'kein Link auf den Entscheid bei der Amtsquelle';
    expect(await hole('https://entscheidsuche.gr.ch/')).toEqual([null, [grund]]);
    expect(await hole()).toEqual([null, [grund]]); // `canonical_url` (OpenCaseLaw) ist keine Amtsquelle
    expect(erkenneGuardBefunde(warn.mock.calls.map((c) => String(c[0])).join('\n'))).toHaveLength(2);
    expect(await hole('https://entscheidsuche.gr.ch/?dec=6100e327&index=OG&locale=de')).toEqual(['kanton/GR/gr_gerichte/SR2202644', []]);
  });
  const BGE = 'Erwägungen\nBGE 149 III 12 S. 15\nAus den Erwägungen:\n3.\nDie Beschwerdeführer rügen Treu und Glauben.';
  const holeBge = async (volltext: string, over: Partial<OclDecision> = {}) => {
    const urteil = { ...det(volltext), ...over, decision_id: 'bger_5A_1_2022', docket_number: '5A_1/2022', decision_date: '2022-10-10' };
    const auszug = { decision_id: 'bge_149_III_12', court: 'bge', canton: 'CH', language: 'de', docket_number: '149 III 12', bge_reference: '149 III 12', decision_date: '2023-01-01', full_text: BGE } as OclDecision;
    vi.stubGlobal('fetch', async (u: string) => {
      const bge = u.includes('149');
      return new Response(JSON.stringify(u.includes('/decisions/') ? (bge ? auszug : urteil)
        : { erwaegungen_paragraphs: bge ? [{ e_number: '3', text: 'Die Beschwerdeführer rügen Treu und Glauben.' }] : [{ e_number: '1', text: 'Die Beschwerdeführer rügen Treu und Glauben. Sie dringen nicht durch.' }] }), { status: 200 });
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const s = await holeBgeLeitentscheid('149_III_12', '2026-01-01', { azaAz: '5A_1/2022', datumFallback: '2022-10-10' });
    return { s: s!, log: warn.mock.calls.map((c) => String(c[0]).trim()).filter((z) => z.startsWith('[quelltreue]')) };
  };
  it('BGE: Volltext und Auszug tragen je ihr eigenes Kennzeichen; zurückgestuft gilt das des Auszugs', async () => {
    const { s, log } = await holeBge('Erwägungen:\n1.\nDie Beschwerdeführer rügen Treu und Glauben. Sie dringen nicht durch.\nUnd weiter.' + ENDE);
    expect([s.azaUrteil?.aktenzeichen, s.gliederung, s.gliederungAuszug, log]).toEqual(['5A_1/2022', 'ungegliedert', 'am-volltext-geprueft', []]);
    aufAuszugZurueck(s);
    expect([s.gliederung, s.gliederungAuszug, s.azaUrteil, s.abschnitte[0].bloecke[0].marke]).toEqual(['am-volltext-geprueft', undefined, null, 'E. 3']);
  });
  it('BGE: die Link-Regel gilt für den Volltext nicht; ein Startseiten-Link wird aber nicht gezeigt', async () => {
    const text = 'Erwägungen:\n1.\nDie Beschwerdeführer rügen Treu und Glauben. Sie dringen nicht durch.\nUnd weiter.' + ENDE;
    const { s, log } = await holeBge(text, { source_url: 'https://www.bger.ch/' });
    expect([s.azaUrteil, log]).toEqual([{ aktenzeichen: '5A_1/2022', key: 'bger_5A_1_2022' }, []]);
    expect((await holeBge(text)).s.azaUrteil?.quelleUrl).toBe('https://search.bger.ch/x?highlight_docid=5A_1-2025');
  });
  it('BGE: fällt der Volltext durch, heisst die Meldung nicht «nicht aufgenommen» (N4)', async () => {
    const { s, log } = await holeBge('Nur eine Zusammenfassung.');
    expect([s.azaUrteil, s.gliederung]).toEqual([null, 'am-volltext-geprueft']);
    expect(log).toEqual(['[quelltreue] Volltext zu BGE 149 III 12 nicht übernommen, der Sammlungsauszug bleibt: bger 5A_1/2022 (bger_5A_1_2022) — kein Erwägungsteil erkannt und nicht als Entscheid ohne Begründung belegt']);
    expect(erkenneGuardBefunde(log[0])).toHaveLength(1);
    expect(erkenneAusfaelle(log[0])).toEqual([]);
  });
  const faelle = (grund: string, n: number) => Array.from({ length: n }, (_x, i) => ({ decisionId: `id_${i}`, court: 'c', nummer: `B 2025/${i + 1}`, grund }));
  const LANG = 'kein Erwägungsteil erkannt und nicht als Entscheid ohne Begründung belegt';
  it('Total-Durchfall eines Gerichts ist ein Ausfall, auch gemischt mit Zusammenfassungen (M3)', () => {
    for (const d of [faelle(LANG, 24), [...faelle('nur Zusammenfassung in der Quelle', 23), ...faelle(LANG, 1)]]) {
      const e = gerichtOhneErgebnis('kanton', 'zh_obergericht', 24, d);
      expect(e.ausfall).toBe('zh_obergericht (AUSFALL: 24 IDs, keines aufgenommen, 24 nicht quelltreu abbildbar)');
      expect(erkenneAusfaelle(e.zeilen.join('\n'))).toEqual(['[kanton] zh_obergericht: übersprungen — AUSFALL: 24 IDs, keines aufgenommen, 24 nicht quelltreu abbildbar']);
    }
    const leer = gerichtOhneErgebnis('eidg', 'bvger', 20, []);
    expect([leer.zeilen, leer.ausfall]).toEqual([['[eidg] bvger: übersprungen — 20 IDs, aber 0 Details geholt'], 'bvger (0 Details)']);
    expect(fuehreAdditivZusammen([], [{ name: 'kantonale', angefordert: 5, geholt: 0, neu: [] }]).abbruch).toContain('Korpus unberührt');
  });
  it('ganzes Gericht ohne Link auf den Entscheid ⇒ Ausfall (B1); einer unter guten nicht', () => {
    const KEIN_LINK = 'kein Link auf den Entscheid bei der Amtsquelle';
    const e = gerichtOhneErgebnis('kanton', 'gr_gerichte', 24, faelle(KEIN_LINK, 24));
    expect(e.ausfall).toContain('AUSFALL');
    expect(erkenneAusfaelle(e.zeilen.join('\n'))).toHaveLength(1);
    // Einzelfall: Das Gericht liefert andere Urteile, `gerichtOhneErgebnis` wird nicht gefragt; im Log steht nur der Befund.
    const zeile = `[quelltreue] nicht aufgenommen: gr_gerichte SR2 2026 44 (gr_gerichte_SR2 2026 44) — ${KEIN_LINK}\n[kanton] gr_gerichte: 23 de → 18 gewählt`;
    expect([erkenneAusfaelle(zeile), kantonalAusfall(true, ['gr_gerichte'], zeile), erkenneGuardBefunde(zeile).length]).toEqual([[], [], 1]);
  });
  it('SG-Woche nur mit Zusammenfassungen: kein Ausfall, aber mit Zahl und Aktenzeichen im Bericht', () => {
    const e = gerichtOhneErgebnis('kanton', 'sg_gerichte', 3, faelle('nur Zusammenfassung in der Quelle', 2), 1);
    const log = e.zeilen.join('\n');
    expect([e.ausfall, erkenneAusfaelle(log), kantonalAusfall(true, ['sg_gerichte'], log)]).toEqual([null, [], []]);
    expect(erkenneGuardBefunde(log).map((g) => g.zeile)).toEqual(['[quelltreue] sg_gerichte: alle 2 geholten Einträge sind in der Quelle kein einzelnes Urteil, nichts aufgenommen: B 2025/1 (nur Zusammenfassung in der Quelle), B 2025/2 (nur Zusammenfassung in der Quelle)']);
    // Auszüge der Aargauer Sammlung zählen gleich.
    const ag = gerichtOhneErgebnis('kanton', 'ag_gerichte', 3, [...faelle('Sammlungsseite mit mehreren Fällen', 1), ...faelle('nur Zusammenfassung in der Quelle', 1), ...faelle('Auszug aus der Aargauer Sammlung (AGVE), kein einzelnes Urteil der Quelle', 1)]);
    expect([ag.ausfall, ag.zeilen[1]]).toEqual([null, expect.stringContaining('B 2025/1 (Sammlungsseite mit mehreren Fällen), ')]);
    // Blieb die Mehrheit der IDs ohne Antwort, ist die Quelle ausgefallen.
    expect(gerichtOhneErgebnis('kanton', 'sg_gerichte', 24, faelle('nur Zusammenfassung in der Quelle', 2)).ausfall).toContain('AUSFALL');
  });
  it('der Generator verwendet genau diese Regel in beiden Zweigen', () => {
    const generator = readFileSync('scripts/normtext-entscheide.ts', 'utf8');
    expect(generator.match(/if \(!ok\.length\) \{\n\s+const e = gerichtOhneErgebnis\(/g)).toHaveLength(2);
    expect(generator.match(/if \(e\.ausfall\) uebersprungen\.push\(e\.ausfall\); else geholt \+= nichtTreu\.length;/g)).toHaveLength(2);
    expect(generator.match(/nichtQuelltreu: \(z\) => nichtTreu\.push\(z\)/g)).toHaveLength(2);
  });
});

describe('Seitenköpfe: Folge ab Seite 3, angeklebter Kopf; römische Teile im Dispositiv (Gegenprüfung #1520)', () => {
  const text = (n: number) => `Der Text der Seite ${n} läuft ${'weiter und '.repeat(40)}endet hier`;
  const seiten = (kopf: (n: number) => string, ns: number[]) => `Erwägungen:\n${text(0)}\n${ns.map((n) => `${kopf(n)}\n${text(n)}`).join('\n')}`;
  const E = (r: ReturnType<typeof lauf>) => r.erw.map((b) => b.text).join(' ');

  it('BPatGer O2023_013: Köpfe beginnen auf Seite 3 und tragen je das eigene Aktenzeichen', () => {
    const r = lauf(seiten((n) => `O2023_013\nPage ${n}`, [3, 4, 5]) + ENDE, [], 'bpatger', 'O2023_013');
    expect(r.entfernt).toEqual(['O2023_013', 'Page 3', 'O2023_013', 'Page 4', 'O2023_013', 'Page 5']);
    expect(E(r)).not.toMatch(/Page|O2023/);
  });
  it('ohne eigenes Aktenzeichen an jeder Zahl, mit fremdem oder mit Lücke bleibt alles stehen', () => {
    for (const [kopf, ns] of [[(n: number) => `Page ${n}`, [3, 4, 5]], [(n: number) => `O2016_009\nPage ${n}`, [3, 4, 5]], [(n: number) => `O2023_013\nPage ${n}`, [3, 5, 7]]] as [(n: number) => string, number[]][]) {
      const r = lauf(seiten(kopf, ns) + ENDE, [], 'bpatger', 'O2023_013');
      expect(r.entfernt).toEqual([]);
      expect(E(r)).toContain('Page 5');
    }
  });
  it('BStGer BV.2026.10: Kopf klebt am Zeilenende — die Folge läuft weiter, die Textzeile bleibt', () => {
    const r = lauf(seiten((n) => (n === 3 ? 'EICKER/FRANK/ACHER-BV.2026.10-11\n\n3' : `BV.2026.10-11\n\n${n}`), [2, 3, 4, 5]) + ENDE, [], 'bstger', 'BV.2026.10');
    expect(r.entfernt).toEqual(['BV.2026.10-11', '2', '3', 'BV.2026.10-11', '4', 'BV.2026.10-11', '5']);
    expect(E(r)).toContain('EICKER/FRANK/ACHER-BV.2026.10-11');
  });
  it('BStGer SK.2025.57: Ziffern unter «I.» bleiben Ziffern, «II.» steht für sich', () => {
    const r = lauf(`Erwägungen:\n${text(0)}.\nDer Einzelrichter erkennt:\nI.\n\n1.\nA. wird freigesprochen.\n2.\nDie Kosten trägt die Eidgenossenschaft.\nII.\n\nDieses Urteil wird mündlich eröffnet.`, []);
    expect(r.disp.map((b) => [b.marke, b.text])).toEqual([[null, 'Der Einzelrichter erkennt:'], [null, 'I.'], ['1.', 'A. wird freigesprochen.'], ['2.', 'Die Kosten trägt die Eidgenossenschaft.'], [null, 'II.'], [null, 'Dieses Urteil wird mündlich eröffnet.']]);
  });
  it('römische Teile nur bei lückenloser Zählung ab «I.»', () => {
    const disp = (a: string, b: string) => lauf(`Erwägungen:\n${text(0)}.\nDer Einzelrichter erkennt:\n${a}\n\n1.\nA. wird freigesprochen.\n2.\nKeine Kosten.\n${b}\n\n1.\nDie Klage wird abgewiesen.\n2.\nKeine Entschädigung.`, []).disp.map((x) => x.marke);
    expect(disp('I.', 'II.')).toEqual([null, null, '1.', '2.', null, '1.', '2.']);
    for (const [a, b] of [['I.', 'III.'], ['II.', 'III.'], ['V.', 'X.']]) expect(disp(a, b).every((m) => m === null)).toBe(true);
  });
});
