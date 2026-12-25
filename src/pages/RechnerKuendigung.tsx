import { useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ThemenEinstieg } from '../components/ThemenEinstieg';
import { Card } from '../components/ui/Card';
import { Tabs } from '../components/ui/Tabs';
import { LohnfortzahlungForm } from '../components/forms/LohnfortzahlungForm';
import { KuendigungSperrForm } from '../components/forms/KuendigungSperrForm';
import { KombinierteAnsicht } from '../components/forms/KombinierteAnsicht';
import { BekannteFehlerRahmen } from '../components/BekannterFehler';
import { RechnerKopf } from '../components/layout/RechnerKopf';
import { TagerechnerRueckverweis } from '../components/TagerechnerRueckverweis';
import { EreignisFristenSektion } from '../components/forms/EreignisFristen';
import { kuendigungAusAdresse } from '../components/forms/kuendigungEingaben';
import { adressTeil } from '../lib/permalink';
import { getCalculator } from '../lib/calculators';
import { KOMBI_LINK_SPEC, KSP_LINK_SPEC, LF_LINK_SPEC } from '../lib/rechnerPermalinks';
import { ReiterAdresse } from '../hooks/useAdresse';

type Tab = 'a' | 'b_c' | 'kombiniert';
const TABS: { id: Tab; label: string; sub: string }[] = [
  { id: 'a', label: 'A – Lohnfortzahlung', sub: 'Art. 324a OR' },
  { id: 'b_c', label: 'B+C – Kündigung', sub: 'Art. 335c / 336c OR' },
  { id: 'kombiniert', label: 'Kombiniert', sub: 'A + B + C' },
];

// Abschnitt-Anker der Startseiten-Split-Karten → Tab-Vorauswahl. `#kombiniert` hat keine Karte; er
// ist der Anker des dritten inneren Reiters, damit jeder Reiter eine Adresse hat (O-69a).
const HASH_TAB: Record<string, Tab> = {
  '#lohnfortzahlung': 'a',
  '#kuendigung': 'b_c',
  '#kombiniert': 'kombiniert',
};
const TAB_HASH: Record<Tab, string> = {
  a: '#lohnfortzahlung',
  b_c: '#kuendigung',
  kombiniert: '#kombiniert',
};

// Die drei Reiter teilen sich die Adresse: Gleiche Angaben (Vertragsbeginn, Kanton …) stehen einmal darin, die übrigen
// lässt der offene Reiter stehen. Sonst löschte schon ein Blick in einen anderen Reiter, was hier erfasst ist.
const parameter = (spec: object) => Object.values(spec).map((f: { p: string }) => f.p);
const PARAMETER: Record<Tab, string[]> = { a: parameter(LF_LINK_SPEC), b_c: parameter(KSP_LINK_SPEC), kombiniert: parameter(KOMBI_LINK_SPEC) };
const fremdFuer = (tab: Tab) => new Set(Object.values(PARAMETER).flat().filter((p) => !PARAMETER[tab].includes(p)));

// Arbeitsrechts-Rechner unter /rechner/kuendigung. Berechnungslogik UNVERÄNDERT;
// nur der Seitenrahmen (Kopf + Tabs + Disclaimer) ist neu.
export function RechnerKuendigung() {
  const calc = getCalculator('kuendigung')!;
  const { hash, pathname, search } = useLocation();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>(HASH_TAB[hash] ?? 'a');
  // O-69a (16.10.2026): der innere Reiterwechsel schrieb den Hash nie nach — GEMESSEN (Dev-Server,
  // headless Chromium 1280×900, visibilityState visible): `/rechner/kuendigung#kuendigung`, «Kombiniert»
  // gewählt ⇒ Adresse und gespeicherter Reiter blieben `#kuendigung`, ein Reload öffnete «B+C»; von der
  // blanken Seite aus blieb die Adresse ganz ohne Hash, das Neuladen öffnete «Lohnfortzahlung». Jetzt
  // folgt die Adresse dem Reiter — wie die Weiche der Zuständigkeit (`RechnerZustaendigkeit.wegWechsel`):
  // `replace` (kein History-Eintrag je Reiter-Klick), `search` trägt den Stand des verlassenen Reiters. Der Titel-Reiter bleibt gleich
  // (`splitKarte`: diese Seite folgt dem Hash nicht, Titelwahl offen).
  const ziel = useRef<string | null>(null);
  // Block 336b: Sein Datum folgt der Kündigung in der Adresse, gleich in welchem Reiter sie sich ändert. Darum rechnet
  // die Seite das Ende, nicht der Reiter, der gerade offen ist. Übernommen wird, sobald sich eine Angabe der Kündigung
  // ändert; beim Öffnen nur, wenn der Block keinen eigenen Stand mitbringt (RV-156). Beispielwerte zählen erst danach.
  const [kuendigung, setKuendigung] = useState(() => {
    const k = kuendigungAusAdresse(search);
    return { ...k, angaben: k.angaben && !adressTeil(search, 'block') ? 'beim Öffnen' : k.angaben, runde: 0 };
  });
  const reiterAdresse = useMemo(() => ({
    fremd: fremdFuer(tab),
    melde: (z: string) => {
      ziel.current = z;
      setKuendigung((alt) => {
        const neu = kuendigungAusAdresse(z);
        return neu.angaben === alt.angaben ? alt : { ...neu, runde: alt.runde + (alt.angaben ? 1 : 0) };
      });
    },
  }), [tab]);
  const tabWechsel = (t: Tab) => {
    setTab(t);
    if (TAB_HASH[t] !== hash) navigate({ pathname, search: ziel.current ?? search, hash: TAB_HASH[t] }, { replace: true });
  };

  // Hash-Navigation (z. B. «Verwandte Rechner»-Link von der anderen Split-Karte) —
  // Sync während des Renderns statt im Effect (React-Pattern «adjusting state»).
  const [letzterHash, setLetzterHash] = useState(hash);
  if (hash !== letzterHash) {
    setLetzterHash(hash);
    if (HASH_TAB[hash]) setTab(HASH_TAB[hash]);
  }

  return (
    <div className="space-y-6">
      <RechnerKopf calc={calc} />
      <TagerechnerRueckverweis />

      {/* E-2 (Design-Konsistenz 31.8.2026): hier stand eine wortgleiche Kopie
          der Segmented-Control aus `ui/Tabs` — dieselben Zustands-Klassen
          («bg-surface-raised text-brass-700 shadow-sm border border-line»),
          nur mit eigener Geometrie. Ersetzt durch den geteilten Baustein in
          der Variante `zweizeilig` (§5/§10); er bringt zusätzlich die
          ARIA-Tabs-Semantik mit Pfeiltasten-Navigation und die Klartext-Zeile
          im Ausdruck mit. */}
      <Tabs
        items={TABS.map((t) => ({
          code: t.id,
          label: (
            <>
              <span className="block">{t.label}</span>
              {/* `opacity-70` → Token (QS-UI Teilpass (e), 5.9.2026): Opazität
                  auf Text hebelt jede Kontrast-Zusage der Token-Schicht aus —
                  sie rechnet die FERTIGE Farbe gegen den Grund und macht aus
                  einer geprüften Farbe eine ungeprüfte. Gemessen am neuen
                  Flächen-Tor: im aktiven Reiter wurde brass-700 (#826225) zu
                  #A89166 auf #FFFEFC = 3.01:1 (AA verlangt 4.5) — `color-contrast`,
                  serious. ink-600 (#56534C) ist die gedämpfte Stufe des Hauses
                  und liegt in BEIDEN Reiter-Zuständen über AA. */}
              <span className="block text-xs font-normal text-ink-600">{t.sub}</span>
            </>
          ),
        }))}
        value={tab} onChange={tabWechsel} groesse="zweizeilig" ariaLabel="Berechnungs-Variante" />

      <ReiterAdresse.Provider value={reiterAdresse}>
      <Card>
        {tab === 'a' && <LohnfortzahlungForm />}
        {/* WARNHINWEIS: Kündigung/Sperrfristen (B+C, auch in «Kombiniert») und
            die 336b-Fristen unten sind das Werkzeug `kuendigung-sperrfristen`. */}
        {tab === 'b_c' && <BekannteFehlerRahmen werkzeug="kuendigung-sperrfristen"><KuendigungSperrForm /></BekannteFehlerRahmen>}
        {tab === 'kombiniert' && <BekannteFehlerRahmen werkzeug="kuendigung-sperrfristen"><KombinierteAnsicht /></BekannteFehlerRahmen>}
      </Card>
      </ReiterAdresse.Provider>

      {/* S-5c (Fristenspiegel-Auflösung): die 336b-Fristen (Einsprache &
          Klagefrist nach der AG-Kündigung) leben auf DIESER Seite; der
          Sperrfristen-Rechner verweist per Anker hierher. */}
      <BekannteFehlerRahmen werkzeug="kuendigung-sperrfristen">
        <EreignisFristenSektion ereignisse={['agkuendigung']} id="ereignis-336b"
          vorgabe={kuendigung} />
      </BekannteFehlerRahmen>

      {/* Themen-Einstieg (Konsolidierung 7.6.2026, E3): die Schreiben-Masken
          haben keine eigenen Katalog-Karten mehr — hier ist ihr Direktzugang. */}
      <ThemenEinstieg label="Kündigungsschreiben erstellen:" links={[
        { to: '/vorlagen/kuendigung-arbeitnehmer', label: 'durch Arbeitnehmer:in' },
        { to: '/vorlagen/kuendigung-arbeitgeber', label: 'durch Arbeitgeber:in (mit Sperrfristen-Gate)' },
      ]} />
    </div>
  );
}
