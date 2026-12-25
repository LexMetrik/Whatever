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
  /** Betrifft nur die Einzelseite, nicht das im Tagerechner eingebettete Formular. */
  nurEinzelseite?: boolean;
}

export const BEKANNTER_FEHLER_TITEL = 'Bekannter Fehler – Ergebnis nicht verwenden';
export const BEKANNTER_FEHLER_SATZ =
  'Für dieses Werkzeug sind falsche Ergebnisse belegt, die noch nicht behoben sind. '
  + 'Ob die eigene Eingabe betroffen ist, lässt sich nicht sicher ausschliessen.';

const STAFFEL: BekannterFehler = {
  fb: 'RV-18',
  text: 'Staffeltarife mit Höchstbetrag oder Rundung werden falsch gerechnet (Deckel und Rundung).',
};

const ADRESSE_WECHSELT = 'Neuladen: Sind auf dieser Seite das Formular und «Ereignis-Fristen» beide ausgefüllt, nennt die Adresse '
  + 'abwechselnd nur die Angaben des einen. ';
const NEULADEN: BekannterFehler = {
  fb: 'RV-156', nurEinzelseite: true,
  text: ADRESSE_WECHSELT + 'Nach dem Neuladen kann das Formular ein Beispieldatum, weitere Vorgabewerte und den Kanton aus den '
    + '«Ereignis-Fristen» zeigen; wer nur das Datum neu eingibt, rechnet mit den Feiertagen des falschen Kantons. Umgekehrt ebenso. '
    + 'Vermeiden: den Stand mit «Link teilen» sichern oder nach dem Neuladen alle Angaben prüfen, auch den Kanton.',
};

export const BEKANNTE_FEHLER: Readonly<Record<string, readonly BekannterFehler[]>> = {
  'notariat-grundbuch': [
    STAFFEL,
    { fb: 'RV-82', text: '«Weitere Geschäftsarten» FR, VD, VS, JU, NE nicht abgebildet.' },
  ],
  prozesskosten: [
    STAFFEL,
    { fb: 'RV-21', text: 'Gerichtskosten SG, AR und AI: Im vereinfachten Verfahren und im Rechtsmittelverfahren, in AR auch im summarischen Verfahren, ist die Erhöhung der Obergrenze über CHF 50’000 Streitwert nicht eingerechnet.' },
    { fb: 'RV-22', text: 'Vereinfachtes und summarisches Verfahren sowie Rechtsmittel: Nur BE, LU, UR, SZ, OW, AR, AI, SG und GR sind auf eigene kantonale Tarife nachgeprüft, in VS nur das Rechtsmittelverfahren. In den übrigen Kantonen wird, wo der Rechner abweicht, ein Faktor auf den ordentlichen Tarif gerechnet; ob das stimmt, ist noch nicht nachgeprüft. Für die Handelsgerichte BE und SG zeigt der Rechner den ordentlichen Tarif statt des eigenen.' },
    { fb: 'RV-131', text: 'VS, erste Instanz: Ohne Streitwert zeigt der Rechner im summarischen Verfahren eine Gerichtsgebühr von CHF 280–9600 statt CHF 90–4800 (Art. 18 LTar). Ohne Streitwert schlägt er auf Wunsch die MwSt. auf die Parteientschädigung, obwohl sie darin schon enthalten ist (Art. 27 Abs. 5 LTar). In Betreibungs- und Konkurssachen fehlt der eigene Rahmen der Parteientschädigung von CHF 250–3300 (Art. 33 LTar).' },
    { fb: 'RV-134', text: 'VS, Berufung im summarischen Verfahren: Geht es um Geld und endet das Verfahren nicht mit einem Endurteil, gilt für die Parteientschädigung CHF 440–4400 (Art. 32 Abs. 2, 34 und 35 Abs. 1 LTar). Der Rechner rechnet stattdessen nach dem Streitwert; der gezeigte Berufungsrahmen ist deshalb falsch: bei 2000 Streitwert CHF 220–560 (zu tief), bei 20 000 CHF 1160–1600 (zu eng), bei 1 Mio CHF 13 240–16 480 (zu hoch).' },
    { fb: 'RV-170', text: 'Gesamtkosten über den Instanzenzug: Der Rechner zählt die Schlichtung immer mit. Sie entfällt aber von Gesetzes wegen unter anderem im summarischen Verfahren, bei Klagen wegen Gewalt, Drohungen oder Nachstellungen, bei Kinderbelangen und in der Scheidung (Art. 198 ZPO). Der Gesamtbetrag ist dann um die Kosten der Schlichtung zu hoch (Beispiel ZH, Gewaltschutz, Streitwert CHF 50’000: CHF 420–615).' },
  ],
  streitwert: [
    { fb: 'RV-26', text: 'Streitwert wiederkehrender Leistungen nach Art. 51 Abs. 4 BGG falsch berechnet.' },
  ],
  'bgg-fristen': [
    { fb: 'RV-26', text: 'Streitwert wiederkehrender Leistungen nach Art. 51 Abs. 4 BGG falsch berechnet.' },
  ],
  zustaendigkeit: [
    { fb: 'RV-33', text: 'Bestimmung der Schlichtungsbehörde doppelt vorhanden, die beiden Fassungen weichen voneinander ab.' },
    { fb: 'RV-79', text: 'Zwischenentscheide: Rechtsmittel als «zulässig» ausgewiesen, obwohl Art. 92/93 BGG es einschränken.' },
  ],
  'schkg-fristen': [
    { fb: 'RV-63', text: 'Monats- und Jahresfristen: die Kachel «Fristbeginn» zeigt bei Ferienzustellung den letzten Ferientag statt des Fristbeginns.' },
    NEULADEN,
  ],
  'zpo-fristen': [NEULADEN],
  'erbrecht-fristen': [NEULADEN],
  mietrecht: [
    { fb: 'RV-06', text: 'Werte aus einem verlassenen Eingabe-Zweig gelangen ins Ergebnis (Kündigungstermine, Art. 266e OR).' },
    { fb: 'RV-33', text: 'Familienwohnung wird auch bei Geschäftsräumen angeboten (Art. 266m/n OR).' },
    { fb: 'RV-40', text: 'Bei verfehltem Termin nennt das Ergebnis einen falschen Ersatztermin.' },
  ],
  'kuendigung-sperrfristen': [
    { fb: 'RV-33', text: 'Fristen nach Art. 336b OR nur bei Kündigung durch die Arbeitgeberseite berechnet.' },
    { fb: 'RV-44', text: 'Sperrfrist: angezeigtes Hemmungsfenster weicht am Monatsende vom gerechneten ab (Beispiel: Anzeige 30.08.–30.09., gerechnet ab 31.08.).' },
    { fb: 'RV-156', nurEinzelseite: true, text: ADRESSE_WECHSELT + 'Nach dem Neuladen kann das Formular Beispielwerte statt der eigenen Angaben zeigen. '
      + 'Vermeiden: den Stand mit «Link teilen» sichern oder nach dem Neuladen alle Angaben prüfen.' },
  ],
  erbteilung: [
    { fb: 'RV-08', text: 'Stammesteilung über mehrere Generationen fehlt; Hinweis zu Art. 457 Abs. 3 ZGB nur bedingt.' },
    { fb: 'RV-29', text: 'Weitere offene Befunde der Erbteilung aus der Rechtslogik-Prüfung.' },
    { fb: 'RV-38', text: 'Überschuldeter Nachlass: negative Erb- und Pflichtteile ohne Warnung und ohne Hinweis auf die Ausschlagung (Art. 566 ZGB).' },
  ],
  gewaehrleistung: [
    { fb: 'RV-77', text: 'Verjährung bei Plänen (Art. 371 Abs. 2 OR, lit. b; 5 Jahre) ist nicht abgebildet.' },
  ],
  'verjaehrung-board': [
    { fb: 'RV-77', text: 'Gewährleistung: Verjährung bei Plänen (Art. 371 Abs. 2 OR, lit. b; 5 Jahre) ist nicht abgebildet.' },
  ],
};

/** Vereinigung über die Werkzeuge eines Ergebnisses (verschachtelte Rahmen), ohne Doppel. */
export function bekannteFehlerFuer(werkzeuge: readonly string[]): BekannterFehler[] {
  const gesehen = new Set<string>();
  const aus: BekannterFehler[] = [];
  for (const w of werkzeuge) {
    for (const f of BEKANNTE_FEHLER[w] ?? []) {
      if (f.nurEinzelseite && werkzeuge.includes('tagerechner')) continue;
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
