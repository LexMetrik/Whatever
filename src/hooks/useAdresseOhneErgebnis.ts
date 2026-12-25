import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LIVE_SYNC_DEBOUNCE_MS } from '../lib/liveUrlSync';

/**
 * Adresse eines Formulars, das gerade eine Fehlermeldung statt eines Ergebnisses zeigt. Dann fehlt «Link teilen», das
 * die Adresse sonst nachführt, und sie nennte weiter den letzten gerechneten Stand: Neuladen und Kopieren zeigten ein
 * Fristende, das nicht mehr dasteht. `null` = Ergebnis steht da, nichts tun. Geschrieben wird nur bei geändertem `query`,
 * nicht bei jeder Adressänderung: Sonst überschriebe es laufend den Block «Ereignis-Fristen» derselben Seite (RV-156).
 */
export function useAdresseOhneErgebnis(query: string | null) {
  const navigate = useNavigate();
  const { hash } = useLocation();
  useEffect(() => {
    if (query === null) return;
    const timer = setTimeout(() => navigate({ search: query, hash }, { replace: true }), LIVE_SYNC_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, hash, navigate]);
}
