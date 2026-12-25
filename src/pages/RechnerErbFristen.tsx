import { ErbFristenForm } from '../components/forms/ErbFristenForm';
import { BekannteFehlerRahmen } from '../components/BekannterFehler';
import { Card } from '../components/ui/Card';
import { EreignisFristenSektion } from '../components/forms/EreignisFristen';
import { RechnerKopf } from '../components/layout/RechnerKopf';
import { TagerechnerRueckverweis } from '../components/TagerechnerRueckverweis';
import { getCalculator } from '../lib/calculators';

// ─── Erb-Fristen-Rechner (Quick-Win 1, bibliothek/recherche/erbrecht-ausbau.md)
// Darstellung über src/lib/erbFristen.ts; Engine getrennt von erbteilung.ts (§4).

// S-5c (Fristenspiegel-Auflösung): das Ereignis Erbgang (Ausschlagung ·
// Inventar · Klage-Hinweise) lebt auf DIESER Seite.
export function RechnerErbFristen() {
  const calc = getCalculator('erb-fristen')!;
  return (
    <BekannteFehlerRahmen werkzeug="erbrecht-fristen">
    <div className="space-y-6">
      <RechnerKopf calc={calc} />
      <TagerechnerRueckverweis />
      <Card>
        <ErbFristenForm />
      </Card>
      <EreignisFristenSektion ereignisse={['erbgang']} />
    </div>
    </BekannteFehlerRahmen>
  );
}
