// Dossier: bibliothek/recherche/arbeitsrecht-rechner.md
import { parseISO, addDays, addMonths, addYears, differenceInDays, isAfter, isBefore, isEqual, format, startOfDay } from 'date-fns';
import type { SperrfristenInput, Sperrereignis, Berechnungsergebnis, Normverweis } from '../types/legal';

// Reicheres Ergebnis: strukturierte Beendigung bzw. – bei Nichtigkeit – das Datum,
// ab dem frühestens neu gekündigt werden kann.
export type SperrfristenErgebnis = Berechnungsergebnis & {
  beendigungISO?: string;              // gültige Beendigung (yyyy-MM-dd)
  zugangISO?: string;
  gehemmtTage?: number;
  sperrfristEndeISO?: string;          // Ende der massgebenden Sperrfrist (bei Nichtigkeit)
  fruehesteNeueKuendigungISO?: string; // bei Nichtigkeit: ab hier neu kündbar
  sperrIntervalle?: { von: string; bis: string; typ: string }[]; // für die Zeitstrahl-Grafik
  // Sperrtage-Zähler je Ereignis: beanspruchte Tage; bei Krankheit/Unfall
  // zusätzlich Kontingent (30/90/180 je DJ) und verbleibende Tage.
  sperrtage?: {
    ereignis: number;            // 1-basiert (UI-Nummerierung)
    typ: string;
    vonISO: string; bisISO: string;
    // Krankheit: Art.-77-Zählung (Anfangstag zählt nicht; der Hemmungszähler
    // `gehemmtTage` zählt dagegen kalenderinklusiv — S3f-3, beide Zählweisen
    // gewollt); Rückfall: jeder Tag der erneuten Verhinderung (derselbe Lauf,
    // kein zweiter ausgenommener Anfangstag); sonst Kalendertage.
    beansprucht: number;
    kontingent?: number;         // Rückfall: Kontingent des Ursprungsereignisses
    verbleibend?: number;        // Rückfall: Rest nach diesem Rückfall
    rueckfall?: boolean;         // Rückfall gleicher Ursache: kein neues Kontingent, Rest des ursprünglichen (UI-06/W-04)
  }[];
};

const iso = (d: Date) => format(d, 'yyyy-MM-dd');
import { letzerTagDesMonats,
  berechneDienstjahr,
  formatDatum,
  intervallSchnittTage,
  istInIntervall,
  sperrfristEnde,
} from './datumsUtils';
import { berechneKuendigungsfrist, subFristMonate } from './kuendigungsfrist';
import { rechne336d } from './sperrfristen336d';
import { rechtsprechung } from '../data/verifikation';

// ─── Feste Normverweise (Art. 336c OR) ────────────────────────────────────

const N_336c_1: Normverweis = { artikel: 'Art. 336c Abs. 1 OR', bemerkung: 'Sperrfristen-Tatbestände' };
const N_336c_2: Normverweis = { artikel: 'Art. 336c Abs. 2 OR', bemerkung: 'Nichtigkeit / Hemmung' };
const N_336c_3: Normverweis = { artikel: 'Art. 336c Abs. 3 OR', bemerkung: 'Erstreckung auf Kündigungstermin' };
const N_77:     Normverweis = { artikel: 'Art. 77 OR', bemerkung: 'Anfangstag zählt nicht (§1.2)' };
const N_335c_1: Normverweis = { artikel: 'Art. 335c Abs. 1 OR', bemerkung: 'Rückrechnung vom Endtermin (§1.1)' };
const N_336d:   Normverweis = { artikel: 'Art. 336d OR', bemerkung: 'Kündigung zur Unzeit durch den Arbeitnehmer' };

/** Kontingent Art. 336c Abs. 1 lit. b OR je Dienstjahr (30/90/180 Tage). */
const kontingentFuerDj = (dj: number): number => (dj <= 1 ? 30 : dj <= 5 ? 90 : 180);

// UI-06 / W-04 (Entscheid David 24.9.2026): Vorbehalt im Ergebnis, sobald ein
// Rückfall aus dem Restkontingent gerechnet wird (§8 — Lesart offenlegen).
const RUECKFALL_VORBEHALT =
  ' Vorbehalt: Rückfall aus dem Restkontingent gerechnet — diese Lesart ist nicht höchstrichterlich bestätigt (siehe Hinweise).';

// ─── Hilfsfunktion: Sperrfrist-Intervall berechnen ───────────────────────

type SperrfristIntervall = {
  von: Date;
  bis: Date;
  beschreibung: string;
  normen: Normverweis[];
  kontingent?: number; // nur Krankheit/Unfall: 30/90/180 Tage je Dienstjahr (Art. 336c Abs. 1 lit. b OR)
  /** Randfall-Fix 6.6.2026: Tatbestand greift NICHT (z. B. cter-Urlaub beginnt
   *  erst nach Ablauf der Kappung) — kein Intervall, nur erklärender Schritt. */
  keinSchutz?: boolean;
  /** SHK-Abgleich-Fix 10.6.2026 (B2): zweite Konstellation von BGE 133 III 517
   *  (SHK 336c N 20) — die kürzere Sperrfrist ist VOR dem Dienstjahres-Jahrestag
   *  aufgebraucht, die Arbeitsunfähigkeit dauert an. Läuft die (gehemmte)
   *  Kündigungsfrist über den Jahrestag, wird sie dort ERNEUT unterbrochen:
   *  längere Sperrfrist unter Anrechnung der bezogenen Tage. Der Kandidat wirkt
   *  nur, wo er die laufende Frist tatsächlich schneidet (Hemmungspfad). */
  folgeKandidat?: FolgeKandidat;
};

type FolgeKandidat = {
  von: Date; bis: Date; zusatzTage: number; neueMaxTage: number; jahrestag: Date; dj: number;
  /** Bezogene Sperrtage derselben Ursache bis und mit `bis`. */
  bezogen: number;
  /** Frühere Sperrzeiten derselben Ursache und Ende der Verhinderung, für die Gegenprobe der Anrechnung. */
  fruehere: Iv[]; endeVerhinderung: Date;
};

/** Gegenprobe zu nicht einheitlich beantworteten Fragen bei Krankheit/Unfall
 *  (Art. 336c Abs. 1 lit. b OR). Leer = gerechnete Lesart des Hauptergebnisses: Sind mehrere
 *  Lesarten vertretbar, ist es die für den Kündigenden vorsichtigere (Fachänderung 25.12.2026, RV-179). */
type Lesart = {
  /** Der erste Tag der Verhinderung zählt mit (BGE 133 III 517 E. 3.3/3.4). */
  ersterTagZaehlt?: boolean;
  /** Die 30/90/180 Tage laufen schon in der Probezeit, nicht erst ab ihrem Ablauf. */
  probezeitZaehlt?: boolean;
  /** Angerechnet werden am Jahrestag nur die Tage, an denen die Kündigungsfrist
   *  stillstand (Wortlaut BGE 133 III 517 E. 3.3 am Ende), nicht alle Sperrtage. */
  nurStillstandAngerechnet?: boolean;
  /** Die am Jahrestag auflebende Sperrfrist hält nur eine laufende Kündigungsfrist an;
   *  eine Kündigung, die während ihr zugeht, ist nicht nichtig. */
  auflebenNurStillstand?: boolean;
  /** Endet die kürzere Sperrfrist am Vortag des Jahrestags, gilt sie als beendet
   *  und lebt am Jahrestag auf, statt durchzulaufen. */
  anschlussBeendet?: boolean;
  /** Ein Rückfall im neuen Dienstjahr zehrt weiter vom Kontingent des Dienstjahrs,
   *  in dem die Ursache zuerst auftrat. */
  rueckfallErsteintritt?: boolean;
};

function berechneSperrfristIntervall(
  ereignis: Sperrereignis,
  vertragsbeginn: Date,
  lesart: Lesart,
  probezeitEnde: Date | undefined,
): SperrfristIntervall {
  const bis = parseISO(ereignis.bis);
  const vonEingabe = parseISO(ereignis.von);
  // Krankheit über das Ende der Probezeit hinaus: Art. 336c Abs. 1 OR verbietet die Kündigung erst
  // «nach Ablauf der Probezeit»; gezählt wird ab dann, der Tag des Ablaufs nicht mitgerechnet (Art. 77 OR).
  const abProbezeitende = !lesart.probezeitZaehlt && ereignis.typ === 'krankheit_unfall' && !!probezeitEnde
    && !isAfter(vonEingabe, probezeitEnde) && isAfter(bis, probezeitEnde);
  const von = abProbezeitende ? addDays(probezeitEnde!, 1) : vonEingabe;
  const kontingentEnde = (beginn: Date, tage: number) =>
    sperrfristEnde(beginn, abProbezeitende || lesart.ersterTagZaehlt ? tage - 1 : tage);
  const zaehlweise = abProbezeitende
    ? 'gezählt ab dem Tag nach Ablauf der Probezeit (Art. 336c Abs. 1 OR)' : 'Anfangstag zählt nicht (Art. 77 OR)';

  switch (ereignis.typ) {
    case 'krankheit_unfall': {
      // Dienstjahr am Beginn der Verhinderung
      const dj = berechneDienstjahr(vertragsbeginn, von);
      const kurzeMaxTage = dj <= 1 ? 30 : dj <= 5 ? 90 : 180;

      // §1.2: Anfangstag zählt nicht (Art. 77 OR) → sperrfristEnde = von + Tage (kein −1),
      // gekappt durch tatsächliches Ende der Verhinderung ("bis").
      const kurzeEndeMax = kontingentEnde(von, kurzeMaxTage);
      const kurzeEnde = isBefore(bis, kurzeEndeMax) ? bis : kurzeEndeMax;

      // §1.5 / C5: Dienstjahreswechsel 1→2 (30→90) oder 5→6 (90→180) während laufender Sperrfrist.
      // BGE 133 III 517: längere Sperrfrist ab ERSTEM AUF-Tag berechnen; bereits verstrichene
      // Tage werden dadurch automatisch angerechnet. Nur wenn die (kürzere) Sperrfrist beim
      // Jahrestag NOCH LÄUFT.
      if (dj === 1 || dj === 5) {
        // addYears statt Date-Konstruktor: bei Vertragsbeginn 29.2. fällt der Jahrestag
        // auf den 28.2. (wie differenceInYears in berechneDienstjahr) – kein Monatsüberlauf zum 1.3.
        const jahrestag = addYears(vertragsbeginn, dj);
        // Endet die kürzere Sperrfrist am Vortag des Jahrestags, ist offen, welcher der beiden
        // Fälle von E. 3.3 gilt. Der erste verlangt, dass sie nicht «avant le début de la
        // nouvelle année de service» endet; der zweite setzt voraus, dass die Kündigungsfrist
        // dazwischen wieder läuft («recommence à courir») und «derechef suspendu» wird — ohne
        // Lücke ist das nicht möglich. Gerechnet ist die durchgehende Sperrfrist (längerer
        // Schutz, für den Kündigenden vorsichtiger); das Gegenergebnis steht beim Ergebnis
        // (RV-161, RV-178).
        const ohneLuecke = isEqual(jahrestag, addDays(kurzeEnde, 1));
        const laeuftNoch =
          !isBefore(jahrestag, von) && !isBefore(bis, jahrestag) &&
          (!isAfter(jahrestag, kurzeEnde) || (ohneLuecke && !lesart.anschlussBeendet));
        if (laeuftNoch) {
          const neueMaxTage = dj === 1 ? 90 : 180;
          const neuEndeMax = kontingentEnde(von, neueMaxTage); // ab erstem AUF-Tag, Art. 77 OR
          const neuEnde = isBefore(bis, neuEndeMax) ? bis : neuEndeMax;
          return {
            von,
            bis: neuEnde,
            kontingent: neueMaxTage,
            beschreibung:
              `Krankheit/Unfall: Sperrfrist ${kurzeMaxTage} Tage (${dj}. DJ). Dienstjahreswechsel zum ${dj + 1}. DJ ` +
              `am ${formatDatum(jahrestag)} ${ohneLuecke ? 'unmittelbar nach dem letzten Tag dieser Sperrfrist' : 'während laufender Sperrfrist'} → längere Sperrfrist ${neueMaxTage} Tage ` +
              `${abProbezeitende ? 'ab Ablauf der Probezeit (Art. 336c Abs. 1 OR)' : 'ab erstem AUF-Tag (Art. 77 OR)'}, alte Tage angerechnet. Effektives Ende: ${formatDatum(neuEnde)}. ` +
              `(BGE 133 III 517, zu verifizieren.)`,
            normen: [N_336c_1, N_77],
          };
        }
        // SHK-Abgleich-Fix 10.6.2026 (B2, deklarierte fachliche Änderung —
        // normen/arbeitsrecht-shk-abgleich.md): zweite Konstellation von
        // BGE 133 III 517 — Sperrfrist vor dem Jahrestag aufgebraucht, die
        // Arbeitsunfähigkeit dauert am Jahrestag an. Kandidat für das
        // Wiederaufleben ab Jahrestag: Zusatztage = Differenz der Kontingente
        // (90−30 bzw. 180−90), gekappt auf das AUF-Ende. Der Jahrestag zählt als
        // erster dieser Tage: Der Anfangstag ist nur beim Beginn der Verhinderung
        // ausgenommen, sonst gäbe es 91 statt 90 Sperrtage (E. 3.3: Anrechnung,
        // kein Mehr gegenüber der ununterbrochenen Sperrfrist; Fachänderung 25.12.2026,
        // RV-161). Wirkung entscheidet sich erst am Hemmungsfenster.
        if (isAfter(bis, jahrestag) || isEqual(bis, jahrestag)) {
          const neueMaxTage = dj === 1 ? 90 : 180;
          const zusatzTage = neueMaxTage - kurzeMaxTage;
          const folgeEndeMax = addDays(jahrestag, zusatzTage - 1);
          const folgeEnde = isBefore(bis, folgeEndeMax) ? bis : folgeEndeMax;
          return {
            von,
            bis: kurzeEnde,
            kontingent: kurzeMaxTage,
            beschreibung:
              `Krankheit/Unfall: Schutz max. ${kurzeMaxTage} Tage (${dj}. DJ), ${zaehlweise}. ` +
              `Sperrfrist ${formatDatum(von)} – ${formatDatum(kurzeEnde)}.`,
            normen: [N_336c_1, N_77],
            folgeKandidat: {
              von: jahrestag, bis: folgeEnde, zusatzTage, neueMaxTage, jahrestag, dj,
              bezogen: kurzeMaxTage + differenceInDays(folgeEnde, jahrestag) + 1,
              fruehere: [{ von, bis: kurzeEnde }], endeVerhinderung: bis,
            },
          };
        }
      }

      return {
        von,
        bis: kurzeEnde,
        kontingent: kurzeMaxTage,
        beschreibung:
          `Krankheit/Unfall: Schutz max. ${kurzeMaxTage} Tage (${dj}. DJ), ${zaehlweise}. ` +
          `Sperrfrist ${formatDatum(von)} – ${formatDatum(kurzeEnde)}.`,
        normen: [N_336c_1, N_77],
      };
    }

    case 'schwangerschaft': {
      // lit. c: «während der Schwangerschaft und in den 16 Wochen nach der Niederkunft».
      // B10-Fix 6.6.2026: Mit Niederkunftsdatum rechnet die Engine das Ende selbst
      // (Niederkunft + 112 Tage); ohne Datum wird die Nutzereingabe «bis» übernommen
      // und das ehrlich ausgewiesen (vorher suggerierte der Text eine Berechnung).
      if (ereignis.niederkunft) {
        const niederkunft = parseISO(ereignis.niederkunft);
        const ende = addDays(niederkunft, 112);
        return {
          von,
          bis: ende,
          beschreibung:
            `Schwangerschaft: Sperrfrist gesamte Schwangerschaft + 16 Wochen (112 Tage) nach Niederkunft. ` +
            `Niederkunft ${formatDatum(niederkunft)} → berechnetes Ende ${formatDatum(ende)}; Sperrfrist ${formatDatum(von)} – ${formatDatum(ende)}. ` +
            `(Schwangerschaftsbeginn als Anfangstag: BGE 143 III 21, zu verifizieren.)`,
          normen: [N_336c_1],
        };
      }
      return {
        von,
        bis, // Nutzereingabe: Beginn Schwangerschaft bis 16 Wochen (112 Tage) nach Niederkunft
        beschreibung:
          `Schwangerschaft: Sperrfrist gesamte Schwangerschaft + 16 Wochen (112 Tage) nach Niederkunft. ` +
          `Ende gemäss Eingabe (ohne Niederkunftsdatum nicht nachgerechnet): ${formatDatum(von)} – ${formatDatum(bis)}. ` +
          `(Schwangerschaftsbeginn als Anfangstag: BGE 143 III 21, zu verifizieren.)`,
        normen: [N_336c_1],
      };
    }

    case 'mutterschaftsurlaub_verlaengert': {
      // lit. cbis (BG 18.12.2020, in Kraft 1.7.2021): «vor dem Ende des verlängerten
      // Mutterschaftsurlaubs nach Artikel 329f Absatz 2» — Hospitalisierung des
      // Neugeborenen verlängert den Urlaub um die verlängerte Dauer der
      // Mutterschaftsentschädigung. Eingabe: Urlaubsbeginn bis (verlängertes) Ende.
      return {
        von,
        bis,
        beschreibung:
          `Verlängerter Mutterschaftsurlaub (lit. cbis, Art. 329f Abs. 2 OR — Hospitalisierung des ` +
          `Neugeborenen): Kündigungsschutz bis zum Ende des verlängerten Urlaubs. ` +
          `${formatDatum(von)} – ${formatDatum(bis)} (Urlaubsende gemäss Eingabe; die Verlängerungsdauer ` +
          `richtet sich nach der Mutterschaftsentschädigung, Art. 16c EOG).`,
        normen: [N_336c_1],
      };
    }

    case 'zusatzurlaub_tod_elternteil': {
      // lit. cter (BG 17.3.2023, in Kraft 1.1.2024): Urlaub der Mutter nach Art. 329f
      // Abs. 3 (Tod des anderen Elternteils; 2 Wochen, wochen-/tageweise innert
      // Rahmenfrist 6 Monate). Sperrfrist «zwischen dem Beginn des Urlaubs … und dem
      // letzten bezogenen Urlaubstag, längstens aber während drei Monaten ab dem Ende
      // der Sperrfrist nach Buchstabe c» (= Niederkunft + 112 Tage).
      if (ereignis.niederkunft) {
        const litCEnde = addDays(parseISO(ereignis.niederkunft), 112);
        const kappe = addMonths(litCEnde, 3);
        // Randfall-Fix 6.6.2026 (adversarialer Review): Beginnt der Urlaub erst
        // NACH der Kappung (möglich, weil die Rahmenfrist des Art. 329f Abs. 3
        // sechs Monate ab Tod läuft), besteht KEIN cter-Schutz — vorher entstand
        // ein invertiertes Intervall (von > bis, «−8 Sperrtage» in der Anzeige).
        if (isAfter(von, kappe)) {
          return {
            von,
            bis: von,
            keinSchutz: true,
            beschreibung:
              `Zusatzurlaub nach Tod des anderen Elternteils (lit. cter, Art. 329f Abs. 3 OR): Der Urlaubsbeginn ` +
              `${formatDatum(von)} liegt NACH der gesetzlichen Kappung («längstens drei Monate ab dem Ende der ` +
              `lit.-c-Sperrfrist» = ${formatDatum(kappe)}) — für diesen Urlaubsbezug besteht KEIN zeitlicher ` +
              `Kündigungsschutz nach lit. cter mehr.`,
            normen: [N_336c_1],
          };
        }
        const ende = isBefore(bis, kappe) ? bis : kappe;
        const gekappt = isAfter(bis, kappe);
        return {
          von,
          bis: ende,
          beschreibung:
            `Zusatzurlaub nach Tod des anderen Elternteils (lit. cter, Art. 329f Abs. 3 OR): Sperrfrist ` +
            `vom Urlaubsbeginn bis zum letzten bezogenen Urlaubstag, längstens drei Monate ab dem Ende der ` +
            `lit.-c-Sperrfrist (${formatDatum(litCEnde)} + 3 Monate = ${formatDatum(kappe)}). ` +
            (gekappt
              ? `Eingegebenes Urlaubsende ${formatDatum(bis)} überschreitet die Kappung → Sperrfrist ${formatDatum(von)} – ${formatDatum(ende)}.`
              : `Sperrfrist ${formatDatum(von)} – ${formatDatum(ende)}.`),
          normen: [N_336c_1],
        };
      }
      return {
        von,
        bis,
        beschreibung:
          `Zusatzurlaub nach Tod des anderen Elternteils (lit. cter, Art. 329f Abs. 3 OR): Sperrfrist ` +
          `${formatDatum(von)} – ${formatDatum(bis)} (letzter bezogener Urlaubstag gemäss Eingabe). ` +
          `ACHTUNG: Die gesetzliche Kappung «längstens drei Monate ab dem Ende der Sperrfrist nach lit. c» ` +
          `wurde mangels Niederkunftsdatum NICHT geprüft — Niederkunftsdatum erfassen.`,
        normen: [N_336c_1],
      };
    }

    case 'urlaub_tod_mutter': {
      // lit. cquinquies (BG 17.3.2023, in Kraft 1.1.2024): «während des Urlaubs nach
      // Artikel 329gbis» — stirbt die Mutter am Tag der Niederkunft oder in den
      // 14 Wochen danach, hat der andere Elternteil 14 Wochen Urlaub (ab dem Tag nach
      // dem Tod, an aufeinanderfolgenden Tagen; Verlängerung bei Hospitalisierung
      // max. 8 Wochen, Abs. 3). Eingabe: Urlaubszeitraum.
      return {
        von,
        bis,
        beschreibung:
          `Urlaub des anderen Elternteils nach Tod der Mutter (lit. cquinquies, Art. 329gbis OR): ` +
          `Kündigungsschutz während des Urlaubs. ${formatDatum(von)} – ${formatDatum(bis)} ` +
          `(14 Wochen ab dem Tag nach dem Tod, an aufeinanderfolgenden Tagen; bei Hospitalisierung ` +
          `des Neugeborenen Verlängerung um höchstens 8 Wochen, Abs. 3).`,
        normen: [N_336c_1],
      };
    }

    case 'militaer_zivil': {
      const dauerTage = differenceInDays(bis, von) + 1;
      let sfVon = von;
      let sfBis = bis;
      if (dauerTage > 11) {
        sfVon = addDays(von, -28); // 4 Wochen vor
        sfBis = addDays(bis, 28);  // 4 Wochen nach
      }
      return {
        von: sfVon,
        bis: sfBis,
        beschreibung:
          `Militär/Zivildienst: Dauer ${dauerTage} Tage.` +
          (dauerTage > 11
            ? ` > 11 Tage → Sperrfrist je 4 Wochen davor/danach. Sperrfrist ${formatDatum(sfVon)} – ${formatDatum(sfBis)}.`
            : ` ≤ 11 Tage → nur Dienstdauer. Sperrfrist ${formatDatum(sfVon)} – ${formatDatum(sfBis)}.`),
        normen: [N_336c_1],
      };
    }

    case 'dienst_vorgesetzter': {
      // Art. 336d OR schützt vor der Kündigung durch den Arbeitnehmer (sperrfristen336d.ts).
      return {
        von,
        bis: von,
        keinSchutz: true,
        beschreibung: 'Dienst eines Vorgesetzten oder des Arbeitgebers: nur bei Kündigung durch den Arbeitnehmer von Bedeutung (Art. 336d OR). Bei Kündigung durch den Arbeitgeber löst er keine Sperrfrist aus.',
        normen: [N_336d],
      };
    }

    case 'hilfsaktion': {
      return {
        von,
        bis,
        beschreibung: `Hilfsaktion (lit. d): Sperrfrist Dauer der Dienstleistung. ${formatDatum(von)} – ${formatDatum(bis)}.`,
        normen: [N_336c_1],
      };
    }

    case 'betreuungsurlaub': {
      // Art. 329i OR: zeitlicher Kündigungsschutz solange Anspruch, längstens 6 Monate
      // ab Beginn der Rahmenfrist. B5-Fix 10.6.2026 (SHK-Abgleich): Die Kappung
      // hängt an der Eingabe-Semantik — «von» MUSS der Rahmenfrist-Beginn sein
      // (UI-Label angepasst); die Annahme wird im Text offengelegt.
      const maxEnde = addMonths(von, 6);
      const ende = isBefore(bis, maxEnde) ? bis : maxEnde;
      return {
        von,
        bis: ende,
        beschreibung:
          `Betreuungsurlaub (Art. 329i OR): zeitlicher Kündigungsschutz solange der Anspruch besteht, ` +
          `längstens 6 Monate ab Beginn der Rahmenfrist (Annahme: das eingegebene Von-Datum ist der Rahmenfrist-Beginn, nicht erst der erste Urlaubstag). ` +
          `${formatDatum(von)} – ${formatDatum(ende)}.`,
        normen: [N_336c_1],
      };
    }
  }
}

// ─── §1.3: Union überlappender Intervalle (verhindert Doppelzählung) ──────

type Iv = { von: Date; bis: Date };

function unionIntervalle(ivs: Iv[]): Iv[] {
  if (ivs.length === 0) return [];
  const sorted = [...ivs].sort((a, b) => a.von.getTime() - b.von.getTime());
  const merged: Iv[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const last = merged[merged.length - 1];
    const cur = sorted[i];
    // Überlappend oder direkt anschliessend (≤ 1 Tag Lücke) → zusammenfassen
    if (!isAfter(cur.von, addDays(last.bis, 1))) {
      if (isAfter(cur.bis, last.bis)) last.bis = cur.bis;
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

/** Sperrzeiten eines Rückfalls: Jeder Tag der erneuten Verhinderung zählt gegen den Rest — der
 *  ausgenommene Anfangstag (Art. 77 OR) gehört zum Ersteintritt; eine zweigeteilte Krankheit gibt
 *  so nie mehr Schutz als dieselbe am Stück. Beginnt während des Rückfalls das 2. oder 6. Dienstjahr,
 *  gilt ab dann dessen Kontingent, die bezogenen Tage angerechnet. */
type RueckfallZeit = Iv & { kontingent: number; bezogenVorher: number; bezogen: number };
function rueckfallSperrzeiten(
  von: Date, bis: Date, vertragsbeginn: Date, kontingentBeginn: number, bezogenVorher: number, lesart: Lesart,
): RueckfallZeit[] {
  const wechsel = lesart.rueckfallErsteintritt ? [] : [1, 5]
    .map((jahre) => ({ tag: addYears(vertragsbeginn, jahre), kontingent: kontingentFuerDj(jahre + 1) }))
    .filter((w) => isAfter(w.tag, von) && !isAfter(w.tag, bis) && w.kontingent > kontingentBeginn);
  const zeiten: RueckfallZeit[] = [];
  let bezogen = bezogenVorher;
  [{ tag: von, kontingent: kontingentBeginn }, ...wechsel].forEach(({ tag, kontingent }, k) => {
    const grenze = k < wechsel.length ? addDays(wechsel[k].tag, -1) : bis;
    const max = addDays(tag, kontingent - bezogen - 1);
    const ende = isBefore(grenze, max) ? grenze : max;
    if (isBefore(ende, tag)) return;
    const vorher = zeiten.at(-1);
    const neu = bezogen + differenceInDays(ende, tag) + 1;
    // Ohne Lücke läuft die Sperrfrist durch (wie bei andauernder Krankheit).
    if (vorher && isEqual(addDays(vorher.bis, 1), tag) && !(lesart.anschlussBeendet && bezogen === vorher.kontingent)) {
      Object.assign(vorher, { bis: ende, kontingent, bezogen: neu });
    } else {
      zeiten.push({ von: tag, bis: ende, kontingent, bezogenVorher: bezogen, bezogen: neu });
    }
    bezogen = neu;
  });
  return zeiten;
}

// Probezeitverlängerung Art. 335b Abs. 3 OR: seit RL-16b (W-08 Stufe 2,
// 25.9.2026) GERECHNET in berechneKuendigungsfrist (kuendigungsfristProbezeit.ts)
// aus denselben Sperrereignissen — die Stufe-1-Warnung «nicht gerechnet» entfällt.

// ─── Hauptberechnung ──────────────────────────────────────────────────────

export function berechneSperrfristen(input: SperrfristenInput): SperrfristenErgebnis {
  const ergebnis = rechneSperrfristen(input, {});
  if (input.kuendigendePartei !== 'arbeitgeber'
    || !(input.sperrereignisse ?? []).some((e) => e.typ === 'krankheit_unfall')) return ergebnis;

  // §8: Wo eine offene Zählfrage das Ergebnis kippt, steht das Gegenergebnis dabei.
  const datum = (d?: string) => (d ? formatDatum(parseISO(d)) : '');
  const folge = (e: SperrfristenErgebnis) => (e.status === 'nichtig'
    ? `ist die Kündigung nichtig und frühestens am ${datum(e.fruehesteNeueKuendigungISO)} zu wiederholen`
    : `ist die Kündigung gültig und das Arbeitsverhältnis endet am ${datum(e.beendigungISO)}`);
  const offen = (text: string) => {
    ergebnis.warnungen.push(text);
    (ergebnis.offeneRechtsfragen ??= []).push(text);
  };
  const gegenprobe = (lesart: Lesart): string | null => {
    const alt = rechneSperrfristen(input, lesart);
    if (alt.status === ergebnis.status && alt.beendigungISO === ergebnis.beendigungISO
      && alt.fruehesteNeueKuendigungISO === ergebnis.fruehesteNeueKuendigungISO) return null;
    return folge(alt);
  };
  const mitErstemTag = gegenprobe({ ersterTagZaehlt: true });
  if (mitErstemTag) {
    offen(
      'Erster Tag der Krankheit oder des Unfalls: Das Bundesgericht zählt ihn uneinheitlich. BGer 4A_517/2010 E. 4.2 zählt ihn nicht mit, ' +
      `BGE 133 III 517 E. 3.3 und 3.4 zählt ihn mit. Gerechnet ist ohne ihn (Art. 77 OR): Danach ${folge(ergebnis)}. Zählt er mit, ${mitErstemTag}.`,
    );
  }
  const probezeitZaehlt = gegenprobe({ probezeitZaehlt: true });
  if (probezeitZaehlt) {
    offen(
      `Verhinderung schon in der Probezeit: Die Tage der Sperrfrist (Art. 336c Abs. 1 lit. b OR) sind erst ab Ablauf der Probezeit gezählt, weil das Kündigungsverbot vorher nicht gilt; danach ${folge(ergebnis)}. ` +
      `Ob schon die Krankheitstage in der Probezeit zählen, ist, soweit ersichtlich, nicht entschieden. Zählen sie, ${probezeitZaehlt}.`,
    );
  }
  // Dienstjahreswechsel, zweite Konstellation von BGE 133 III 517 E. 3.3 (die kürzere
  // Sperrfrist ist am Jahrestag schon abgelaufen, die Verhinderung dauert an).
  const auflebenStillstand = gegenprobe({ auflebenNurStillstand: true });
  if (auflebenStillstand) {
    offen(
      `Kündigung während der am Jahrestag wiederauflebenden Sperrfrist: Gerechnet ist, dass sie den Zugang ebenso sperrt wie jede andere (Art. 336c Abs. 2 OR); danach ${folge(ergebnis)}. ` +
      'BGE 133 III 517 E. 3.3 entscheidet nur, dass die Kündigungsfrist einer früher ausgesprochenen Kündigung ab Beginn des neuen Dienstjahrs erneut stillsteht. ' +
      `Ob auch eine Kündigung nichtig ist, die erst in dieser Zeit zugeht, ist, soweit ersichtlich, höchstrichterlich nicht geklärt. Steht nur eine laufende Kündigungsfrist still, ${auflebenStillstand}.`,
    );
  }
  // Anschluss ohne Lücke: Das Ergebnis kippt nur, wenn die Sperrfrist als beendet gilt UND die
  // auflebende den Zugang nicht sperrt. Allein die zweite Frage steht oben.
  const anschlussBeendet = gegenprobe({ anschlussBeendet: true, auflebenNurStillstand: true });
  if (anschlussBeendet && anschlussBeendet !== auflebenStillstand) {
    offen(
      'Neues Dienstjahr unmittelbar nach der kürzeren Sperrfrist: Diese endet am Tag vor dem Beginn des neuen Dienstjahrs, die Arbeitsunfähigkeit dauert an. ' +
      'Nach BGE 133 III 517 E. 3.3 zählt die längere Sperrfrist ab dem ersten Krankheitstag, wenn die kürzere nicht vor Beginn des neuen Dienstjahrs endet. Endet sie vorher und läuft die Kündigungsfrist wieder, ' +
      'steht diese im neuen Dienstjahr erneut still. Den Anschluss ohne Lücke behandelt der Entscheid nicht. ' +
      `Gerechnet ist eine durchgehende Sperrfrist: Danach ${folge(ergebnis)}. Gilt die kürzere Sperrfrist als beendet und steht im neuen Dienstjahr nur eine laufende Kündigungsfrist still, ${anschlussBeendet}.`,
    );
  }
  const rueckfallErsteintritt = gegenprobe({ rueckfallErsteintritt: true });
  if (rueckfallErsteintritt) {
    offen(
      'Rückfall und neues Dienstjahr: Gerechnet ist die längere Sperrfrist des neuen Dienstjahrs (90 bzw. 180 Tage, Art. 336c Abs. 1 lit. b OR), abzüglich der für dieselbe Ursache schon bezogenen Tage. ' +
      `Danach ${folge(ergebnis)}. BGE 133 III 517 E. 3.3 entscheidet das für eine Arbeitsunfähigkeit, die ins neue Dienstjahr hinein andauert; für einen Rückfall nach einem Unterbruch ist es, soweit ersichtlich, nicht entschieden. ` +
      `Bleibt es bei der Sperrfrist des Dienstjahrs, in dem die Ursache zuerst auftrat, ${rueckfallErsteintritt}.`,
    );
  }
  const nurStillstand = gegenprobe({ nurStillstandAngerechnet: true });
  if (nurStillstand) {
    offen(
      'Anrechnung beim Dienstjahreswechsel: Gerechnet sind alle Sperrtage des früheren Dienstjahrs, zusammen höchstens 90 bzw. 180 Tage (Art. 336c Abs. 1 lit. b OR). ' +
      `Danach ${folge(ergebnis)}. BGE 133 III 517 E. 3.3 spricht von den Tagen, an denen die Kündigungsfrist stillstand. Zählen nur diese, ${nurStillstand}.`,
    );
  }
  return ergebnis;
}

// ─── Kündigung durch den Arbeitnehmer (Art. 336d OR) ──────────────────────

function kuendigungArbeitnehmer(input: SperrfristenInput): SperrfristenErgebnis {
  const kb = berechneKuendigungsfrist(input);
  const ereignisse = input.sperrereignisse ?? [];
  const mitVertretung = ereignisse.some((e) => e.typ === 'dienst_vorgesetzter');
  const eigene = ereignisse.some((e) => e.typ !== 'dienst_vorgesetzter');
  const rechenweg: Berechnungsergebnis['rechenweg'] = [{
    beschreibung: 'Sperrfristen-Prüfung (Art. 336d OR)',
    zwischenergebnis:
      'Art. 336c OR gilt nur für Arbeitgeberkündigungen. Der Arbeitnehmer darf nach Ablauf der Probezeit nicht kündigen, solange ein Vorgesetzter, ' +
      'dessen Funktionen er auszuüben vermag, oder der Arbeitgeber selbst wegen obligatorischen Militär-, Schutz- oder Zivildienstes verhindert ist und ' +
      'er dessen Tätigkeit übernehmen muss (Art. 336d Abs. 1 OR). ' +
      (kb.istProbezeit && mitVertretung ? 'Der Zugang liegt in der Probezeit: Die Sperrfrist gilt noch nicht.'
        : mitVertretung ? 'Ein solcher Dienst ist erfasst.' : 'Ein solcher Dienst ist nicht erfasst: keine Sperrfrist, kein Unterbruch.') +
      (eigene ? ' Eigene Krankheit, Unfall oder Dienstpflicht lösen bei der Kündigung durch den Arbeitnehmer keine Sperrfrist aus; sie können aber die Probezeit verlängern (Art. 335b Abs. 3 OR).' : ''),
    normen: [N_336c_1, N_336d],
  }, ...kb.ergebnis.rechenweg];
  // RL-16: Warnungen der Kündigungsfrist (z. B. Art. 335b Abs. 2, 335c Abs. 2
  // OR) erreichen das Formular nur über dieses Ergebnis — vorher verloren.
  const annahmen = [...kb.ergebnis.annahmen];
  const warnungen = [...kb.ergebnis.warnungen];
  const offeneRechtsfragen: string[] = [];
  const basis = {
    rechenweg, annahmen, warnungen,
    normverweise: [N_336c_1, N_336d, ...kb.ergebnis.normverweise],
    zugangISO: input.zugangKuendigung,
  };
  if (kb.istProbezeit || !mitVertretung) {
    return {
      ...basis, status: 'ok',
      beendigungISO: kb.beendigungsdatum ? iso(kb.beendigungsdatum) : undefined,
      ergebnis: kb.ergebnis.ergebnis + (kb.istProbezeit
        ? ' (Keine Sperrfrist in der Probezeit.)'
        : ' (Keine Sperrfrist: kein Dienst eines Vorgesetzten oder des Arbeitgebers nach Art. 336d OR erfasst.)'),
    };
  }

  const zugang = formatDatum(parseISO(input.zugangKuendigung));
  const endeOhne = kb.beendigungsdatum!;
  const r = rechne336d(input, kb, true);
  annahmen.push('Der Arbeitnehmer kann die Funktionen des Vorgesetzten oder Arbeitgebers ausüben und muss dessen Tätigkeit während des Dienstes übernehmen (Art. 336d Abs. 1 OR); sonst gilt keine Sperrfrist.');
  const zeiten = r.zeiten.map((z) => `${formatDatum(z.von)} – ${formatDatum(z.bis)}`).join(', ');
  const mitWochen = r.zeiten.some((z) => z.vierWochen);
  const kopf = mitWochen
    ? `Sperrfrist: ${zeiten} (bei mehr als elf Tagen Dienst samt vier Wochen vorher und nachher, Art. 336c Abs. 1 lit. a OR)` : `Dienst: ${zeiten}`;
  rechenweg.push({
    beschreibung: r.nichtig
      ? 'Kündigung während der Sperrfrist (Art. 336d Abs. 2, 336c Abs. 2 OR)'
      : 'Unterbruch der Kündigungsfrist (Art. 336d Abs. 2, 336c Abs. 2 und 3 OR)',
    zwischenergebnis: r.nichtig
      ? `${kopf}. Der Zugang (${zugang}) fällt in diese Zeit: Die Kündigung ist NICHTIG und frühestens am ${formatDatum(r.neuAb!)} zu wiederholen.`
      : `${kopf}. Kündigungsfrist ${formatDatum(r.fristBeginn)} – ${formatDatum(endeOhne)}: ${r.hemmTage} Hemmungstage (samt Verlängerung). ` +
        (r.hemmTage > 0
          ? `Die Frist steht so lange still und endet am ${formatDatum(addDays(endeOhne, r.hemmTage))}` +
            (input.kuendigungsterminMonatsende ? `, verlängert auf das Monatsende: ${formatDatum(r.ende)}.` : '.')
          : 'Kein Unterbruch.'),
    normen: [N_336d, N_336c_2, N_336c_3],
  });

  const alt = rechne336d(input, kb, false);
  if (alt.nichtig !== r.nichtig || iso(alt.ende) !== iso(r.ende) || alt.neuAb?.getTime() !== r.neuAb?.getTime()) {
    const frage =
      'Dienst von mehr als elf Tagen: Gerechnet sind auch die vier Wochen vorher und nachher (Art. 336d Abs. 1 OR verweist auf Art. 336c Abs. 1 lit. a OR); danach ' +
      (r.nichtig
        ? `ist die Kündigung nichtig und frühestens am ${formatDatum(r.neuAb!)} zu wiederholen`
        : `endet das Arbeitsverhältnis am ${formatDatum(r.ende)}`) +
      '. Ob der Verweis diese Wochen umfasst, ist, soweit ersichtlich, nicht entschieden; die Bestimmung spricht von der Zeit der Verhinderung. Ist nur sie gesperrt, ' +
      (alt.nichtig
        ? `ist die Kündigung nichtig und frühestens am ${formatDatum(alt.neuAb!)} zu wiederholen.`
        : `endet das Arbeitsverhältnis am ${formatDatum(alt.ende)}.`);
    warnungen.push(frage);
    offeneRechtsfragen.push(frage);
  }

  const anzeige = {
    ...(offeneRechtsfragen.length > 0 ? { offeneRechtsfragen } : {}),
    sperrIntervalle: r.zeiten.map((z) => ({ von: iso(z.von), bis: iso(z.bis), typ: 'dienst_vorgesetzter' })),
    sperrtage: r.zeiten.map((z) => ({
      ereignis: z.ereignis, typ: 'dienst_vorgesetzter', vonISO: iso(z.von), bisISO: iso(z.bis),
      beansprucht: differenceInDays(z.bis, z.von) + 1,
    })),
  };
  if (r.nichtig) {
    return {
      ...basis, ...anzeige, status: 'nichtig',
      sperrfristEndeISO: iso(addDays(r.neuAb!, -1)),
      fruehesteNeueKuendigungISO: iso(r.neuAb!),
      ergebnis:
        `Kündigung NICHTIG – kein Beendigungsdatum. Der Zugang (${zugang}) fällt in ${mitWochen ? 'die Sperrfrist wegen des Dienstes' : 'den Dienst'} eines Vorgesetzten oder des Arbeitgebers, dessen Tätigkeit der Arbeitnehmer übernehmen muss (Art. 336d OR). ` +
        `Sie ist frühestens am ${formatDatum(r.neuAb!)} mit ordentlicher Frist zu wiederholen.`,
    };
  }
  return {
    ...basis, ...anzeige, status: 'ok', beendigungISO: iso(r.ende), gehemmtTage: r.hemmTage,
    ergebnis: r.hemmTage > 0
      ? `Kündigung gültig. Kündigungsfrist gehemmt um ${r.hemmTage} Tage (Art. 336d OR). Beendigungsdatum nach Hemmung und Erstreckung: ${formatDatum(r.ende)}.`
      : kb.ergebnis.ergebnis + ' (Keine Hemmung; der Dienst nach Art. 336d OR liegt ausserhalb der Kündigungsfrist.)',
  };
}

function rechneSperrfristen(input: SperrfristenInput, lesart: Lesart): SperrfristenErgebnis {
  const { kuendigendePartei, sperrereignisse = [] } = input;

  const rechenweg: Berechnungsergebnis['rechenweg'] = [];
  const annahmen: string[] = [];
  const warnungen: string[] = [];

  // ─── C7: Arbeitnehmerkündigung ────────────────────────────────────────

  if (kuendigendePartei === 'arbeitnehmer') return kuendigungArbeitnehmer(input);

  // ─── Kündigungsfrist-Ergebnis holen ──────────────────────────────────

  const kb = berechneKuendigungsfrist(input);
  // RL-16: Kündigungsfrist-Warnungen durchreichen (vorher ausser im Pfad ohne
  // Ereignisse verloren) — seit RL-16b inkl. Probezeitverlängerung.
  warnungen.push(...kb.ergebnis.warnungen);

  if (kb.istProbezeit) {
    rechenweg.push({
      beschreibung: 'Sperrfristen-Prüfung (Art. 336c OR)',
      zwischenergebnis: 'Art. 336c OR gilt nicht während der Probezeit (Art. 335b OR). Beendigung nach 7-Tages-Frist.',
      normen: [N_336c_1, { artikel: 'Art. 335b OR', bemerkung: 'Probezeit' }],
    });
    rechenweg.push(...kb.ergebnis.rechenweg);
    return {
      ergebnis: kb.ergebnis.ergebnis,
      status: 'ok',
      rechenweg,
      annahmen: [...kb.ergebnis.annahmen],
      warnungen,
      normverweise: [N_336c_1],
      zugangISO: input.zugangKuendigung,
      beendigungISO: kb.beendigungsdatum ? iso(kb.beendigungsdatum) : undefined,
    };
  }

  if (sperrereignisse.length === 0) {
    rechenweg.push({
      beschreibung: 'Sperrfristen-Prüfung (Art. 336c OR)',
      zwischenergebnis: 'Keine Sperrereignisse angegeben. Keine Sperrfrist-Hemmung.',
      normen: [N_336c_1],
    });
    rechenweg.push(...kb.ergebnis.rechenweg);
    annahmen.push(...kb.ergebnis.annahmen);
    return {
      ...kb.ergebnis,
      rechenweg,
      zugangISO: input.zugangKuendigung,
      beendigungISO: kb.beendigungsdatum ? iso(kb.beendigungsdatum) : undefined,
    };
  }

  const vb     = parseISO(input.vertragsbeginn);
  const zugang = parseISO(input.zugangKuendigung);

  // ─── Sperrfrist-Intervalle berechnen (§1.3: Rückfall ohne eigene Frist) ───

  const intervalle: SperrfristIntervall[] = [];
  const sperrIntervalle: { von: string; bis: string; typ: string }[] = [];
  const sperrtage: NonNullable<SperrfristenErgebnis['sperrtage']> = [];
  // B2-Fix 10.6.2026: Wiederaufleben-Kandidaten (BGE 133 III 517, 2. Konstellation)
  const folgeKandidaten: (FolgeKandidat & { ereignis: number; typ: string })[] = [];
  // UI-06 / W-04 (Fachänderung 24.9.2026): Rückfall derselben Ursache → kein
  // neues Kontingent, aber Schutz aus dem REST des ursprünglichen Kontingents.
  // Grundlage ist der Wortlaut von Art. 336c Abs. 1 lit. b OR («während» der
  // Verhinderung, höchstens 30/90/180 Tage — Obergrenze je Ursache); BGE 120 II
  // 124 E. 3d/e entscheidet nur, dass Ereignisse «n'ayant aucun lien entre eux»
  // je eine NEUE Sperrfrist auslösen. Die Lesart ist gerichtlich nicht bestätigt
  // und wird im Ergebnis offengelegt. Vorher: Rückfall = null Schutz (V10: HOCH).
  // Ergänzung 25.12.2026: Das Kantonsgericht St. Gallen rechnet ebenso (BO.2016.47 vom
  // 9.6.2017, E. III.3: alle früheren Krankheitstage derselben Ursache zählen, auch vor der
  // Kündigung; es bleibt der Rest einer nicht vollständig konsumierten Sperrfrist).
  //
  // Dienstjahreswechsel beim Rückfall (Fachänderung 25.12.2026, RV-175): Massgebend ist das
  // Dienstjahr, in dem die Verhinderung besteht, nicht das der ersten Erkrankung. BGE 133
  // III 517 E. 3.3 verwirft das Abstellen auf den Beginn der Verhinderung (das Gesetz nenne
  // ihn nicht) und gibt bei andauernder Verhinderung 90 bzw. 180 Tage unter Anrechnung.
  // Für den Rückfall ist das nicht entschieden; die andere Lesart steht als Gegenergebnis
  // beim Ergebnis. Vorher galt das Kontingent der ersten Erkrankung: Wer zwischendurch
  // arbeitete, hatte weniger Schutz als bei durchgehender Krankheit.
  // Konto je Ursprungsereignis (Index): bezogene Tage, Kontingent, Dienstjahr am Ersteintritt.
  const konten = new Map<number, { bezogen: number; kontingent: number; kontingentErsteintritt: number; dj: number; sperrzeiten: Iv[] }>();
  const wurzelVon = new Map<number, number>(); // Ereignis-Index → Index des Ursprungsereignisses
  let mitRueckfall = false;
  // RV-68: Art. 336c Abs. 1 OR gilt erst «nach Ablauf der Probezeit» — der
  // Rechenweg darf für Tage davor keinen Schutz behaupten (Zahlen unverändert).
  const pzEnde = kb.probezeitEndeDatum;
  const probezeitSatz = (von: Date) => (pzEnde && !isAfter(von, pzEnde)
    ? ` Bis zum Ende der Probezeit (${formatDatum(pzEnde)}) besteht kein Kündigungsschutz (Art. 336c Abs. 1 OR).`
    : '');
  // Verhinderungen ganz in der Probezeit verbrauchen nichts: Das Kündigungsverbot gilt noch nicht.
  const verbrauchtNichts = (bis: string) => !lesart.probezeitZaehlt && !!pzEnde && !isAfter(parseISO(bis), pzEnde);
  sperrereignisse.forEach((e, i) => {
    // Nur Krankheit/Unfall kennt einen Rückfall; ein nach Typwechsel stehen
    // gebliebener Bezug (Formular behält das Feld) darf z. B. eine Schwangerschaft
    // nicht um ihren Schutz bringen.
    const ref = e.typ === 'krankheit_unfall' ? e.gleicheUrsacheWieEreignis : null;
    if (ref != null) {
      const wurzel = Number.isInteger(ref) && ref >= 0 && ref < i ? wurzelVon.get(ref) : undefined;
      const konto = wurzel != null ? konten.get(wurzel) : undefined;
      if (wurzel != null && konto) {
        mitRueckfall = true;
        wurzelVon.set(i, wurzel);
        const vonEingabe = parseISO(e.von);
        const bisEingabe = parseISO(e.bis);
        const von = !lesart.probezeitZaehlt && pzEnde && !isAfter(vonEingabe, pzEnde) && isAfter(bisEingabe, pzEnde)
          ? addDays(pzEnde, 1) : vonEingabe;
        const djBeginn = berechneDienstjahr(vb, von);
        const kontingentBeginn = lesart.rueckfallErsteintritt
          ? konto.kontingentErsteintritt : Math.max(konto.kontingent, kontingentFuerDj(djBeginn));
        const restVorher = Math.max(0, kontingentBeginn - konto.bezogen);
        const nurProbezeit = verbrauchtNichts(e.bis); // kein Schutz, keine bezogenen Tage
        const zeiten = nurProbezeit ? [] : rueckfallSperrzeiten(von, bisEingabe, vb, kontingentBeginn, konto.bezogen, lesart);
        // Ab dem ersten Tag geschützt: gewöhnliche Sperrfrist. Erst ab einem Jahrestag: Die
        // Sperrfrist lebt auf wie bei andauernder Krankheit (Folgekandidat).
        const erste = zeiten.length > 0 && isEqual(zeiten[0].von, von) ? zeiten[0] : null;
        const bis = erste?.bis ?? von;
        const tage = erste ? differenceInDays(bis, von) + 1 : 0;
        const kontingent = erste?.kontingent ?? kontingentBeginn;
        const verbleibend = Math.max(0, kontingent - konto.bezogen - tage);
        const kopf =
          `Rückfall derselben Ursache wie Ereignis ${wurzel + 1}: kein neues Kontingent (BGE 120 II 124 E. 3d/e — nur voneinander ` +
          `unabhängige Ereignisse lösen je eine neue Sperrfrist aus). ` +
          (kontingentBeginn === konto.kontingent
            ? `Weiter gilt das Kontingent von Ereignis ${wurzel + 1} ` +
              `(${konto.kontingent} Tage; Ersteintritt im ${konto.dj}. DJ), davon vor diesem Rückfall noch ${restVorher} Tage offen.`
            : `Der Rückfall beginnt im ${djBeginn}. DJ: Es gilt dessen Kontingent von ${kontingentBeginn} Tagen unter Anrechnung der bezogenen Tage ` +
              `(vgl. BGE 133 III 517 E. 3.3), davon vor diesem Rückfall noch ${restVorher} Tage offen.`) +
          (kontingent === kontingentBeginn ? ''
            : ` Während des Rückfalls beginnt ein Dienstjahr mit längerer Sperrfrist: Es gelten ${kontingent} Tage unter Anrechnung der bezogenen Tage (vgl. BGE 133 III 517 E. 3.3).`);
        for (const z of zeiten) {
          if (z !== erste) {
            folgeKandidaten.push({
              ereignis: i + 1, typ: e.typ, von: z.von, bis: z.bis, jahrestag: z.von, dj: berechneDienstjahr(vb, z.von) - 1,
              zusatzTage: z.kontingent - z.bezogenVorher, neueMaxTage: z.kontingent, bezogen: z.bezogen,
              fruehere: [...konto.sperrzeiten], endeVerhinderung: bisEingabe,
            });
          }
          konto.sperrzeiten.push({ von: z.von, bis: z.bis });
          konto.kontingent = z.kontingent;
          konto.bezogen = z.bezogen;
        }
        if (tage > 0) {
          intervalle.push({
            von, bis, kontingent,
            beschreibung: `Rückfall Ereignis ${i + 1} aus dem Restkontingent von Ereignis ${wurzel + 1}`,
            normen: [N_336c_1, N_77],
          });
          sperrIntervalle.push({ von: iso(von), bis: iso(bis), typ: e.typ });
        }
        sperrtage.push({
          ereignis: i + 1, typ: e.typ,
          vonISO: tage > 0 ? iso(von) : e.von, bisISO: tage > 0 ? iso(bis) : e.bis,
          beansprucht: tage, kontingent, verbleibend, rueckfall: true,
        });
        rechenweg.push({
          beschreibung: `Sperrereignis ${i + 1} – ${e.typ}: Rückfall (gleiche Ursache wie Ereignis ${ref + 1})`,
          zwischenergebnis:
            kopf + ' ' +
            (tage > 0
              ? `Im Rückfall zählt jeder Tag der Verhinderung (der Anfangstag ist nur beim Ersteintritt ausgenommen, Art. 77 OR): ` +
                `Sperrfrist ${formatDatum(von)} – ${formatDatum(bis)} (${tage} Tage), danach verbleibend ${verbleibend} Tage.`
              : zeiten.length > 0
                ? `Das Kontingent ist aufgebraucht; ab dem Dienstjahreswechsel am ${formatDatum(zeiten[0].von)} lebt die Sperrfrist wieder auf.`
                : nurProbezeit ? 'Der Rückfall liegt ganz in der Probezeit und verbraucht keine Sperrtage.'
                : `Das Kontingent ist aufgebraucht — dieser Rückfall löst keinen Kündigungsschutz aus.`) +
            probezeitSatz(vonEingabe),
          normen: [N_336c_1, N_77],
        });
        warnungen.push(
          `Rückfall (Ereignis ${i + 1}, gleiche Ursache wie Ereignis ${ref + 1}): Gerechnet wird kein neues Kontingent, sondern der Rest ` +
          `(${kontingentBeginn} Tage, noch ${restVorher} offen). Diese Lesart stützt sich auf den Wortlaut von ` +
          `Art. 336c Abs. 1 lit. b OR (Schutz während der Verhinderung, höchstens ${kontingent} Tage je Ursache); so auch das Kantonsgericht St. Gallen ` +
          `(BO.2016.47 vom 9.6.2017, E. III.3). Höchstrichterlich bestätigt ist sie nicht — BGE 120 II 124 entscheidet nur, dass voneinander unabhängige Krankheiten oder Unfälle je eine neue Sperrfrist auslösen. ` +
          // RL-13 PR 2 (Gegenprüfung PR 1): die Zählweise gehört zur offengelegten Auslegung.
          `Teil derselben Lesart ist die Zählweise: Im Rückfall zählt jeder Tag der Verhinderung; der Anfangstag ist nur beim Ersteintritt ` +
          `nicht mitgezählt (Art. 77 OR), damit eine unterbrochene Krankheit nicht mehr Schutz erhält als dieselbe am Stück.`,
        );
        return;
      }
      // Bezug ungültig (kein früheres Krankheits-/Unfallereignis): nicht still
      // schutzlos lassen, sondern als eigenständige Ursache rechnen und offenlegen.
      warnungen.push(
        `Ereignis ${i + 1} ist als Rückfall von Ereignis ${ref + 1} erfasst, das kein früheres Krankheits- oder Unfallereignis ist — ` +
        `als eigenständige Ursache gerechnet (eigene Sperrfrist). Bitte die Angabe prüfen.`,
      );
    }
    const iv = berechneSperrfristIntervall(e, vb, lesart, pzEnde);
    if (iv.keinSchutz) {
      // Tatbestand greift nicht (Randfall-Fix 6.6.2026): kein Intervall, kein
      // Zähler-Eintrag mit negativen Tagen — nur der erklärende Schritt.
      sperrtage.push({ ereignis: i + 1, typ: e.typ, vonISO: e.von, bisISO: e.bis, beansprucht: 0 });
      rechenweg.push({
        beschreibung: `Sperrereignis ${i + 1} – ${e.typ} (Art. 336c Abs. 1 OR)`,
        zwischenergebnis: iv.beschreibung,
        normen: iv.normen,
      });
      return;
    }
    intervalle.push(iv);
    if (iv.folgeKandidat) folgeKandidaten.push({ ereignis: i + 1, typ: e.typ, ...iv.folgeKandidat });
    sperrIntervalle.push({ von: iso(iv.von), bis: iso(iv.bis), typ: e.typ });
    // Zähler: Krankheit nach Art.-77-Zählung (Anfangstag zählt nicht, daher
    // ohne +1 – deckungsgleich mit dem Kontingent); übrige Typen Kalendertage.
    const beansprucht = e.typ === 'krankheit_unfall'
      ? (verbrauchtNichts(e.bis) ? 0 : differenceInDays(iv.bis, iv.von) + (lesart.ersterTagZaehlt || iv.von > parseISO(e.von) ? 1 : 0))
      : differenceInDays(iv.bis, iv.von) + 1;
    sperrtage.push({
      ereignis: i + 1, typ: e.typ, vonISO: iso(iv.von), bisISO: iso(iv.bis),
      beansprucht,
      kontingent: iv.kontingent,
      verbleibend: iv.kontingent != null ? Math.max(0, iv.kontingent - beansprucht) : undefined,
    });
    // UI-06: Konto für spätere Rückfälle derselben Ursache eröffnen.
    if (e.typ === 'krankheit_unfall' && iv.kontingent != null) {
      wurzelVon.set(i, i);
      const f = iv.folgeKandidat;
      konten.set(i, {
        // Am Jahrestag auflebende Tage sind bezogen, wie bei einer Krankheit am Stück.
        bezogen: f?.bezogen ?? beansprucht, kontingent: f?.neueMaxTage ?? iv.kontingent,
        kontingentErsteintritt: iv.kontingent, dj: berechneDienstjahr(vb, iv.von),
        sperrzeiten: [{ von: iv.von, bis: iv.bis }, ...(f ? [{ von: f.von, bis: f.bis }] : [])],
      });
    }
    rechenweg.push({
      beschreibung: `Sperrereignis ${i + 1} – ${e.typ} (Art. 336c Abs. 1 OR)`,
      zwischenergebnis: iv.beschreibung + probezeitSatz(e.typ === 'krankheit_unfall' ? parseISO(e.von) : iv.von),
      normen: iv.normen,
    });
  });

  warnungen.push(
    'Sperrfrist (Art. 336c OR) und Lohnfortzahlung (Art. 324a OR) sind voneinander unabhängig. Eine Sperrfrist bedeutet nicht automatisch Lohnfortzahlung in gleicher Dauer (Art. 336c N 2; BGE 115 V 437, zu verifizieren).',
  );

  // ─── C2: Kündigung WÄHREND Sperrfrist → nichtig (Stichtag = Zugang) ───

  const sperrzeiten: Iv[] = [...intervalle, ...(lesart.auflebenNurStillstand ? [] : folgeKandidaten)];
  // Zeitstrahl und Zähler: am Jahrestag aufgelebte Tage mit dem Kontingent des neuen
  // Dienstjahrs, bezogene Tage angerechnet.
  const auflebenZeigen = (f: (typeof folgeKandidaten)[number]) => {
    sperrIntervalle.push({ von: iso(f.von), bis: iso(f.bis), typ: f.typ });
    const zaehler = sperrtage.find((s) => s.ereignis === f.ereignis);
    if (zaehler && zaehler.kontingent != null) {
      zaehler.kontingent = f.neueMaxTage;
      zaehler.beansprucht += differenceInDays(f.bis, f.von) + 1; // der Jahrestag zählt mit
      zaehler.verbleibend = Math.max(0, f.neueMaxTage - f.bezogen);
    }
  };
  const waehrendSperrfrist = sperrzeiten.find((iv) => istInIntervall(zugang, iv.von, iv.bis));

  if (waehrendSperrfrist) {
    // Audit 5.6.2026: Massgeblich für die Wiederholung ist das Ende der
    // GESAMTEN geschlossenen Sperrzeit – überlappende oder unmittelbar
    // anschliessende Sperrfristen weiterer Ereignisse werden vereinigt
    // (gleiche unionIntervalle-Logik wie im Hemmungspfad). Sonst fiele die
    // «frühestens»-Empfehlung mitten in die nächste Sperrfrist und die
    // wiederholte Kündigung wäre erneut nichtig.
    const unionAlle = unionIntervalle(sperrzeiten.map((iv) => ({ von: iv.von, bis: iv.bis })));
    const geschlossen = unionAlle.find((iv) => istInIntervall(zugang, iv.von, iv.bis)) ?? waehrendSperrfrist;
    const fruehesteNeue = addDays(geschlossen.bis, 1); // frühestens nach Ablauf der gesamten Sperrzeit
    if (!lesart.auflebenNurStillstand) {
      folgeKandidaten.filter((f) => istInIntervall(f.von, geschlossen.von, geschlossen.bis)).forEach((f) => {
        auflebenZeigen(f);
        rechenweg.push({
          beschreibung: 'C2a – Sperrfrist lebt am Dienstjahres-Jahrestag wieder auf (Art. 336c Abs. 1 lit. b OR)',
          zwischenergebnis:
            `Die Sperrfrist des Ereignisses ${f.ereignis} war vor dem Jahrestag (${formatDatum(f.jahrestag)}) aufgebraucht, die Arbeitsunfähigkeit dauert an: ` +
            `Es gilt die Sperrfrist des ${f.dj + 1}. Dienstjahrs (${f.neueMaxTage} Tage) unter Anrechnung der bezogenen Tage, gekappt auf das Ende der Arbeitsunfähigkeit: ` +
            `${formatDatum(f.von)} – ${formatDatum(f.bis)} (vgl. BGE 133 III 517 E. 3.3, zweite Konstellation).`,
          normen: [N_336c_1, N_336c_2],
        });
      });
    }
    const anschlussHinweis = isAfter(geschlossen.bis, waehrendSperrfrist.bis)
      ? ` Dabei ist die unmittelbar anschliessende weitere Sperrfrist (bis ${formatDatum(geschlossen.bis)}) berücksichtigt.`
      : '';
    rechenweg.push({
      beschreibung: 'C2 – Kündigung während Sperrfrist → NICHTIG (Art. 336c Abs. 2 OR)',
      zwischenergebnis:
        `Zugang der Kündigung (${formatDatum(zugang)}) fällt in die Sperrfrist ${formatDatum(waehrendSperrfrist.von)} – ${formatDatum(waehrendSperrfrist.bis)}. ` +
        `Die Kündigung ist NICHTIG (sie entfaltet keine Wirkung). Das Arbeitsverhältnis dauert fort. ` +
        `Die Kündigung muss nach Ablauf der Sperrfrist (Ende der geschützten Verhinderung), also frühestens am ${formatDatum(fruehesteNeue)}, ` +
        `unter Einhaltung der ordentlichen Kündigungsfrist wiederholt werden.${anschlussHinweis}`,
      normen: [N_336c_2],
      rechtsprechung: [rechtsprechung('BGE_134_III_354')],
    });
    return {
      ergebnis:
        `Kündigung NICHTIG – kein Beendigungsdatum. Der Zugang (${formatDatum(zugang)}) liegt in der Sperrfrist ` +
        `(${formatDatum(waehrendSperrfrist.von)} – ${formatDatum(waehrendSperrfrist.bis)}); die Kündigung entfaltet keine Wirkung und das Arbeitsverhältnis besteht weiter. ` +
        `Sie ist nach Ablauf der Sperrfrist/Verhinderung – frühestens am ${formatDatum(fruehesteNeue)} – mit ordentlicher Frist zu wiederholen.` +
        (mitRueckfall ? RUECKFALL_VORBEHALT : ''),
      status: 'nichtig',
      rechenweg,
      annahmen,
      warnungen,
      normverweise: [N_336c_1, N_336c_2],
      zugangISO: input.zugangKuendigung,
      sperrfristEndeISO: iso(geschlossen.bis),
      fruehesteNeueKuendigungISO: iso(fruehesteNeue),
      sperrIntervalle,
      sperrtage,
    };
  }

  // ─── §1.1: Hemmung anhand der RÜCKGERECHNETEN Kündigungsfrist ────────

  rechenweg.push(...kb.ergebnis.rechenweg);
  annahmen.push(...kb.ergebnis.annahmen);

  const ende_ungehemmt = kb.beendigungsdatum!; // Endtermin aus Modul B (inkl. Art.-335c-III-Resttage)
  // Rückrechnung vom Endtermin (BGE 134 III 354 E. 2.2/3.3, BGE 115 V 437; abweichend
  // BGE 131 III 467, in BGE 134 III 354 als nicht massgebend klargestellt).
  // B1-Folgefix 10.6.2026: Anker der Rückrechnung ist der ORDENTLICHE Endtermin
  // (ohne Vaterschafts-Resttage) — sonst rutscht das hemmbare Fenster um die
  // Resttage nach hinten und frühe Sperrgründe gingen verloren; das Fenster
  // endet aber am verlängerten Endtermin.
  // RL-16 / S3b-a: halber Monat = 15 Tage, zuletzt gezählt (Art. 77 Abs. 1
  // Ziff. 3 OR) → in der Rückrechnung zuerst abgezogen; subMonths(…, 0,5)
  // rechnete vorher einen ganzen Monat zurück.
  // RV-44 (25.12.2026, deklarierte Fachänderung): `beginn_frist` ist der ERSTE Tag
  // der Frist. Monatsende: vom Folgetag des Endtermins zurück — 30.9., 1 Monat →
  // 1.9.; 28.2., 2 Monate → 1.1. Beleg: BGE 119 II 449 E. 2b — 3 Monate auf den
  // 30.6.1992 laufen «du 1er avril au 30 juin 1992», nicht ab 31.3. Vorher ab dem
  // Endtermin selbst: subMonths klemmt am kürzeren Monat (30.9. → 30.8., 28.2. →
  // 28.12.), das Fenster begann 1–3 Tage zu früh und eine vor der Frist beendete
  // Verhinderung konnte das Ende um einen Monat verschieben.
  // Freies Datum: die Frist läuft ab dem Tag nach dem Zugang (Art. 77 OR).
  const beginn_frist = input.kuendigungsterminMonatsende
    ? subFristMonate(startOfDay(addDays(kb.ordentlichesEndeDatum ?? ende_ungehemmt, 1)), kb.fristMonate)
    : addDays(zugang, 1);

  annahmen.push(
    `Hemmung nach Rückrechnungsprinzip: massgeblich ist die rückgerechnete Kündigungsfrist ` +
    `(${formatDatum(beginn_frist)} – ${formatDatum(ende_ungehemmt)}), nicht das Fenster ab Zugang (${formatDatum(zugang)}). ` +
    `Ein Sperrgrund zwischen Zugang und Fristbeginn löst keine Hemmung aus (Art. 336c N 7, abweichende Lehre vorhanden).`,
  );

  rechenweg.push({
    beschreibung: 'C3 – Rückgerechnete Kündigungsfrist (Art. 335c Abs. 1 i.V.m. Art. 336c Abs. 2 OR)',
    zwischenergebnis:
      `Endtermin (ungehemmt): ${formatDatum(ende_ungehemmt)}. Frist ${kb.fristMonate} Monat/e rückgerechnet → ` +
      `hemmbares Fenster ${formatDatum(beginn_frist)} – ${formatDatum(ende_ungehemmt)}. ` +
      `Sperrgründe zwischen Zugang (${formatDatum(zugang)}) und Fristbeginn werden NICHT gehemmt.`,
    normen: [N_335c_1, N_336c_2],
    rechtsprechung: [rechtsprechung('BGE_134_III_354'), rechtsprechung('BGE_115_V_437'), rechtsprechung('BGE_131_III_467')],
  });

  // Gegenprobe zur Anrechnung am Jahrestag (wirkt nur, wo die erste Sperrfrist
  // ganz oder teilweise vor dem Beginn der Kündigungsfrist lag).
  if (lesart.nurStillstandAngerechnet) {
    folgeKandidaten.forEach((f) => {
      const still = Math.min(f.neueMaxTage - f.zusatzTage,
        f.fruehere.reduce((n, z) => n + intervallSchnittTage({ von: beginn_frist, bis: z.bis }, z), 0));
      const max = addDays(f.jahrestag, f.neueMaxTage - still - 1);
      f.bis = isBefore(f.endeVerhinderung, max) ? f.endeVerhinderung : max;
    });
  }

  // §1.3: Union der Sperrfrist-Intervalle bilden, dann mit dem Fenster schneiden.
  // Bug-Check 10.6.2026 (HOCH, deklarierte fachliche Änderung): Das Fenster
  // wächst mit — jede Hemmung verlängert die LAUFENDE Kündigungsfrist
  // (Art. 336c Abs. 2 OR: Frist steht still und läuft danach weiter); eine
  // neue Sperrfrist innerhalb der verlängerten Frist hemmt erneut. Vorher wurde nur das
  // ungehemmte Fenster geschnitten — eine zweite Arbeitsunfähigkeit in der
  // verlängerten Frist blieb wirkungslos (zu frühes Beendigungsdatum).
  // B2-Fix 10.6.2026: Die Wiederaufleben-Kandidaten laufen in der Union mit —
  // schneiden sie das (iterativ verlängerte) Fenster nicht, bleiben sie
  // wirkungslos (genau die Bedingung «Kündigungsfrist läuft am Jahrestag noch»).
  const union = unionIntervalle([
    ...intervalle.map((iv) => ({ von: iv.von, bis: iv.bis })),
    ...folgeKandidaten.map((f) => ({ von: f.von, bis: f.bis })),
  ]);

  // Art. 336c Abs. 2 OR: Der Ablauf der Frist wird «unterbrochen und erst nach
  // Beendigung der Sperrfrist fortgesetzt». Beginnt ein Abschnitt, bevor die (schon
  // verlängerte) Frist abgelaufen ist, steht sie darum bis zu seinem letzten Tag still.
  // Die Abschnitte sind sortiert und überschneiden sich nicht: ein Durchgang genügt,
  // ohne Obergrenze. Bis 25.12.2026 lief hier eine Schleife mit höchstens 24 Runden;
  // bei einer Erkrankung am letzten Tag der Frist zählten so nur 24 statt 181 Tage (RV-160).
  let totalHemmungTage = 0;
  let fensterBis = ende_ungehemmt;
  for (const piece of union) {
    if (isAfter(piece.von, fensterBis)) break;
    totalHemmungTage += intervallSchnittTage({ von: beginn_frist, bis: piece.bis }, piece);
    fensterBis = addDays(ende_ungehemmt, totalHemmungTage);
  }
  // B2-Fix 10.6.2026: wirksame Wiederaufleben-Kandidaten rapportieren —
  // erklärender Schritt, Zeitstrahl-Intervall und Sperrtage-Zähler.
  folgeKandidaten.forEach((f) => {
    const schnitt = intervallSchnittTage({ von: beginn_frist, bis: fensterBis }, { von: f.von, bis: f.bis });
    if (schnitt === 0) return;
    auflebenZeigen(f);
    rechenweg.push({
      beschreibung: `C3a – Erneuter Unterbruch am Dienstjahres-Jahrestag (Art. 336c Abs. 1 lit. b und Abs. 2 OR)`,
      zwischenergebnis:
        `Die Sperrfrist des Ereignisses ${f.ereignis} war vor dem Jahrestag aufgebraucht, die Arbeitsunfähigkeit dauert an ` +
        `und die Kündigungsfrist wirkt über den Dienstjahreswechsel (${formatDatum(f.jahrestag)}) hinaus: Die Frist wird am Jahrestag ` +
        `erneut unterbrochen — es gilt die Sperrfrist des ${f.dj + 1}. Dienstjahrs (${f.neueMaxTage} Tage) unter Anrechnung der bezogenen Tage, ` +
        `d. h. bis zu ${f.zusatzTage} weitere Sperrtage ab und mit dem Jahrestag, gekappt auf das Ende der Arbeitsunfähigkeit: ` +
        `${formatDatum(f.von)} – ${formatDatum(f.bis)}. (BGE 133 III 517 E. 3.3, zweite Konstellation.)`,
      normen: [N_336c_1, N_336c_2],
    });
  });

  union.forEach((piece) => {
    const schnitt = intervallSchnittTage({ von: beginn_frist, bis: fensterBis }, piece);
    if (schnitt > 0) {
      rechenweg.push({
        beschreibung: 'C3 – Hemmung: Sperrfrist schneidet rückgerechnete Kündigungsfrist',
        zwischenergebnis:
          `Sperrfrist-Abschnitt ${formatDatum(piece.von)} – ${formatDatum(piece.bis)} schneidet die (um bisherige Hemmungen verlängerte) Frist ` +
          `${formatDatum(beginn_frist)} – ${formatDatum(fensterBis)}: ${schnitt} Hemmungstage.`,
        normen: [N_336c_2],
      });
    }
  });

  if (totalHemmungTage === 0) {
    rechenweg.push({
      beschreibung: 'C3 – Hemmungsprüfung',
      zwischenergebnis: 'Keine Sperrfrist-Überschneidung mit der rückgerechneten Kündigungsfrist. Keine Hemmung.',
      normen: [N_336c_2],
    });
    return {
      ergebnis: kb.ergebnis.ergebnis + ' (Keine Sperrfrist-Hemmung; Sperrgrund ausserhalb der rückgerechneten Frist.)' +
        (mitRueckfall ? RUECKFALL_VORBEHALT : ''),
      status: 'ok',
      rechenweg,
      annahmen,
      warnungen,
      normverweise: [N_336c_1, N_336c_2, N_336c_3, N_335c_1, ...kb.ergebnis.normverweise],
      zugangISO: input.zugangKuendigung,
      beendigungISO: iso(ende_ungehemmt),
      gehemmtTage: 0,
      sperrIntervalle,
      sperrtage,
    };
  }

  rechenweg.push({
    beschreibung: 'Hemmung total',
    zwischenergebnis: `Gesamt Hemmungstage (Union, keine Doppelzählung): ${totalHemmungTage}. Endtermin vor Hemmung: ${formatDatum(ende_ungehemmt)}.`,
    normen: [N_336c_2],
  });

  // Endtermin nach Hemmung (vor Erstreckung)
  const beendigungNachHemmung = addDays(ende_ungehemmt, totalHemmungTage);

  // ─── §1.4 / C4: Erstreckung auf Endtermin (Monatsende) ───────────────

  // V1 Vereinheitlichung 10.6.2026: Monatsende-Erstreckung aus datumsUtils
  // (EINE Quelle, identische date-fns-Semantik — byte-golden).
  const eoM = letzerTagDesMonats(beendigungNachHemmung);
  const beendigungEndgueltig =
    input.kuendigungsterminMonatsende && !isEqual(beendigungNachHemmung, eoM)
      ? eoM
      : beendigungNachHemmung;

  rechenweg.push({
    beschreibung: 'C4 – Erstreckung auf Kündigungstermin (Art. 336c Abs. 3 OR)',
    zwischenergebnis:
      `Nach Hemmung: ${formatDatum(beendigungNachHemmung)}.` +
      (input.kuendigungsterminMonatsende && !isEqual(beendigungNachHemmung, eoM)
        ? ` Kein Monatsende → Erstreckung auf ${formatDatum(beendigungEndgueltig)}.`
        : ` Bereits Monatsende → keine weitere Erstreckung.`) +
      ` Eine neue Arbeitsunfähigkeit in der Erstreckungsphase löst keine neue Sperrfrist aus (BGE 124 III 474, zu verifizieren).`,
    normen: [N_336c_3],
    rechtsprechung: [rechtsprechung('BGE_124_III_474')],
  });

  warnungen.push(
    'Rückfall derselben Krankheit/desselben Unfalls löst keine neue Sperrfrist aus (BGE 120 II 124, zu verifizieren).',
  );

  return {
    ergebnis:
      `Kündigung gültig. Kündigungsfrist gehemmt um ${totalHemmungTage} Tage. ` +
      `Beendigungsdatum nach Hemmung und Erstreckung: ${formatDatum(beendigungEndgueltig)}.` +
      (mitRueckfall ? RUECKFALL_VORBEHALT : ''),
    status: 'ok',
    rechenweg,
    annahmen,
    warnungen,
    normverweise: [N_336c_1, N_336c_2, N_336c_3, N_335c_1, ...kb.ergebnis.normverweise],
    zugangISO: input.zugangKuendigung,
    beendigungISO: iso(beendigungEndgueltig),
    gehemmtTage: totalHemmungTage,
    sperrIntervalle,
    sperrtage,
  };
}
