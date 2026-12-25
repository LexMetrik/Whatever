// RV-169 (25.12.2026): Der letzte Tag fällt aufs Wochenende, ein Stillstand (Art. 134 OR)
// beginnt erst danach, aber spätestens am nächsten Werktag. Ob er noch wirkt, ist nicht
// entschieden: gerechnet wird das frühere Ende, das Ergebnis nennt beide Daten (§8).
// OR, SR 220, Fassung 1.10.2026: https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de#art_134
import { describe, expect, it } from 'vitest';
import { berechneVerjaehrung, type VerjaehrungInput } from '../lib/verjaehrung';

// 10 Jahre ab 15.6.2014 → Samstag, 15.6.2024 → Montag, 17.6.2024 (Art. 78 OR).
const basis: VerjaehrungInput = { regime: 'ordentlich', beginnRelativ: '2014-06-15', stichtag: '2024-09-01', kanton: 'ZH' };
const mit = (von: string, bis: string, i: Partial<VerjaehrungInput> = {}) =>
  berechneVerjaehrung({ ...basis, stillstaende: [{ von, bis }], ...i });
const offen = (r: { ergebnis: string; warnungen: string[] }) => {
  const imErgebnis = r.ergebnis.includes('Nicht geklärt: Zählt ein Stillstand');
  expect(r.warnungen.some((w) => w.startsWith('Stillstand kurz nach dem rechnerischen Fristende'))).toBe(imErgebnis);
  return imErgebnis;
};

describe('Verjährung: Stillstand beginnt nach dem rechnerischen Ende am Wochenende (RV-169)', () => {
  it('Beginn am Sonntag oder am Montag: Ende 17.06.2024, daneben der 03.01.2025', () => {
    // Andere Lesart: der verschobene letzte Tag fällt auf den Tag nach dem Stillstand,
    // Mi 1.1.2025 (Feiertag), Do 2.1. (Berchtoldstag ZH) → Fr 3.1.2025.
    for (const von of ['2024-06-16', '2024-06-17']) {
      const r = mit(von, '2024-12-31');
      expect(r.verjaehrungISO).toBe('2024-06-17');
      expect(r.verjaehrtAmStichtag).toBe(true);
      expect(offen(r)).toBe(true);
      expect(r.ergebnis).toContain('endet die Frist erst am 03.01.2025');
      expect(r.warnungen[0]).toContain('BGer 4A_193/2018 E. 1');
      expect(r.warnungen[0]).toContain('Wir haben keinen Entscheid gefunden');
      // Stichtag nach dem berechneten Ende: keine Aufforderung, bis zu einem vergangenen Tag zu handeln.
      expect(r.ergebnis).toMatch(/^Verjährt nach der hier gerechneten Lesart, aber nicht geklärt:/);
      expect(r.warnungen[0]).toContain('nach der anderen Lesart ist die Forderung noch nicht verjährt');
      expect(mit(von, '2024-12-31', { stichtag: '2024-06-01' }).warnungen[0]).toContain('sicherheitshalber bis 17.06.2024');
      const spaet = mit(von, '2024-12-31', { stichtag: '2025-02-01' });
      expect(spaet.warnungen[0]).toContain('nach beiden Lesarten abgelaufen');
      expect(spaet.verdiktOffen).toBeUndefined();
    }
  });

  it('auch wenn die absolute Frist massgeblich ist', () => {
    // 10 Jahre ab 15.6.2020 → Sa 15.6.2030 → Mo 17.6.2030; andere Lesart: 1.1. und 2.1. Feiertage → Fr 3.1.2031.
    const r = mit('2030-06-17', '2030-12-31', { regime: 'delikt', beginnRelativ: '2029-03-01', beginnAbsolut: '2020-06-15' });
    expect(r.massgeblicheFrist).toBe('absolut');
    expect(r.verjaehrungISO).toBe('2030-06-17');
    expect(offen(r)).toBe(true);
    expect(r.ergebnis).toContain('endet die Frist erst am 03.01.2031');
  });

  it('kein Hinweis, wenn das Ergebnis nicht davon abhängt', () => {
    expect(offen(mit('2024-06-15', '2024-12-31'))).toBe(false); // ab dem letzten Tag: wirkt ohnehin
    expect(offen(mit('2024-06-18', '2024-12-31'))).toBe(false); // nach dem Werktag: wirkt nach keiner Lesart
    expect(offen(mit('2024-06-15', '2024-12-31', { beginnRelativ: '2014-06-14' }))).toBe(false); // Ende am Freitag
    expect(offen(berechneVerjaehrung(basis))).toBe(false);
    // Betroffen wäre nur die absolute Frist (15.6.2024), massgeblich ist die frühere relative.
    const zwei = mit('2024-06-17', '2024-12-31', { regime: 'delikt', beginnRelativ: '2021-03-10', beginnAbsolut: '2014-06-15' });
    expect(zwei.verjaehrungISO).toBe('2024-03-11');
    expect(offen(zwei)).toBe(false);
  });

  it('weiterer Stillstand am Ende der anderen Lesart und spätere Unterbrechung', () => {
    // Fr 28.6.2024 letzter Stillstandstag → Sa 29.6. → Mo 1.7.; dort beginnt der zweite Stillstand → 1.8. (Feiertag) → Fr 2.8.
    const kette = berechneVerjaehrung({ ...basis, stillstaende: [{ von: '2024-06-17', bis: '2024-06-28' }, { von: '2024-07-01', bis: '2024-07-31' }] });
    expect(kette.ergebnis).toContain('endet die Frist erst am 02.08.2024');
    // Klage im zweiten Halbjahr: hier verspätet, nach der anderen Lesart rechtzeitig und noch hängig.
    const klage = mit('2024-06-17', '2024-12-31', { unterbrechungen: [{ typ: 'klage_schlichtung', datum: '2024-08-01' }] });
    expect(klage.verjaehrungISO).toBe('2024-06-17');
    expect(klage.ergebnis).toContain('steht die Verjährung wegen des hängigen Verfahrens still');
    expect(klage.warnungen.find((w) => w.includes('wirkungslos'))).toContain('nach der anderen ist die Handlung rechtzeitig');
  });
});
