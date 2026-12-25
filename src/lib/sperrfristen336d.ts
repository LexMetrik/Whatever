// Dossier: bibliothek/recherche/arbeitsrecht-rechner.md
import { addDays, isAfter, isBefore, parseISO, startOfDay } from 'date-fns';
import type { SperrfristenInput } from '../types/legal';
import { letzerTagDesMonats } from './datumsUtils';
import { subFristMonate, type KuendigungsfristResultat } from './kuendigungsfrist';

// ─── Art. 336d OR: Kündigung zur Unzeit durch den ARBEITNEHMER ─────────────
//
// Abs. 1: Nach Ablauf der Probezeit darf der Arbeitnehmer nicht kündigen, wenn
// ein Vorgesetzter, dessen Funktionen er auszuüben vermag, oder der Arbeitgeber
// selbst «unter den in Artikel 336c Absatz 1 Buchstabe a angeführten
// Voraussetzungen an der Ausübung der Tätigkeit verhindert ist und der
// Arbeitnehmer dessen Tätigkeit während der Verhinderung zu übernehmen hat».
// Abs. 2: Art. 336c Abs. 2 und 3 OR gelten entsprechend (nichtig bzw. Unterbruch
// und Verlängerung auf den nächsten Endtermin).
// Quelle: https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de#art_336_d,
// Stand 1.10.2026, abgerufen 25.12.2026.
//
// Bewusst getrennt von Art. 336c (§1): andere Partei, anderer Tatbestand.
// Offen ist, ob die vier Wochen vor und nach einem Dienst von mehr als elf Tagen
// (Art. 336c Abs. 1 lit. a) auch hier zählen: Abs. 1 verweist auf lit. a, knüpft
// aber an die Verhinderung an; Rechtsprechung wurde am 25.12.2026 keine gefunden.
// Gerechnet werden sie mit (vorsichtiger für die kündigende Person, RV-179);
// `mitVierWochen: false` liefert das Gegenergebnis.

export type Ergebnis336d = {
  nichtig: boolean;
  /** Sperrzeit je Ereignis (1-basierte Nummer wie im Formular). */
  zeiten: { ereignis: number; von: Date; bis: Date; vierWochen?: boolean }[];
  /** Bei Nichtigkeit: erster Tag nach der Sperrzeit. */
  neuAb?: Date;
  fristBeginn: Date;
  hemmTage: number;
  /** Beendigung nach Unterbruch und Verlängerung auf den Endtermin. */
  ende: Date;
};

export function rechne336d(
  input: SperrfristenInput, kb: KuendigungsfristResultat, mitVierWochen: boolean,
): Ergebnis336d {
  const zugang = parseISO(input.zugangKuendigung);
  const zeiten = (input.sperrereignisse ?? []).flatMap((e, i) => {
    if (e.typ !== 'dienst_vorgesetzter') return [];
    const von = parseISO(e.von);
    const bis = parseISO(e.bis);
    const mehrAlsElfTage = isAfter(bis, addDays(von, 10));
    return [mitVierWochen && mehrAlsElfTage
      ? { ereignis: i + 1, von: addDays(von, -28), bis: addDays(bis, 28), vierWochen: true }
      : { ereignis: i + 1, von, bis }];
  });
  const gesperrt = (d: Date) => zeiten.some((z) => !isBefore(d, z.von) && !isAfter(d, z.bis));

  const endeOhne = startOfDay(kb.beendigungsdatum!);
  // Fristbeginn wie bei Art. 336c Abs. 2 OR (Rückrechnung, BGE 119 II 449 E. 2).
  const fristBeginn = input.kuendigungsterminMonatsende
    ? subFristMonate(addDays(endeOhne, 1), kb.fristMonate)
    : addDays(zugang, 1);

  if (gesperrt(zugang)) {
    let neuAb = zugang;
    while (gesperrt(neuAb)) neuAb = addDays(neuAb, 1);
    return { nichtig: true, zeiten, neuAb, fristBeginn, hemmTage: 0, ende: endeOhne };
  }

  // Jeder Tag der Frist in der Sperrzeit schiebt das Ende um einen Tag hinaus,
  // auch wenn er erst in der verlängerten Frist liegt.
  let hemmTage = 0;
  let nachUnterbruch = endeOhne;
  for (let d = fristBeginn; !isAfter(d, nachUnterbruch); d = addDays(d, 1)) {
    if (gesperrt(d)) { hemmTage++; nachUnterbruch = addDays(endeOhne, hemmTage); }
  }
  const ende = input.kuendigungsterminMonatsende ? startOfDay(letzerTagDesMonats(nachUnterbruch)) : nachUnterbruch;
  return { nichtig: false, zeiten, fristBeginn, hemmTage, ende };
}
