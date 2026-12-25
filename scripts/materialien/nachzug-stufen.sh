#!/usr/bin/env bash
# ─── Materialien-Nachzug: Bash-Rümpfe der Workflow-Stufen (MONITOR, 6.10.2026) ──────────────
# Aufrufer: .github/workflows/materialien-nachzug.yml, je Stufe `bash <dieses Skript> <stufe>`.
# Die `if:`-Bedingungen bleiben im Workflow (sie steuern die Stufen); hier stehen nur die Rümpfe,
# ausgelagert am 6.10.2026 gegen den Steuerflächen-Deckel (check:steuerflaeche, §17-Gegengewicht:
# erst streichen, dann hinzufügen). Tests: src/tests/materialien-nachzug.test.ts fährt jede Stufe
# über die run-Zeile des Workflows gegen Ersatz-gh/-git/-npm.
#
# Auftrag David 6.10.2026 «mach die materialien». Bis dahin meldete check:materialien-netz Drift
# nur im Wochenbericht des Normen-Monitors (check:netz:bericht); nachgeführt wurde von Hand
# (materialien:snapshot je Quelle + materialien:kaskade). Der Bot macht den Handablauf.
#
# Ablauf: npm run materialien:nachzug (scripts/materialien/nachzug.ts, Begründungen dort):
#   check:materialien-netz → je driftender Quelle materialien:snapshot + materialien →
#   materialien:kaskade --ohne-revisionen → Pfad-Wache → Rauschschutz (angehängte dok-Zeilen).
#   Vorprüfung vor jedem Netz-Abruf: offener Nachzug-PR ⇒ kein Abruf, status=keine, Alter des PR im
#   Störungs-Zettel (rot, wenn auch der Rot-Zettel offen ist). Ein geschlossener, nicht gemergter
#   Nachzug-PR gibt frei.
#   status=keine     → nichts zu tun, nur Datumsstempel oder Quelle gestört: kein PR.
#   status=anfuegung → nur neue Dokumente oder geänderter offener Rest: normaler PR.
#   status=pruefen   → Dokument geändert, entlistet oder wieder gelistet: PR als ENTWURF.
#
# GRÜN MIT STÖRUNGS-ZETTEL (alarm:materialien-nachzug-netz): Quelle oder Publikation nicht lesbar, oder
# ein offener Bot-PR hält den Nachzug auf.
# Ein Zettel, je Lauf ein Kommentar, geschlossen beim ersten Lauf ohne Störung. Nichts wird pausiert.
# ROT MIT ROT-ZETTEL (alarm:materialien-nachzug): Werkzeugdefekt, Widerspruch, Tore rot, Abbruch. Der
# nächste geplante Lauf versucht es wieder; ging dabei ein ESTV-MWST-Abruf verloren, dort zuerst nur ein
# kurzer Versuch (zweites Label, nachzug.ts Ziff. 9). Ein grüner Lauf, der nichts auslässt, schliesst den
# Zettel. trockenlauf fasst keine Zettel an.
#
# ESTV-MWST (robots.txt `Disallow: /`): Vollabruf (~3100 Abrufe, Concurrency ≤ 2, 300 ms Delay,
# identifizierender UA — adapter-estv-mwst.ts) NUR bei erkannter Änderung. Entscheid David
# 6.10.2026 (Chat): «Ja, mit einschliessen»; Grenze: kein zusätzlicher periodischer Vollcrawl.
# Der Step-Timeout der Stufe «Nachzug» (270) liegt unter dem Job-Timeout (300) und über dem
# Ladefenster (MWST_LADEN_BIS_MINUTE 240): eine Zeitüberschreitung färbt die Stufe rot, failure()
# greift sicher und der Rot-Zettel entsteht (bei Job-Timeout nicht belegt; GP 6.10.).
#
# NIE Auto-Merge: public/materialien/** und das Zustands-Manifest liegen auf dem Risikopfad
# (istRisikoPfad, scripts/gegenpruefung/kern.ts); der Merge-Schutz verlangt ein Verdikt.
# Takt montags 02:43 UTC (bis 25.12.2026 05:43): der Vollabruf braucht rund 190 min und soll fertig sein,
# bevor der Normen-Monitor (07:17) dieselbe Quelle abfragt; der Wochenbericht misst dann den neuen Stand.
#
# Stufen (Umgebung setzt der Workflow je Stufe):
#   lauf         Vorab-Abfragen (offene PR-Köpfe, Rot- und Störungs-Zettel) VOR dem Bot-Aufruf,
#                dann npm run materialien:nachzug. Env: QUELLEN AUSLOESER DATUM GH_TOKEN.
#   netz-zettel  Störungs-Zettel: anlegen | kommentieren | schliessen. FAIL-SAFE: scheitert Anlegen/
#                Kommentieren, wird der Lauf ROT — sonst bliebe die Störung unsichtbar.
#                Schliessen scheitert ⇒ Warnung. Läuft NACH «pr», damit kein fertiger Abruf verloren geht.
#   tore         Tore auf dem nachgeführten Stand; rc nach $GITHUB_OUTPUT, Stufe selbst grün.
#   trocken      trockenlauf: Änderungen nur anzeigen.
#   pr           Zweig, Commit, PR (Entwurf bei status=pruefen), CI-Dispatch. NIE Auto-Merge.
#   rot          Lauf rot färben (Werkzeugdefekt, Widerspruch, Tore rot).
#   zettel-rot   Rot-Zettel anlegen oder kommentieren (jeder rote/abgebrochene Lauf), Rückstellung
#                setzen oder aufheben.
#                FAIL-SAFE: scheitert die Pflege, bleibt der Lauf rot.
#   zettel-gruen Rot-Zettel schliessen (grüner Lauf mit echtem Ergebnis); Scheitern ⇒ Warnung.

# Arbeitsordner (PR-Text, Commit-Text). NICHT im Job-level env des Workflows: dort gibt es den
# runner-Kontext nicht, GitHub verwarf die ganze Datei (HTTP 422, Vorfall #1336, 6.10.2026; Tor
# src/tests/workflow-kontexte.test.ts). RUNNER_TEMP ist in jeder Stufe gleich; Default wie nachzug-run.ts.
NACHZUG_TMP="${NACHZUG_TMP:-${RUNNER_TEMP:-.gate}/materialien-nachzug}"
export NACHZUG_TMP

ROT_ABFRAGE="repos/$GITHUB_REPOSITORY/issues?labels=alarm:materialien-nachzug&state=open&creator=github-actions%5Bbot%5D"
RUECKSTELL_LABEL="materialien-nachzug:mwst-zurueckgestellt"
RUECK_ABFRAGE="repos/$GITHUB_REPOSITORY/issues?labels=alarm:materialien-nachzug,$RUECKSTELL_LABEL&state=open&creator=github-actions%5Bbot%5D"
NETZ_ABFRAGE="repos/$GITHUB_REPOSITORY/issues?labels=alarm:materialien-nachzug-netz&state=open&creator=github-actions%5Bbot%5D"
ERSTE_NR='[.[]|select(.pull_request|not)][0].number // empty'

case "${1:-}" in
  lauf)
    set -euo pipefail
    OFFENE_PRS=$(gh pr list --state open --limit 500 --json headRefName,createdAt --jq '.[]|.headRefName+" "+.createdAt[0:10]')
    ROT_ZETTEL=$(gh api "$ROT_ABFRAGE" -q "$ERSTE_NR")
    RUECKSTELLUNG=$(gh api "$RUECK_ABFRAGE" -q "$ERSTE_NR")
    NETZ_ZETTEL=$(gh api "$NETZ_ABFRAGE" -q "$ERSTE_NR")
    export OFFENE_PRS ROT_ZETTEL RUECKSTELLUNG NETZ_ZETTEL
    npm run materialien:nachzug -- --datum="${DATUM}" --quellen="${QUELLEN}"
    ;;

  netz-zettel)
    set -euo pipefail
    trap 'echo "::error::Störungs-Zettel-Pflege gescheitert (Z. $LINENO) — ohne Zettel bliebe die Störung unsichtbar, darum Lauf ROT (fail-safe)"; exit 1' ERR
    case "$AKTION" in
      schliessen)
        trap 'echo "::warning::Störungs-Zettel-Schliessen gescheitert (Z. $LINENO), Lauf unberührt"; exit 0' ERR
        gh issue close "$NR" --reason completed --comment "🟢 Materialien-Nachzug am $(date +%F) wieder ohne Störung. Lauf: ${RUN_URL}"
        ;;
      kommentieren)
        gh issue comment "$NR" --body "Weiterhin nicht nachgeführt am $(date +%F): ${STOERUNG}. Lauf: ${RUN_URL}"
        ;;
      anlegen)
        gh label create alarm:materialien-nachzug-netz --color FBCA04 --description "Materialien-Nachzug: etwas nicht nachgeführt (materialien-nachzug.yml)" >/dev/null 2>&1 || true
        gh issue create --label alarm:materialien-nachzug-netz --title "🟠 Materialien-Nachzug: etwas steht aus ($(date +%F))" --body "Nicht nachgeführt: ${STOERUNG}. Der gespeicherte Stand dieser Dokumente bleibt unverändert. Jeder Lauf versucht es erneut und schreibt hier weiter; der erste Lauf, in dem nichts aussteht, schliesst den Zettel. Lauf: ${RUN_URL}"
        ;;
      *) echo "::error::Unbekannte Zettel-Aktion «${AKTION}»"; exit 1 ;;
    esac
    ;;

  tore)
    set +e
    rc=0
    npm run check:materialien || rc=1
    npm run check:entstehung || rc=1
    npm run check:zaehler || rc=1
    npm run check:paritaet || rc=1
    npm run check:datenhaltung || rc=1
    npx vitest run src/tests/materialien-register.test.ts src/tests/materialien-zustand.test.ts src/tests/soft-law-zustand.test.ts src/tests/kanten-erlasse.test.ts src/tests/materialien-nachzug.test.ts --maxWorkers=2 || rc=1
    echo "rc=$rc" >> "$GITHUB_OUTPUT"
    if [ "$rc" != 0 ]; then echo "::warning::Tore rot auf dem nachgeführten Materialien-Stand"; fi
    exit 0
    ;;

  trocken)
    git -c core.quotePath=false status --short | head -200
    git diff --stat | tail -5
    cat "$NACHZUG_TMP/pr-body.md" >> "$GITHUB_STEP_SUMMARY"
    ;;

  pr)
    set -euo pipefail
    # Nichts Bestehendes geändert, aber Tore rot: kein PR, Lauf rot (Wächter). Ein Entwurf (pruefen)
    # geht mit Tor-Vermerk raus — er braucht ohnehin eine Session.
    if [ "$STATUS" = anfuegung ] && [ "$TORE" != 0 ]; then
      echo "::error::Nichts Bestehendes geändert, aber Tore rot — kein PR. Log der Tor-Stufe lesen."
      exit 1
    fi
    # Offener Bot-PR ⇒ schon die Stufe «Nachzug» bricht ab (vorpruefung, B1) — hier kein Zweitcheck.
    branch="chore/materialien-nachzug-${DATUM}"
    body="$NACHZUG_TMP/pr-body.md"
    if [ "$TORE" != 0 ]; then
      printf '\n**Tore im Bot-Lauf: ROT** — Log des Laufs %s/%s/actions/runs/%s.\n' \
        "$GITHUB_SERVER_URL" "$GITHUB_REPOSITORY" "$GITHUB_RUN_ID" >> "$body"
    else
      printf '\nTore im Bot-Lauf grün: check:materialien · check:entstehung · check:zaehler · check:paritaet · check:datenhaltung · vitest Materialien-Register/-Zustand/Kanten/Nachzug.\n' >> "$body"
    fi
    git config user.name  "materialien-nachzug-bot"
    git config user.email "noreply@anthropic.com"
    git checkout -b "$branch"
    # GENAU die erlaubten Pfade (ERLAUBTE_PFADE in scripts/materialien/nachzug.ts — Test koppelt);
    # -A, damit verwaiste Kanten-Shards als Löschung mitgehen.
    git add -A -- bibliothek/register/soft-law-zustand.jsonl public/materialien/ src/data/startseiteZaehler.generated.ts daten-manifest.json
    {
      echo "chore(materialien): Soft-Law-Nachzug ${DATUM} (${QUELLEN_LAUF})"
      echo
      echo "Automatischer Lauf materialien-nachzug.yml (scripts/materialien/nachzug.ts),"
      echo "Bot-Tor: ${STATUS}. Je Quelle materialien:snapshot + materialien, dann"
      echo "materialien:kaskade --ohne-revisionen. Quellen: amtliche Publikationen von"
      echo "SECO, EDOEB und ESTV (Hub-/Index-/ToC-Seiten, Abruf ${DATUM})."
      echo
      echo "Roadmap: MONITOR"
      echo "Gegenpruefung: ausstehend — Bot-PR, Session prüft"
      echo "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
    } > "$NACHZUG_TMP/commit.txt"
    git commit -F "$NACHZUG_TMP/commit.txt"
    # Bot-eigener Zweig: ein Rest aus einem abgebrochenen Lauf (Zweig ohne PR) wird überschrieben.
    git push --force -u origin "$branch"
    if [ "$STATUS" = pruefen ]; then
      gh pr create --draft --base main --head "$branch" \
        --title "chore(materialien): Soft-Law-Nachzug ${DATUM} — ENTWURF, geänderte/entlistete Dokumente prüfen" \
        --body-file "$body"
    else
      gh pr create --base main --head "$branch" \
        --title "chore(materialien): Soft-Law-Nachzug ${DATUM} (${QUELLEN_LAUF})" \
        --body-file "$body"
    fi
    # CI anstossen (github.token löst keine PR-Workflows aus; workflow_dispatch ist die Ausnahme).
    if gh workflow run ci.yml --ref "$branch"; then
      echo "CI (ci.yml) auf '${branch}' angestossen."
    else
      echo "::warning::ci.yml-Dispatch auf '${branch}' fehlgeschlagen — der Wächter zieht die Kontexte nach."
    fi
    ;;

  rot)
    if [ -n "$ROT" ]; then echo "::error::${ROT}"; fi
    if [ "${TORE:-0}" != 0 ]; then echo "::error::Tore auf dem nachgeführten Materialien-Stand rot — siehe Stufe «Tore»."; fi
    exit 1
    ;;

  zettel-rot)
    set -euo pipefail
    trap 'echo "::error::Rot-Zettel-Pflege gescheitert (Z. $LINENO) — Lauf-Log lesen"; exit 1' ERR
    grund=""
    [ "$LAUF" = failure ] && grund="${grund} Stufe «Nachzug» rot (Meldung im Lauf-Log);"
    [ -n "$ROT" ] && grund="${grund} ${ROT};"
    [ -n "$TORE" ] && [ "$TORE" != 0 ] && grund="${grund} Tore rot auf dem nachgeführten Stand;"
    [ -z "$grund" ] && grund=" Lauf rot oder abgebrochen in einer anderen Stufe (PR, Zettel, Zeitüberschreitung);"
    text="Lauf ROT am $(date +%F):${grund} Der nächste geplante Lauf versucht es wieder; ein grüner Lauf schliesst den Zettel."
    nr=$(gh api "$ROT_ABFRAGE" -q "$ERSTE_NR")
    # Rückstellung nur, wenn ein begonnener MWST-Abruf am Defekt verloren ging: in Abruf/Vergleich/
    # Projektion oder an den Toren. Scheitert nur das Anlegen des PR, erst beim zweiten roten Lauf in
    # Folge, sonst lüde ein dauerhaft kaputter PR-Schritt jede Woche alles neu. Leer ⇒ unverändert.
    halten=""
    case "${MWST:-}" in
      begonnen | widerspruch) halten=ja ;;
      geladen)
        halten=nein
        if [ "${PR:-}" = failure ] && { [ "${TORE:-0}" != 0 ] || [ -n "$nr" ]; }; then halten=ja; fi
        ;;
    esac
    if [ "$halten" = ja ]; then text="${text} ESTV-MWST: dabei zuerst nur ein kurzer Versuch (höchstens 30 Minuten)."; fi
    text="${text} Lauf: ${RUN_URL}"
    if [ -n "$nr" ]; then
      gh issue comment "$nr" --body "$text"
    else
      gh label create alarm:materialien-nachzug --color D93F0B --description "Materialien-Nachzug: roter Lauf (materialien-nachzug.yml)" >/dev/null 2>&1 || true
      nr=$(gh issue create --label alarm:materialien-nachzug --title "🔴 Materialien-Nachzug: roter Lauf ($(date +%F))" --body "$text")
    fi
    if [ "$halten" = ja ]; then
      gh label create "$RUECKSTELL_LABEL" --color D4C5F9 --description "ESTV-MWST: nächster geplanter Lauf versucht es nur kurz" >/dev/null 2>&1 || true
      gh issue edit "$nr" --add-label "$RUECKSTELL_LABEL"
    elif [ "$halten" = nein ] && [ -n "${RUECKSTELLUNG:-}" ]; then
      gh issue edit "$nr" --remove-label "$RUECKSTELL_LABEL"
    fi
    ;;

  zettel-gruen)
    set -euo pipefail
    trap 'echo "::warning::Rot-Zettel-Schliessen gescheitert (Z. $LINENO), Lauf unberührt"; exit 0' ERR
    gh issue close "$NR" --reason completed --comment "🟢 Materialien-Nachzug am $(date +%F) grün. Lauf: ${RUN_URL}"
    ;;

  *) echo "::error::nachzug-stufen.sh: unbekannte Stufe «${1:-}»" >&2; exit 1 ;;
esac
