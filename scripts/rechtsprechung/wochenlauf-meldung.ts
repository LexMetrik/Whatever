// ─── Wochenlauf: Bericht am blockierenden Wochen-PR (CLI, gh) ──────────────
//
//   vite-node scripts/rechtsprechung/wochenlauf-meldung.ts -- --nr=<PR> \
//     --datum=YYYY-MM-DD --grund=<text> --lauf=<url> [--verworfen]
//
// EIN Bot-Kommentar je PR, den jeder ausgesetzte oder verworfene Lauf um eine
// Zeile fortschreibt. Kommentar statt Issue: dafür reicht `pull-requests: write`.
// GH_TOKEN MUSS das github.token sein (Autor vom Typ «Bot»): ein Kommentar über
// das PAT zählte in inPruefung (wochenlauf-kern.ts) als Mensch und sperrte den
// PR selbst. Scheitert das Schreiben, endet der Schritt rot (einziges Signal).
import { execFileSync } from 'node:child_process';
import { LABEL_IN_PRUEFUNG } from './wochenlauf-kern';

export const MARKE = '<!-- wochenlauf-blockiert -->';
export interface Meldung { nr: string; datum: string; grund: string; lauf: string; verworfen: boolean; /** letztes Setzen des Labels; genannt nur, wenn das Label der Grund ist */ seit: string | null }

/** Neuer Kommentartext: Klartext-Kopf plus alle bisherigen Lauf-Zeilen plus diese. */
export function baueMeldung(alt: string, m: Meldung): string {
  const zeilen = alt.split(/\r?\n/).filter((z) => /^- \d{4}-\d{2}-\d{2}: /.test(z));
  zeilen.push(`- ${m.datum}: ${m.verworfen ? 'gerechnet, aber **verworfen** (Ergebnis 90 Tage als Artefakt «wochenlauf-ergebnis» am Lauf)' : 'ausgesetzt, nichts gerechnet'} · ${m.lauf}`);
  return [
    MARKE,
    `**Dieser PR hält den Nachzug der Urteile an.** Solange er offen und in Prüfung ist, kommen keine neuen Entscheide in die Sammlung.`,
    '',
    `Grund: ${m.grund || 'in Prüfung'}${m.seit && m.grund === `Label ${LABEL_IN_PRUEFUNG}` ? ` (Label seit ${m.seit})` : ''}. Betroffene Läufe bisher: ${zeilen.length}.`,
    '',
    `Zu tun: PR #${m.nr} prüfen und landen oder schliessen. Der nächste Lauf zieht dann wieder nach.`,
    '',
    ...zeilen,
  ].join('\n');
}

const gh = (...a: string[]) => execFileSync('gh', a, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

function main(): void {
  const arg = (n: string) => process.argv.find((a) => a.startsWith(n + '='))?.slice(n.length + 1) ?? '';
  const nr = arg('--nr');
  if (!/^\d+$/.test(nr)) { console.error('--nr=<PR> nötig'); process.exit(2); }
  const pfad = `repos/{owner}/{repo}/issues/${nr}`;
  const seit = gh('api', '--paginate', `${pfad}/events`, '--jq', `.[] | select(.event == "labeled" and .label.name == "${LABEL_IN_PRUEFUNG}") | .created_at[0:10]`).trim().split('\n').at(-1) || null;
  const treffer = gh('api', '--paginate', `${pfad}/comments`, '--jq', `.[] | select(.user.type == "Bot" and (.body | startswith("${MARKE}"))) | {id, body} | tojson`).trim().split('\n').filter(Boolean)[0];
  const alt = treffer ? JSON.parse(treffer) as { id: number; body: string } : null;
  const body = baueMeldung(alt?.body ?? '', { nr, datum: arg('--datum'), grund: arg('--grund'), lauf: arg('--lauf'), verworfen: process.argv.includes('--verworfen'), seit });
  if (alt) gh('api', '-X', 'PATCH', `repos/{owner}/{repo}/issues/comments/${alt.id}`, '-f', `body=${body}`);
  else gh('api', '-X', 'POST', `${pfad}/comments`, '-f', `body=${body}`);
  console.log(`[wochenlauf-meldung] Bericht an PR #${nr} ${alt ? 'fortgeschrieben' : 'angelegt'}.`);
}

if (!process.env.VITEST) main(); // wie wochenlauf-basis.ts: nicht beim Import im Test
