# LexMetrik — Bauplan

> Das *Wie* in `fahrplaene/` (eingefroren, `npm run fahrplan -- <datei> <§>`), Einzelbefunde in
> `plan/FEHLERBESTAND.md` (*FB*, IDs nur dort gültig; vor Behebung amtlich prüfen, §7). Budget/Kosten
> und Befunde mit Davids Frage oder Abnahme nur auf sein Wort.

1. **Form:** ZIEL mit Fortschrittszeile, JETZT ≤ 5, EINGANG ≤ 30 Zeilen, Zurückgestellt; Datei ≤ 15 KB.
2. **Ebenen** (David 7.10.); JETZT: E0 vor E1, Spur A und B je mindestens ein Platz.
   - **E0 Brandschutz:** nur was Nutzer oder Betrieb ausfallen lässt, still falsch auskunftet oder eine
     Frist < 30 Tage hat; eigene Werkzeuge/CI **nie**.
   - **E1·A Bundestext** (Hauptspur): A1 Fundament → A2 jedes Bundesgesetz → A3 Bundesrats-VO →
     A4 Departements-/Amts-VO; daneben Messlauf und Leser-Kernfehler. **E1·B falsche Rechtsergebnisse**
     (eigene Session): B1 Warnhinweis + Urteile → B2 Werkzeuge nach Schaden.
   - **E3 Kleinkram** (Feinschliff, Design-Nachlauf, Doku): jede fünfte gelandete Korrektur, Davids
     Alltagsfunde zuerst. **E3·W** Werkzeug-Pflege nur, wenn sie den Bau nachweislich blockiert.
   - **E4 geparkt:** Kantone (Phase 2), Phase 3, Breitbild-Design, VPS, Impressum, Staatsverträge.
3. **EINGANG:** je Sache eine Zeile ≤ 200 Zeichen `- <Herkunft>: <Klartext> — <Ort>` unter ihrer Ebene.
   Über 30 Zeilen fällt die älteste E3/E3·W/E4-Zeile ohne Go und ohne «David» weg.

Der letzte PR eines Vorhabens streicht es aus JETZT, erledigt FB-Zeilen (löschen oder PR-Nummer) und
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

## JETZT

Kürzel = Zweig-Präfix und Trailer `Roadmap:`.

1. **Fundament für den Bund-Ausbau** (`A1-FUNDAMENT`) · E1·A · Gegenprüfung ja, wo Normdaten
   *Fertig, wenn* (a) `such-index/artikel.json` entfällt (Gesetzes-Wortsuche nur über Server,
   Entscheide eigene Suche; David 7.10.) und `normtext/register.json` (93 % des Deckels,
   `scripts/perf/daten-budget.ts`) vor Lieferstart aufgeteilt ist; (b) Pins als Datendatei statt
   Handzeilen in `scripts/fedlex-cache.sh` + `src/lib/fedlex/tabelle.ts`, Kurzname ohne amtliche
   Abkürzung `CH-<SR>`; (c) vervielfachende Fehler: ELI-Auflösung wählt falsche Fassung
   (`scripts/fedlex-eli-aufloesen.ts:44-56`, B-07/B-09), Inkrafttretens-Zeile fehlt in 86/231 (NT-10),
   «Gilt seit» generisch «lieber leer als falsches Datum» statt Handregister
   (`bibliothek/normtext/generalanweisungen-gilt-seit-2026-10-05.md`), Disp-Text ausserhalb Artikel
   (289 Abschnitte/59 Erlasse), Sidecars (B-75), Positivliste (V-02, V-04).
   *Datenablage entschieden 16.10.* (David, Variante A: bleibt, wo sie ist): Turso repliziert
   355 MiB (Gesetze 104, Urteile 251), bei 2150 Erlassen ≈ 750 MiB, Spitze beim Vollneubau bis ≈ 2×;
   Grenze Turso Free 5 GB (`scripts/datenhaltung/hot-groesse.ts`, Bestätigung aus Davids Konto
   offen); Vercel ≈ 1,5 GB je Stand, 3 Stände ≈ 4,6 von 10 GB.
   *Lage:* Vault `03_Projekte/LexMetrik/a1-fundament-2026-10-07/lage.md`.
   *Stand 25.12.:* Re-Pin gelandet (#1462); ELI-Auflösung deterministisch, Wächter erkennt Ausser-Kraft (#1471, ersetzt #1351). #1352 erst nach Präfix-Parität von `api/suche` samt Synonymen (David 7.10. «Vor dem Live-Gang»; Materialien
   und BGE-Sprung bleiben; Prefix-Index = ein Vollneubau ≈ 260k Zeilen).
2. **Jedes Bundesgesetz** (`A2-BUNDESGESETZE`) · E1·A · Gegenprüfung ja · nach JETZT 1
   *Fertig, wenn* eine Lieferung die 256 fehlenden Bundesgesetze (251+5 dringliche) und 25 VO der
   Bundesversammlung bringt (281), Fortschrittszeile «348/348». *Ort:* FAHRPLAN-FEDLEX-PORTFOLIO §21.
3. **Rechtslogik nach Schaden** (`RECHTSLOGIK`) · E1·B · Go David 23./24.9. · Gegenprüfung ja
   *Fertig, wenn* behoben in der Reihenfolge notariat-grundbuch (Welle 2b, 8 A-Fälle) → Fristenrechner
   (7) → prozesskosten (4) → Vorlagen (RV-06, RV-30, RV-31, RV-47, RV-74, RV-77); je Werkzeug
   Warnhinweis entfernen (Zeile in `src/lib/bekannteFehler.ts`, #1364). RL-43 berührt `historie-parse.ts`/`revisionen-extrakt.ts` ⇒ seriell zu Spur A.
   *Ort:* FB Bereich 5; `fahrplaene/FAHRPLAN-RECHTSLOGIK.md` §4 (W-01…W-22).
   *Stand 26.12.:* Alle Rechner-Teile der Reihenfolge gelandet; die Prüfung der leeren Warnliste (#1500) fand fünf stille Fälle: Prozesskosten behoben (#1502, #1504; offen RV-272), Kündigung und Sperrfristen behoben (#1503); Lohnfortzahlung trägt den Warnhinweis für den Franken-Betrag (RV-282, RV-284, RV-285); es fehlen die Vorlagen RV-06 (drei Vorlagen), RV-30, RV-31, RV-47, RV-74.
   Gelandet: notariat-grundbuch #1496 (offen RV-100…102, 261); Fristen #1465, #1489, #1483 (RV-49 VD-Hinweis wartet auf
   David, RV-64, 104, 117, 235); prozesskosten #1470, #1478, #1485, #1487, #1495 (RV-120 ab 1.1.2027, RV-132, 215, 217, 245,
   260); Kündigung/Miete #1476 (RV-240…243); Verjährung #1491 (RV-84 Abnahme David); Gewährleistung #1488; Erbteilung #1490;
   Zuständigkeit/Streitwert #1492 (RV-230, 263); Verzugszins/Teuerung #1474.

*Gestrichen 7.10.:* `GILTSEIT` gebaut (#1298, #1309: ZGB 299/300 2000-01-01, 307 2013-01-01, StGB 52
2007-01-01, OR 631 2023-01-01, SVG 89a bewusst ohne) — nur Abnahme David offen, nicht nachfragen.

## EINGANG

```
E0
- 25.12.: PR B ab 1.1., vor Bot-Lauf 4.1.2027 04:43 UTC: 59 Pins mit Fassung 1.1.2027, Aufhebung PatV/VGV, Nachfolger cc/2026/291, cc/2026/358, V-08; 15.1. asylv3/vev/vzae — Skill korpus-werkstatt
- 25.12.: check:verfall grün (#1472); ab 31.12. fällig, dann voraussichtlich rot: BE EAV, TI LTORF, GR HV — bibliothek/register/parameter-verfall.md
- 1.1.2027 umstellen: TI Grundbuchgebühr 12/15 ‰ statt 11/13 ‰ (BU 2026, 281; parameter-verfall.md Z. 35), GR Honorarverordnung (FB RV-120)
E1·A
- 15.10. Korpus-Nachzug UR RB 9.2311, GL art_7.1 als Kantons-Snapshots (BEKANNTE_LUECKEN, check-vollstaendigkeit.ts) — Korpus-Werkstatt
- David 7.10.: Messlauf Phase 1 strukturgleich + schneller (1 PR, 6–10 h, kein Tor; Zählung wie segmente-logik.ts; Tempo mit Fedlex-Arm, gleiche Drossel, n ≥ 5)
- 16.10. LESER-NAV: offen O-19…O-23 (nach #1352), O-34f, O-56, O-77…O-83, O-75 ab 4.1.; 21 Fragen an David (Vault sichtung-wartend-2026-11-02) — FB Bereich 6
- 25.12.: #1315 Wochen-Nachzug rot, Konflikte; neuer Wochenlauf ab main billiger als Reparatur, vorher Label in-pruefung klären (~50 Urteile drohen wegzufallen) — korpus-werkstatt
- HN-05: Bundestext-Rest: Zwischentitel (NT-03), AHVG-Anhang (B-21, erst reproduzieren), B-02, B-17 — FB B-16
- Go David 24.9.: Fehllinks SchKG 39, ChemRRV Anh. 1/2, BGG 123/124 (V-02, HN-09), 12 Fussnoten-Selbstlinks (V-07), dann Normverweis im eigenen Leser (HN-D1) — FB V-06
- 5.10.: check:zitate: TJPG (SR 955.3) fehlt in Linktabelle/Korpus/Muster; Zitate auf aufgehobene Artikel bleiben grün, solange das Element besteht (OR 697j/790a)
- Sammel: übriger Bundestext FB Bereich 1; A3 (836), A4 (635) als Folge-Lieferungen — FAHRPLAN-FEDLEX-PORTFOLIO §21
E1·B
- 15.10. RECHTSLOGIK-Rest: Golden, MWST- und UR-Texte (RV-100…102), übrige Rechner/Urteile — FB Bereiche 3, 5
- 26.12.: Folgepakete RECHTSLOGIK: Lohnfortzahlung Betrag (RV-282, RV-285; eigenes Paket mit Soll-Orakel), RV-272, RV-245, RV-235, RV-173, RV-255, RV-260, RV-261, RV-266 — FB Bereich 5
- 25./26.12.: Lesarten KI, von David ungeprüft: Prozesskosten, Notariat, Fristen, Kündigung, Lohnfortzahlung, Verjährung, Materialien-Bot — plan/ENTSCHEIDE.md
- wartet auf David 15.10.: W-16 MWST BS/VD/JU (Empf. ja); AG Grundpfand-Minimum 200 (umgesetzt) oder 300; Abnahme Übergangsrecht Verjährung (RV-84)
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
- 25.12.: wartet auf David: #1441 (Lizenz-Ausnahme). Landbar nach Wartefrist: #1458 ab 27.12.2026 12:00 UTC, #1464 ab 31.12.2026 05:15 UTC. Offen: #1352 (JETZT 1), #1315
- 25.12.: Routinen aus; Playwright ≥1.61, dann Pin ubuntu-24.04 lösen (FB O-85), axe 4.14 (O-86) — ci.yml
- 26.12.: Materialien-Bot: erster Nachzug #1505 gelandet, Zähler von Hand (FB B-96), Drift-Probe sieht Neupublikationen nicht (B-97); Takt Mo 02:43 UTC; offen #1337
- 25.12.: Registerdatei erzwingt serielle Landung quittierter PRs (je ≈ 25 min); korpus-werkstatt verlangt n/a-Trailer, den das Tor nie grün macht (normtext.md:176, SKILL.md:287) — FB S-45
- 25./26.12.: Prozess-Funde: Lande-Sperre verwaist bei Neustart; fb-konflikt.py setzt gelöschte FB-Zeilen wieder ein; Betrags-Aufträge mit Soll-Orakel, nichts «weiter als bestellt» — Skill lehren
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

## Prüfung nach vier Wochen (ab Anfang November 2026)

- Fortschrittszeile gestiegen (7.10.: Landesrecht 202/2150); mindestens zwei JETZT-Vorhaben fertig.
- `wc -c ROADMAP.md` unter 15 KB.
- `npm run check:deckel` — Wert in `messwerte/deckel.json` gesunken oder gleich (Start: Wert nach
  Kahlschlag, siehe Commit).
- `grep -n 'Go David' ROADMAP.md` — keine Marke älter als 14 Tage ohne Grund im Abschlussbericht.
