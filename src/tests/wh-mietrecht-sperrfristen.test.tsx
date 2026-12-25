// RECHTSLOGIK/warnhinweis-mietrecht-sperrfristen (25.12.2026): RV-06, RV-33, RV-40,
// RV-41, RV-44, RV-68. Soll-Werte von Hand gerechnet, Rechenweg je Test.
// Normen: OR (SR 220), Fassung 1.10.2026, AKN von Fedlex, abgerufen 25.12.2026,
// https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { addDays, differenceInCalendarDays, endOfMonth, startOfMonth } from 'date-fns';
import { parseHTML } from 'linkedom';
import { LocaleProvider } from '../components/locale';
import { KuendigungSperrForm } from '../components/forms/KuendigungSperrForm';
import { MietrechtForm } from '../components/forms/MietrechtForm';
import { berechneAgKuendigungsSpiegel } from '../lib/fristenspiegel/agKuendigung';
import { formatDatum, formatISO } from '../lib/datumsUtils';
import { berechneMietkuendigung } from '../lib/mietrecht';
import { berechneSperrfristen } from '../lib/sperrfristen';
import type { SperrfristenInput } from '../types/legal';
import type { MietInput } from '../types/mietrecht';

const text = (html: string) =>
  html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const mitAdresse = (search: string) =>
  vi.stubGlobal('window', { location: { search, hash: '', pathname: '/', origin: 'https://lexmetrik.ch' } });
const mietSeite = (search: string) => {
  mitAdresse(search);
  return text(renderToString(<LocaleProvider><MemoryRouter><MietrechtForm /></MemoryRouter></LocaleProvider>));
};
afterEach(() => { vi.unstubAllGlobals(); });

const miete = (over: Partial<MietInput>): MietInput => ({
  kuendigungsart: 'ordentlich', objekt: 'wohnung', zugang: '2025-01-10', kanton: 'AG', partei: 'mieter', ...over,
});
const weg = (r: { rechenweg: { beschreibung: string; zwischenergebnis: string }[] }) =>
  r.rechenweg.map((s) => `${s.beschreibung} ${s.zwischenergebnis}`).join('\n');

describe('Mietrecht-Formular: verlassene Felder wirken nicht weiter (RV-06)', () => {
  // Mietbeginn 15.11.2024 → Mietmonate enden am 14.; Zugang 2.1.2025. Für den 14.1.
  // müsste die Kündigung am 31.12.2024 zugehen (2 Wochen) → Ende 14.2.2025.
  it('Art. 266e OR: möbliertes Zimmer mit stehen gebliebener Quelle «jedes Monatsende» → 14.02.2025', () => {
    const t = mietSeite('?a=ordentlich&o=moebliertes_zimmer&q=jedes_monatsende&od=0&mb=2024-11-15&z=2025-01-02&k=AG&pa=mieter');
    expect(t).toContain('Das Mietverhältnis endet am 14.02.2025.');
    expect(t).not.toContain('nicht auf den 31. Dezember');
  });

  // Unbewegliche Sache: 3 Monate (Art. 266b), Zugang 10.1.2025 → Februar, März, April → 30.4.2025.
  it('Art. 266b OR: vereinbarte Frist von 6 Monaten aus dem Wohnungs-Zweig zählt bei einer unbeweglichen Sache nicht → 30.04.2025', () => {
    expect(mietSeite('?a=ordentlich&o=unbewegliche_sache&q=jedes_monatsende&od=0&fm=6&z=2025-01-10&k=AG&pa=mieter'))
      .toContain('Das Mietverhältnis endet am 30.04.2025.');
  });

  it('Art. 266a OR: bei Wohnräumen gilt die vereinbarte längere Frist weiterhin (6 Monate → 31.07.2025)', () => {
    expect(mietSeite('?a=ordentlich&o=wohnung&q=jedes_monatsende&od=0&fm=6&z=2025-01-10&k=AG&pa=mieter'))
      .toContain('Das Mietverhältnis endet am 31.07.2025.');
  });

  // GE hat keine ortsüblichen Termine → Ende einer dreimonatigen Mietdauer: 1.4.2020 → 31.3./30.6. …
  // Zugang 10.1.2025 + 3 Monate → 30.6.2025. Vorher: kein Ergebnis und kein Feld für den Mietbeginn.
  it('Art. 266i OR: Tod des Mieters in GE fragt den Mietbeginn ab und rechnet → 30.06.2025', () => {
    expect(mietSeite('?a=tod_mieter&o=wohnung&z=2025-01-10&k=GE&pa=mieter')).toContain('Mietbeginn Für die gesetzliche Auffangregel');
    expect(mietSeite('?a=tod_mieter&o=wohnung&z=2025-01-10&k=GE&pa=mieter&mb=2020-04-01')).toContain('Das Mietverhältnis endet am 30.06.2025.');
  });
});

describe('Mietrecht: Schutz der Wohnung der Familie nur bei Wohnräumen (RV-33)', () => {
  it('Art. 266n OR: Geschäftsraum ohne separate Zustellung ist nicht nichtig, Wohnung schon', () => {
    const e = { partei: 'vermieter', amtlichesFormular: true, familienwohnung: true, separateZustellung: false } as const;
    expect(berechneMietkuendigung(miete({ ...e, objekt: 'geschaeftsraum' })).status).toBe('ok');
    expect(berechneMietkuendigung(miete({ ...e, objekt: 'wohnung' })).status).toBe('nichtig');
  });

  it('Art. 266m OR: Geschäftsraum ohne Zustimmung des Ehegatten ist nicht nichtig, Wohnung schon', () => {
    const e = { familienwohnung: true, zustimmungEhegatte: false } as const;
    expect(berechneMietkuendigung(miete({ ...e, objekt: 'geschaeftsraum' })).status).toBe('ok');
    expect(berechneMietkuendigung(miete({ ...e, objekt: 'wohnung' })).status).toBe('nichtig');
  });

  it('Art. 266m/266n OR: das Formular fragt die Familienwohnung nur bei Wohnräumen ab', () => {
    const q = '?a=ordentlich&q=jedes_monatsende&od=0&z=2025-01-10&k=AG&pa=mieter&fw=1&zu=0&o=';
    expect(mietSeite(q + 'geschaeftsraum')).not.toContain('Familienwohnung (Sonderschutz');
    expect(mietSeite(q + 'geschaeftsraum')).toContain('Das Mietverhältnis endet am 31.07.2025.');
    expect(mietSeite(q + 'wohnung')).toContain('Familienwohnung (Sonderschutz');
  });

  it('Art. 273a OR: bei Familienwohnung und Vermieterkündigung nennt der Rechenweg das Recht des Ehegatten (RV-41)', () => {
    const e = { partei: 'vermieter', amtlichesFormular: true, separateZustellung: true } as const;
    const mit = berechneMietkuendigung(miete({ ...e, familienwohnung: true }));
    expect(weg(mit)).toContain('Art. 273a OR');
    expect(mit.normverweise.map((n) => n.artikel)).toContain('Art. 273a OR');
    expect(weg(berechneMietkuendigung(miete(e)))).not.toContain('Art. 273a OR');
    expect(weg(berechneMietkuendigung(miete({ ...e, objekt: 'geschaeftsraum', familienwohnung: true })))).not.toContain('Art. 273a OR');
  });
});

describe('Mietrecht: verpasster Termin (RV-40)', () => {
  // Zugang 23.6.2025, Wohnung, 3 Monate, jedes Monatsende: 30.9. ist erreichbar (Zugang
  // bis 30.6.). Knapp verpasst ist der 31.8. (Zugang bis 31.5.), nicht der 30.6.
  it('Art. 266a Abs. 2 OR: genannt wird der Termin unmittelbar vor dem Ersatztermin (31.08., nicht 30.06.)', () => {
    const r = berechneMietkuendigung(miete({ zugang: '2025-06-23', terminQuelle: 'jedes_monatsende' }));
    expect(r.endtermin).toBe('30.09.2025');
    expect(r.verfehlterTermin).toBe('31.08.2025');
    expect(r.ergebnis).toBe(
      'Das Mietverhältnis endet am 30.09.2025. Spätester rechtzeitiger Zugang für diesen Termin: 30.06.2025. ' +
      'Für den vorangehenden Termin 31.08.2025 ging die Kündigung zu spät zu (Art. 266a Abs. 2 OR).');
    expect(weg(r)).toContain('Für den vorangehenden Termin 31.08.2025 wäre der Zugang spätestens am 31.05.2025 nötig gewesen');
  });
});

const sperr = (over: Partial<SperrfristenInput>): SperrfristenInput => ({
  vertragsbeginn: '2025-03-01', zugangKuendigung: '2025-08-12', kuendigendePartei: 'arbeitgeber',
  probezeitMonate: 1, kuendigungsterminMonatsende: true, sperrereignisse: [], ...over,
});
const krank = (von: string, bis: string) => ({ typ: 'krankheit_unfall' as const, von, bis });

describe('Sperrfristen: Beginn der zurückgerechneten Kündigungsfrist (RV-44)', () => {
  // 1. Dienstjahr, 1 Monat auf Ende September: Frist = 1.–30.9. Krankheit 20.–31.8. liegt davor.
  it('Art. 336c Abs. 2 OR: Krankheit bis 31.8. berührt die Frist 1.–30.9. nicht → Ende bleibt 30.09.2025', () => {
    const r = berechneSperrfristen(sperr({ sperrereignisse: [krank('2025-08-20', '2025-08-31')] }));
    expect(r.gehemmtTage).toBe(0);
    expect(r.beendigungISO).toBe('2025-09-30');
    expect(weg(r)).toContain('hemmbares Fenster 01.09.2025 – 30.09.2025');
  });

  // 3. Dienstjahr, 2 Monate auf Ende Februar: Frist = 1.1.–28.2. Krankheit 22.–31.12. liegt davor.
  it('Art. 336c Abs. 2 OR: Krankheit bis 31.12. berührt die Frist 1.1.–28.2. nicht → Ende bleibt 28.02.2026', () => {
    const r = berechneSperrfristen(sperr({
      vertragsbeginn: '2023-01-01', zugangKuendigung: '2025-12-10', sperrereignisse: [krank('2025-12-22', '2025-12-31')],
    }));
    expect(r.gehemmtTage).toBe(0);
    expect(r.beendigungISO).toBe('2026-02-28');
  });

  // 20.8.–5.9.: in die Frist fallen 1.–5.9. = 5 Tage → 30.9. + 5 = 5.10. → 31.10.2025.
  it('Art. 336c Abs. 2 und 3 OR: von 20.8.–5.9. zählen nur 5 Tage, Ende 31.10.2025', () => {
    const r = berechneSperrfristen(sperr({ sperrereignisse: [krank('2025-08-20', '2025-09-05')] }));
    expect(r.gehemmtTage).toBe(5);
    expect(r.beendigungISO).toBe('2025-10-31');
  });

  // E. 2b: «le délai de résiliation courait du 1er avril au 30 juin 1992», unterbrochen
  // 13.4.–15.6. = 64 Tage → 30.6. + 64 = 2.9. → 30.9.1992. Vorher begann das Fenster am 30.3.
  it('BGE 119 II 449 (Art. 336c Abs. 2 und 3 OR): Frist 1.4.–30.6.1992, Ende 30.09.1992', () => {
    const r = berechneSperrfristen(sperr({
      vertragsbeginn: '1986-02-03', zugangKuendigung: '1992-03-26',
      abweichendeFristMonate: 3, abweichendeFristFormGueltig: true,
      sperrereignisse: [krank('1992-04-13', '1992-06-15')],
    }));
    expect(weg(r)).toContain('hemmbares Fenster 01.04.1992 – 30.06.1992');
    expect(r.gehemmtTage).toBe(64);
    expect(r.beendigungISO).toBe('1992-09-30');
  });

  // Sachverhalt B: Frist 1.10.–31.12.2006, Schwangerschaft ab 10.11.2006, Geburt 2.8.2007 →
  // Sperrfrist bis 22.11.2007; 52 Tage fehlen → 13.1.2008 → 31.1.2008.
  it('BGE 134 III 354 (Art. 336c Abs. 2 und 3 OR): Frist 1.10.–31.12.2006, Ende 31.01.2008', () => {
    const r = berechneSperrfristen(sperr({
      vertragsbeginn: '1992-10-05', zugangKuendigung: '2006-09-02',
      sperrereignisse: [{ typ: 'schwangerschaft', von: '2006-11-10', bis: '2007-11-22', niederkunft: '2007-08-02' }],
    }));
    expect(weg(r)).toContain('hemmbares Fenster 01.10.2006 – 31.12.2006');
    expect(weg(r)).toContain('Nach Hemmung: 13.01.2008');
    expect(r.beendigungISO).toBe('2008-01-31');
  });

  // Freies Datum: Zugang 31.1.2025 + 1 Monat → 28.2. (Art. 77 Abs. 1 Ziff. 3); Frist ab 1.2.
  it('Art. 336c Abs. 2 OR, freies Datum: Frist läuft ab dem Tag nach dem Zugang (1.2.–28.2.2025)', () => {
    const r = berechneSperrfristen(sperr({
      vertragsbeginn: '2024-06-01', zugangKuendigung: '2025-01-31', kuendigungsterminMonatsende: false,
      sperrereignisse: [krank('2025-02-01', '2025-02-03')],
    }));
    expect(weg(r)).toContain('hemmbares Fenster 01.02.2025 – 28.02.2025');
    expect(r.beendigungISO).toBe('2025-03-03');
  });

  // Jeder Zugangstag 2027/2028, 1–3 Monate: der Tag vor Fristbeginn hemmt nie, der erste Tag genau einmal.
  it('Art. 336c Abs. 2 OR: Monatsende-Frist beginnt für jeden Zugangstag am Monatsersten nach dem Zugang', () => {
    const start = new Date(2027, 0, 1);
    for (let i = 0; i < 731; i++) {
      const zugang = addDays(start, i);
      for (const monate of [1, 2, 3]) {
        const beginn = addDays(endOfMonth(zugang), 1);
        const tag = (d: Date) => berechneSperrfristen(sperr({
          vertragsbeginn: '2010-01-01', zugangKuendigung: formatISO(zugang),
          abweichendeFristMonate: monate, abweichendeFristFormGueltig: true,
          sperrereignisse: [krank(formatISO(d), formatISO(d))],
        }));
        const wo = `${formatDatum(zugang)}, ${monate} Mt.`;
        expect(tag(startOfMonth(beginn)).gehemmtTage, wo).toBe(1);
        const vortag = addDays(startOfMonth(beginn), -1);
        if (differenceInCalendarDays(vortag, zugang) > 0) expect(tag(vortag).gehemmtTage, wo).toBe(0);
      }
    }
  });
});

describe('Sperrfristen: Krankheit in der Probezeit (RV-68)', () => {
  it('Art. 336c Abs. 1 OR: der Rechenweg sagt, dass in der Probezeit kein Kündigungsschutz besteht', () => {
    // Probezeit 1.3.–1.4.2025 (Verlängerung um 5 Arbeitstage bis 8.4.), Krankheit 10.–14.3.
    const r = berechneSperrfristen(sperr({ sperrereignisse: [krank('2025-03-10', '2025-03-14')] }));
    expect(weg(r)).toContain('Bis zum Ende der Probezeit (08.04.2025) besteht kein Kündigungsschutz (Art. 336c Abs. 1 OR).');
    const nachher = berechneSperrfristen(sperr({ sperrereignisse: [krank('2025-09-10', '2025-09-14')] }));
    expect(weg(nachher)).not.toContain('Bis zum Ende der Probezeit');
  });
});

describe('Fristen bei missbräuchlicher Kündigung für beide Parteien (RV-33)', () => {
  // Zugang 12.8.2025, 1. Dienstjahr → Ende 30.9.2025 = letzter Tag der Einsprache; + 180 Tage = 29.3.2026.
  const q = '?vb=2025-03-01&z=2025-08-12&kp=arbeitnehmer';

  it('Art. 336a Abs. 1 und Art. 336b OR: auch die Kündigung durch den Arbeitnehmer führt zu den 336b-Fristen', async () => {
    const { window, document } = parseHTML('<!doctype html><html><body><div id="w"></div></body></html>');
    Object.defineProperty(window, 'location', { value: { search: q, hash: '', pathname: '/', origin: 'https://lexmetrik.ch' }, configurable: true });
    vi.stubGlobal('window', window);
    vi.stubGlobal('document', document);
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const gemeldet: (string | null)[] = [];
    const wurzel = createRoot(document.getElementById('w')!);
    await act(async () => {
      wurzel.render(<LocaleProvider><MemoryRouter><KuendigungSperrForm onBeendigung={(d) => gemeldet.push(d)} /></MemoryRouter></LocaleProvider>);
    });
    expect(gemeldet.at(-1)).toBe('2025-09-30');
    expect(document.querySelector('a[href="#ereignis-336b"]')).not.toBeNull();
    await act(async () => { wurzel.unmount(); });
  });

  it('Art. 336b OR: Einsprache bis 30.09.2025, Klage bis 29.03.2026; Texte ohne Einschränkung auf den Arbeitgeber', () => {
    const e = berechneAgKuendigungsSpiegel({ beendigung: '2025-09-30' });
    expect(e.zeilen.map((z) => z.endeISO)).toEqual(['2025-09-30', '2026-03-29']);
    expect(e.ereignisLabel).not.toContain('Arbeitgeber');
    expect(e.annahmen.join(' ')).not.toContain('durch die Arbeitgeberin');
  });
});
