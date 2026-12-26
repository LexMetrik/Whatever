// ─── Bekannte Fehler je Werkzeug — EINE Quelle (§5, §8; ROADMAP JETZT 3 WARNHINWEIS) ──
//
// Werkzeuge, deren Ergebnis laut `plan/FEHLERBESTAND.md` Bereich 5 belegt falsch
// sein kann, zeigen beim Ergebnis (ErgebnisBlock), im PDF, in der Kopie und im
// Kalendereintrag den Hinweis «Bekannter Fehler – Ergebnis nicht verwenden».
// Schlüssel = Karten-id aus dem Katalog (`startseiteConfig`), Wert = die
// betroffenen Fehlerbestand-Zeilen in Klartext. Keine Rechtslogik (§3): die
// Liste ändert kein Ergebnis, sie legt nur offen.
//
// AUSWAHL (Bau 11.10.2026, offengelegt): Zeile mit Kl. R, «offen? ja», kein
// offener Entscheid Davids, Klartext nennt ein falsches oder fehlendes
// Ergebnis (Betrag, Datum, Verdikt, Quote) — nicht bloss ein Zitat, einen
// fehlenden Hinweis oder eine Vorlage; Werkzeug über die Spalte «Ort» bzw.
// die Engine, die es speist (geteilte Engines: alle Konsumenten).
//
// ENTFERNEN (JETZT 4 RECHTSLOGIK): ist ein Fehler behoben, die Zeile hier
// löschen; ist die Liste eines Werkzeugs leer, den Schlüssel löschen. Der
// Rahmen (`BekannteFehlerRahmen`) auf der Seite darf stehen bleiben — ohne
// Eintrag zeigt er nichts.

export interface BekannterFehler {
  /** Zeilen-ID in `plan/FEHLERBESTAND.md` (Teil A, Bereich 5). */
  fb: string;
  /** Klartext für Nutzer: was ist falsch. Zahlen wortgleich aus der FB-Zeile. */
  text: string;
}

export const BEKANNTER_FEHLER_TITEL = 'Bekannter Fehler – Ergebnis nicht verwenden';
export const BEKANNTER_FEHLER_SATZ =
  'Für dieses Werkzeug sind falsche Ergebnisse belegt, die noch nicht behoben sind. '
  + 'Ob die eigene Eingabe betroffen ist, lässt sich nicht sicher ausschliessen.';

export const BEKANNTE_FEHLER: Readonly<Record<string, readonly BekannterFehler[]>> = {
  lohnfortzahlung: [
    { fb: 'RV-282', text: 'Betroffen ist nur der Franken-Betrag der Lohnfortzahlung («Geldminimum» im Rechenweg, nur mit Monatslohn), nicht die Daten und nicht die Dauer: Er nennt nur den ersten Kredit, auch wenn mehrere Dienstjahre zahlen (Basel-Stadt, Monatslohn 6000, Eintritt 1.1.2020, krank 1.12.2020–31.12.2022: 4200 statt 28 200). Endet die Verhinderung oder das Arbeitsverhältnis früher oder sind schon Tage bezogen, nennt er trotzdem das ganze Budget statt den Lohn der bezahlten Tage (Eintritt 1.1.2024, krank 1.6.–10.6.2025: 12 000 statt 2000). Bei Unfall oder Dienst nennt er den vollen Lohn über die ganze Dauer, obwohl das Ergebnis darüber höchstens die Karenztage bzw. die Differenz zu 80 % nennt (Eintritt 1.1.2020, Unfall 1.6.–30.9.2025: 18 000).' },
    { fb: 'RV-285', text: 'Nur bei Teil-Arbeitsunfähigkeit: Die gestreckte Dauer der Lohnfortzahlung wird auf ganze Monate oder Wochen gerundet; letzter bezahlter Tag und «Geldminimum» passen darum nicht zusammen (Bern, 2. Dienstjahr, 80 %, Monatslohn 6000: 1 ÷ 0,8 = 1 Monat, gezeigt 6000 bei Lohnausfall 4800; Basel-Stadt, 3. Dienstjahr, 80 %: 2 ÷ 0,8 = 3 Monate, gezeigt 12 000 bei 14 400).' },
    { fb: 'RV-284', text: 'Nur bei Unfall, Dienst oder Schwangerschaft, wenn das Arbeitsverhältnis vor Beginn der Verhinderung endete: Neben «Kein Anspruch» steht trotzdem eine Zahlungspflicht, bei Unfall «Arbeitgeber trägt 80 % des Lohns für die 2 Karenztage».' },
  ],
};

/** Vereinigung über die Werkzeuge eines Ergebnisses (verschachtelte Rahmen), ohne Doppel. */
export function bekannteFehlerFuer(werkzeuge: readonly string[]): BekannterFehler[] {
  const gesehen = new Set<string>();
  const aus: BekannterFehler[] = [];
  for (const w of werkzeuge) {
    for (const f of BEKANNTE_FEHLER[w] ?? []) {
      const schluessel = `${f.fb}\u0000${f.text}`;
      if (gesehen.has(schluessel)) continue;
      gesehen.add(schluessel);
      aus.push(f);
    }
  }
  return aus;
}

/** Eine Zeile je Fehler, FB-ID in Klammern — für Anzeige, PDF, Kopie und Kalender. */
export const bekannterFehlerZeile = (f: BekannterFehler): string => `${f.text} (${f.fb})`;

/** Textblock für Kopie und Kalender: Titel, je Fehler eine Zeile, Leerzeile — leer ohne Fehler. */
export function bekannteFehlerTextblock(fehler: readonly BekannterFehler[]): string[] {
  return fehler.length ? [BEKANNTER_FEHLER_TITEL, ...fehler.map((f) => '– ' + bekannterFehlerZeile(f)), ''] : [];
}
