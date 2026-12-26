import { createContext, useContext, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { planeLiveSync } from '../lib/liveUrlSync';
import { adresseMitTeil, type AdressTeil } from '../lib/permalink';

/**
 * Seite, deren Formular aus mehreren Reitern besteht (Kündigung): `fremd` sind die Parameter der übrigen Reiter, die in
 * der Adresse stehen bleiben; `melde` nennt der Seite die Adresse mit dem jetzigen Stand, damit ein Reiterwechsel auch eine Eingabe
 * mitnimmt, deren Wartezeit noch läuft.
 */
export const ReiterAdresse = createContext<{ fremd: ReadonlySet<string>; melde: (ziel: string) => void } | null>(null);

/**
 * Hält den Teil eines Werkzeugs in der Seiten-Adresse nach (verzögert, ersetzend) und lässt den Teil des anderen
 * Werkzeugs derselben Seite stehen (RV-156). Rückgabe: die Adresse mit dem jetzigen Stand.
 * «Link teilen» ruft dies auf, solange ein Ergebnis dasteht; ohne Ergebnis das Formular selbst, damit die Adresse nicht
 * weiter den letzten gerechneten Stand nennt. `null` = nichts tun.
 */
export function useAdresse(query: string | null, teil: AdressTeil = 'formular'): string {
  const navigate = useNavigate();
  const { search, hash } = useLocation();
  const reiter = useContext(ReiterAdresse);
  const ziel = query === null ? search : adresseMitTeil(search, teil, query, reiter?.fremd);
  // Wechselt die Adresse vor Ablauf, plant der Effekt mit ihr neu: Schreiben zwei Werkzeuge gleichzeitig, holt der
  // zweite Lauf den überschriebenen Teil nach.
  useEffect(
    () => planeLiveSync(ziel, search, () => navigate({ search: ziel, hash }, { replace: true })),
    [ziel, search, hash, navigate],
  );
  useEffect(() => { if (reiter && query !== null) reiter.melde(ziel); }, [reiter, query, ziel]);
  return ziel;
}
