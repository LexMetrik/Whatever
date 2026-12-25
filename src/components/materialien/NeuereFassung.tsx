import { Datum } from '../ui/Datum';
import type { BrowseMaterial } from '../../lib/materialien/typen';

/** §8: Die Quelle führt neben diesem Eintrag eine neuere Fassung desselben Dokuments. */
export function NeuereFassung({ fassung, className }: { fassung: BrowseMaterial['neuereFassung']; className?: string }) {
  if (!fassung) return null;
  return (
    <p data-neuere-fassung className={className}>
      Neuere Fassung vom <Datum iso={fassung.stand} />:{' '}
      <a href={fassung.quelleUrl} target="_blank" rel="noreferrer" className="lc-link">amtliche Quelle&nbsp;↗</a>
    </p>
  );
}
