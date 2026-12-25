import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { planeLiveSync } from '../lib/liveUrlSync';
import { adresseMitTeil, type AdressTeil } from '../lib/permalink';

/**
 * Hält den Teil eines Werkzeugs in der Seiten-Adresse nach (verzögert, ersetzend) und lässt den Teil des anderen
 * Werkzeugs derselben Seite stehen (RV-156). Rückgabe: die Adresse mit dem jetzigen Stand.
 * «Link teilen» ruft dies auf, solange ein Ergebnis dasteht; ohne Ergebnis das Formular selbst, damit die Adresse nicht
 * weiter den letzten gerechneten Stand nennt. `null` = nichts tun.
 */
export function useAdresse(query: string | null, teil: AdressTeil = 'formular'): string {
  const navigate = useNavigate();
  const { search, hash } = useLocation();
  const ziel = query === null ? search : adresseMitTeil(search, teil, query);
  // Wechselt die Adresse vor Ablauf, plant der Effekt mit ihr neu: Schreiben zwei Werkzeuge gleichzeitig, holt der
  // zweite Lauf den überschriebenen Teil nach.
  useEffect(
    () => planeLiveSync(ziel, search, () => navigate({ search: ziel, hash }, { replace: true })),
    [ziel, search, hash, navigate],
  );
  return ziel;
}
