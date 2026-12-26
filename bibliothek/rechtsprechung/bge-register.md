# Rechtsprechungs-Register — alle zitierten Bundesgerichtsentscheide

Generiert: `npx vite-node scripts/bge-register-generieren.ts` · Stand 2026-12-26

**Quelle + Stand:** SSoT ist `src/data/verifikation.ts` (99 Einträge);
Links deterministisch aus `src/lib/bge.ts`. **URL-Schemata empirisch verifiziert**
(§7, WebFetch 2026-06-10): BGE → ATF-Permalink der amtlichen Sammlung (bger.ch, zeigt
den Entscheid direkt; Stichprobe BGE 139 III 78); BGer-Urteile → Suchlink der
amtlichen Urteilsdatenbank (Permalink bräuchte das Entscheiddatum; Stichproben
5A_691/2023 und 4C.375/2000 je 1. Treffer).

**Regel (deterministisch):** `BGE <Band> <Teil> <Seite>` → `atf://<Band>-<Teil>-<Seite>:de`
auf der CLIR-Anzeige; `<n><Code>[._]<Nr>/<Jahr>` → AZA `simple_query`. Kein Treffer
im Muster → bewusst KEIN Link (nie raten).

**Geltungsbereich/Pflege:** Anzeige-Verlinkung nur im Web (ErgebnisAnzeige);
PDF/DOCX unverändert. Neue Zitate nur über das Verifikations-Register («kein
Aktenzeichen im Code, das hier nicht registriert ist»).

**Abnahme-Status (drei Stufen, §8 — der echte Prüfungsstand):**
Linkschema zweifach geprüft (Stichproben + Suite). Die Spalte Status zeigt:

- **zu verifizieren** — niemand hat den Entscheidtext gegen die Aussage gehalten.
- **Quelle geprüft (…)** — eine Session hat den amtlichen Entscheidtext abgerufen
  und belegt, DASS er die registrierte Aussage trägt (Fundstelle in Klammern,
  `quelleGeprueft` im Register). Das ist die §7-Quellenprüfung, NICHT die Abnahme.
- **verifiziert** — Davids fachliche Abnahme (`verifiziert: true`). Sie wird nie
  automatisch gesetzt, auch nicht nach bestandener Quellenprüfung.

## Register (99 Entscheide)

| Aktenzeichen | Aussage (Register) | Link | Fundorte (produktiver Code) | Status |
|---|---|---|---|---|
| BGer 4A_117/2014 | Verzugszins nur auf geschuldeten Beträgen, nicht auf zu Unrecht verlangten. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=4A_117%2F2014) | src/data/verifikation.ts · src/lib/verzugszins.ts | zu verifizieren |
| BGer 4A_20/2024 | Der Fristenstillstand (Art. 145 Abs. 1) gilt nicht für die gerichtlich angesetzte Prosekutionsfrist (umstritten). | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=4A_20%2F2024) | src/data/verifikation.ts · src/lib/zpoPresets.ts | zu verifizieren |
| BGer 4A_215/2011 | Lohnfortzahlungsanspruch erneuert sich pro Dienstjahr. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=4A_215%2F2011) | src/data/verifikation.ts · src/lib/lohnfortzahlung.ts | zu verifizieren |
| BGer 4A_252/2010 | «Sofortige» Mängelrüge: rechtzeitig, wenn innert längstens sieben Tagen seit Kenntnisnahme erklärt und abgesendet. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=4A_252%2F2010) | src/data/verifikation.ts | zu verifizieren |
| BGer 4A_252/2023 | Wird ein indexierter Mietvertrag stillschweigend unbefristet fortgesetzt, kann sich der Vermieter nicht mehr auf die Indexklausel berufen. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=4A_252%2F2023) | src/data/verifikation.ts · src/lib/teuerung.ts | zu verifizieren |
| BGer 4A_282/2017 | Bei Klageeinleitung läuft der Verzugszins ab Zustellung der Klage/Widerklage. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=4A_282%2F2017) | src/data/verifikation.ts | zu verifizieren |
| BGer 4A_333/2022 | Wer den Mietzinsausstand auch später nicht bezahlt, beruft sich in der Regel rechtsmissbräuchlich auf eine verfrühte Zahlungsverzugskündigung. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=4A_333%2F2022) | src/data/verifikation.ts · src/lib/mietrecht.ts | Quelle geprüft (Session 25.12.2026, E. 4.3, Urteil vom 9.11.2022) · fachliche Abnahme offen |
| BGer 4A_399/2018 | Mängelrüge ausnahmsweise noch rechtzeitig nach elf Kalendertagen seit Kenntnis (Einzelfall). | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=4A_399%2F2018) | src/data/verifikation.ts | zu verifizieren |
| BGer 4A_413/2012 | Rechtsbegehren und Streitgegenstand des Schlichtungsgesuchs fixieren den Streitgegenstand und rahmen die spätere Klage. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=4A_413%2F2012) | src/data/verifikation.ts · src/lib/vorlagen/schlichtungsgesuchBs.ts | zu verifizieren |
| BGer 4A_5/2025 | Festhalten an BGE 78 II 230: kein einseitiger Verzicht des Arbeitgebers zur Befreiung von der Karenzentschädigung (Urteil vom 26.6.2025). | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=4A_5%2F2025) | src/data/verifikation.ts · src/lib/vorlagen/arbeitsvertrag.ts · src/pages/VorlageArbeitsvertrag.tsx | zu verifizieren |
| BGer 4A_514/2007 | Zinsen wachsen linear auf dem Kapital; keine Zinseszinsen, auch nicht im Prozess. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=4A_514%2F2007) | src/data/verifikation.ts | zu verifizieren |
| BGer 4A_517/2010 | Krank ab 2.1.2009: Die Sperrfrist von 30 Tagen lief bis zum 1.2.2009, der erste Krankheitstag ist nicht mitgezählt. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=4A_517%2F2010) | src/data/verifikation.ts · src/lib/sperrfristen.ts | Quelle geprüft (Session 25.12.2026, E. 4.2, Urteil vom 11.11.2010) · fachliche Abnahme offen |
| BGer 4A_58/2019 | Der Verzugszins läuft ab dem Tag nach dem Eintreffen der Mahnung oder nach der Zustellung der Klage. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=4A_58%2F2019) | src/data/verifikation.ts · src/lib/verzugszins.ts | Quelle geprüft (Session 25.12.2026, E. 4.1, Urteil vom 13.1.2020) · fachliche Abnahme offen |
| BGer 4C.250/2006 | Nebenkosten müssen im Mietvertrag selbst besonders aufgeführt sein (Art. 257a Abs. 2 OR); eine Auflistung nur in AGB genügt nicht. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=4C.250%2F2006) | src/data/verifikation.ts · src/lib/vorlagen/mietvertrag.ts | zu verifizieren |
| BGer 4C.375/2000 | Wichtiger Grund (Art. 266g OR) bejaht bei panikartigen Angstzuständen nach Einbruch (ernsthafte Krankheit); Ende unter Wahrung der gesetzlichen Frist. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=4C.375%2F2000) | src/data/verifikation.ts · src/lib/bge.ts | zu verifizieren |
| BGer 4D_25/2010 | Rüge 2–3 Kalendertage nach sicherer Kenntnis des Mangels ist sicher rechtzeitig. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=4D_25%2F2010) | src/data/verifikation.ts | zu verifizieren |
| BGer 5A_190/2023 | In Monaten bemessene Fristen (Art. 166 Abs. 2 SchKG) beginnen am Tag nach der Zustellung; Stillstand während rechtsvorschlagsbedingtem Gerichtsverfahren. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=5A_190%2F2023) | src/data/verifikation.ts | zu verifizieren |
| BGer 5A_288/2012 | Arrestprosekution (Art. 279 SchKG): «Einleitung» bedeutet Stellung des Betreibungsbegehrens. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=5A_288%2F2012) | src/data/verifikation.ts | zu verifizieren |
| BGer 5A_545/2017 | Arresteinsprache (Art. 278 SchKG): Nur die Einsprache ist fristgebunden; die Begründung kann auf Fristansetzung nachgereicht werden. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=5A_545%2F2017) | src/data/verifikation.ts | zu verifizieren |
| BGer 5A_611/2023 | Die Minimalfrist beim Verwertungsbegehren für Grundstücke (Art. 116 SchKG) liegt im Schuldnerinteresse. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=5A_611%2F2023) | src/data/verifikation.ts | zu verifizieren |
| BGer 5A_624/2024 | Das Selbstbestimmungsrecht der auftraggebenden Person ist möglichst weitgehend zu respektieren; die Eignung der beauftragten Person ist nur zurückhaltend zu verneinen. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=5A_624%2F2024) | src/data/verifikation.ts | zu verifizieren |
| BGer 5A_691/2023 | Monatsfristen knüpfen am Tag des fristauslösenden Ereignisses an (nicht am Folgetag) – einheitliche Methode für materielles Recht und Prozessrecht. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=5A_691%2F2023) | src/components/forms/GerichtszitatForm.tsx · src/components/forms/ZpoFristenForm.tsx · src/data/verifikation.ts · src/lib/allgemeineFrist.ts · src/lib/bge.ts · src/lib/gerichtszitat.ts · src/lib/konventionen.ts · src/lib/mietrecht.ts · src/lib/pdf/zpoPdf.ts · src/lib/schkgFristen.ts · src/lib/zpoFristen.ts | zu verifizieren |
| BGer 5A_730/2023 | Entscheide der Aufsichtsbehörde sind i.d.R. keine Betreibungshandlung → keine Verlängerung nach Art. 63 SchKG. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=5A_730%2F2023) | src/data/verifikation.ts · src/lib/schkgPresets.ts | zu verifizieren |
| BGer 5A_852/2014 | Lastenbereinigung (Art. 140 SchKG): Die Bestreitung muss nicht substantiiert werden. | [Suche](https://www.bger.ch/ext/eurospider/live/de/php/aza/http/index.php?lang=de&type=simple_query&query_words=5A_852%2F2014) | src/data/verifikation.ts | zu verifizieren |
| BGE 100 II 245 | Nachehelicher Unterhalt: Ohne Indexklausel im Urteil besteht grundsätzlich kein Anpassungsanspruch (Art. 128 ZGB fakultativ). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F100-II-245%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/teuerung.ts | zu verifizieren |
| BGE 107 II 189 | Relative Empfangstheorie bei der Mietzinserhöhung (Art. 269d OR). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F107-II-189%3Ade&lang=de&type=show_document) | src/data/verifikation.ts | zu verifizieren |
| BGE 108 II 194 | Vertragliche Verkürzung der Verjährung darf die Rechtsverfolgung nicht in unbilliger Weise erschweren. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F108-II-194%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/gewaehrleistung.ts | zu verifizieren |
| BGE 108 III 49 | Bei der 3-Tage-Frist nach Art. 63 SchKG zählen Samstag, Sonntag und staatlich anerkannte Feiertage nicht mit. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F108-III-49%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/fristenEngine.ts | zu verifizieren |
| BGE 111 II 55 | Kenntnis der Person des Ersatzpflichtigen: Identität muss mit Sicherheit bekannt sein; blosser Verdacht genügt nicht. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F111-II-55%3Ade&lang=de&type=show_document) | src/data/verifikation.ts | zu verifizieren |
| BGE 112 II 330 | Formbedürftigkeit der Vollmacht zu beurkundungspflichtigen Grundstücksgeschäften: ältere Linie bejahend; Formfrage nicht eindeutig konsolidiert (vs. Formfreiheits-Praxis). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F112-II-330%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/vorlagen/vollmacht.ts | zu verifizieren |
| BGE 114 II 335 | Unterbrechung durch Gläubigerhandlung: Postaufgabe genügt; Kenntnis des Schuldners nicht erforderlich. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F114-II-335%3Ade&lang=de&type=show_document) | src/data/verifikation.ts | zu verifizieren |
| BGE 114 III 60 | Betreibungsferien hemmen den Fristenlauf nicht; nur Verlängerung bei Fristende in geschlossener Zeit (Art. 63 SchKG). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F114-III-60%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/schkgPresets.ts | zu verifizieren |
| BGE 115 V 437 | Rückrechnung vom Endtermin; Abgrenzung Kündigungsfrist-Verlängerung (Hemmung) von der Lohnfortzahlung. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F115-V-437%3Ade&lang=de&type=show_document) | src/components/forms/KombinierteAnsicht.tsx · src/data/verifikation.ts · src/lib/sperrfristen.ts | zu verifizieren |
| BGE 116 II 140 | Üblicher Bankdiskonto (Abs. 3) = Privatdiskontsatz, nicht Kontokorrent-Zinssatz. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F116-II-140%3Ade&lang=de&type=show_document) | src/data/verifikation.ts | zu verifizieren |
| BGE 116 II 153 | Günstigkeitsvergleich gegenüber GAV-Mindeststandards als Gruppenvergleich (Art. 357 Abs. 2 OR). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F116-II-153%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/vorlagen/arbeitsvertrag.ts | zu verifizieren |
| BGE 117 V 349 | Art. 104 Abs. 1 ist dispositiv; höherer oder tieferer Verzugszins vereinbar. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F117-V-349%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/verzugszins.ts | zu verifizieren |
| BGE 118 II 142 | Bei sich fortentwickelnden Mängeln ist die Rügefrist kürzer zu bemessen. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F118-II-142%3Ade&lang=de&type=show_document) | src/data/verifikation.ts | zu verifizieren |
| BGE 119 II 147 | Die Zahlungsfrist nach Art. 257d OR beginnt nach der relativen Empfangstheorie; der Vermieter muss ihren Ablauf abwarten, bevor er kündigt. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F119-II-147%3Ade&lang=de&type=show_document) | src/components/forms/MietrechtForm.tsx · src/data/verifikation.ts · src/lib/mietrecht.ts | Quelle geprüft (Session 25.12.2026, Regest Ziff. 1–2, E. 2 und E. 3) · fachliche Abnahme offen |
| BGE 119 II 353 | Untermiete: Gewinnverbot – ein Aufschlag ist nur zulässig, soweit ihn Mehrleistungen rechtfertigen (Art. 262 Abs. 2 lit. b OR). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F119-II-353%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/vorlagen/mietvertrag.ts | zu verifizieren |
| BGE 119 III 26 | Bei verschobener Steigerung gilt die Mindestfrist (Art. 138 Abs. 1 SchKG) nicht erneut. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F119-III-26%3Ade&lang=de&type=show_document) | src/data/verifikation.ts | zu verifizieren |
| BGE 120 II 124 | Gleichartiger Grund derselben Ursache (Rückfall) löst nur eine Sperrfrist aus («aucun lien»). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F120-II-124%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/sperrfristen.ts · src/types/legal.ts | zu verifizieren |
| BGE 121 III 156 | Eine Kündigung, deren gesetzliche oder vertragliche Voraussetzungen fehlen, ist unwirksam; das muss der Mieter nicht innert 30 Tagen anfechten. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F121-III-156%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/mietrecht.ts · src/types/legal.ts | Quelle geprüft (Session 25.12.2026, Regest und E. 1c/aa) · fachliche Abnahme offen |
| BGE 121 III 397 | Staffelmiete: Während der Staffelung sind andere Mietzinsanpassungen ausgeschlossen. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F121-III-397%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/vorlagen/mietvertrag.ts | zu verifizieren |
| BGE 121 III 460 | Nebenkosten: Werden nicht anfallende Positionen aufgeführt, riskiert die ganze Nebenkostenabrede die Nichtigkeit. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F121-III-460%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/vorlagen/mietvertrag.ts | zu verifizieren |
| BGE 122 III 53 | Art. 104 Abs. 3 OR gilt nur im objektiv kaufmännischen Verkehr; Schadenszins und Verzugszins sind nicht kumulierbar. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F122-III-53%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/verzugszins.ts | zu verifizieren |
| BGE 124 III 474 | Neue Arbeitsunfähigkeit in der Erstreckungsphase (Abs. 3) löst keine neue Sperrfrist aus. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F124-III-474%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/sperrfristen.ts | zu verifizieren |
| BGE 124 III 57 | Indexmiete: Mischklauseln (Kombination Index/Staffel) sind unzulässig. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F124-III-57%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/vorlagen/mietvertrag.ts | zu verifizieren |
| BGE 125 III 231 | Ein zusammen mit der Wohnung vermieteter Autoabstellplatz untersteht den Bestimmungen über Wohnräume (Art. 253a Abs. 1 OR). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F125-III-231%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/mietrecht.ts | Quelle geprüft (Session 25.12.2026, Regest und E. 2) · fachliche Abnahme offen |
| BGE 125 III 358 | Anfangsmietzins: Ein vertraglicher Ausschluss der Herabsetzung (Art. 270 OR) wäre nichtig. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F125-III-358%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/vorlagen/mietvertrag.ts | zu verifizieren |
| BGE 127 III 318 | Die Lohnfortzahlungspflicht nach Art. 324a OR endet mit der Beendigung des Arbeitsverhältnisses. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F127-III-318%3Ade&lang=de&type=show_document) | src/components/forms/LohnfortzahlungForm.tsx · src/data/verifikation.ts · src/lib/lohnfortzahlung.ts · src/types/legal.ts | zu verifizieren |
| BGE 129 III 276 | Gratifikation: Eine während mindestens dreier Jahre vorbehaltlos ausgerichtete Gratifikation kann trotz Freiwilligkeitsvorbehalt zum Anspruch erstarken (Art. 322d OR). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F129-III-276%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/vorlagen/arbeitsvertrag.ts | zu verifizieren |
| BGE 129 III 618 | Kettenverträge ohne sachlichen Grund werden in ein unbefristetes Arbeitsverhältnis umgedeutet (Art. 334 OR). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F129-III-618%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/vorlagen/arbeitsvertrag.ts | zu verifizieren |
| BGE 130 III 591 | Verzugszinspflicht setzt Fälligkeit und Inverzugsetzung voraus; kein Schaden-/Verschuldensnachweis nötig. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F130-III-591%3Ade&lang=de&type=show_document) | src/data/verifikation.ts | zu verifizieren |
| BGE 131 III 12 | Auf dem Schadenszinsbetrag läuft kein Verzugszins, auch nicht ab Urteilstag (E. 9.3/9.4). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F131-III-12%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/verzugszins.ts | zu verifizieren |
| BGE 131 III 439 | Eine Auslagenpauschale, die die notwendigen Auslagen nicht deckt, ist insoweit nichtig (Art. 327a Abs. 3 OR). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F131-III-439%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/vorlagen/arbeitsvertrag.ts | zu verifizieren |
| BGE 131 III 467 | Massgeblich ist der Zugang der Kündigung; Gegenmeinung zum Fristbeginn (Frist läuft ab Zustellung). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F131-III-467%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/sperrfristen.ts | zu verifizieren |
| BGE 131 III 566 | Ohne Ortsgebrauch rechnet sich die dreimonatige Mietdauer ab Beginn des Mietverhältnisses (1. November → 31. Januar, 30. April, 31. Juli, 31. Oktober). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F131-III-566%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/mietrecht.ts | Quelle geprüft (Session 25.12.2026, E. 3.3) · fachliche Abnahme offen |
| BGE 131 III 61 | Kenntnis vom Schaden (Art. 60 OR): Umstände zu Existenz, Natur und Elementen des Schadens, die eine Klage zu veranlassen und zu begründen vermögen; genaue Bezifferung nicht vorausgesetzt. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F131-III-61%3Ade&lang=de&type=show_document) | src/data/verifikation.ts | zu verifizieren |
| BGE 131 III 623 | Karenzfrist/Anspruch: Bei Kündigungsfrist ≤ 3 Monaten entsteht der Anspruch erst ab dem ersten Tag des vierten Monats. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F131-III-623%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/lohnfortzahlung.ts | zu verifizieren |
| BGE 132 III 226 | Verzicht auf die Verjährungseinrede (altes Recht): Dauer nach dem Parteiwillen, höchstens 10 Jahre (Art. 127 OR); einen Laufbeginn legt der Entscheid nicht fest. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F132-III-226%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/gewaehrleistung.ts · src/lib/verjaehrung.ts | zu verifizieren |
| BGE 133 III 393 | Eheschutzentscheide gelten als vorsorgliche Massnahmen i. S. v. Art. 98 BGG (Beschränkung auf Verfassungsrügen). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F133-III-393%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/bgerRechtsweg.ts · src/lib/zustaendigkeit/rechtsmittel.ts | zu verifizieren |
| BGE 133 III 517 | Dienstjahreswechsel während laufender Sperrfrist: längere Sperrfrist ab erstem AUF-Tag, alte Tage angerechnet. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F133-III-517%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/sperrfristen.ts | zu verifizieren |
| BGE 134 III 354 | Zugangs-/Empfangsprinzip; Rückrechnung der Kündigungsfrist vom Endtermin. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F134-III-354%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/allgemeineFrist.ts · src/lib/sperrfristen.ts | zu verifizieren |
| BGE 134 III 446 | Untermiete ohne Zustimmung des Hauptvermieters: nach schriftlicher Abmahnung ausserordentliche Kündigung des Hauptmietvertrags möglich (Art. 257f Abs. 3 OR). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F134-III-446%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/vorlagen/mietvertrag.ts | zu verifizieren |
| BGE 135 III 206 | Eigenhändige letztwillige Verfügung: Die Unterschrift steht am Schluss der Urkunde (Art. 505 ZGB). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F135-III-206%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/pages/VorlageTestament.tsx | zu verifizieren |
| BGE 135 III 289 | Kenntnis des Bereicherungsanspruchs (Art. 67 OR): genügend Informationen, sodass eine gerichtliche Geltendmachung vernünftigerweise zumutbar ist. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F135-III-289%3Ade&lang=de&type=show_document) | src/data/verifikation.ts | zu verifizieren |
| BGE 135 III 640 | Gleichwertigkeitsmassstab bei Krankentaggeldversicherung (Art. 324a Abs. 4 OR). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F135-III-640%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/lohnfortzahlung.ts · src/lib/vorlagen/arbeitsvertrag.ts | zu verifizieren |
| BGE 137 III 16 | Vertragliche Schadenersatzforderungen werden mit der Verletzung der Vertragspflicht fällig (nicht erst mit Schadenseintritt) – Beginn der ordentlichen Verjährung. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F137-III-16%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/verjaehrung.ts | zu verifizieren |
| BGE 137 III 208 | Absolute Empfangstheorie für den Zugang der Kündigung; Schutz der Familienwohnung auch bei Geschäftsräumen, die zugleich Familienwohnung sind (E. 2.3); im beurteilten Fall keine Nichtigkeit, weil der Mieter den Einzug der Familie nicht angezeigt hatte (E. 2.4 und 2.5, Rechtsmissbrauch). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F137-III-208%3Ade&lang=de&type=show_document) | src/components/forms/MietrechtForm.tsx · src/data/verifikation.ts · src/lib/mietrecht.ts · src/lib/vorlagen/kuendigungMieter.ts · src/pages/VorlageKuendigungMieter.tsx · src/types/legal.ts | Quelle geprüft (Session 25.12.2026, E. 2.3–2.5) · fachliche Abnahme offen |
| BGE 137 III 453 | War die Schuld vor Verzug höher als 5% verzinst, gilt der vertragliche Satz auch für die Verzugszinsen. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F137-III-453%3Ade&lang=de&type=show_document) | src/data/verifikation.ts | zu verifizieren |
| BGE 138 III 225 | Zustellfiktion: Voraussetzung ist, dass mit der Zustellung gerechnet werden musste (Prozessrechtsverhältnis). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F138-III-225%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/allgemeineFrist.ts | zu verifizieren |
| BGE 138 III 615 | Die Klagefrist nach Klagebewilligung untersteht den Gerichtsferien (Art. 145 Abs. 1 ZPO; E. 2.4). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F138-III-615%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/fristenspiegel/klagebewilligung.ts · src/lib/vorlagen/klageVereinfacht.ts · src/lib/zpoPresets.ts · src/pages/VorlageSchlichtungsgesuchBs.tsx | zu verifizieren |
| BGE 139 III 155 | Gratifikation: Bei sehr hohen Einkommen entfällt das Akzessorietätskriterium. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F139-III-155%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/vorlagen/arbeitsvertrag.ts | zu verifizieren |
| BGE 139 III 78 | Art. 145 Abs. 3 ZPO (Hinweis auf Nichtgeltung des Stillstands) ist Gültigkeitsvorschrift; fehlt der Hinweis, stehen die Fristen still. Die Ausnahme «summarisch» gilt auch für die Berufungsfrist gegen einen Summarentscheid. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F139-III-78%3Ade&lang=de&type=show_document) | src/components/forms/ZpoFristenForm.tsx · src/data/verifikation.ts · src/lib/bge.ts · src/lib/zpoFristen.ts · src/lib/zpoPresets.ts · src/types/zpo.ts | zu verifizieren |
| BGE 140 III 227 | Massgeblich für die Klagefrist ist die Eröffnung/Zustellung der Klagebewilligung. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F140-III-227%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/pages/VorlageKlageOrdentlich.tsx · src/pages/VorlageKlageVereinfacht.tsx | zu verifizieren |
| BGE 140 III 244 | Zugang nach absoluter Empfangstheorie; die zivilprozessuale 7-Tage-Zustellfiktion gilt im materiellen Recht nicht. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F140-III-244%3Ade&lang=de&type=show_document) | src/data/verifikation.ts | zu verifizieren |
| BGE 140 III 409 | NUR Beispiel-Zitat der Zitier-Konvention (lib/konventionen.ts) – kein materieller Rechtsprechungsverweis. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F140-III-409%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/gerichtszitat.ts · src/lib/konventionen.ts | zu verifizieren |
| BGE 140 III 555 | Die berufsmässige Vertretung im Zivilprozess ist Anwältinnen und Anwälten vorbehalten (Art. 68 Abs. 2 ZPO). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F140-III-555%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/vorlagen/vollmacht.ts | zu verifizieren |
| BGE 140 III 561 | Der frühere Vorbehalt in Art. 209 Abs. 4 betrifft nur prozessuale Prosequierungsfristen, nicht materielle Verwirkungsfristen. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F140-III-561%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/schkgPresets.ts · src/lib/zpoPresets.ts | zu verifizieren |
| BGE 141 II 429 | Zustellfiktion (7. Tag) gilt unabhängig von einer mit der Post vereinbarten längeren Abholfrist. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F141-II-429%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/allgemeineFrist.ts | zu verifizieren |
| BGE 141 III 170 | Für die Aufsichtsbeschwerde (Art. 17 SchKG) gilt der ZPO-Stillstand nicht (Art. 145 Abs. 4 Satz 2 ZPO). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F141-III-170%3Ade&lang=de&type=show_document) | src/data/verifikation.ts | zu verifizieren |
| BGE 141 III 554 | Gesetzliche Fristen sind nicht erstreckbar (Art. 144 Abs. 1); auch keine «Fristabnahme» (Berufungsantwortfrist). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F141-III-554%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/zpoPresets.ts | zu verifizieren |
| BGE 143 III 149 | Betreibungsferien hemmen – im Gegensatz zu Gerichtsferien – den Fristenlauf nicht (E. 2.1 i.V.m. BGE 114 III 60 E. 2b). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F143-III-149%3Ade&lang=de&type=show_document) | src/data/schkgFeiertage.ts · src/data/verifikation.ts | zu verifizieren |
| BGE 143 III 21 | Schwangerschaftsbeginn (Befruchtung) als Anfangstag der Sperrfrist. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F143-III-21%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/sperrfristen.ts | zu verifizieren |
| BGE 143 III 38 | Altrechtlich (vor 2025): für die Aberkennungsklage galten die Betreibungsferien; Auslöser ist eine Betreibungshandlung. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F143-III-38%3Ade&lang=de&type=show_document) | src/data/verifikation.ts | zu verifizieren |
| BGE 144 III 404 | Bei der Frist zur Ablehnung des Urteilsvorschlags ist der Fristenstillstand zu berücksichtigen (Art. 145 Abs. 2 lit. a findet keine Anwendung). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F144-III-404%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/zpoPresets.ts | zu verifizieren |
| BGE 145 III 345 | Familienrechtliche Unterhaltsbeiträge sind Renten nach Art. 105 Abs. 1 OR; der Verzugszins läuft vom Tag an, an dem das Betreibungsbegehren gestellt (Postaufgabe) wird, nicht ab Zustellung des Zahlungsbefehls. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F145-III-345%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/verzugszins.ts | Quelle geprüft (Session 25.12.2026, E. 4.4.4 und E. 4.4.5) · fachliche Abnahme offen |
| BGE 145 III 365 | Konkurrenzverbot: Schriftformerfordernis (Art. 340 Abs. 1 OR). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F145-III-365%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/vorlagen/arbeitsvertrag.ts | zu verifizieren |
| BGE 146 III 25 | Absolute Frist läuft ab dem schädigenden Verhalten und kann vor Erkennbarkeit des Schadens ablaufen (Asbest-Spätschäden). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F146-III-25%3Ade&lang=de&type=show_document) | src/data/verifikation.ts | zu verifizieren |
| BGE 146 III 265 | Örtliche Zuständigkeit der Schlichtungsbehörde (Gerichtsstände, u. a. Art. 10 ff. ZPO). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F146-III-265%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/pages/VorlageSchlichtungsgesuchBs.tsx | zu verifizieren |
| BGE 147 III 419 | Art. 138 Abs. 1 OR: Neubeginn der Verjährung erst mit Abschluss des Rechtsstreits vor der befassten Instanz (Ausschöpfung des Instanzenzugs). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F147-III-419%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/verjaehrung.ts | zu verifizieren |
| BGE 148 III 126 | Verlängerte Probezeit: Nachzuholen sind die effektiv versäumten Arbeitstage (Art. 335b OR). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F148-III-126%3Ade&lang=de&type=show_document) | src/components/forms/ArbeitstageFeld.tsx · src/components/forms/kuendigungEingaben.ts · src/data/verifikation.ts · src/lib/kuendigungsfrist.ts · src/lib/kuendigungsfristProbezeit.ts · src/lib/mietrecht.ts · src/lib/vorlagen/arbeitsvertrag.ts · src/lib/vorlagen/kuendigungArbeitgeber.ts · src/types/legal.ts | zu verifizieren |
| BGE 149 III 179 | Die Auflage des Kollokationsplans ist keine Betreibungshandlung → für die Kollokationsklage gelten die ZPO-Gerichtsferien (Art. 145 ZPO), nicht Art. 63 SchKG. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F149-III-179%3Ade&lang=de&type=show_document) | src/components/forms/SchkgFristenForm.tsx · src/data/verifikation.ts · src/lib/schkgPresets.ts | zu verifizieren |
| BGE 149 III 202 | Laufende Ferienlohn-Abgeltung im Stundenlohn ist bei Vollzeitbeschäftigung unzulässig – auch bei schwankenden Löhnen (Art. 329d Abs. 2 OR). | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F149-III-202%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/vorlagen/arbeitsvertrag.ts · src/pages/VorlageArbeitsvertrag.tsx | zu verifizieren |
| BGE 150 III 367 | Monatsfrist nach Art. 77 Abs. 1 Ziff. 3 OR endet am gleichbezeichneten Tag des Zielmonats. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F150-III-367%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/allgemeineFrist.ts · src/lib/fristenEngine.ts · src/lib/schkgFristen.ts | zu verifizieren |
| BGE 151 III 81 | Die öffentliche Beurkundung des Vorsorgeauftrags richtet sich nach kantonalem Recht (Art. 55 SchlT ZGB); kein Beizug zweier Zeugen wie beim öffentlichen Testament erforderlich. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F151-III-81%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/vorlagen/vorsorgeauftrag.ts · src/pages/VorlageVorsorgeauftrag.tsx | Quelle geprüft (Session 3.8.2026, E. 3.5.5 und E. 3.6, Urteil vom 17.1.2025) · fachliche Abnahme offen |
| BGE 78 II 230 | Entgeltliches Konkurrenzverbot ohne vorbehaltenes Verzichtsrecht: Der Arbeitgeber kann sich nicht einseitig durch Verzicht von der Karenzentschädigung befreien. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F78-II-230%3Ade&lang=de&type=show_document) | src/data/verifikation.ts · src/lib/vorlagen/arbeitsvertrag.ts | zu verifizieren |
| BGE 81 II 56 | Prüf- und Rügeobliegenheit (Art. 201 OR) gilt analog beim Grundstückkauf und für zugesicherte Eigenschaften. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F81-II-56%3Ade&lang=de&type=show_document) | src/data/verifikation.ts | zu verifizieren |
| BGE 98 II 191 | Massstab der sofortigen Mängelrüge; wenige Kalendertage nach Kenntnis genügen stets. | [Entscheid](https://www.bger.ch/ext/eurospider/live/de/php/clir/http/index.php?highlight_docid=atf%3A%2F%2F98-II-191%3Ade&lang=de&type=show_document) | src/data/verifikation.ts | zu verifizieren |

## Lücken: im Code zitiert, aber NICHT im Verifikations-Register (89)

- **1A.122/2005** — src/lib/rechtsprechung/zitat-extraktion.ts
- **1B_154/2007** — src/lib/strafRechtsmittel.ts
- **1C_45/2024** — src/lib/gerichtszitat.ts
- **1P.184/2001** — src/data/zpoFeiertage.ts
- **2C_37/2016** — src/lib/rechtsprechung/zitat-extraktion.ts
- **4A_100/2020** — src/pages/entscheidLeserRegeln.ts
- **4A_123/2020** — src/lib/rechtsprechung/zitat-extraktion.ts
- **4A_123/2025** — src/lib/gerichtszitat.ts
- **4A_193/2018** — src/lib/verjaehrung.ts
- **4A_195/2016** — src/lib/verjaehrung.ts
- **4A_196/2016** — src/lib/verjaehrung.ts
- **4A_385/2022** — src/data/tarif/verfahrensart-tarife-romandie.ts
- **4A_396/2017** — src/lib/prozesskosten.ts
- **4A_671/2016** — src/lib/verjaehrung.ts
- **4C.298/2000** — src/lib/verjaehrung.ts
- **4D_114/2025** — src/pages/gesetz-leser/v3/PanelEntscheideKontext.ts
- **4P.87/2002** — src/lib/lohnfortzahlung.ts
- **5A_1100/2025** — src/lib/rechtsprechung/typen.ts
- **5A_178/2024** — src/lib/suche/bgeQuery.ts
- **5A_550/2017** — src/data/zpoFeiertage.ts
- **5A_730/2018** — src/lib/verjaehrung.ts
- **5C.171/2000** — src/lib/verjaehrung.ts
- **6B_730/2013** — src/data/zpoFeiertage.ts · src/lib/allgemeineFrist.ts
- **6B_927/2025** — src/pages/gesetz-leser/v3/PanelEntscheideKontext.ts
- **7B_1049/2023** — src/pages/gesetz-leser/v3/PanelEntscheideKontext.ts
- **7B_950/2024** — src/lib/rechtsprechung/besetzung/parser.ts
- **7B_985/2024** — src/pages/gesetz-leser/v3/PanelEntscheideKontext.ts
- **8C_317/2021** — src/lib/kuendigungsfrist.ts
- **9C_396/2018** — src/data/zpoFeiertage.ts · src/lib/bgerRechtsweg.ts · src/lib/bggVwvgFristen.ts
- **9C_429/2022** — src/lib/verjaehrung.ts
- **9C_84/2023** — src/pages/gesetz-leser/v3/PanelEntscheideKontext.ts
- **BGE 100 Ia 305** — src/lib/gerichtszitat.ts
- **BGE 102 II 413** — src/lib/gewaehrleistung.ts
- **BGE 104 II 265** — src/lib/gewaehrleistung.ts
- **BGE 112 II 231** — src/lib/verjaehrung.ts
- **BGE 115 II 456** — src/lib/gewaehrleistung.ts
- **BGE 115 II 464** — src/lib/vorlagen/auftrag.ts
- **BGE 119 II 449** — src/lib/sperrfristen.ts · src/lib/sperrfristen336d.ts
- **BGE 121 III 284** — src/lib/fristenSchnellrechner.ts · src/lib/schkgFristen.ts
- **BGE 123 III 213** — src/lib/verjaehrung.ts
- **BGE 127 III 173** — src/lib/schkgFristen.ts
- **BGE 127 III 543** — src/lib/gewaehrleistung.ts
- **BGE 128 III 271** — src/lib/vorlagen/arbeitsvertrag.ts
- **BGE 130 III 362** — src/lib/gewaehrleistung.ts · src/lib/vorlagen/werkvertrag.ts · src/lib/werkvertragFristen.ts
- **BGE 131 I 24** — src/lib/rechtsprechung/rubrum.ts
- **BGE 133 I 270** — src/lib/strafRechtsmittel.ts
- **BGE 137 I 305** — src/lib/rechtsprechung/zitat-extraktion.ts
- **BGE 137 III 47** — src/lib/rechtsprechung/register.ts
- **BGE 137 IV 122** — src/lib/bgerRechtsweg.ts
- **BGE 138 III 610** — src/lib/schkgFristen.ts · src/lib/zpoFristen.ts
- **BGE 139 II 134** — src/components/rechtsprechung/EntscheidBody.tsx
- **BGE 140 III 86** — src/lib/rechtsprechung/ecli.ts
- **BGE 142 V 442** — src/lib/materialien/gattung.ts
- **BGE 144 II 486** — src/lib/rechtsprechung/abschnitte.ts · src/lib/verzahnung/entscheid-kanten.ts
- **BGE 144 III 152** — src/lib/kuendigungsfrist.ts
- **BGE 146 II 111** — src/lib/rechtsprechung/zitat-extraktion.ts
- **BGE 146 III 1** — src/components/layout/Shell.tsx · src/pages/entscheidLeserRegeln.ts
- **BGE 147 I 268** — src/lib/rechtsprechung/zitat-extraktion.ts
- **BGE 147 II 287** — src/lib/rechtsprechung/besetzung/parser.ts
- **BGE 147 II 454** — src/lib/rechtsprechung/besetzung/parser.ts
- **BGE 147 III 121** — src/lib/rechtsprechung/zitat-extraktion.ts
- **BGE 147 III 209** — src/components/verzahnung/KantenChip.tsx · src/lib/verzahnung/glossar.ts
- **BGE 147 III 218** — src/lib/rechtsprechung/seitenmarker.ts
- **BGE 147 III 440** — src/lib/rechtsprechung/besetzung/parser.ts
- **BGE 148 III 57** — src/components/suche/trefferAnatomie.ts
- **BGE 148 V 114** — src/lib/rechtsprechung/besetzung/parser.ts
- **BGE 149 I 343** — src/lib/rechtsprechung/zitat-extraktion.ts
- **BGE 150 II 379** — src/components/rechtsprechung/EntscheidBody.tsx
- **BGE 150 III 137** — src/lib/rechtsprechung/browse.ts
- **BGE 150 III 160** — src/pages/gesetz-leser/artikelBezeichnung.ts
- **BGE 150 III 34** — src/lib/suche/bgeQuery.ts
- **BGE 150 III 38** — src/lib/suche/bgeQuery.ts
- **BGE 150 III 385** — src/lib/suche/bgeQuery.ts
- **BGE 150 IV 273** — src/lib/rechtsprechung/zitat-extraktion.ts
- **BGE 150 IV 86** — src/lib/rechtsprechung/zitat-extraktion.ts
- **BGE 151 III 377** — src/lib/fedlex/spannen.ts
- **BGE 151 III 95** — src/pages/gesetz-leser/v3/entscheideOrdnung.ts
- **BGE 151 IV 175** — src/lib/rechtsprechung/besetzung/parser.ts
- **BGE 151 IV 98** — src/lib/rechtsprechung/besetzung/parser.ts
- **BGE 152 I 105** — src/components/rechtsprechung/EntscheidBody.tsx
- **BGE 152 I 65** — src/lib/normtext/werkzeuge.ts · src/lib/suche/bgeQuery.ts · src/pages/Abdeckung.tsx · src/pages/Suche.tsx
- **BGE 152 III 319** — src/lib/verjaehrung.ts
- **BGE 152 III 92** — src/lib/rechtsprechung/sachverhalt.ts
- **BGE 152 IV 14** — src/lib/rechtsprechung/register.ts · src/pages/entscheidLeserRegeln.ts
- **BGE 152 V 20** — src/lib/rechtsprechung/typen.ts
- **BGE 152 V 52** — src/components/start/SuchBlock.tsx · src/lib/tabs.ts
- **BGE 42 II 331** — src/lib/verjaehrung.ts
- **BGE 73 III 91** — src/lib/schkgPresets.ts
- **BGE 96 III 46** — src/lib/schkgPresets.ts

→ Nachregistrieren in `src/data/verifikation.ts` (Aussage formulieren,
`verifiziert: false`), dann dieses Register neu generieren.

