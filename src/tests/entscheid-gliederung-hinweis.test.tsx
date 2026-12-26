import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { EntscheidBody } from '../components/rechtsprechung/EntscheidBody';
import { gliederungslage, GLIEDERUNG_HINWEIS, GLIEDERUNG_UNGEPRUEFT } from '../lib/rechtsprechung/abschnitte';
import { entscheidVolltextHtml } from '../lib/seo-detail';
import type { BrowseEntscheid } from '../lib/rechtsprechung/register';
import type { EntscheidSnapshot, Gliederungsstand } from '../lib/rechtsprechung/typen';

// Ziel 9 (26.12.2026): ein OCL-Urteil ohne Volltext-Abgleich warnt und bietet keine «E. n»-Fundstelle an.
const lies = (p: string) => JSON.parse(readFileSync(`public/rechtsprechung/${p}.json`, 'utf8')).eintraege[0] as EntscheidSnapshot;
const mit = (gliederung?: Gliederungsstand): EntscheidSnapshot => ({ ...lies('bund/bger/5A_678_2025'), gliederung });
const leser = (s: EntscheidSnapshot, auszug = false) => renderToString(
  <EntscheidBody abschnitte={auszug ? s.auszugAbschnitte! : s.abschnitte} zitierung={s.zitierung} bgeReferenz={s.bgeReferenz} gliederung={gliederungslage(s, auszug)} amtlicheUrl={s.quelleUrl} />);
const seite = (s: EntscheidSnapshot) => entscheidVolltextHtml({ ...s, key: s.id } as unknown as BrowseEntscheid, s);
const FUNDSTELLE = 'Fundstelle kopieren';

describe('Hinweis zur Erwägungs-Gliederung (§8)', () => {
  it('ohne Kennzeichen: Warnung mit Link zur Amtsquelle, keine Fundstelle; prerenderte Seite gleich', () => {
    const html = leser(mit());
    expect(html).toContain('data-gliederung="ungeprueft"');
    expect(html).toContain('lc-notice-warn');
    expect(html).toContain(GLIEDERUNG_UNGEPRUEFT);
    expect(html).toContain('Amtliche Fassung ↗');
    expect(html).toContain('id="e-1"'); // Navigation bleibt, nur das Kopieren entfällt
    expect(html).not.toContain(FUNDSTELLE);
    expect(seite(mit())).toContain(`${GLIEDERUNG_UNGEPRUEFT} <a href=`);
  });
  it('Seite und Lesemodus reichen die Lage der gezeigten Ansicht an den Body weiter', () => {
    const seitenCode = readFileSync('src/pages/EntscheidLeser.tsx', 'utf8');
    expect(seitenCode).toContain('gliederungslage(snap, aktiveAbschnitte !== snap.abschnitte)');
    for (const code of [seitenCode, readFileSync('src/components/rechtsprechung/LesemodusOverlay.tsx', 'utf8')]) {
      expect(code).toMatch(/<EntscheidBody [^>]*gliederung=\{gliederung\} amtlicheUrl=\{massgeblicheUrl\}/);
    }
    expect(seitenCode).toMatch(/<LesemodusOverlay [^>]*gliederung=\{gliederung\}/);
  });
  it('mit Kennzeichen: kein Hinweis, Fundstellen da', () => {
    const html = leser(mit('am-volltext-geprueft'));
    expect(html).not.toContain('data-gliederung');
    expect(html).toContain(FUNDSTELLE);
    expect(seite(mit('am-volltext-geprueft'))).not.toContain('Gliederung');
  });
  it('ungegliedert und ohne Begründung: eigener Hinweis mit Link in Leser und Seite, keine Fundstelle', () => {
    const flach = mit('ungegliedert');
    flach.abschnitte = [{ typ: 'erwaegung', bloecke: [{ marke: null, text: '1. Es sei die Verfügung aufzuheben.' }] }];
    const ohne = mit('ohne-begruendung');
    ohne.abschnitte = [{ typ: 'dispositiv', bloecke: [{ marke: null, text: 'Es wird erkannt:' }, { marke: '1.', text: 'Abgeschrieben.' }, { marke: null, text: 'Versand: heute' }] }];
    for (const [s, lage] of [[flach, 'ungegliedert'], [ohne, 'ohne-begruendung']] as const) {
      expect(leser(s)).toContain(GLIEDERUNG_HINWEIS[lage]);
      expect(leser(s)).toContain('Amtliche Fassung ↗');
      expect(leser(s)).not.toContain(FUNDSTELLE);
      expect(seite(s)).toContain(`${GLIEDERUNG_HINWEIS[lage]} <a href=`);
    }
    expect(GLIEDERUNG_HINWEIS.ungegliedert).not.toContain('unverändert');
    // Spruchformel vor, Schlussvermerk nach den Ziffern.
    expect(leser(ohne)).toMatch(/Es wird erkannt:.*Abgeschrieben\..*Versand: heute/s);
  });
  it('eigener Titel eines Abschnitts steht in Leser und Seite', () => {
    const s = mit('am-volltext-geprueft');
    s.abschnitte = [{ typ: 'sachverhalt', titel: 'Gegenstand und Anträge', bloecke: [{ marke: null, text: 'betreffend Forderung' }] }, ...s.abschnitte.filter((a) => a.typ !== 'sachverhalt')];
    for (const html of [leser(s), seite(s)]) expect(html).toMatch(/<h2[^>]*>Gegenstand und Anträge<\/h2>/);
  });
  it('BS (eigener Zerleger) nie; beim BGE zählt das Kennzeichen der gezeigten Ansicht', () => {
    const bs = lies('kanton/BS/bs_appellationsgericht/AUS.2022.1');
    expect(bs.quelle).toBe('gerichte-bs');
    expect(gliederungslage(bs)).toBeNull();
    expect(leser(bs) + seite(bs)).not.toContain(GLIEDERUNG_UNGEPRUEFT);
    const bge = { ...lies('bund/bge/149_III_12'), gliederung: 'am-volltext-geprueft' as const, gliederungAuszug: undefined };
    expect([gliederungslage(bge), gliederungslage(bge, true)]).toEqual(['am-volltext-geprueft', 'ungeprueft']);
  });
});
