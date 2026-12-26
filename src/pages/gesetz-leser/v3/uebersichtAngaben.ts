import type { BrowseErlass } from '../../../lib/normtext/browse-typen';
import { standEtikett } from '../../../lib/normtext/international-extern';
import type { CurrencyEintrag, ErlassKopf } from '../../../lib/normtext/browse';
import type { ErlassTyp } from '../../../lib/normtext/register';
import { erfassungsgrad, type Erfassungsgrad } from '../../../lib/normtext/erfassungsgrad';
import { nichtKonsolidiertSatz, zaehlWort } from '../../../lib/normtext/erlassKopfText';
import { fassungslage } from '../../../lib/normtext/revisionen';
import type { KantonSystematik } from '../../../lib/normtext/systematik';
import type { GliederungsKennzahlen } from '../gliederungsModell';
import { AMTLICHE_FASSUNG, AMTLICHE_FASSUNG_AUFGEHOBEN } from '../../../lib/benennung';
import { formatiereDatum, kennungText, verifiziertesSachgebiet } from '../helpers';
import { teilerfassung, erlassOrgan } from '../erlassUebersichtDaten';
import { erlassArt, zaehlAnzahl, type BestimmungsWort } from './erlassAnsicht';
import { datumsAngabe } from './datumsForm';

// ═══ Übersichtsbox → Angaben (Auftrag David 17.8.2026, «orientiere dich an
//     fedlex») — die REINE Hälfte: WELCHE Angaben die Box trägt, als typisierte
// Zeilen; `./UebersichtBox` rendert nur (§3). Rein und deterministisch (§2),
// je Erlassart ohne Browser geprüft (`leser-v3-uebersicht.test.ts`).
//
// Von Fedlex übernommen: Label/Wert-Rhythmus, eine Zeile je Angabe, Sans für
// alles Meta, keine Doppelpunkte. Nicht übernommen: Karte und Rahmen
// (Design-Grundlage Kap. 8 Nr. 1).
//
// ARBEITSTEILUNG mit dem Titelblatt (`../parts/ErlassLeserKopf`), gemessen
// 17./18.8.2026 (Ä81/Ä97): die Box scrollt selbst weg, sie hält nichts fest.
//   Titelblatt = WELCHER Erlass, WIE AKTUELL, WO die amtliche Fassung.
//   Box        = WOHER er kommt und WIE er gebaut ist — der Steckbrief.
// Darum trägt die Box weder den Grundhinweis «massgeblich …», noch den
// Standausweis, noch die Fassungs-Kennung (Drift-Schlüssel, keine Auskunft).
// Die Datums-Kette Erlass vom → In Kraft seit → Stand bleibt bewusst doppelt:
// im Titelblatt «·»-Kette, hier Chronologie (Fedlex «Beschluss/Inkrafttreten»).
//
// W2·29-WERKBANK-LESER S2 (23.9.2026): Herleitungen und Messreihen dieser Datei
// gekürzt (420er-Deckel, §17-Rückbau). Wortlaut samt Belegen unverändert in der
// Git-Geschichte: `git show c9fc15513:src/pages/gesetz-leser/v3/uebersichtAngaben.ts`.

/** Eine Zeile der Label/Wert-Liste. `label` ist die Sprache, `id` der Anker. */
interface UebersichtZeile {
  /** Stabile Kennung für React-Key und Sonde — nie der Label-Text. */
  id: string;
  label: string;
  /** NIE leer: eine Zeile ohne Wert entsteht gar nicht (§8). */
  wert: string;
  /** Ziffern-Wert ⇒ `tabular-nums` (Design-Grundlage Kap. 2.3). */
  ziffern?: boolean;
}

/** Ein amtliches Ziel — getrennt von den Zeilen, weil ein Link kein Wert ist. */
interface UebersichtLink {
  id: string;
  label: string;
  href: string;
  /** «↗» verlässt die Seite, «⬇» liefert eine Datei; WO es steht, entscheidet
   *  die Darstellung (Ä110-Rest, `./UebersichtBox`). */
  zeichen: '↗' | '⬇';
}

export interface UebersichtsAngaben {
  /** Die EINE Zeile im Ruhezustand — «SR 312.0 · 480 Artikel». */
  ruhe: string;
  zeilen: UebersichtZeile[];
  links: UebersichtLink[];
  /** «nicht konsolidiert» im Wortlaut des Titelblatts (`nichtKonsolidiertSatz`,
   *  §5); das «⚠» setzt das UI `aria-hidden` davor (B3). Die Box zeigt es seit
   *  Ä81 nicht mehr — das Feld bleibt als Aussage über den Erlass. */
  warnung: string | null;
  /** Angekündigte oder bereits geltende neuere Fassung (`fassungslage`) — andere Aussage als `warnung`,
   *  beide können zugleich zutreffen. Seit Ä97 ebenfalls nur Titelblatt-Sache. */
  vorbehalt: string | null;
  /** §8-Sätze über die Grenzen der eigenen Erfassung. Leer ⇒ kein Block, statt
   *  «keine Einschränkungen» zu behaupten. */
  hinweise: string[];
}

export interface UebersichtsEingabe {
  erlass: BrowseErlass;
  /** Erlass-Kopf aus dem Struktur-Sidecar; `null` = noch nicht geladen (§8). */
  kopf: ErlassKopf | null;
  currency: CurrencyEintrag | undefined;
  erlassTyp: ErlassTyp | undefined;
  /** `null` = KEIN Snapshot (nur-live-link/pdf-embed) — keine Zahl statt Null. */
  anzahl: number | null;
  bestimmungsWort: BestimmungsWort;
  bestimmungsEtikettStatus: 'entwurf' | undefined;
  gliederungsTiefe: number;
  kennzahlen: GliederungsKennzahlen | null;
  kantonSys: Record<string, KantonSystematik>;
  kantonErlassAnzahl: number | null;
  nichtKonsolidiert: boolean;
  nichtKonsolidiertSeit: string | null;
  /** Das Struktur-Sidecar ist AUSGEFALLEN (Netz/5xx, BG-04) — dann sagt der Satz
   *  «keine amtliche Gliederung erfasst» etwas Falsches; die Ausfallzeile im
   *  Titelblatt trägt die Auskunft (§8). Fehlt = false. */
  strukturAusgefallen?: boolean;
}

/**
 * LexWork-PDF-Endpunkt (`…/versions/<id>/pdf_file[_with_annexes]`): liefert eine
 * DATEI (`Content-Disposition: attachment`) — gemessen 2.10.2026 an allen 8
 * Register-Quellen dieser Form (AR, FR, GR, LU, SG×3, VS).
 */
const PDF_DOWNLOAD = /\/pdf_file(?:_with_annexes)?(?:[?#]|$)/;
/**
 * Übrige PDF-Quellen: `….pdf` (SZ) und der TI-Endpunkt `…/pdfatto/…`. Sie liefern
 * `application/pdf` OHNE attachment (gemessen 2.10.2026, 7 von 7) — der Browser
 * ÖFFNET sie, statt zu laden. Also «(PDF)» im Etikett, aber kein ⬇-Versprechen.
 */
const PDF_INLINE = /\.pdf(?:[?#]|$)|\/pdfatto\//i;
const ladetPdfHerunter = (href: string): boolean => PDF_DOWNLOAD.test(href);
const istPdfQuelle = (href: string): boolean => ladetPdfHerunter(href) || PDF_INLINE.test(href);

/**
 * Die Ruhezeile «SR 312.0 · 480 Artikel». Der Stand fällt hier bewusst weg (er
 * sprengte die Zeile, 17.8.2026); fehlende Angaben entfallen ersatzlos. «SR»
 * nur, wo es zutrifft (`kennungText`, Ä75). `kennzahlen` optional: sie wählen
 * das Zähl-Substantiv bei Anhang-Dominanz (Fehlerbuch 29.8.2026, Rot-Beweis
 * `anhang-dominanz-ausspielungen.test.ts`); ohne sie bleibt das Basis-Wort.
 */
export function ruheZeile(
  erlass: Pick<BrowseErlass, 'ebene' | 'sr'>,
  anzahl: number | null,
  bestimmungsWort: BestimmungsWort,
  kennzahlen?: { artikelAnzahl: number; anhangArtikel: number } | null,
): string {
  return [
    kennungText(erlass),
    anzahl != null ? zaehlAnzahl(anzahl, bestimmungsWort, kennzahlen) : null,
  ].filter(Boolean).join(' · ');
}

/**
 * §8 · der Erfassungsgrad der kantonalen Sammlung als Satz. Eigene Funktion,
 * damit die Lage `vollstaendig` prüfbar ist (P3-1, 18.8.2026: ein Satz, der die
 * Stufe ignoriert, würde beim ersten Enumerations-Beleg still falsch). Klartext
 * statt interner Stufen-Wörter (Ä122).
 */
export function erfassungsgradSatz(grad: Erfassungsgrad): string {
  // `vollstaendig` entsteht NUR mit hinterlegtem Enumerations-Beleg.
  // Numerus (H5-B01): UR trägt genau 1 Erlass — «bisher 1 Erlasse» war falsch.
  if (grad.stufe === 'vollstaendig') {
    return grad.n === 1
      ? `Aus dem Kanton ${grad.kanton} ist der einzige Erlass der amtlichen Sammlung erfasst.`
      : `Aus dem Kanton ${grad.kanton} sind alle ${grad.n} Erlasse der amtlichen Sammlung erfasst.`;
  }
  return grad.n === 1
    ? `Aus dem Kanton ${grad.kanton} ist bisher 1 Erlass erfasst — der Bestand ist nicht vollständig.`
    : `Aus dem Kanton ${grad.kanton} sind bisher ${grad.n} Erlasse erfasst — der Bestand ist nicht vollständig.`;
}

/**
 * Erlass → Angaben der Übersichtsbox. Erlass-neutral: jede Zeile entsteht aus
 * dem Datenmodell und entfällt, wo der Erlass die Angabe nicht trägt — kein
 * `if (bund)`, keine leere Wertspalte (Fundament-Auflage 2, 16.8.2026).
 */
export function uebersichtsAngaben(e: UebersichtsEingabe): UebersichtsAngaben {
  const { erlass, kopf } = e;
  // §8: am GANZ aufgehobenen Erlass IST die Aufhebung die Aussage — keine
  // Konsolidierungs-Warnung, kein Vorbehalt, kein «geltende Fassung»-Name (B3/B5).
  const lebt = !erlass.aufgehoben;
  const zeilen: UebersichtZeile[] = [];

  // Erlassart (Ä108, `./erlassAnsicht.erlassArt`) — «Erlassart», weil «Art»
  // zugleich die Abkürzung für den Artikel ist.
  const art = erlassArt(erlass, e.erlassTyp);
  if (art) zeilen.push({ id: 'art', label: 'Erlassart', wert: art });
  // Erlassgeber aus der amtlichen Präambel; darf umbrechen (kein title-Ersatz, §8).
  const organ = erlassOrgan(kopf);
  if (organ) zeilen.push({ id: 'organ', label: 'Erlassgeber', wert: organ });

  // DIE DATUMS-KETTE (Ä80): beschlossen → in Kraft → Stand → (aufgehoben), die
  // Präposition im Etikett, nicht im Wert (`./datumsForm`, Ä74/P1-2).
  const datum = kopf?.erlassdatum ? datumsAngabe(kopf.erlassdatum) : null;
  if (datum) zeilen.push({ id: 'datum', ...datum });
  if (erlass.inkraftSeit) {
    zeilen.push({
      id: 'inkraft', label: 'In Kraft seit',
      wert: formatiereDatum(erlass.inkraftSeit), ziffern: true,
    });
  }
  // B8 (9.8.2026): zwei VD-Erlasse tragen `stand: ""` — dann keine Zeile.
  if (erlass.stand) {
    zeilen.push({ id: 'stand', label: standEtikett(erlass), wert: formatiereDatum(erlass.stand), ziffern: true });
  }
  if (erlass.aufgehoben) {
    zeilen.push({
      id: 'aufgehoben', label: 'Aufgehoben',
      wert: formatiereDatum(erlass.aufgehoben.seit), ziffern: true,
    });
  }

  // Aufbau — «Aufbau», nicht «Gliederung» (Ä10-Wächter: der Zonen-Name steht im
  // Blatt schon einmal); «N im Anhang» aus denselben Kennzahlen wie die Ruhezeile.
  const anhang = e.kennzahlen?.anhangArtikel ?? 0;
  const glied = [
    e.gliederungsTiefe > 0
      ? `${e.gliederungsTiefe} ${e.gliederungsTiefe === 1 ? 'Ebene' : 'Ebenen'}`
      : null,
    anhang > 0 ? `${anhang} im Anhang` : null,
  ].filter(Boolean).join(' · ');
  if (glied) zeilen.push({ id: 'aufbau', label: 'Aufbau', wert: glied, ziffern: true });

  // Sachgebiet — nur die KANTONALE, verifizierte Systematik (Platzhalter wie
  // «Bereich SAR» fallen weg, B9); Bundeserlasse tragen ihr Gebiet in der Overline.
  const gebiet = verifiziertesSachgebiet(erlass, e.kantonSys);
  const pfad = gebiet ? [gebiet.top, gebiet.sub].filter(Boolean).join(' › ') : '';
  if (pfad) zeilen.push({ id: 'gebiet', label: 'Sachgebiet', wert: pfad });

  // Amtliche Ziele — EIN Ziel, EIN Name (Ä110, `lib/benennung`).
  const links: UebersichtLink[] = [];
  if (erlass.quelleUrl) {
    // H4-B03: 15 Kantonserlasse führen `quelleUrl` auf ein PDF — «↗» allein
    // verspräche eine Webseite. Das Etikett nennt das PDF bei ALLEN 15 (8 LexWork-
    // Endpunkte + 3 SZ-`.pdf` + 4 TI-`pdfatto`, Zählung 2.10.2026 per jq auf
    // `public/normtext/register.json`); das Zeichen folgt dem Verhalten: ⬇ nur
    // beim LexWork-Endpunkt (lädt als Datei), ↗ bei SZ/TI (öffnet im Browser).
    // Damals (1.10.2026) erfasste der Nachweis nur die LexWork-Form (8 von 15).
    const name = lebt ? AMTLICHE_FASSUNG : AMTLICHE_FASSUNG_AUFGEHOBEN;
    links.push({
      id: 'quelle', zeichen: ladetPdfHerunter(erlass.quelleUrl) ? '⬇' : '↗',
      label: istPdfQuelle(erlass.quelleUrl) ? `${name} (PDF)` : name,
      href: erlass.quelleUrl,
    });
  }
  if (erlass.pdfUrl) {
    links.push({ id: 'pdf', zeichen: '⬇', label: 'Amtliches PDF', href: erlass.pdfUrl });
  }

  // §8 · was die Anzeige über ihre eigenen Grenzen weiss. Dass der Weg zur
  // amtlichen Fassung FEHLT, wird gesagt, nicht verschwiegen.
  const hinweise: string[] = [];
  if (links.length === 0) hinweise.push('Keine amtliche Quelle hinterlegt.');
  const beleg = teilerfassung(erlass.key);
  if (beleg) hinweise.push(`${beleg.befund} (geprüft ${formatiereDatum(beleg.geprueftAm)})`);
  const grad = erlass.kanton && e.kantonErlassAnzahl != null
    ? erfassungsgrad(erlass.kanton, e.kantonErlassAnzahl) : null;
  if (grad) hinweise.push(erfassungsgradSatz(grad));
  if (e.bestimmungsEtikettStatus === 'entwurf') {
    // H5-B02: dasselbe Zählwort wie die Ruhezeile (Anhang-Dominanz → «Einträge»),
    // sonst widerspricht der Satz der Zeile darüber.
    // «Einträge» ist unser Hilfswort (nie amtlich): dort KEINE Frage nach der
    // amtlichen Bezeichnung, sondern die ehrliche Auskunft, dass es keine ist.
    const wort = zaehlWort(e.bestimmungsWort, e.kennzahlen);
    hinweise.push(
      wort === 'Einträge'
        ? `Die Bestimmungen dieses Erlasses sind hier als «${wort}» gezählt — das ist ein Zählwort dieser Anzeige, keine amtliche Bezeichnung.`
        : `Die Bestimmungen dieses Erlasses sind hier als «${wort}» gezählt — ob das die amtliche Bezeichnung ist, ist noch nicht geprüft.`,
    );
  }
  if (e.kennzahlen && !e.kennzahlen.hatSidecar && !e.strukturAusgefallen) {
    hinweise.push('Für diesen Erlass ist keine amtliche Gliederung erfasst — die Leiste listet die Bestimmungen.');
  }

  return {
    ruhe: ruheZeile(erlass, e.anzahl, e.bestimmungsWort, e.kennzahlen),
    zeilen,
    links,
    warnung: lebt && e.nichtKonsolidiert ? nichtKonsolidiertSatz(e.nichtKonsolidiertSeit) : null,
    vorbehalt: fassungslage(erlass, e.currency)?.satz ?? null,
    hinweise,
  };
}
