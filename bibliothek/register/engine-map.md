# Engine-Map — Code-Modul ↔ Wissens-Grundlage ↔ Status

**Angelegt 7.6.2026** (Bibliotheks-Audit): §11 verlangt engine-orientierte
Ablage — diese Map ist der Rückweg: *Welches Dossier trägt welches Modul,
und wie weit ist es?* Pflege: Wer ein Modul baut/ändert, führt seine Zeile
nach. Status-Vokabular = Katalog (`entwurf`/`geprüft`) + «Dossier only».

## Fristen & Daten

| Modul (src/lib/) | Grundlage (bibliothek/) | Stand |
|---|---|---|
| fristenEngine.ts · datumsUtils.ts | normen/feiertage-kantone-bj.md (Matrix, Doppelcheck 26/26) · register/quellen-register.md (Caches) | entwurf; Feiertage je Kanton vor «geprüft» gegen kantonales Recht |
| zpoFristen.ts (+zpoPresets) | normen/normtexte-zpo-zustaendigkeit.md · recherche/zpo-kosten-streitwert.md · normen/zpo-fristen-bk-abgleich.md (BK-Zweitabgleich 10.6.2026: 29/31 ✓) | entwurf; BK-Befunde B-1+B-2 **UMGESETZT 10.6.2026 (Ja David)**; B-3 (Jahresfristen-Streit) bewusst offen via [UNGEKLÄRT]-Warnung |
| schkgFristen.ts (+schkgPresets) | normen/schkg-zustaendigkeit-regelwerk.md | entwurf; Art.-63-Doppelfix 6.6.2026 |
| erbFristen.ts | recherche/erbrecht-ausbau.md · normen/erbrecht-regelwerk.md | entwurf |
| fristenspiegel/ | recherche/fristenspiegel-konzept.md | entwurf (Orchestrierer über Engines) |
| allgemeineFrist.ts · sperrfristen.ts · kuendigungsfrist.ts · lohnfortzahlung.ts | recherche/arbeitsrecht-rechner.md (+kuendigungs-masken) · normen/arbeitsrecht-shk-abgleich.md (SHK-Zweitabgleich 10.6.2026: 58/66 ✓, Skalen SECO-belegt) | entwurf; SHK-Befunde B1–B6 ALLE **UMGESETZT 10.6.2026 (Ja David)** — Abgleich vollständig abgearbeitet |

## Zuständigkeit & Rechtsmittel

| Modul | Grundlage | Stand |
|---|---|---|
| zustaendigkeit.ts · zustaendigkeitFahrplan.ts | normen/zpo-zustaendigkeit-regelwerk.md · normen/zustaendigkeit-engine-verifikation.md · behoerden/gerichtsbehoerden-kantone.md (+GOG) | entwurf; Bug-Check 4b (8 Fixes) + Ultra-Review 7.6. |
| bestimmeRechtsmittel (in zustaendigkeit.ts) | recherche/bgg-beschwerde-engine.md · behoerden/rechtsmittel-spruchkoerper-kantone.md | entwurf; BGG Stufe 2 offen (Plan B.8) |
| schkgZustaendigkeit.ts | normen/schkg-zustaendigkeit-regelwerk.md · recherche/schkg-existenzminimum-vorlagen.md | entwurf |
| data/betreibungsaemter.ts + data/betreibung/ (Amts-Finder) | behoerden/betreibungskreise-kantone.md | entwurf; GEBAUT 7.6.2026 (Etappen 1–3: 10 Einheitsämter + 136 Kreis-Ämter in 13 Kt., Gemeinde-Karten 11 Kt.; LU/AG/SG Verzeichnis-Link §8) |
| strafZustaendigkeit.ts · strafRechtsmittel.ts | normen/stpo-zustaendigkeit-regelwerk.md · recherche/stpo-rechtsmittel.md | entwurf (Rechtsmittel teilverdrahtet) |

## Beträge & Quoten

| Modul | Grundlage | Stand |
|---|---|---|
| verzugszins.ts · teuerung.ts | (Normen direkt; LIK: Verfallsregister) · normen/verzugszins-praejudizien-abgleich.md (Präjudizien-Abgleich 10.6.2026: Hauptpfad ✓) | entwurf; alle 4 Abgleich-Befunde + Register-Hygiene **UMGESETZT 10.6.2026 (Ja David)** |
| erbteilung.ts | normen/erbrecht-regelwerk.md | entwurf; CHF-Beträge seit 7.6. in der Engine (§3) |
| streitwert.ts | recherche/zpo-kosten-streitwert.md | entwurf (gebaut 7.6.) |
| gebvKosten.ts | recherche/gebv-schkg-kostenrechner.md · kosten/ | entwurf (gebaut 7.6.); GebV-Revision AS 2025 630 vor Abnahme (Plan C.13a) |
| gewaehrleistung.ts · bruch.ts | (Normen direkt) | entwurf |
| prozesskosten.ts · tarif/ (gerichtskosten · parteientschaedigung · modifikatoren · nicht-vermoegensrechtlich) · data/tarif/ | recherche/prozesskosten-zpo-95-96.md · register/bemessungskriterien-tarife-kantone.md (I4) · kosten/gerichtsgebuehren-kantone · kosten/anwaltstarife-kantone.md | entwurf; Prozesskosten-Engine (FAHRPLAN-PRODUKTAUSBAU-BURGGRABEN P1). Bemessungskriterien je Kanton mit Beleg-Zitat + confidence auf `KantonalerTarif` (Quelle: INDEX.md «Bemessungskriterien der Prozesskosten-Tarife», neu 1.7.2026, I4) |

## Vorlagen-Plattform (vorlagen/)

| Modul | Grundlage | Stand |
|---|---|---|
| engine.ts · formatvorlagen.ts · Renderer (Pdf/Docx/Text) | 3 Grundlagen-Berichte 5.6.2026 (Formatvorlagen) | entwurf; HOCH-2-Nummerierungs- + Striche-Fix 7.6. |
| testament/pv/vorsorgeauftrag/vollmacht | je Grundlagen-Bericht 5.6.2026 | entwurf |
| arbeitsvertrag · kuendigung*.ts | recherche/arbeitsrecht-vorlagen.md · **kuendigungs-masken.md (Bauspez)** | entwurf (Familie komplett 6.6.) |
| mietvertrag.ts (+Untermiete) | Gutachten Mietvertrag 5.6. · recherche/untermietvertrag.md · recherche/mietrecht-ausbau.md | entwurf; VMWG-19a vor Abnahme (Plan C.13) |
| klageVereinfacht.ts · schlichtungsgesuchBs.ts | behoerden/schlichtungs*-Dossiers · gerichtsadressen · recherche/ordentliche-klage-rechtsbegehren.md (Rechtsbegehren-Bausteine + 7 Härtungs-Kandidaten KV, 10.6.2026) | entwurf |
| gruendungsunterlagen.ts (Checklisten) | recherche/gesellschaftsgruendung.md · gmbh-gruendung.md · ag-gruendung.md | entwurf (Bug-Checks bestanden) |
| gruendungGmbhDokumente.ts | recherche/gruendungsdokumente-wortlaute.md · **muster/** (MANIFEST) · behoerden/notariate-kantone.md | entwurf; 2× reviewt 7.6. |
| gruendungAgDokumente.ts | dito + recherche/ag-gruendung-amtliche-vorlagen.md (**FAHRPLAN-AG-GRUENDUNG.md läuft!**) · recherche/ag-gruendung-musterabgleich.md (Zweitabgleich am Original 10.6.2026: 0 neu/0 Abweichung; Befunde B1–B8 UMGESETZT 10.6.2026, Ja David) | **in Umbau** (Etappen 0–5) |
| kapitalerhoehung.ts | recherche/kapitalerhoehung-wortlaute.md · muster/ke-* | entwurf; 2× reviewt 7.6.; Stufe 2 = Plan 9c-OFFEN |
| mahnung.ts (Zahlung + Nachfrist Art. 107) | recherche/or-vertragsvorlagen.md §§3–4 (OR-Wortlaute 102/104/107/108 verifiziert 11.6.2026) | entwurf (gebaut 11.6.2026, B.9) |
| bgerRechtsweg.ts (BGG, alle 4 Beschwerdewege + Abteilung BGerR) | recherche/bgg-beschwerde-engine.md (Nachtrag 11.6.2026) · behoerden/rechtsmittel-spruchkoerper-kantone.md §3 | entwurf (gebaut 11.6.2026, FAHRPLAN-BGER-RECHTSWEG; Eheschutz-Weiche V-1 + Hinweis-Texte vor Abnahme) |
| notariate.ts | behoerden/notariate-kantone.md | entwurf; UR/AI/BL vor Abnahme |
| behoerden.ts | behoerden/* (Vollerfassungen) | je Adresse `stand`-Feld |

## Normtext, Rechtssammlung, Rechtsprechungs-Korpus & Materialien (Wissens-Rubriken, ab 16.6.2026)

Nachführung H-14 (17.7.2026): Modul-Familien seit dem letzten Stand (11.6.). Der
Status je Zeile ist NICHT neu behauptet, sondern aus der genannten Quelle
(`bibliothek/INDEX.md`-Eintrag) übernommen — keine erfundenen Abnahme-/Prüf-Aussagen.

| Modul | Grundlage | Stand |
|---|---|---|
| lib/normtext/ (browse · darstellung · laden · passus · systematik) · scripts/normtext/extrahiere-fedlex.ts (+adapter-htm/-pdf/-lexwork · struktur-extrahiere) · public/normtext/*.json | normen/norm-vorschau-snapshot-system.md | Volltext-Snapshot-System (Bund 5760 Art./18 Gesetze + Kantone LexWork 19 Kt.), speist NormPopover; zweifach geprüft, **Abnahme David offen** (Quelle: INDEX.md «Volltext-Snapshot-System», neu 16.6.2026) |
| lib/normtext/register.ts (Erlass-Register, SSoT Identität+Taxonomie) · browse.ts · scripts/normtext/browse-manifest.ts → public/normtext/register.json | normen/gesetzessammlung-rubrik-v.md | Rubrik V «Gesetze» (browsbare Sammlung → Lesesicht, 7 Konsistenz-Tore); ERSTRECHERCHE gate-grün/browser-verifiziert, **Abnahme David offen** (Quelle: INDEX.md «Rubrik V», neu 17.6.2026) |
| lib/rechtsprechung/ (register · browse · livesuche · sachverhalt · rubrum · zitat-extraktion · norm-index) · scripts/normtext/adapter-entscheide.ts (+entscheide-mapping/-schreiben · check-entscheide) | rechtsprechung/bge-leitentscheide-import.md (+bger-korpus-ausbau · entscheidsuche-livesuche) | Korpus zur bestehenden `bge.ts`-Zeile: BGE-Leitentscheide ab 2024 (OpenCaseLaw Court bge), Urteilstext gemeinfrei (Art. 5 URG) (Quelle: INDEX.md «BGE-Leitentscheide-Import») |
| lib/materialien/ (register SSoT · typen · browse · kanten-shard) · scripts/materialien/material-manifest.ts → public/materialien/register.json · adapter-edoeb/-estv/-seco · soft-law-* | materialien/amtliche-ressourcen-2026-06-27.md | Rubrik «Materialien» P0 (28 Behörden-Ressourcen) (Quelle: INDEX.md «Materialien-Rubrik P0, Auftrag 5») |
| lib/materialien/botschaften.ts (+.generated) · scripts/materialien/botschaften-generieren.ts · Tor `check:botschaften-netz` | materialien/botschaften-2026-07-10.md | 401 Botschaften, Doktyp botschaft (Fedlex-Portfolio Paket 2, W2·6); maschinell zugeordnet, **Abnahme David offen** (Quelle: INDEX.md) |
| lib/materialien/vernehmlassungen.ts (+.generated) · scripts/materialien/vernehmlassungen-generieren.ts · Tor `check:vernehmlassungen-netz` | materialien/vernehmlassungen-2026-07-10.md | 822 Vernehmlassungsverfahren, Doktyp vernehmlassung (Paket 3, W3·11); Frist-Assertion laufend & fristEnde<heute ⇒ rot (Quelle: INDEX.md) |
| lib/normtext/revisionen.ts · scripts/normtext/revisionen-generieren.ts (+inkrafttreten) · public/normtext/revisionen/&lt;KEY&gt;.json · Tore `check:revisionen(-netz)` | normtext/revisionen-2026-07-10.md | Änderungs-/Revisionen-Timeline je Bund-Erlass (3108 AS/RO); Paket 5, W2·6-REV; Gegenprüfung bestanden, **Abnahme David offen** (Quelle: INDEX.md) |
| Staatsverträge SR 0.* (über die konsolidierte `eli/cc`-Pipeline `extrahiere-fedlex.ts`; kein eigenes Modul) | register/fedlex-staatsvertraege-2026-07-10.md | 9 Verträge als Volltext (Fedlex-Portfolio Paket 4, W2·6); Gegenprüfung bestanden (Quelle: INDEX.md, Ausführungsbeleg §11) |

## Daten/Infra

| Modul | Grundlage | Stand |
|---|---|---|
| format.ts (Formatter-Heimat) · datumsUtils.ts | — (fachneutral, §3) | **Formatter-Heimat = `lib/format.ts`** (Datum-/CHF-/Zahl-Formatter; `vorlagen/datum.ts` = Fassade, H-9); `ISO_DATUM_RE` als Format-SSOT in `datumsUtils.ts` |
| fedlex.ts + scripts/fedlex-cache.sh | register/quellen-register.md (Pins) | gepflegt; bei jedem neuen Gesetz Pin + Pflicht-Anker |
| startseiteConfig.ts (Katalog) | recherche/INDEX.md (geplant-Cluster) | SSoT §5; Zählung im Test |
| bge.ts | rechtsprechung/bge-register.md | entwurf; Teil-Regex-Fix 7.6. |
| data/handelsregisteraemter.ts | behoerden/handelsregisteraemter-kantone.md | entwurf; verdrahtet 10.6.2026 (G3.4), zefix-Abgleich offen |

## Dossier-only & Abnahme-Blocker (G4.1, Stand 10.6.2026)

**Dossier-only** (Wissen liegt geordnet vor, ist aber NICHT verdrahtet — Bau-
Kandidaten nach G1-Rangliste, §0a beachten):

| Dossier | Inhalt | Verdrahtungs-Ziel |
|---|---|---|
| ~~kosten/gerichtsgebuehren-kantone (Tiefenerfassung 26/26) · kosten/anwaltstarife-kantone.md~~ | kantonale Kosten-/Tarifrahmen, zweifach geprüft | VERDRAHTET (1.7.2026, I4) → `src/lib/prozesskosten.ts` + `lib/tarif/` (Quelle: INDEX.md «Bemessungskriterien der Prozesskosten-Tarife») |
| recherche/bgg-beschwerde-engine.md (Decision Tree A–F) | BGG-Fristen/Zulässigkeit Stufe 2 | `bgg-fristen` (Rang 2; §0a) |
| ~~behoerden/handelsregisteraemter-kantone.md~~ | HR-Ämter 26 Kt. (zefix-Abgleich offen) | VERDRAHTET 10.6.2026 → `src/data/handelsregisteraemter.ts` (AG-/KE-Mappe) |
| kosten/notariatstarife-gruendung-kantone.md | Beurkundungstarife (ZH-123/SG offen) | teilverdrahtet (`notariatsgebuehrenGruendung.ts`) |
| recherche/zwei-kategorien-kapitalmodell (AG) · GmbH-G-Dossiers (G0/G2) | §0a-GESPERRT (David) | — |
| normen/erbrecht-regelwerk.md (Ausgleichung/Herabsetzung) | Regelwerk liegt | `erb-ausgleichung` (Rang 8) |

**Abnahme-Blocker** (verhindern `geprüft` quer durch die Engines):

1. **Feiertagsverzeichnis**: BJ-Doppelcheck 26/26 ✓, aber je Kanton noch
   nicht am kantonalen Erlass verifiziert (Verfallsregister «offen») —
   blockiert ALLE Fristen-Engines.
2. **GebV-Revision AS 2025 630** (15a/15b eSchKG): Diff erfasst, amtliche
   Verifikation vor Abnahme `betreibungskosten`/`gebvKosten.ts`.
3. **VMWG 19a** (seit 1.10.2025): mietvertrag.ts-Fundstelle korrigiert
   (`ed4365b`), fachliche Abnahme offen.
4. **Notariate UR/AI/BL** + **ZH-Nachtrag 123 / SG-«volle»-Lesart**
   (Tarife): vor Abnahme der Gründungs-Masken.
5. **Behörden-Stammdaten** (`stand`-Felder): je Adresse vor «geprüft»
   gegenprüfen (Strafgerichte: Erstrecherche, Doppelcheck offen).
6. **0 Abnahme-Protokolle**: `abnahme/<id>.md` existiert für kein Werkzeug —
   Gate `abnahmeGate.test.ts` ist scharf; Reihenfolge = KATALOG-ROADMAP A.
