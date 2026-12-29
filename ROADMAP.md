# LexMetrik — Bauplan

> Das *Wie* in `fahrplaene/` (eingefroren, `npm run fahrplan -- <datei> <§>`), Einzelbefunde in
> `plan/FEHLERBESTAND.md` (*FB*, IDs nur dort gültig; vor Behebung amtlich prüfen, §7). Budget/Kosten
> und Befunde mit Davids Frage oder Abnahme nur auf sein Wort.

1. **Form:** ZIEL mit Fortschrittszeile, FRISTEN (Kalendertermine, vor JETZT), JETZT ≤ 5, EINGANG ≤ 30 Zeilen, Zurückgestellt; Datei ≤ 15 KB.
2. **Ebenen** (David 7.10.); JETZT: E0 vor E1, Spur A und B je mindestens ein Platz.
   - **E0 Brandschutz:** nur was Nutzer oder Betrieb ausfallen lässt, still falsch auskunftet oder eine
     Frist < 30 Tage hat; eigene Werkzeuge/CI **nie**.
   - **E1·A Bundestext** (Hauptspur): A1 Fundament → A2 jedes Bundesgesetz → A3 Bundesrats-VO →
     A4 Departements-/Amts-VO; daneben Messlauf und Leser-Kernfehler. **E1·B falsche Rechtsergebnisse**
     (eigene Session): B1 Warnhinweis + Urteile → B2 Werkzeuge nach Schaden.
   - **Vorrang** (David 26.12. «Ja, umstellen»): nach zwei gelandeten Rechtslogik- oder Leser-PRs ist der nächste
     ein PR der Spur A; Vorhaben E1·B zählen immer, E0-, Bot- und Sicherheits-PRs sind frei.
   - **E3 Kleinkram** (Feinschliff, Design-Nachlauf, Doku): jede fünfte gelandete Korrektur, Davids
     Alltagsfunde zuerst. **E3·W** Werkzeug-Pflege nur, wenn sie den Bau nachweislich blockiert.
   - **E4 geparkt:** Kantone (Phase 2), Phase 3, Breitbild-Design, VPS, Impressum, Staatsverträge.
3. **EINGANG:** je Sache eine Zeile ≤ 200 Zeichen `- <Herkunft>: <Klartext> — <Ort>` unter ihrer Ebene.
   Über 30 Zeilen fällt die älteste E3/E3·W/E4-Zeile ohne Go und ohne «David» weg.

Der letzte PR eines Vorhabens streicht es aus JETZT (Termin: aus FRISTEN), erledigt FB-Zeilen (löschen oder PR-Nummer) und
führt die Fortschrittszeile nach.

## ZIEL

**Nordstern (David 7.8.):** «In einem Jahr eine wirklich tolle und funktionierende Webseite, die
von allen Juristen und Rechtsanwendern gerne und häufig genutzt wird.» **Produkt vor Prozess** (22.9.).

**Phasen (Mandat 14.9.):** 1 Bund fertig (läuft); 2 Kantone, nach gelandeter Phase 1; 3 Mehr als
Fedlex, nach gelandeter Phase 2.

**Phase 1 ist fertig, wenn** ein Schweizer Jurist **jedes** Bundesgesetz bei uns **vollständig**,
**strukturgleich** (Gliederung, Randtitel, Fussnoten, Schlusstitel, Anhänge, Tabellen) und **schneller
als auf Fedlex** liest (FAHRPLAN-BUND-FERTIG §0). **«Jedes»** = alle geltenden Landesrecht-Erlasse mit
deutscher Fassung, ~2150 (David 7.10.).

**Nicht jetzt:** E4, Reichweite/Domain (21.9.). «Geprüft» setzt nur David.

**Fortschritt** (bei uns/geltend; eröffnet jeden Abschlussbericht; nachführen, wer sie ändert):

> **7.10.2026:** Bundesgesetze 97/348 (dringliche 0/5) · VO der Bundesversammlung 0/25 · Bundesrats-VO
> 90/926 · Departements-VO 4/340 · Amts-VO 4/303 · **Landesrecht 202/2150** · falsche Rechtsergebnisse
> offen (FB Klasse A): Rechner/Vorlagen 37 belegt + 12 Verdacht, Urteile 1 + 4 neu (11.10., #1365) · Warnhinweis an 17 Rechnern (11.10., #1364)
> **26.12.2026:** Bestand unverändert (Materialien-Nachzug #1505) · ein Werkzeug trägt einen Warnhinweis (Lohnfortzahlung, nur
> Franken-Betrag: RV-282, RV-284, RV-285; #1503), am 25.12. morgens 11 · FB Bereich 5: 72 R-Zeilen (Zähler im Dateikopf; Klasse A nicht neu ausgezählt)

*Vier-Wochen-Prüfung, ausgewertet 26.12.:* Bundestext nicht gewachsen (202 seit 7.10.), A1 und A2 offen; darum FRISTEN und Vorrang-Regel.

*Zählung:* geltend = Fedlex-SPARQL 7.10. je Erlass-Typ (±2 %); bei uns = 231 Pins (`lesePins`):
202 Landesrecht, 28 Staatsverträge, 1 aufgehoben (BMV `cc/2009/423`).

**Messung Phase 1** — je Merkmal ein Messlauf je Lieferung (≤ 500 Erlasse), kein Tor:

- *jedes:* geltendes deutsches Landesrecht laut Fedlex, das bei uns fehlt = 0; heute 0 (7.10.: 231 Pins =
  231 Dateien in `public/normtext/bund/`)
- *vollständig:* offene Fehler Textverlust/«aufgehoben»/«Gilt seit» = 0, Stichprobe ≥ 10 Erlasse ohne
  Abweichung; heute 83 R-Zeilen FB Bereich 1 (5.10.)
- *strukturgleich:* Strukturteile je Erlass bei uns = bei Fedlex; nicht gemessen
- *schneller:* erster lesbarer Artikel bei OR, ZGB, grosser Verordnung schneller als Fedlex; nicht
  gemessen (OR 3,5 s oder 11,3 s)

## FRISTEN

E0, vor JETZT. `check:verfall` läuft nicht in der PR-Prüfung; ein verfallener Termin färbt lokal `npm run check` und
den Bot-Lauf vom 4.1. rot (Normen-Monitor: nur Warnung). Darum alles bis und mit 1.1. vor dem 4.1. nachführen.

**Bau angehalten 29.12.** (David «stop», ENTSCHEIDE). Nichts unten ist erledigt; ohne neuen Start bleiben ab 1.1. die
Werte in #1509 auf Stand 2026, 59 Erlasse auf alter Fassung (Hinweis im Leser, #1516), PatV/VGV ohne Aufhebung, die
Fusionen fehlen; Bot-Lauf 4.1. rot. #1464 (vite) offen, #1522 ruht mit Label.

- **bis 31.12.** (rot ab 1.1.): GR Honorarverordnung (FB RV-120), BE EAV, TI LTORF — Nachfolgefassungen vorher klären, landen ab 1.1.; gebaut und geprüft: Entwurf #1509.
- **1.1.** (nie vorher landen: künftiges Recht; rot ab 2.1.): 59 Pins mit neuer Fassung; Aufhebung PatV/VGV (auch in `aufhebungen.ts`), Nachfolger cc/2026/291, cc/2026/358, V-08;
  TI Grundbuchgebühr 12/15 ‰ statt 11/13 ‰ (BU 2026, 281); Mindestlöhne, Handelsregister-Gebühren, Emissionsabgabe,
  Zeile «Fedlex-Re-Pins terminiert», AHV/IV/EO Selbständige samt Verzugszinsen (alles ausser den Fedlex-Zeilen im Entwurf #1509)
- **1.1. Gemeindefusionen:** 8 Mutationen (BE Clairval; LU Greppen → Weggis; VD La Vallée de Joux, Mathod-Suscévaz,
  Curtilles → Lucens, Saint-Oyens/Saubraz → Gimel; VS Unnergoms, Baltschieder/Eggerberg → Visp), ein PR, erst mit den
  amtlichen Verzeichnissen vom 1.1.; `gen:plz` vorher nicht fahren (FB S-48)
- **4.1. 04:43 UTC:** Bot-Lauf; bis dahin müssen die neuen Fassungen gelandet sein
- **15.1.:** VZAE, VEV, AsylV 3 nachziehen, Formularpflicht Mietzins; fehlt das HTML, bleibt der Montags-Monitor
  rot, bis es vorliegt

*Ort:* `bibliothek/register/parameter-verfall.md`, Skill korpus-werkstatt.

## JETZT

Kürzel = Zweig-Präfix und Trailer `Roadmap:`.

1. **Urteile wieder nachführen** (`QS-KORPUS`) · E0 · seit 4.10. kein Nachzug
   Gelandet: #1514, #1518, #1517, #1520; #1315, #1515 geschlossen. Wochenlauf 26.12.: Entwurf #1522 rot, in Prüfung
   (FB U-43). Weiter: Code-PR (BGE nur mit Regeste de/fr/it, `CV`→VRK, drei Erwägungstitel, Datum «nicht lesbar»)
   → #1522 schliessen, Lauf neu → 6 GR-Daten sichten → Gegenprüfung → landen. 75 Basler Urteile aus #1315 fehlen. *Fertig, wenn* der Lauf gelandet ist. *Ort:* `.github/workflows/rechtsprechung-wochenlauf.yml`.
2. **Jedes Bundesgesetz** (`A2-BUNDESGESETZE`) · E1·A · Gegenprüfung ja
   *Teil a, jetzt:* Probelieferung mit 20 der fehlenden Bundesgesetze, Ausnahme von «Ohne Schnitt kein Tranchen-Start»
   (David 26.12.); passt laut Schätzung ohne Vorarbeit, vor dem Bau messen; bekannte Lücken (Schlusszeile,
   Abschnittstext) am Erlass offenlegen (§8).
   *Teil b, nach JETZT 4, fertig, wenn* alle 256 fehlenden Bundesgesetze (251+5 dringliche) und 25 VO der
   Bundesversammlung da sind (281), Fortschrittszeile «348/348». *Ort:* FAHRPLAN-FEDLEX-PORTFOLIO §21.
3. **Suche über den Server** (`A1-SUCHE`) · E1·A
   *Fertig, wenn* `api/suche` Wortanfänge und Synonyme findet, danach #1352 landet und `such-index/artikel.json` entfällt
   (Gesetzes-Wortsuche nur über Server, Entscheide eigene Suche). Reihenfolge zwingend (David 7.10. «Vor dem Live-Gang»); Materialien und
   BGE-Sprung bleiben; Prefix-Index = ein Vollneubau ≈ 260k Zeilen. Zweig `A1-FUNDAMENT/suche-server` gehört hierher.
4. **Vorarbeiten für alle Bundesgesetze** (`A1-VORARBEIT`, bisher `A1-FUNDAMENT`, vom Suche-Zweig belegt) · E1·A · Gegenprüfung ja, wo Normdaten · je Punkt ein PR
   *Fertig, wenn* (a) `normtext/register.json` (91 % des Deckels, `scripts/perf/daten-budget.ts`) aufgeteilt ist;
   (b) Pins als Datendatei statt Handzeilen in `scripts/fedlex-cache.sh` + `src/lib/fedlex/tabelle.ts`, Kurzname
   ohne amtliche Abkürzung `CH-<SR>`; (c) ein Tor Fussnoten-Sidecars gegen Snapshots prüft (B-75); danach (d) Inkrafttretens-Zeile
   (fehlt in 86/231, NT-10) und Text ausserhalb Artikel (289 Abschnitte/59 Erlasse) in EINER Re-Extraktion.
   *Datenablage entschieden 16.10.* (David, Variante A: bleibt, wo sie ist): Turso 355 MiB, bei 2150 Erlassen
   ≈ 750 MiB, Spitze ≈ 2×; Grenze Free 5 GB (Bestätigung aus Davids Konto offen); Vercel ≈ 4,6 von 10 GB.
   *Lage:* Vault `03_Projekte/LexMetrik/a1-fundament-2026-10-07/lage.md`. Gelandet: Re-Pin #1462, ELI-Auflösung #1471.
5. **Rechtslogik nach Schaden** (`RECHTSLOGIK`) · E1·B · Go David 23./24.9. · Gegenprüfung ja
   *Fertig, wenn* die Vorlagen RV-06 (drei), RV-30, RV-31, RV-47, RV-74 behoben sind; Rechner der Reihenfolge und Prüfung der
   leeren Warnliste (#1500) sind gelandet (zuletzt #1502…#1504). Danach die R-Zeilen in FB Bereich 5 von oben.
   Warnhinweis: Zeile in `src/lib/bekannteFehler.ts`, heute nur Lohnfortzahlung (RV-282, RV-284, RV-285).
   RL-43 berührt `historie-parse.ts`/`revisionen-extrakt.ts` ⇒ seriell zu Spur A.
   *Ort:* FB Bereich 5; `fahrplaene/FAHRPLAN-RECHTSLOGIK.md` §4 (W-01…W-22).

## EINGANG

```
E1·A
- 26.12.: aus dem Fundament: «Gilt seit» generisch «lieber leer als falsches Datum» statt Handregister (nach RL-43); Positivliste V-04 — bibliothek/normtext/generalanweisungen-gilt-seit-2026-10-05.md
- 15.10. Korpus-Nachzug UR RB 9.2311, GL art_7.1 als Kantons-Snapshots (BEKANNTE_LUECKEN, check-vollstaendigkeit.ts) — Korpus-Werkstatt
- David 7.10.: Messlauf Phase 1 strukturgleich + schneller (1 PR, 6–10 h, kein Tor; Zählung wie segmente-logik.ts; Tempo mit Fedlex-Arm, gleiche Drossel, n ≥ 5)
- 16.10. LESER-NAV: offen O-19…O-23 (nach #1352), O-34f, O-56, O-77…O-83, O-75 ab 4.1.; 21 Fragen an David (Vault sichtung-wartend-2026-11-02) — FB Bereich 6
- HN-05: Bundestext-Rest: Zwischentitel (NT-03), AHVG-Anhang (B-21, erst reproduzieren), B-02, B-17 — FB B-16
- Go David 24.9.: Fehllinks SchKG 39, ChemRRV Anh. 1/2, BGG 123/124 (V-02, HN-09), 12 Fussnoten-Selbstlinks (V-07), dann Normverweis im eigenen Leser (HN-D1) — FB V-06
- 5.10.: check:zitate: TJPG (SR 955.3) fehlt in Linktabelle/Korpus/Muster; Zitate auf aufgehobene Artikel bleiben grün, solange das Element besteht (OR 697j/790a)
- Sammel: übriger Bundestext FB Bereich 1; A3 (836), A4 (635) als Folge-Lieferungen — FAHRPLAN-FEDLEX-PORTFOLIO §21
E1·B
- 15.10. RECHTSLOGIK-Rest: Golden, MWST- und UR-Texte (RV-100…102), übrige Rechner/Urteile — FB Bereiche 3, 5
- 26.12.: Folgepakete RECHTSLOGIK: Lohnfortzahlung Betrag (RV-282, RV-285; eigenes Paket mit Soll-Beispielen), RV-272, RV-245, RV-235, RV-173, RV-255, RV-260, RV-261, RV-266 — FB Bereich 5
- 25./26.12.: Lesarten KI, von David ungeprüft: Prozesskosten, Notariat, Fristen, Kündigung, Lohnfortzahlung, Verjährung, Materialien-Bot — plan/ENTSCHEIDE.md
- 26.12.: Vorhaben BGE-Abgleich: bis 5400 Abrufe, bger.ch sperrt Automaten — FB U-34
- 5.10.: Gegenprüfungs-Pin «fedlex OR 20260101» überholt (Cache 20261001) ⇒ Gegenprüfungen der OR-Engines neu fällig
- Abnahme David (nicht proaktiv): Gründungs-Checklisten AG/GmbH nach TJPG — bibliothek/recherche/ag-gruendung.md, gmbh-gruendung.md
E3
- Go David 24.9.: Rest «eine Titel- und Abschnittsordnung» (HN-D2 gebaut #1190/#1197, Band-Rezept #1373): Titelschrift — FB Teil B
- Go David 8.8.: Kalender-Export: Termine als «frei» — FB Teil B
- David 1.–3.10.: Hover-Varianten angleichen, Regelsätze von Belegen entflechten, tote Rechtsprechungs-Zeilen zurückbauen — FB Teil B
- David 6.10.: Omnilex-Sichtung: 7 Posten U2–U8 (Datums-Tor zu «Gilt seit», Ausgang-Label wartet auf David) — bibliothek/recherche/omnilex-app-sichtung-2026-10-06.md §6
E3·W
- Go David 5.10.: CI: Dauer-Wackler an der Wurzel (git 3fd5db8f9:bibliothek/betrieb/e2e-fang-historie-2026-10-05/), leser-kopf-cls-s3 hängt an Fedlex, Läufer-Kontingent
- Go David 7.10.: Leser-Logik (162 .ts unter src/pages|components, ~22k Zeilen) nach src/lib/leser, danach Lint-Grenze — §3
- 7.10./10.10.: §5 vs. Ist (ingest.ts liest public/*.json in die DB, STRUKTUR legt es offen); Einzelentscheide (300 MB) als Release-Artefakt; wartet auf David: scripts/archiv/ (9 Skripte) löschen
- 29.12.: #1441 (Lizenz) und #1458 seit 26.12. geschlossen, Lizenz-Frage bleibt bei David; #1464 landbar ab 31.12.2026 05:15 UTC, ruht; offen #1352 (JETZT 3)
- 25.12.: Routinen aus; Playwright ≥1.61, dann Pin ubuntu-24.04 lösen (FB O-85), axe 4.14 (O-86) — ci.yml
- 26.12.: Materialien-Bot: erster Nachzug #1505 gelandet, Zähler von Hand (FB B-96), Drift-Probe sieht Neupublikationen nicht (B-97); Takt Mo 02:43 UTC; offen #1337
- 25.12.: Registerdatei erzwingt serielle Landung quittierter PRs (je ≈ 25 min); korpus-werkstatt verlangt n/a-Trailer, den das Tor nie grün macht (normtext.md:176, SKILL.md:287) — FB S-45
- 25./26.12.: Prozess-Funde: Lande-Sperre verwaist bei Neustart; fb-konflikt.py setzt gelöschte FB-Zeilen wieder ein — Skill lehren
- 26.12. wartet auf David: Wochenlauf nennt der Quelle eine private Adresse als Client-Namen; Empfehlung neutrale Kennung — FB S-50
- 29.12.: bger.ch weist Regeste-Abrufe ab (403); David «nein» zur Anfrage ans Gericht (ENTSCHEIDE); kein neuer BGE — FB U-43
- 29.12.: Bot-Alarme offen, nicht behoben: #1526 Normen-Monitor rot (`check:fedlex-versionen`), #1525 Re-Pin zemis_v von Hand, #1524 blockiert, #1527 Perf-Nacht, #1528 Wächter; #1337: 77 Termine
E4
- David 21.9./7.10.: Impressum/Datenschutz erst vor Live-Gang (FB S-01); Staatsverträge SR 0.* (3186, 28 gepinnt) bis dahin Link auf Fedlex; Vercel Hobby nur nicht-kommerziell ⇒ Planwahl vor Live-Gang
```

*Ruhend:* FB Teil B (Entscheide/Fragen Davids), nicht nachfragen.

## Zurückgestellt und ruhende Fragen

Wortlaut: `git 3fd5db8f9:archiv/ROADMAP-bis-2026-10-05.md`,
`@blockers`/`@david-fragen`.

- **VPS** nach Phase 2: `git 3fd5db8f9:bibliothek/betrieb/vps-bestell-dossier-2026-07-17.md`.
- **Richter-Analytik:** RANKING/PROGNOSE gesperrt (David 22.9.); Filter gebaut.
- **Zielbild-Rückstellung** (1.9.): Rechner-/Vorlagen-Ausbau, Design-Wärme, FINMA ruhen bis Phase 2
  (FINMA vorziehen bei externem Termin).
- **BS-Lizenzanfrage** (R12a): optional (data.bs.ch CC BY 4.0); ob die Sperre fällt: David.
- Fragen: `aufgehobene-normen-schalter` (FAHRPLAN-ARCHIV-RESTPUNKTE §20) · `dienstjahr-stichtag`,
  `sperrtage-anzeige`, `export-antworten`, `gebv-schkg-rundung` (`git 3fd5db8f9:archiv/HANDLUNGSPLAN.md` Z. 211–217) · **Auto-Merge beim Fedlex-Abgleich** (Freigabe 16.7. vs. «Gesetzesdaten nie
  automatisch mergen»: abschalten, nur Abrufstand automatisch, oder lassen?).
