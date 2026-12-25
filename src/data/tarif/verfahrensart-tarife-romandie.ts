// ─── Eigene Tarife je Verfahrensart und Rechtsmittel: Romandie und Tessin (RV-22) ───
//
// FR, TI, VD, NE, GE, JU. Aufbau, Bausteine und Regeln wie in verfahrensart-tarife.ts und
// verfahrensart-tarife-deutschschweiz.ts; zusammengeführt wird erst in lib/prozesskosten.ts.
//
// Am amtlichen Wortlaut gelesen am 25.12.2026 (Sammlungen der Kantone, geltende Fassung):
//  · FR  JR SGF 130.11, Fassung 1.12.2025: Art. 18–23, 62–66; Tarif des Kantonsgerichts SGF 130.16,
//        Fassung 1.2.2016: Art. 1–3; Zuständigkeit und Kosten in Mietsachen JG SGF 130.1: Art. 50, 51, 54, 56, 130
//  · TI  LTG RL 178.200, Fassung 10.2.2015: Art. 2, 5–10, 12–14; Regolamento RL 178.310, Fassung
//        1.1.2015: Art. 11–14; Zuständigkeit LOG RL 177.100: Art. 31, 37
//  · VD  TFJC BLV 270.11.5, Fassung 1.1.2025: Art. 4, 6, 15–31, 53–76; TDC BLV 270.11.6, Fassung 1.5.2019:
//        Art. 3–9, 16, 20; Zuständigkeit LOJV BLV 173.01: Art. 96b, 96d, 96g, 113; Mietgericht LJB BLV 173.655: Art. 12, 13
//  · NE  LTFrais RSN 164.1, Fassung 1.4.2023: Art. 7, 8, 11–13, 16–20, 34, 56, 58–61
//  · GE  RTFMC E 1 05.10, Fassung 1.7.2025: Art. 6, 13–18, 26, 28–40, 68–71, 84–90; LaCC E 1 05: Art. 19, 22, 25, 26;
//        Zuständigkeit LOJ E 2 05: Art. 89; LTPH E 3 10: Art. 1
//  · JU  Décret RSJU 176.511, Fassung 1.1.2024: Art. 5, 6, 19–22; Punktwert 1,05 RSJU 176.210.12; Ordonnance
//        RSJU 188.61, Fassung 1.9.2015: Art. 7, 10–13a; Arbeitsgericht RSJU 182.34, Mietgericht RSJU 182.35
// Prozent-Tarife werden aus dem Rahmen gerechnet, auf den die Norm verweist. Ansätze für Beschwerden
// gegen andere als Endentscheide stehen nur im Hinweis.
// Abnahme David offen (§7): nichts trägt 'geprüft'.

import type { KantonCode } from './typen';
import { GERICHTSKOSTEN } from './gerichtskosten';
import { PARTEIENTSCHAEDIGUNG } from './parteientschaedigung';
import { GERICHTSKOSTEN_NV, PARTEIENTSCHAEDIGUNG_NV } from './nicht-vermoegensrechtlich';
import { zahlText } from './hinweistexte';
import {
  FR_GRENZBETRAG, FR_MIETE, GE_ERHOEHUNG, GE_FAMILIE, GE_MWST, GE_KOSTENLOS, JU_ERHOEHUNG, JU_HONORAR_ZUSCHLAG, JU_PUNKTWERT,
  NE_ERHOEHUNG, NE_MIETE, TI_ABWEICHUNG, TI_MWST, VD_ERHOEHUNG, VD_FAMILIE, VD_HONORAR,
} from './hinweistexte-romandie';
import type { SockelProzentBand, TarifRegel } from '../../lib/tarif/staffel';
import {
  SCHKG_ERSTE, SCHKG_RECHTSMITTEL, alsStaffel, anteil, beideRechtsmittel, huelle, mitHinweis, rahmen, rahmenText, rahmenregel, satz, tarif,
  type EigenerTarif, type EigeneTarife, type Rahmenregel, type TarifPaar, type Verfahren, type Vermerk,
} from './verfahrensart-tarife';
import { baender, beide, beideVermerk, gebuehr, jeVorinstanz, nurHinweis, rahmenBei } from './verfahrensart-tarife-deutschschweiz';

const INF = Infinity;
const staffel = (b: ReturnType<typeof baender>): Rahmenregel => ({ typ: 'staffel_rahmen', baender: b });
const baenderVon = (r: Rahmenregel) => (r.typ === 'staffel_rahmen' ? r.baender : []);
/** Honorar nach eigener Norm; Erlass und Kriterien aus dem Basistarif. */
const honorar = (kanton: KantonCode, artikel: { v: string; nv: string }, regel: { v: TarifRegel; nv: TarifRegel }, hinweis: (nv: boolean) => string, vermerk?: Vermerk): TarifPaar => ({
  vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG[kanton], artikel.v, regel.v, hinweis(false)),
  nichtVermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG_NV[kanton], artikel.nv, regel.nv, hinweis(true)),
  ...(vermerk ? { vermerk } : {}),
});
/** Derselbe Eintrag für alle drei Verfahrensarten. */
const alle = (t: EigenerTarif) => jeVorinstanz(() => t);
/** Unter 10 000 Streitwert gibt es keine Berufung (Art. 308 Abs. 2 ZPO). */
const nurBeschwerde = (sw: number) => sw > 0 && sw < 10000;
const NUR_BESCHWERDE_UNTER_10000 = 'Unter 10 000 Streitwert ist nur die Beschwerde ausgewiesen.';
const MASSGEBEND_308 = 'Massgebend ist, was vor erster Instanz zuletzt verlangt war';
const nurVermerk = (vermerkGerichtskosten: Vermerk): EigenerTarif => ({ vermerkGerichtskosten, vermerkAufKarte: true });

// ─── Freiburg: JR (SGF 130.11), Tarif des Kantonsgerichts (SGF 130.16) ──────
// JG Art. 51 Abs. 1: Die Präsidentin oder der Präsident entscheidet allein im vereinfachten und im summarischen
// Verfahren → Art. 64 Abs. 1 lit. a JR. Miet- und Arbeitsgericht (Art. 54, 56 JG) entscheiden im vereinfachten
// Verfahren ab 8000 zu dritt → lit. b nur bis 30 000, darüber Art. 65. Art. 23 JR verweist für die Gebühr auf Art. 20.
const FR_KANTONSGERICHT: Rahmenregel = staffel([ // Art. 3 Abs. 1 lit. a–f Tarif
  { grenzeChf: 10000, minChf: 100, maxChf: 2000 },
  { grenzeChf: 30000, minChf: 500, maxChf: 5000 },
  { grenzeChf: 100000, minChf: 1000, maxChf: 20000 },
  { grenzeChf: 1000000, minChf: 5000, maxChf: 100000 },
  { grenzeChf: 10000000, minChf: 20000, maxChf: 150000 },
  { grenzeChf: INF, minChf: 100000, maxChf: 200000 },
]);
const FR_KG_ERHOEHUNG = 'Bei besonders bedeutenden Sachen und wenn das Kantonsgericht als einzige Instanz entscheidet, bis 1 000 000 (Art. 19 Abs. 2 des Justizreglements, SGF 130.11).';
const frHoechst = (artikel: string, hoechst: number, hinweis: string): TarifPaar => ({
  ...honorar('FR', beide(artikel), beide(rahmen(0, hoechst)), () => satz(
    hinweis, 'Eine Untergrenze nennt das Reglement nicht. Unter besonderen Umständen kann der Höchstbetrag verdoppelt werden (Art. 64 Abs. 2). Die MwSt. kommt dazu (Art. 63 Abs. 4).')),
  vermerk: `FR, Parteientschädigung: Das Justizreglement nennt nur den Höchstbetrag von ${zahlText(hoechst)} (${artikel} JR), darum beginnt der Rahmen bei 0.`,
});
const FR_DETAILLIERT = 'Über 30 000 Streitwert entscheiden Miet- und Arbeitsgericht im vereinfachten Verfahren zu dritt; dann gilt Zeitaufwand zu 250 je Stunde mit Zuschlag nach Streitwert (Art. 65 und 66).';
/** Miet- und Arbeitsgericht, vereinfacht: Höchstbetrag nur bis 30 000. */
const frHoechstBis30000 = (artikel: string, hinweis: string): TarifPaar => ({
  vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.FR, artikel, staffel([{ grenzeChf: 30000, minChf: 0, maxChf: 6000 }, { grenzeChf: INF, hinweis: FR_DETAILLIERT }]), satz(hinweis, FR_DETAILLIERT, 'Die MwSt. kommt dazu (Art. 63 Abs. 4).')),
  nichtVermoegensrechtlich: PARTEIENTSCHAEDIGUNG_NV.FR,
  vermerk: (sw) => (sw > 0 && sw <= 30000 ? `FR, Parteientschädigung: Das Justizreglement nennt nur den Höchstbetrag von 6000 (${artikel} JR), darum beginnt der Rahmen bei 0.` : undefined),
});
const frRechtsmittel = (vf: Verfahren): EigenerTarif => ({
  gerichtskosten: gebuehr('FR', { v: 'Art. 3', nv: 'Art. 19' }, { v: FR_KANTONSGERICHT, nv: rahmen(100, 200000) }, (nv) => satz(
    'Eigener Tarif des Kantonsgerichts; er gilt für Berufung und Beschwerde gleich.', !nv && FR_GRENZBETRAG, FR_KG_ERHOEHUNG, FR_MIETE, vf === 'summarisch' && SCHKG_RECHTSMITTEL)),
  parteientschaedigung: vf === 'summarisch'
    ? frHoechst('Art. 64 Abs. 1 lit. e', 3000, 'Für Rechtsmittel gegen Entscheide der Präsidentin oder des Präsidenten; summarische Verfahren entscheiden sie allein (Art. 51, 54 und 56 des Justizgesetzes, SGF 130.1).')
    : vf === 'vereinfacht'
      ? frHoechst('Art. 64 Abs. 1 lit. f', 6000, 'Nach einem vereinfachten Verfahren gilt derselbe Höchstbetrag wie vor erster Instanz. Für Rechtsmittel gegen Entscheide der Präsidentin oder des Präsidenten nennt das Reglement zugleich höchstens 3000 (Art. 64 Abs. 1 lit. e); welche Zahl hier vorgeht, sagt es nicht.')
      : { vermoegensrechtlich: mitHinweis(PARTEIENTSCHAEDIGUNG.FR, 'Das gilt auch im Rechtsmittelverfahren.'), nichtVermoegensrechtlich: mitHinweis(PARTEIENTSCHAEDIGUNG_NV.FR, 'Das gilt auch im Rechtsmittelverfahren.') },
  vermerkAufKarte: true,
});
const FR_MIETE_VERMERK = nurVermerk('FR, Gerichtskosten in Mietsachen: Bei Wohnräumen fallen keine an, wenn es um die Hauptwohnung geht und sie keine Luxuswohnung ist (Art. 130 JG, SGF 130.1). Der ausgewiesene Betrag gilt für die übrigen Mietsachen, etwa Geschäftsräume.');
const FR_VEREINFACHT_30000 = 'Im vereinfachten Verfahren bis 30 000 Streitwert höchstens 6000, ausser in der Scheidung.';
const frMieteRechtsmittel: EigenerTarif = { ...FR_MIETE_VERMERK, parteientschaedigung: frHoechstBis30000('Art. 64 Abs. 1 lit. f', `Nach einem vereinfachten Verfahren gilt derselbe Höchstbetrag wie vor erster Instanz. ${FR_VEREINFACHT_30000}`) };
const FR_ARBEITSGERICHT: Rahmenregel = staffel([ // Art. 22 JR; bis 30 000 kostenlos (Art. 114 lit. c ZPO), über 100 000 Tarif des Zivilgerichts
  { grenzeChf: 100000, minChf: 50, maxChf: 3000 },
  ...baender(GERICHTSKOSTEN.FR).filter((b) => b.grenzeChf > 100000),
]);
const frArbeit: EigenerTarif = {
  gerichtskosten: {
    vermoegensrechtlich: tarif({ ...GERICHTSKOSTEN_NV.FR, kriterien: GERICHTSKOSTEN.FR.kriterien, kriterienNorm: 'Art. 11 Abs. 2' }, 'Art. 22', FR_ARBEITSGERICHT, satz(
      'Vor dem Arbeitsgericht 50–3000 bei einem Streitwert über 30 000 bis 100 000; bei besonderen Schwierigkeiten kann der Höchstbetrag verdoppelt werden (Art. 22 Abs. 1). Über 100 000 gilt der Tarif des Zivilgerichts (Art. 22 Abs. 2; Stufen nach Artikel 2 des Tarifs des Kantonsgerichts, SGF 130.16).')),
    nichtVermoegensrechtlich: GERICHTSKOSTEN_NV.FR,
    vermerk: (sw) => (sw > 30000 && sw <= 100000 ? `FR, Gerichtskosten in Arbeitssachen: Ausgewiesen ist der Ansatz des Arbeitsgerichts für Streitigkeiten aus einem Arbeitsverhältnis. Für andere Sachen, etwa die Arbeitsvermittlung, gilt der Tarif des Zivilgerichts, bei diesem Streitwert ${rahmenBei(GERICHTSKOSTEN.FR.regel, sw)}.` : undefined),
  },
  vermerkAufKarte: true,
};
const FR_TARIFE: EigeneTarife = {
  erstinstanz: {
    ordentlich: {},
    vereinfacht: { parteientschaedigung: frHoechst('Art. 64 Abs. 1 lit. a und b', 6000, 'Im vereinfachten Verfahren höchstens 6000: Dort entscheidet die Präsidentin oder der Präsident des Zivilgerichts allein (Art. 51 Abs. 1 des Justizgesetzes, SGF 130.1). In der Scheidung gilt Zeitaufwand, soweit nicht sie oder er allein entscheidet (Art. 65).'), vermerkAufKarte: true },
    summarisch: {
      gerichtskostenBasis: nurHinweis(`Der Tarif gilt auch für summarische Verfahren. ${SCHKG_ERSTE}`, `Der Rahmen gilt auch für summarische Verfahren. ${SCHKG_ERSTE}`),
      parteientschaedigung: frHoechst('Art. 64 Abs. 1 lit. a', 6000, 'Im summarischen Verfahren höchstens 6000: Dort entscheidet die Präsidentin oder der Präsident allein (Art. 51, 54 und 56 des Justizgesetzes, SGF 130.1).'), vermerkAufKarte: true,
    },
  },
  rechtsmittel: jeVorinstanz(frRechtsmittel),
  jeMaterie: {
    miete_pacht: {
      erstinstanz: { ...alle(FR_MIETE_VERMERK), vereinfacht: { ...FR_MIETE_VERMERK, parteientschaedigung: frHoechstBis30000('Art. 64 Abs. 1 lit. b', FR_VEREINFACHT_30000) } },
      rechtsmittel: { ...alle(FR_MIETE_VERMERK), vereinfacht: frMieteRechtsmittel },
    },
    arbeit: {
      erstinstanz: { ...alle(frArbeit), vereinfacht: { ...frArbeit, parteientschaedigung: frHoechstBis30000('Art. 64 Abs. 1 lit. b', FR_VEREINFACHT_30000) } },
      rechtsmittel: { vereinfacht: { parteientschaedigung: frMieteRechtsmittel.parteientschaedigung } },
    },
  },
};

// ─── Tessin: LTG (RL 178.200), Regolamento (RL 178.310) ─────────────────────
// Art. 13: Berufung = Tarif des Pretore «nella procedura originaria», also der Verfahrensart der Vorinstanz
// (so das Appellationsgericht, 12.2026.59 vom 10.9.2026 und 12.2025.67 vom 16.9.2025: Art. 9 Abs. 3 und Art. 13).
// Art. 14: Beschwerde. Honorar nach summarischem Verfahren: Art. 11 Abs. 2 lit. a und b zusammen (so das
// Appellationsgericht, 12.2016.90 vom 3.10.2017 und 12.2024.121 vom 27.12.2024). Auslagen (Art. 6) und MwSt. rechnet
// es zum Tarifbetrag dazu (11.2022.168 vom 19.11.2024); Art. 14 Abs. 1 meint den zugesprochenen Gesamtbetrag.
const TI_ART7: Rahmenregel = staffel(baender(GERICHTSKOSTEN.TI).slice(1)); // ohne Friedensrichter (Art. 6)
const TI_MIETE_BIS_30000 = { grenzeChf: 30000, minChf: 100, maxChf: 200 }; // Art. 8 Abs. 2
const TI_MIETE: Rahmenregel = staffel([TI_MIETE_BIS_30000, ...baender(GERICHTSKOSTEN.TI).filter((b) => b.grenzeChf > 30000)]);
const TI_MIETE_SUMMARISCH = rahmen(100, 200); // Art. 9 Abs. 3
const TI_HAELFTE = anteil(TI_ART7, 50, 50); // Art. 9 Abs. 1
const TI_KLARE_FAELLE = rahmen(100, 20000); // Art. 9 Abs. 2, Art. 10
const TI_BESCHWERDE = rahmen(100, 10000); // Art. 14
const TI_KLARE_FAELLE_TEXT = 'Rechtsschutz in klaren Fällen, vorsorgliche Massnahmen und Verfahren ohne bestimmbaren Streitwert: 100–20 000 (Art. 9 Abs. 2 und Art. 10).';
const TI_MIETE_TEXT = 'Miete und Pacht von Wohn- und Geschäftsräumen sowie landwirtschaftliche Pacht: 100–200, im vereinfachten Verfahren bis 30 000 Streitwert (Art. 8 Abs. 2), im summarischen ohne Grenze (Art. 9 Abs. 3).';
const tiRechtsmittelGk = (vf: Verfahren, miete: boolean): TarifPaar => {
  const summ = vf === 'summarisch';
  const v = miete ? (summ ? alsStaffel(TI_MIETE_SUMMARISCH) : TI_MIETE) : summ ? TI_HAELFTE : TI_ART7;
  const nv = summ ? (miete ? TI_MIETE_SUMMARISCH : TI_KLARE_FAELLE) : rahmenregel(GERICHTSKOSTEN_NV.TI);
  const norm = miete ? (summ ? 'Art. 9 Abs. 3' : 'Art. 8') : summ ? 'Art. 9' : 'Art. 7';
  const vermerk = beideVermerk('TI', 'Gerichtskosten', 'Art. 13 und 14 LTG', v, TI_BESCHWERDE);
  return gebuehr('TI', beide(`Art. 13 (i.V.m. ${norm}), Art. 14`), { v: huelle(v, alsStaffel(TI_BESCHWERDE)), nv: huelle(nv, TI_BESCHWERDE) }, (ohne) => beideRechtsmittel(ohne,
    `Tarif des Pretore für das Verfahren, in dem er entschieden hat (Art. 13 mit ${norm}), ${ohne ? rahmenText(nv) : `je nach Streitwert ${rahmenText(v)}`}`,
    `${rahmenText(TI_BESCHWERDE)} (Art. 14)`, !ohne && NUR_BESCHWERDE_UNTER_10000, summ && !miete && TI_KLARE_FAELLE_TEXT, !miete && TI_MIETE_TEXT, TI_ABWEICHUNG, summ && SCHKG_RECHTSMITTEL),
  (sw) => (nurBeschwerde(sw) ? `TI, Gerichtskosten im Rechtsmittelverfahren: Ausgewiesen ist die Beschwerde, ${rahmenText(TI_BESCHWERDE)} (Art. 14 LTG); unter 10 000 Streitwert steht die Berufung nicht offen (Art. 308 Abs. 2 ZPO). ${MASSGEBEND_308}.`
    : satz((typeof vermerk === 'function' && vermerk(sw)) ?? '', summ && !miete && sw > 0 && 'Berufung bei Rechtsschutz in klaren Fällen und vorsorglichen Massnahmen: 100–20 000 (Art. 13 mit Art. 9 Abs. 2 und Art. 10).')));
};
const tiHonorar = (artikel: string, von: number, bis: number, hinweis: string): TarifPaar => ({
  vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.TI, artikel, anteil(rahmenregel(PARTEIENTSCHAEDIGUNG.TI), von, bis), satz(hinweis, TI_MWST)),
  nichtVermoegensrechtlich: mitHinweis(PARTEIENTSCHAEDIGUNG_NV.TI, 'Das gilt für jede Verfahrensart und jede Instanz.'),
});
const tiRechtsmittel = (vf: Verfahren): EigenerTarif => ({
  gerichtskosten: tiRechtsmittelGk(vf, false),
  parteientschaedigung: vf === 'summarisch'
    ? tiHonorar('Art. 11 Abs. 2 lit. a und b', 6, 42, 'Nach einem summarischen Verfahren kommen beide Kürzungen zusammen: 30–60 % für das Rechtsmittel von 20–70 % für das summarische Verfahren, also 6–42 % des Betrags nach Streitwert (Art. 11 Abs. 2 lit. a und b mit Abs. 1). So rechnet das Appellationsgericht (12.2016.90 vom 3.10.2017, 12.2024.121 vom 27.12.2024).')
    : tiHonorar('Art. 11 Abs. 2 lit. a', 30, 60, 'Im Rechtsmittelverfahren 30–60 % des Betrags nach Streitwert (Art. 11 Abs. 1).'),
  vermerkAufKarte: true,
});
const tiMieteErste: EigenerTarif = {
  gerichtskosten: {
    vermoegensrechtlich: tarif(GERICHTSKOSTEN.TI, 'Art. 8', TI_MIETE, `Miete und Pacht von Wohn- und Geschäftsräumen sowie landwirtschaftliche Pacht: 100–200 bis 30 000 Streitwert (Art. 8 Abs. 2), darüber der Tarif des ordentlichen Verfahrens (Art. 8 Abs. 1 mit Art. 7). ${TI_ABWEICHUNG}`),
    nichtVermoegensrechtlich: GERICHTSKOSTEN_NV.TI,
  },
};
const TI_TARIFE: EigeneTarife = {
  erstinstanz: {
    ordentlich: {},
    vereinfacht: { gerichtskostenBasis: nurHinweis(`Im vereinfachten Verfahren gilt derselbe Tarif (Art. 8 Abs. 1). ${TI_MIETE_TEXT}`, 'Im vereinfachten Verfahren gilt derselbe Rahmen (Art. 8 Abs. 1).') },
    summarisch: {
      gerichtskosten: gebuehr('TI', { v: 'Art. 9 Abs. 1 (bis 5000 Art. 6)', nv: 'Art. 9 Abs. 2' }, { v: staffel([baender(GERICHTSKOSTEN.TI)[0], ...baenderVon(TI_HAELFTE)]), nv: TI_KLARE_FAELLE }, (nv) => satz(
        !nv && 'Die Hälfte des Tarifs für das ordentliche Verfahren (Art. 9 Abs. 1); bis 5000 Streitwert entscheidet der Friedensrichter: 50–300 (Art. 6).', TI_KLARE_FAELLE_TEXT, TI_MIETE_TEXT, TI_ABWEICHUNG, SCHKG_ERSTE),
      (sw) => (sw > 0 ? 'TI, Gerichtskosten im summarischen Verfahren: Bei Rechtsschutz in klaren Fällen und vorsorglichen Massnahmen gilt statt des ausgewiesenen Rahmens 100–20 000 (Art. 9 Abs. 2 und Art. 10 LTG).' : undefined)),
      parteientschaedigung: tiHonorar('Art. 11 Abs. 2 lit. b', 20, 70, 'In «besonderen Verfahren» des Zivilrechts und in Betreibungssachen 20–70 % des Betrags nach Streitwert (Art. 11 Abs. 1). Dass das summarische Verfahren ein solches ist, ist eine Auslegung: Das Regolamento ist älter als die ZPO und zählt die Verfahren nicht auf; das Appellationsgericht legt es ebenso aus (12.2016.90 vom 3.10.2017).'),
      vermerkAufKarte: true,
    },
  },
  rechtsmittel: jeVorinstanz(tiRechtsmittel),
  jeMaterie: {
    miete_pacht: {
      erstinstanz: {
        ordentlich: tiMieteErste,
        vereinfacht: tiMieteErste,
        summarisch: { gerichtskosten: gebuehr('TI', beide('Art. 9 Abs. 3'), beide(TI_MIETE_SUMMARISCH), () => satz('Miete und Pacht von Wohn- und Geschäftsräumen sowie landwirtschaftliche Pacht im summarischen Verfahren: 100–200, unabhängig vom Streitwert.', TI_ABWEICHUNG, SCHKG_ERSTE)) },
      },
      rechtsmittel: jeVorinstanz((vf) => ({ gerichtskosten: tiRechtsmittelGk(vf, true) })),
    },
  },
};

// ─── Waadt: TFJC (BLV 270.11.5), TDC (BLV 270.11.6) ─────────────────────────
// Feste Beträge. LOJV (BLV 173.01) Art. 113 Abs. 1bis, 96d, 96b, 96g: unter 10 000 Friedensrichter, bis 30 000
// Präsident des Bezirksgerichts, bis 100 000 Bezirksgericht, darüber Vermögenskammer. Art. 4 Abs. 1 TFJC: auf
// den nächsttieferen Franken gerundet. Berufung und Beschwerde sind je ein fester Betrag: Regeltyp `huelle`.
type SockelRegel = Extract<TarifRegel, { typ: 'staffel_sockel_prozent' }>;
const vdFest = (...b: SockelProzentBand[]): SockelRegel => ({ typ: 'staffel_sockel_prozent', ergebnisRundung: { schrittChf: 1, richtung: 'ab' }, baender: b });
const fest = (bisChf: number, chf: number): SockelProzentBand => ({ bisChf, sockelChf: chf, abChf: 0, prozent: 0 });
const vdSummarisch: Rahmenregel = staffel([ // Art. 28
  { grenzeChf: 9999.99, minChf: 150, maxChf: 800 },
  { grenzeChf: 100000, minChf: 300, maxChf: 1600 },
  { grenzeChf: INF, minChf: 900, maxChf: 3000 },
]);
const VD_BERUFUNG = vdFest({ bisChf: 30000, sockelChf: 600, abChf: 0, prozent: 1 }, { bisChf: INF, sockelChf: 1000, abChf: 0, prozent: 1, maxChf: 50000 }); // Art. 62 Abs. 1
const VD_BESCHWERDE = vdFest(fest(2000, 100), fest(5000, 200), fest(10000, 400), { bisChf: INF, sockelChf: 300, abChf: 0, prozent: 1, maxChf: 20000 }); // Art. 69 Abs. 1
// Arbeit bis 100 000: die Hälfte (Art. 67 Abs. 3, 76 Abs. 5)
const VD_BERUFUNG_ARBEIT = vdFest({ bisChf: 30000, sockelChf: 300, abChf: 0, prozent: 0.5 }, { bisChf: 100000, sockelChf: 500, abChf: 0, prozent: 0.5 }, { bisChf: INF, sockelChf: 1000, abChf: 0, prozent: 1, maxChf: 50000 });
const VD_BESCHWERDE_ARBEIT = vdFest(fest(2000, 50), fest(5000, 100), fest(10000, 200), { bisChf: 100000, sockelChf: 150, abChf: 0, prozent: 0.5 }, { bisChf: INF, sockelChf: 300, abChf: 0, prozent: 1, maxChf: 20000 });
/** Berufung und Beschwerde zusammen; unter 10 000 nur die Beschwerde (Art. 308 Abs. 2 ZPO). */
const vdBeide = (berufung: SockelRegel, beschwerde: SockelRegel): TarifRegel => ({ typ: 'huelle', teile: [
  vdFest(...beschwerde.baender.filter((b) => b.bisChf <= 10000).map((b) => (b.bisChf === 10000 ? { ...b, bisChf: 9999.99 } : b)), ...berufung.baender),
  beschwerde,
] });
const VD_PE_BERUFUNG: Rahmenregel = staffel([ // Art. 7; unter 10 000 kein Ansatz
  { grenzeChf: 30000, minChf: 600, maxChf: 4500 },
  { grenzeChf: 100000, minChf: 1500, maxChf: 7500 },
  { grenzeChf: 250000, minChf: 3000, maxChf: 12500 },
  { grenzeChf: 500000, minChf: 4000, maxChf: 20000 },
  { grenzeChf: 1000000, minChf: 5000, maxChf: 30000 },
  { grenzeChf: 2000000, minChf: 6000, maxChf: 40000 },
  { grenzeChf: 5000000, minChf: 7000, maxChf: 50000 },
  { grenzeChf: INF, minChf: 8000, maxProzent: 1 },
]);
const VD_PE_BESCHWERDE: Rahmenregel = staffel([ // Art. 8
  { grenzeChf: 2000, minChf: 100, maxChf: 500 },
  { grenzeChf: 5000, minChf: 200, maxChf: 800 },
  { grenzeChf: 10000, minChf: 400, maxChf: 1500 },
  { grenzeChf: 30000, minChf: 600, maxChf: 2500 },
  { grenzeChf: 100000, minChf: 1000, maxChf: 5000 },
  { grenzeChf: 250000, minChf: 1200, maxChf: 6000 },
  { grenzeChf: 500000, minChf: 1500, maxChf: 7000 },
  { grenzeChf: 1000000, minChf: 1500, maxChf: 8000 },
  { grenzeChf: INF, minChf: 1500, maxChf: 10000 },
]);
const VD_PE_RECHTSMITTEL: Rahmenregel = staffel([ // unter 10 000 nur Art. 8; bei genau 10 000 beide
  ...baenderVon(VD_PE_BESCHWERDE).filter((b) => b.grenzeChf <= 5000),
  { grenzeChf: 9999.99, minChf: 400, maxChf: 1500 },
  ...baenderVon(huelle(VD_PE_BERUFUNG, VD_PE_BESCHWERDE)).filter((b) => b.grenzeChf >= 10000),
]);
const vdPeVermerk = beideVermerk('VD', 'Parteientschädigung', 'Art. 7 und 8 TDC', VD_PE_BERUFUNG, VD_PE_BESCHWERDE);
const vdRechtsmittelGk = (vf: Verfahren, arbeit: boolean): TarifPaar => {
  const summ = vf === 'summarisch';
  const [berufung, beschwerde] = arbeit ? [VD_BERUFUNG_ARBEIT, VD_BESCHWERDE_ARBEIT] : [VD_BERUFUNG, VD_BESCHWERDE];
  const vermerk = beideVermerk('VD', 'Gerichtskosten', 'Art. 62 und 69 TFJC', berufung, beschwerde);
  return gebuehr('VD', { v: 'Art. 62 (Berufung), Art. 69 (Beschwerde)', nv: 'Art. 64' }, { v: vdBeide(berufung, beschwerde), nv: rahmen(800, 6000) }, (nv) => satz(nv
    ? 'Ausgewiesen ist die Berufung (Art. 64); in besonders aufwendigen oder wirtschaftlich bedeutenden Fällen bis 30 000. Für Beschwerden gegen Endentscheide ohne Vermögenswert nennt der Tarif keinen Ansatz; für andere Beschwerden 100–20 000 (Art. 72).'
    : beideRechtsmittel(false,
      'bis 30 000 Streitwert 600 plus 1 % des Streitwerts, darüber 1000 plus 1 %, höchstens 50 000 (Art. 62 Abs. 1)',
      '100 bis 2000 Streitwert, 200 bis 5000, 400 bis 10 000, darüber 300 plus 1 % des Streitwerts, höchstens 20 000 (Art. 69 Abs. 1)',
      'Massgebend ist, was noch strittig ist (Art. 62 Abs. 2 und Art. 70 Abs. 1).', NUR_BESCHWERDE_UNTER_10000,
      'Bei der Ausweisung wegen Zahlungsrückstands zählt der verlangte Rückstand; liegt er unter 10 000, kostet auch die Berufung nur so viel wie die Beschwerde (Art. 62 Abs. 3 und Art. 70 Abs. 4).', arbeit && 'In Arbeitssachen bis 100 000 ist es die Hälfte, hier eingerechnet (Art. 67 Abs. 3 und Art. 76 Abs. 5).'),
  summ && 'Berufung gegen vorsorgliche Massnahmen: 800, in besonders aufwendigen Fällen bis 30 000; im Eheschutz 600, je nach Unterhalt 1200 oder bis 10 000 (Art. 65).',
  'Familienrecht: Berufung 600, je nach Unterhalt und Vermögen 1200 oder bis 20 000 (Art. 63); Beschwerde 300, 800 oder bis 20 000 (Art. 71).', VD_ERHOEHUNG, summ && SCHKG_RECHTSMITTEL),
  (sw) => (nurBeschwerde(sw) ? `VD, Gerichtskosten im Rechtsmittelverfahren: Ausgewiesen ist die Beschwerde (Art. 69 TFJC); unter 10 000 Streitwert steht die Berufung nicht offen (Art. 308 Abs. 2 ZPO). ${MASSGEBEND_308}: Waren es mindestens 10 000 und ist jetzt weniger strittig, kostet die Berufung bei diesem Betrag ${rahmenBei(berufung, sw)} (Art. 62 TFJC).`
    : sw > 0 ? satz((typeof vermerk === 'function' && vermerk(sw)) ?? '', summ && 'Berufung gegen vorsorgliche Massnahmen: 800 (Art. 65).') : undefined));
};
const vdRechtsmittel = (vf: Verfahren): EigenerTarif => ({
  gerichtskosten: vdRechtsmittelGk(vf, false),
  parteientschaedigung: honorar('VD', { v: 'Art. 7 (Berufung), Art. 8 (Beschwerde)', nv: 'Art. 9 Abs. 2' }, { v: VD_PE_RECHTSMITTEL, nv: rahmen(100, 25000) }, (nv) => (nv ? VD_HONORAR
    : beideRechtsmittel(false, `je nach Streitwert ${rahmenText(VD_PE_BERUFUNG)}; der Tarif beginnt bei 10 000 (Art. 7)`, `je nach Streitwert ${rahmenText(VD_PE_BESCHWERDE)} (Art. 8)`, VD_HONORAR)),
  (sw) => (sw >= 10000 && typeof vdPeVermerk === 'function' ? vdPeVermerk(sw) : sw > 0 ? 'VD, Parteientschädigung im Rechtsmittelverfahren: Ausgewiesen ist die Beschwerde (Art. 8 TDC); für die Berufung nennt der Tarif unter 10 000 Streitwert keinen Ansatz.' : undefined)),
  vermerkAufKarte: true,
});
const vdHonorarErste = (artikel: string, regel: Rahmenregel, hinweis: string): TarifPaar => ({
  vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.VD, artikel, regel, satz(hinweis, VD_HONORAR)),
  nichtVermoegensrechtlich: PARTEIENTSCHAEDIGUNG_NV.VD,
});
const VD_MIETGERICHT = { // Art. 20 und 25, Geschäftsräume
  vereinfacht: vdFest(fest(2000, 300), fest(5000, 600), fest(10000, 800), fest(30000, 1500), fest(100000, 3000), fest(250000, 5000), fest(500000, 6000), { bisChf: INF, sockelChf: 6000, abChf: 500000, prozent: 1.5, maxChf: 150000 }),
  // Unter 30 000 nennt Art. 20 keinen Ansatz; dort gilt immer das vereinfachte Verfahren (Art. 243 Abs. 1 ZPO), also Art. 25.
  ordentlich: vdFest(fest(2000, 300), fest(5000, 600), fest(10000, 800), fest(29999.99, 1500), fest(100000, 4000), fest(250000, 7500), fest(500000, 8000), { bisChf: INF, sockelChf: 8000, abChf: 500000, prozent: 1.5, maxChf: 150000 }),
};
const VD_MIETE_VERMERK = 'VD, Mietsachen: Ausgewiesen ist der Tarif des Mietgerichts für Geschäftsräume. Bei Wohnräumen ist das Verfahren vor dem Mietgericht kostenlos; eine Parteientschädigung gibt es dort nur bei mutwilliger oder unnötig erschwerter Prozessführung, höchstens 1500 (Art. 12 LJB, BLV 173.655). Wird wegen Zahlungsrückstands ausgewiesen, entscheidet nicht das Mietgericht (Art. 1 Abs. 3 LJB).';
const vdMiete = (vf: 'ordentlich' | 'vereinfacht'): EigenerTarif => ({
  gerichtskosten: {
    vermoegensrechtlich: tarif(GERICHTSKOSTEN.VD, vf === 'ordentlich' ? 'Art. 20 (unter 30 000 Art. 25)' : 'Art. 25', VD_MIETGERICHT[vf], satz(
      `Mietgericht, Geschäftsräume: feste Beträge je Streitwertstufe; über 500 000: ${vf === 'ordentlich' ? '8000' : '6000'} plus 1,5 % des Betrags über 500 000, höchstens 150 000.`,
      vf === 'vereinfacht' && 'Bei Streit über missbräuchliche Mietzinse, Kündigungsschutz oder Erstreckung um einen Fünftel tiefer (Art. 25 Abs. 3).', `Entscheidet der Präsident allein, um einen Drittel tiefer (Art. ${vf === 'ordentlich' ? '20 Abs. 3' : '25 Abs. 4'}).`, VD_ERHOEHUNG)),
    nichtVermoegensrechtlich: tarif(GERICHTSKOSTEN_NV.VD, vf === 'ordentlich' ? 'Art. 21' : 'Art. 26', vf === 'ordentlich' ? GERICHTSKOSTEN_NV.VD.regel : rahmen(360, 200000), VD_ERHOEHUNG),
    vermerk: VD_MIETE_VERMERK,
  },
  vermerkAufKarte: true,
});
const vdArbeitErste: EigenerTarif = { // Art. 22 Abs. 9
  gerichtskosten: {
    vermoegensrechtlich: tarif(GERICHTSKOSTEN.VD, 'Art. 18 und 22 Abs. 9', vdFest(fest(30000, 1875), fest(100000, 3500), ...(GERICHTSKOSTEN.VD.regel as Extract<TarifRegel, { typ: 'staffel_sockel_prozent' }>).baender.slice(2)), satz(
      'Streitigkeiten aus Arbeitsvertrag und Arbeitsvermittlungsgesetz bis 100 000: die Hälfte der festen Beträge (Art. 22 Abs. 9), hier eingerechnet; darüber der volle Tarif.', VD_ERHOEHUNG)),
    nichtVermoegensrechtlich: GERICHTSKOSTEN_NV.VD,
  },
};
const VD_TARIFE: EigeneTarife = {
  erstinstanz: {
    ordentlich: {},
    vereinfacht: {
      gerichtskosten: gebuehr('VD', { v: 'Art. 23', nv: 'Art. 26' }, {
        v: vdFest(fest(2000, 360), fest(5000, 750), fest(10000, 900), fest(30000, 2100), fest(100000, 5000), fest(250000, 7000), fest(500000, 8500), { bisChf: INF, sockelChf: 11500, abChf: 500000, prozent: 1.5, maxChf: 200000 }),
        nv: rahmen(360, 200000),
      }, (nv) => satz(!nv && 'Feste Beträge je Streitwertstufe; über 500 000: 11 500 plus 1,5 % des Betrags über 500 000, höchstens 200 000. Ist kein begründetes Urteil nötig, wird die Gebühr herabgesetzt (Art. 27).', VD_FAMILIE, VD_ERHOEHUNG)),
      parteientschaedigung: vdHonorarErste('Art. 5', staffel([
        { grenzeChf: 2000, minChf: 500, maxChf: 1000 },
        { grenzeChf: 5000, minChf: 800, maxChf: 1800 },
        { grenzeChf: 10000, minChf: 1000, maxChf: 3000 },
        { grenzeChf: 30000, minChf: 1500, maxChf: 5000 },
        { grenzeChf: 100000, minChf: 2000, maxChf: 10000 },
        { grenzeChf: 250000, minChf: 4000, maxChf: 12000 },
        { grenzeChf: 500000, minChf: 6000, maxChf: 13000 },
        { grenzeChf: 1000000, minChf: 9000, maxChf: 15000 },
        { grenzeChf: INF, minChf: 12000, maxProzent: 1.5 },
      ]), 'Eigener Tarif für das vereinfachte Verfahren; über 1 000 000 Streitwert 12 000 bis 1,5 % des Streitwerts.'),
    },
    summarisch: {
      gerichtskosten: gebuehr('VD', beide('Art. 28'), { v: vdSummarisch, nv: rahmen(300, 1600) }, (nv) => satz(nv
        ? 'Ausgewiesen ist der Rahmen des Bezirksgerichts und seines Präsidenten. Entscheidet der Friedensrichter, gilt 150–800.'
        : 'Der Rahmen hängt am Gericht: Friedensrichter 150–800 (Streitwert unter 10 000), Bezirksgericht und sein Präsident 300–1600 (bis 100 000), Vermögenskammer 900–3000 (darüber; Art. 96b, 96d, 96g und 113 LOJV, BLV 173.01).',
      'Vorsorgliche Massnahmen: in besonders aufwendigen Fällen bis 5000, vor der Vermögenskammer bis 30 000 (Art. 31); im Eherecht 400, höchstens 3000 (Art. 61). Entscheidet das Gericht ohne Verhandlung, ist die Gebühr um einen Drittel tiefer (Art. 29 Abs. 3).', SCHKG_ERSTE)),
      parteientschaedigung: vdHonorarErste('Art. 6', staffel([
        { grenzeChf: 2000, minChf: 100, maxChf: 600 },
        { grenzeChf: 5000, minChf: 400, maxChf: 1000 },
        { grenzeChf: 10000, minChf: 800, maxChf: 2000 },
        { grenzeChf: 30000, minChf: 1000, maxChf: 3000 },
        { grenzeChf: 100000, minChf: 1500, maxChf: 6000 },
        { grenzeChf: 250000, minChf: 3000, maxChf: 8000 },
        { grenzeChf: 500000, minChf: 4000, maxChf: 9000 },
        { grenzeChf: 1000000, minChf: 5000, maxChf: 10000 },
        { grenzeChf: INF, minChf: 6000, maxProzent: 1 },
      ]), 'Eigener Tarif für das summarische Verfahren; über 1 000 000 Streitwert 6000 bis 1 % des Streitwerts.'),
    },
  },
  rechtsmittel: jeVorinstanz(vdRechtsmittel),
  jeMaterie: {
    miete_pacht: {
      erstinstanz: {
        ordentlich: vdMiete('ordentlich'),
        vereinfacht: vdMiete('vereinfacht'),
        summarisch: {
          gerichtskosten: { ...gebuehr('VD', beide('Art. 28'), beide(rahmen(300, 1600)), () => satz('Mietgericht, Geschäftsräume: ein Rahmen, unabhängig vom Streitwert. Entscheidet das Gericht ohne Verhandlung, ist die Gebühr um einen Drittel tiefer (Art. 29 Abs. 3).', SCHKG_ERSTE)), vermerk: VD_MIETE_VERMERK },
          vermerkAufKarte: true,
        },
      },
      rechtsmittel: alle(nurVermerk('VD, Mietsachen im Rechtsmittelverfahren: Kostenlos ist bei Wohnräumen nur das Verfahren vor dem Mietgericht (Art. 12 LJB, BLV 173.655); hier gilt der allgemeine Tarif.')),
    },
    arbeit: {
      erstinstanz: { ordentlich: vdArbeitErste },
      rechtsmittel: jeVorinstanz((vf) => ({ gerichtskosten: vdRechtsmittelGk(vf, true) })),
    },
  },
};

// ─── Neuenburg: LTFrais (RSN 164.1) ─────────────────────────────────────────
// Art. 34: vor dem Kantonsgericht dieselben Regeln wie vor dem Gericht erster Instanz (so die Zivilkammer,
// CACIV.2025.57 vom 8.12.2025 und CACIV.2024.12 vom 9.9.2024). Honorar: Art. 59 gilt für jedes Verfahren.
// Art. 13 Abs. 2, letzte Stufe: «en-dessus de 1'000'000», gerechnet aber «supérieure à 100'000»; die vorletzte
// Stufe endet bei 100 000. Gelesen als «über 100 000» (Druckfehler im Gesetz), im Hinweis offengelegt.
const NE_SUMMARISCH: TarifRegel = { typ: 'staffel_sockel_prozent', ergebnisRundung: { schrittChf: 10, richtung: 'ab' }, baender: [
  fest(2000, 250), fest(5000, 450), fest(8000, 500), fest(10000, 600),
  { bisChf: 30000, sockelChf: 0, abChf: 0, prozent: 6.5 },
  { bisChf: 100000, sockelChf: 2000, abChf: 30000, prozent: 1.5 },
  { bisChf: INF, sockelChf: 3500, abChf: 100000, prozent: 1.5, maxChf: 12000 },
] };
const NE_WIE_ERSTE = 'Vor dem Kantonsgericht gelten dieselben Regeln wie vor erster Instanz, für Berufung und Beschwerde (Art. 34).';
const neSummarisch = (rechtsmittel: boolean) => gebuehr('NE', { v: `${rechtsmittel ? 'Art. 34 (i.V.m. Art. 13 Abs. 2)' : 'Art. 13 Abs. 2'}`, nv: `${rechtsmittel ? 'Art. 34 (i.V.m. Art. 13 Abs. 1)' : 'Art. 13 Abs. 1'}` }, { v: NE_SUMMARISCH, nv: rahmen(250, 12000) }, (nv) => satz(
  rechtsmittel && NE_WIE_ERSTE,
  !nv && 'Bis 10 000 feste Beträge; bis 30 000: 6,5 % des Streitwerts; bis 100 000: 2000 plus 1,5 % des Betrags über 30 000; darüber 3500 plus 1,5 % des Betrags über 100 000, höchstens 12 000. Auf den nächsttieferen Zehner abgerundet. Die letzte Stufe beginnt im Gesetzestext erst über 1 000 000, rechnet aber ab 100 000; für Streitwerte dazwischen stünde sonst kein Ansatz da. Der Rechner liest sie darum als «über 100 000».',
  'Eheschutz und vorsorgliche Massnahmen in der Scheidung: 250–12 000 (Art. 16 Abs. 3).', NE_MIETE, NE_ERHOEHUNG, rechtsmittel ? SCHKG_RECHTSMITTEL : SCHKG_ERSTE));
const neRechtsmittel = (vf: Verfahren): EigenerTarif => ({
  gerichtskosten: vf === 'summarisch' ? neSummarisch(true) : gebuehr('NE', { v: 'Art. 34 (i.V.m. Art. 12 Abs. 1)', nv: 'Art. 34 (i.V.m. Art. 12 Abs. 2bis)' }, { v: GERICHTSKOSTEN.NE.regel, nv: GERICHTSKOSTEN_NV.NE.regel }, (nv) => satz(
    NE_WIE_ERSTE, nv ? GERICHTSKOSTEN_NV.NE.hinweis! : GERICHTSKOSTEN.NE.hinweis!)),
});
const NE_MIETE_VERMERK = nurVermerk('NE, Gerichtskosten in Mietsachen: Bei Wohnräumen fallen keine an (Art. 56 LTFrais). Der ausgewiesene Betrag gilt für Geschäftsräume.');
const NE_TARIFE: EigeneTarife = {
  erstinstanz: { ordentlich: {}, vereinfacht: {}, summarisch: { gerichtskosten: neSummarisch(false) } },
  rechtsmittel: jeVorinstanz(neRechtsmittel),
  jeMaterie: { miete_pacht: { erstinstanz: alle(NE_MIETE_VERMERK), rechtsmittel: alle(NE_MIETE_VERMERK) } },
};

// ─── Genf: RTFMC (E 1 05.10), LaCC (E 1 05) ─────────────────────────────────
// Honorar: Art. 85 ist eine Formel; Art. 88 kürzt sie im summarischen Verfahren um einen Drittel bis vier Fünftel,
// Art. 90 vor zweiter Instanz um einen bis zwei Drittel, «par rapport au tarif de l'article 85». Nach einem
// summarischen Verfahren nennt die Cour de justice Art. 85, 88 und 90 nebeneinander (C/399/2026 vom 10.11.2026,
// C/2965/2023 vom 5.11.2026): ausgewiesen sind beide Lesarten zusammen. Art. 86 (ohne Vermögenswert) wird nicht gekürzt.
const GE_SUMMARISCH = rahmen(150, 10000); // Art. 26
const geTeil = (teil: number): TarifRegel => ({ typ: 'staffel_sockel_prozent', baender: (PARTEIENTSCHAEDIGUNG.GE.regel as Extract<TarifRegel, { typ: 'staffel_sockel_prozent' }>).baender.map((b) => ({
  ...b, sockelChf: b.sockelChf * teil, prozent: b.prozent * teil, ...(b.minChf !== undefined ? { minChf: b.minChf * teil } : {}),
})) });
const geAnteil = (von: number, bis: number): TarifRegel => ({ typ: 'huelle', teile: [geTeil(von), geTeil(bis)] });
const geHonorar = (artikel: string, regel: TarifRegel, hinweis: string): TarifPaar => ({
  vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.GE, artikel, regel, satz(hinweis, 'Das Gericht darf um 10 % nach oben oder unten abweichen (Art. 85 Abs. 1).', GE_MWST)),
  nichtVermoegensrechtlich: mitHinweis(PARTEIENTSCHAEDIGUNG_NV.GE, 'Die Kürzung für summarische Verfahren und für die zweite Instanz bezieht sich nur auf den Tarif nach Streitwert (Art. 88 und 90).'),
});
const GE_PE = {
  ordentlich: geHonorar('Art. 90 (i.V.m. Art. 85)', geAnteil(1 / 3, 2 / 3), 'Für Berufung und Beschwerde in der Regel ein Drittel bis zwei Drittel des Betrags nach Streitwert (Art. 90 mit Art. 85).'),
  summarisch: geHonorar('Art. 88 und 90 (i.V.m. Art. 85)', geAnteil(1 / 15, 2 / 3), 'Für Berufung und Beschwerde in der Regel ein Drittel bis zwei Drittel des Betrags nach Streitwert (Art. 90 mit Art. 85). Nach einem summarischen Verfahren stützt sich das Genfer Obergericht zugleich auf Art. 88, der schon vor erster Instanz auf ein Fünftel bis zwei Drittel kürzt; beide Kürzungen zusammen ergeben 1/15 bis 4/9. Ausgewiesen sind beide Lesarten zusammen.'),
};
const GE_RECHTSMITTEL = 'Für Berufung und Beschwerde gegen Endentscheide und gegen vorsorgliche Massnahmen gelten die Ansätze der ersten Instanz (Art. 35, 37, 38 und 40).';
const GE_ZWISCHENENTSCHEIDE = 'Gegen Zwischenentscheide: Berufung 300–5000 (Art. 36), Beschwerde 300–2000 (Art. 39).';
const geRechtsmittel = (vf: Verfahren): EigenerTarif => ({
  gerichtskosten: vf === 'summarisch'
    ? gebuehr('GE', beide('Art. 35 und 38 (i.V.m. Art. 26)'), beide(GE_SUMMARISCH), () => satz(GE_RECHTSMITTEL, 'Nach einem summarischen Verfahren sind das 150–10 000, unabhängig vom Streitwert.', GE_ZWISCHENENTSCHEIDE, GE_KOSTENLOS, GE_ERHOEHUNG, SCHKG_RECHTSMITTEL))
    : gebuehr('GE', { v: 'Art. 35 und 38 (i.V.m. Art. 17)', nv: 'Art. 35 und 38 (i.V.m. Art. 18)' }, { v: GERICHTSKOSTEN.GE.regel, nv: GERICHTSKOSTEN_NV.GE.regel }, () => satz(GE_RECHTSMITTEL, GE_ZWISCHENENTSCHEIDE, GE_KOSTENLOS, GE_FAMILIE, GE_ERHOEHUNG)),
  parteientschaedigung: vf === 'summarisch' ? GE_PE.summarisch : GE_PE.ordentlich,
});
const GE_MIETE_GRUND = 'Art. 22 Abs. 1 LaCC (E 1 05): In Sachen der Genfer Miet- und Pachtgerichtsbarkeit werden weder Gerichtskosten erhoben noch Parteientschädigungen gesprochen (Urteil des Bundesgerichts 4A_385/2022 vom 14.2.2023)';
const geMiete: EigenerTarif = {
  kostenlos: { gerichtskosten: GE_MIETE_GRUND, parteientschaedigung: GE_MIETE_GRUND },
  vermerkParteientschaedigung: 'GE, Mietsachen: Vor der Genfer Miet- und Pachtgerichtsbarkeit gibt es weder Gerichtskosten noch Parteientschädigungen (Art. 22 Abs. 1 LaCC, E 1 05). Das gilt für Wohn- und Geschäftsräume in beiden Instanzen, nicht aber für betreibungsrechtliche Summarsachen wie die Rechtsöffnung. Die eigenen Anwaltskosten sind darum nicht beziffert.',
  vermerkAufKarte: true,
};
// Arbeitsgericht: eigene Tabellen für jede Verfahrensart (Art. 69, 71); darunter keine Gebühr (Art. 19 Abs. 3 lit. c LaCC).
const GE_ARBEIT: Rahmenregel = staffel([
  { grenzeChf: 100000, minChf: 200, maxChf: 2000 },
  { grenzeChf: 300000, minChf: 1000, maxChf: 3000 },
  { grenzeChf: 1000000, minChf: 2000, maxChf: 8000 },
  { grenzeChf: INF, minChf: 10000, maxChf: 10000 },
]);
const geArbeit = (rechtsmittel: boolean, gkAllgemein: TarifRegel, peAllgemein: TarifRegel): EigenerTarif => {
  const [frei, norm, gericht] = rechtsmittel ? [50000, 'Art. 71', 'der Arbeitskammer des Obergerichts'] as const : [75000, 'Art. 69', 'dem Arbeitsgericht'] as const;
  return {
    gerichtskosten: {
      vermoegensrechtlich: tarif(GERICHTSKOSTEN.GE, norm, GE_ARBEIT, `Eigener Tarif vor ${gericht}, für jede Verfahrensart; bis ${zahlText(frei)} Streitwert keine Gerichtskosten (Art. 19 Abs. 3 lit. c LaCC, E 1 05). Über 1 000 000 fest 10 000. ${GE_ERHOEHUNG}`),
      nichtVermoegensrechtlich: tarif(GERICHTSKOSTEN_NV.GE, 'Art. 68 (i.V.m. Art. 18)', rahmen(100, 10000), `Ohne Streitwert gilt vor ${gericht} die Hälfte des allgemeinen Rahmens von 200–50 000 (Art. 68 mit Art. 18), also 100–25 000. Ausgewiesen sind höchstens 10 000, weil das Gesetz für die Arbeitsgerichtsbarkeit in der Regel 200–10 000 vorsieht (Art. 19 Abs. 3 lit. c LaCC, E 1 05). Es nennt diesen Rahmen nur für Sachen mit Streitwert; dass sein Höchstbetrag auch hier gilt, ist eine Auslegung. Für das summarische Verfahren nennt der Tarif in Arbeitssachen nichts Eigenes; ausgewiesen ist derselbe Rahmen. ${GE_ERHOEHUNG}`),
    },
    kostenlos: {
      gerichtskosten: (sw) => (sw > 0 && sw <= frei ? `Art. 19 Abs. 3 lit. c LaCC (E 1 05): Vor ${gericht} fallen bis ${zahlText(frei)} Streitwert keine Gerichtskosten an` : undefined),
      parteientschaedigung: 'Art. 22 Abs. 2 LaCC (E 1 05): In Sachen der Genfer Arbeitsgerichtsbarkeit wird keine Parteientschädigung gesprochen',
    },
    vermerkParteientschaedigung: (sw) => satz(
      'GE, Arbeitssachen: Vor der Genfer Arbeitsgerichtsbarkeit wird keine Parteientschädigung gesprochen (Art. 22 Abs. 2 LaCC, E 1 05). Die eigenen Anwaltskosten sind darum nicht beziffert.',
      sw > 30000 && `Für Sachen, die nicht aus einem Arbeitsvertrag stammen, etwa die Arbeitsvermittlung, gilt der allgemeine Tarif, bei diesem Streitwert: Gerichtskosten ${rahmenBei(gkAllgemein, sw)}, Parteientschädigung ${rahmenBei(peAllgemein, sw)}.`),
    vermerkAufKarte: true,
  };
};
const GE_PE_SUMMARISCH = geAnteil(1 / 5, 2 / 3);
const GE_TARIFE: EigeneTarife = {
  erstinstanz: {
    ordentlich: {},
    vereinfacht: {},
    summarisch: {
      gerichtskosten: gebuehr('GE', beide('Art. 26'), beide(GE_SUMMARISCH), () => satz('Ein Rahmen für alle summarischen Verfahren, unabhängig vom Streitwert. Im Eherecht 150–5000 (Art. 31), in Kinderbelangen 150–2000 (Art. 33).', GE_KOSTENLOS, GE_ERHOEHUNG, SCHKG_ERSTE)),
      parteientschaedigung: geHonorar('Art. 88 (i.V.m. Art. 85)', GE_PE_SUMMARISCH, 'Im summarischen Verfahren in der Regel ein Fünftel bis zwei Drittel des Betrags nach Streitwert (Art. 88 mit Art. 85); in Betreibungs- und Konkurssachen ebenso (Art. 89).'),
    },
  },
  rechtsmittel: jeVorinstanz(geRechtsmittel),
  jeMaterie: {
    miete_pacht: { erstinstanz: alle(geMiete), rechtsmittel: alle(geMiete) },
    arbeit: {
      erstinstanz: jeVorinstanz((vf) => (vf === 'summarisch' ? geArbeit(false, GE_SUMMARISCH, GE_PE_SUMMARISCH) : geArbeit(false, GERICHTSKOSTEN.GE.regel, PARTEIENTSCHAEDIGUNG.GE.regel))),
      rechtsmittel: jeVorinstanz((vf) => geArbeit(true, vf === 'summarisch' ? GE_SUMMARISCH : GERICHTSKOSTEN.GE.regel, GE_PE[vf === 'summarisch' ? 'summarisch' : 'ordentlich'].vermoegensrechtlich.regel)),
    },
  },
};

// ─── Jura: Décret (RSJU 176.511), Ordonnance (RSJU 188.61) ──────────────────
// Beträge = Punkte × 1,05. Art. 22: Rechtsmittel 30–150 % des Tarifs erster Instanz. Honorar, Art. 13 Abs. 1 lit. b
// und c: summarisch 30–60 %, Rechtsmittel 30–50 % «des honoraires selon les lettres a et b».
const JU_SUMMARISCH = rahmen(210, 4200); // Art. 21 Abs. 1 lit. a: 200–4000 Punkte
const JU_MIETGERICHT: Rahmenregel = staffel([ // Art. 19 Abs. 2: 160–440, 220–2200, 1100–4400, 2200–11 000 Punkte
  { grenzeChf: 3000, minChf: 168, maxChf: 462 },
  { grenzeChf: 10000, minChf: 231, maxChf: 2310 },
  { grenzeChf: 20000, minChf: 1155, maxChf: 4620 },
  { grenzeChf: INF, minChf: 2310, maxChf: 11550 },
]);
const JU_ARBEITSGERICHT: Rahmenregel = staffel([ // Art. 19 Abs. 3: 1500–10 000, 2000–15 000, 2500–25 000, 5000–40 000, 7500–75 000 Punkte; bis 30 000 kostenlos
  { grenzeChf: 50000, minChf: 1575, maxChf: 10500 },
  { grenzeChf: 100000, minChf: 2100, maxChf: 15750 },
  { grenzeChf: 500000, minChf: 2625, maxChf: 26250 },
  { grenzeChf: 1000000, minChf: 5250, maxChf: 42000 },
  { grenzeChf: INF, minChf: 7875, maxChf: 78750 },
]);
const JU_MIET_ARBEIT_NV = rahmen(126, 2310); // Art. 20 lit. b: 120–2200 Punkte
const JU_RM_TEXT = 'Berufung und Beschwerde: 30–150 % des Tarifs erster Instanz (Art. 22).';
const juPeSummarisch = anteil(rahmenregel(PARTEIENTSCHAEDIGUNG.JU), 30, 60);
const juObergrenze = (wo: string) => (sw: number) => (sw > 2000000 ? `JU, Parteientschädigung ${wo}: Über 2 000 000 Streitwert nennt der Tarif nur eine Obergrenze (Art. 13 Abs. 1 lit. a), darum beginnt der Rahmen bei 0.` : undefined);
const juHonorar = (artikel: string, regel: Rahmenregel, hinweis: string, vermerk: Vermerk): TarifPaar => ({
  vermoegensrechtlich: tarif(PARTEIENTSCHAEDIGUNG.JU, artikel, regel, satz(hinweis, JU_HONORAR_ZUSCHLAG)),
  nichtVermoegensrechtlich: mitHinweis(PARTEIENTSCHAEDIGUNG_NV.JU, 'Das gilt für jede Verfahrensart und jede Instanz.'),
  vermerk,
});
const juRechtsmittelGk = (artikel: { v: string; nv: string }, erste: { v: Rahmenregel; nv: Rahmenregel }, zusatz: string | false, vermerk?: Vermerk): TarifPaar =>
  gebuehr('JU', { v: `Art. 22 (i.V.m. ${artikel.v})`, nv: `Art. 22 (i.V.m. ${artikel.nv})` }, { v: anteil(erste.v, 30, 150), nv: anteil(erste.nv, 30, 150) }, () => satz(JU_RM_TEXT, zusatz, JU_PUNKTWERT, JU_ERHOEHUNG), vermerk);
const juRechtsmittel = (vf: Verfahren): EigenerTarif => {
  const summ = vf === 'summarisch';
  const basis = summ ? juPeSummarisch : rahmenregel(PARTEIENTSCHAEDIGUNG.JU);
  const akten = anteil(basis, 0, 20);
  const obergrenze = juObergrenze('im Rechtsmittelverfahren');
  return {
    gerichtskosten: summ ? juRechtsmittelGk({ v: 'Art. 21 Abs. 1 lit. a', nv: 'Art. 21 Abs. 1 lit. a' }, { v: alsStaffel(JU_SUMMARISCH), nv: JU_SUMMARISCH }, SCHKG_RECHTSMITTEL)
      : juRechtsmittelGk({ v: 'Art. 19 Abs. 1', nv: 'Art. 20 lit. a' }, { v: rahmenregel(GERICHTSKOSTEN.JU), nv: rahmenregel(GERICHTSKOSTEN_NV.JU) }, false),
    parteientschaedigung: juHonorar('Art. 13 Abs. 1 lit. c', anteil(basis, 30, 50), satz(
      `30–50 % des Honorars vor erster Instanz, wenn dieselbe Anwältin oder derselbe Anwalt das Verfahren führt${summ ? '; ausgegangen ist vom Honorar für das summarische Verfahren, 30–60 % (Art. 13 Abs. 1 lit. b)' : ''}.`,
      'Entscheidet die obere Instanz allein aufgrund der Akten, ohne Verhandlung und ohne neue Rechtsschriften, höchstens 20 %.'),
    (sw) => (sw > 0 ? satz(`JU, Parteientschädigung im Rechtsmittelverfahren: Entscheidet die obere Instanz allein aufgrund der Akten, ohne neue Rechtsschriften, sind es höchstens 20 % des Honorars vor erster Instanz, bei diesem Streitwert höchstens ${rahmenBei(akten, sw).split('–')[1]} (Art. 13 Abs. 1 lit. c).`, obergrenze(sw) ?? '') : undefined)),
    vermerkAufKarte: true,
  };
};
const juErste: EigenerTarif = { vermerkParteientschaedigung: juObergrenze('vor erster Instanz') };
/** Für Sachen ausserhalb der Zuständigkeit des Arbeitsgerichts (Art. 2 RSJU 182.34: Streit aus Arbeitsvertrag). */
const juAndereArbeit = (regel: Rahmenregel): Vermerk => (sw) => (sw > 30000 ? `JU, Gerichtskosten in Arbeitssachen: Ausgewiesen ist der Tarif des Arbeitsgerichts für Streitigkeiten aus Arbeitsvertrag. Für andere Sachen, etwa die Arbeitsvermittlung, gilt der Tarif des Zivilrichters, bei diesem Streitwert ${rahmenBei(regel, sw)}.` : undefined);
const juGericht = (artikel: string, gericht: string, regel: Rahmenregel, vermerk?: Vermerk): EigenerTarif => ({
  gerichtskosten: gebuehr('JU', { v: artikel, nv: 'Art. 20 lit. b' }, { v: regel, nv: JU_MIET_ARBEIT_NV }, () => satz(`Eigener Tarif des ${gericht}.`, gericht === 'Mietgerichts' && 'Für den Streitwert zählen Mietzinse und andere wiederkehrende Leistungen über fünf Jahre (Art. 19 Abs. 5).', JU_PUNKTWERT, JU_ERHOEHUNG), vermerk),
  ...(vermerk ? { vermerkAufKarte: true as const } : {}),
});
const juGerichtRechtsmittel = (artikel: string, gericht: string, regel: Rahmenregel, vermerk?: Vermerk): EigeneTarife['rechtsmittel'] => {
  const t: EigenerTarif = { gerichtskosten: juRechtsmittelGk({ v: artikel, nv: 'Art. 20 lit. b' }, { v: regel, nv: JU_MIET_ARBEIT_NV }, `Ausgegangen ist vom Tarif des ${gericht}.`, vermerk) };
  return { ordentlich: t, vereinfacht: t };
};
const JU_ALLGEMEIN = rahmenregel(GERICHTSKOSTEN.JU);
const juArbeitErste = juGericht('Art. 19 Abs. 3', 'Arbeitsgerichts', JU_ARBEITSGERICHT, juAndereArbeit(JU_ALLGEMEIN));
const juMieteErste = juGericht('Art. 19 Abs. 2', 'Mietgerichts', JU_MIETGERICHT);
const JU_TARIFE: EigeneTarife = {
  erstinstanz: {
    ordentlich: juErste,
    vereinfacht: juErste,
    summarisch: {
      gerichtskosten: gebuehr('JU', beide('Art. 21 Abs. 1 lit. a'), beide(JU_SUMMARISCH), () => satz('200–4000 Punkte für alle summarischen Verfahren, unabhängig vom Streitwert.', JU_PUNKTWERT, JU_ERHOEHUNG, SCHKG_ERSTE)),
      parteientschaedigung: juHonorar('Art. 13 Abs. 1 lit. b', juPeSummarisch, 'Im summarischen Verfahren 30–60 % des Honorars für das ordentliche Verfahren.', juObergrenze('im summarischen Verfahren')),
    },
  },
  rechtsmittel: jeVorinstanz(juRechtsmittel),
  jeMaterie: {
    miete_pacht: { erstinstanz: { ordentlich: juMieteErste, vereinfacht: juMieteErste }, rechtsmittel: juGerichtRechtsmittel('Art. 19 Abs. 2', 'Mietgerichts', JU_MIETGERICHT) },
    arbeit: { erstinstanz: { ordentlich: juArbeitErste, vereinfacht: juArbeitErste }, rechtsmittel: juGerichtRechtsmittel('Art. 19 Abs. 3', 'Arbeitsgerichts', JU_ARBEITSGERICHT, juAndereArbeit(anteil(JU_ALLGEMEIN, 30, 150))) },
  },
};

export const EIGENE_TARIFE_ROMANDIE: Partial<Record<KantonCode, EigeneTarife>> = {
  FR: FR_TARIFE,
  TI: TI_TARIFE,
  VD: VD_TARIFE,
  NE: NE_TARIFE,
  GE: GE_TARIFE,
  JU: JU_TARIFE,
};
