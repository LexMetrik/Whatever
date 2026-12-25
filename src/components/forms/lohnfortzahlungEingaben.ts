import type { LohnfortzahlungInput, Verhinderungsgrund } from '../../types/legal';
import { berechneLohnfortzahlung } from '../../lib/lohnfortzahlung';
import { istISO } from '../../lib/permalink';

// ─── Eingaben der Lohnfortzahlung: Reiter «A» und Teil A von «Kombiniert» ───
// Beide Reiter rechnen über `rechneLohnfortzahlung`, damit derselbe Sachverhalt überall dasselbe Datum ergibt (§5).
// Nur die Eingabe (§3), die Rechnung macht die Engine.

// §6 Eingabevalidierung
function validiere(f: LohnfortzahlungInput): string[] {
  const fehler: string[] = [];
  if (!istISO(f.vertragsbeginn)) fehler.push('Vertragsbeginn: Bitte ein Datum angeben.');
  if (!istISO(f.verhinderungBeginn)) fehler.push('Beginn der Verhinderung: Bitte ein Datum angeben.');
  if (f.verhinderungEnde && !istISO(f.verhinderungEnde)) fehler.push('Ende der Verhinderung: Dieses Datum gibt es nicht.');
  if (f.arbeitsverhaeltnisEnde && !istISO(f.arbeitsverhaeltnisEnde)) fehler.push('Ende des Arbeitsverhältnisses: Dieses Datum gibt es nicht.');
  if (fehler.length > 0) return fehler;
  if (f.verhinderungBeginn < f.vertragsbeginn) fehler.push('Beginn der Verhinderung liegt vor dem Vertragsbeginn.');
  if (f.verhinderungEnde && f.verhinderungEnde < f.verhinderungBeginn) fehler.push('Ende der Verhinderung liegt vor dem Beginn.');
  if (f.arbeitsunfaehigkeitProzent <= 0 || f.arbeitsunfaehigkeitProzent > 100) fehler.push('Arbeitsunfähigkeit muss zwischen 1 und 100 % liegen.');
  if (f.pensumProzent != null && (f.pensumProzent <= 0 || f.pensumProzent > 100)) fehler.push('Beschäftigungsgrad muss zwischen 1 und 100 % liegen.');
  if (f.monatslohnBrutto != null && f.monatslohnBrutto < 0) fehler.push('Monatslohn darf nicht negativ sein.');
  const keineGanzeZahl = (n: number | undefined) => n != null && !(Number.isInteger(n) && n >= 0);
  if (keineGanzeZahl(f.bereitsBezogeneTageImDienstjahr)) fehler.push('Bereits bezogene Tage: nur ganze Tage, 0 oder mehr.');
  if (keineGanzeZahl(f.anrechenbareVordienstzeitMonate)) fehler.push('Anrechenbare Vordienstzeit: nur ganze Monate, 0 oder mehr.');
  if (f.vereinbarteKuendigungsfristMonate != null && f.vereinbarteKuendigungsfristMonate < 0) fehler.push('Vereinbarte Kündigungsfrist darf nicht negativ sein.');
  if (f.arbeitsverhaeltnisEnde && f.arbeitsverhaeltnisEnde < f.vertragsbeginn) fehler.push('Ende des Arbeitsverhältnisses liegt vor dem Vertragsbeginn.');
  return fehler;
}

/** Prüft und rechnet. Die KTG-Checkliste steht nur beim KTG-Regime da, sonst zählt sie nirgends. */
export function rechneLohnfortzahlung(f: LohnfortzahlungInput) {
  const sichtbar: LohnfortzahlungInput = f.ktgGleichwertigVorhanden ? f : { ...f, ktgKriterien: undefined };
  const fehler = validiere(f);
  let ergebnis: ReturnType<typeof berechneLohnfortzahlung> | null = null;
  if (fehler.length === 0) { try { ergebnis = berechneLohnfortzahlung(sichtbar); } catch { ergebnis = null; } }

  // RV-184: Hinweis nur, wo der Rechenweg «Kriterien erfüllt» meldet, obwohl Angaben der Checkliste fehlen.
  const kk = sichtbar.ktgKriterien;
  const rv184 = !!kk && [kk.taggeldProzent, kk.leistungsdauerTage, kk.karenzTage, kk.praemienAnteilArbeitgeberProzent, kk.schriftlichVereinbart].includes(undefined)
    && !!ergebnis?.rechenweg.some((s) => s.zwischenergebnis?.includes('Kriterien erfüllt'));
  return { sichtbar, fehler, ergebnis, rv184 };
}

// RL-25b (rechtslogik-rest-01/-05): Kalender-Beschriftung. Nach Karenzfrist
// beginnt der Zeitraum nicht mit der Verhinderung; bei Unfall/Dienst ist er
// nur die «beschränkte Zeit» einer Differenzpflicht (Art. 324b Abs. 2 OR).
export function kalenderLabels(nachKarenz: boolean, grund: Verhinderungsgrund | undefined) {
  const beginn = nachKarenz ? 'Beginn des Anspruchs (nach Karenzfrist)' : 'Beginn der Verhinderung';
  const differenz = grund === 'unfall' || grund === 'dienst';
  return {
    ereignis: beginn,
    aquo: beginn,
    adquem: differenz ? 'Ende der beschränkten Zeit' : 'Letzter bezahlter Tag',
    band: differenz ? 'beschränkte Zeit (Differenz zu 80 %, Art. 324b Abs. 2 OR)' : 'bezahlter Zeitraum',
  };
}

/** Was im Block «Erweiterte Eingaben» gewählt ist; steht zugeklappt in dessen Kopf. */
export const erweitertGewaehlt = (f: LohnfortzahlungInput): string[] => {
  const tag = (iso: string) => iso.split('-').reverse().join('.');
  return [
    f.verhinderungEnde ? `Verhinderung bis ${tag(f.verhinderungEnde)}` : '',
    f.bereitsBezogeneTageImDienstjahr != null ? `bereits bezogen ${f.bereitsBezogeneTageImDienstjahr} Tage` : '',
    f.arbeitsverhaeltnisEnde ? `Arbeitsverhältnis bis ${tag(f.arbeitsverhaeltnisEnde)}` : '',
    f.vereinbarteKuendigungsfristMonate != null ? `Kündigungsfrist ${f.vereinbarteKuendigungsfristMonate} Monate` : '',
    f.anrechenbareVordienstzeitMonate != null ? `Vordienstzeit ${f.anrechenbareVordienstzeitMonate} Monate` : '',
    f.befristetFest ? 'befristet über 3 Monate' : '',
    f.dreizehnterMonatslohn ? '13. Monatslohn' : '',
  ].filter(Boolean);
};

const GRUND: Record<Verhinderungsgrund, string> = {
  krankheit: '', unfall: 'Unfall (UVG)', schwangerschaft: 'Schwangerschaft', dienst: 'Militär-/Zivil-/Schutzdienst (EO)',
  amt: 'Öffentliches Amt', uebrige: 'Übrige persönliche Gründe',
};

function ktgAngaben({ ktgGleichwertigVorhanden, ktgKriterien: k }: LohnfortzahlungInput): string[] {
  if (!ktgGleichwertigVorhanden) return [];
  if (!k) return ['KTG gleichwertig'];
  const teile = [
    k.taggeldProzent != null ? `Taggeld ${k.taggeldProzent} %` : '',
    k.leistungsdauerTage != null ? `Leistungsdauer ${k.leistungsdauerTage} Tage` : '',
    k.karenzTage != null ? `Karenzfrist ${k.karenzTage} Tage` : '',
    k.praemienAnteilArbeitgeberProzent != null ? `Prämienanteil Arbeitgeber ${k.praemienAnteilArbeitgeberProzent} %` : '',
    k.schriftlichVereinbart != null ? `schriftlich vereinbart: ${k.schriftlichVereinbart ? 'ja' : 'nein'}` : '',
    k.alleRisikenAbgedeckt === false ? 'nicht alle Risiken abgedeckt' : '',
  ].filter(Boolean);
  return [`KTG gleichwertig (Checkliste: ${teile.join(', ') || 'ohne Angaben'})`];
}

/** Alle Angaben des Reiters «A», die «Kombiniert» mitrechnet, aber nicht als Feld anbietet; dort als Zeile genannt. */
export const nurInReiterA = (f: LohnfortzahlungInput): string[] => [
  GRUND[f.verhinderungsgrund ?? 'krankheit'],
  f.pensumProzent != null && f.pensumProzent !== 100 ? `Pensum ${f.pensumProzent} %` : '',
  f.monatslohnBrutto != null ? `Monatslohn CHF ${f.monatslohnBrutto}` : '',
  ...ktgAngaben(f),
  ...erweitertGewaehlt(f),
].filter(Boolean);
