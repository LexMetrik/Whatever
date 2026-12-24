// Paarung nach Artikelnummer und ihr Wächter (E0-FEDLEX-REPIN, Gegenprüfung PR #1462).
// Kennungen und Nummern wie in der amtlichen Konsolidierung BankG `cc/51/117_121_129`:
// Stand 1.1.2024 vertauscht, Stand 1.10.2026 gerade. Wortlaut gekürzt.
import { describe, it, expect } from 'vitest';
import { gleicheKennungenAn, nummernKonflikte } from '../../scripts/entstehung/artikelnummer';
import { diffStaende, extrahiereArtikel } from '../../scripts/entstehung/synopse';
import type { SynopseShard } from '../lib/entstehung/synopse';

const art = (eId: string, num: string, text: string): string => (
  `<article eId="${eId}"><num><b>Art. ${num}</b></num><paragraph><content><p>${text}</p></content></paragraph></article>`
);
const BANK = 'Als Bank gilt, wer hauptsächlich im Finanzbereich tätig ist.';
const FINTECH = 'Dieses Gesetz gilt sinngemäss für Personen nach Artikel 1b.';
const stand2024 = extrahiereArtikel(
  art('art_1_bis', '1a', BANK) + art('art_1_a', '1b', FINTECH) + art('art_1_b', '1<i>bis</i>', '…') + art('art_2', '2', 'alt'),
);
const stand2026 = extrahiereArtikel(
  art('art_1_a', '1a', BANK) + art('art_1_b', '1b', FINTECH) + art('art_1_bis', '1<i>bis</i>', '…') + art('art_2', '2', 'neu'),
);

describe('Paarung nach Artikelnummer (BankG Art. 1a/1b/1bis)', () => {
  it('vertauschte Kennungen ergeben keine Änderung; die echte Änderung bleibt', () => {
    const d = diffStaende(gleicheKennungenAn(stand2024, stand2026), stand2026);
    expect(d.geaendert).toEqual(['art_2']);
    expect(d.nurAlt).toEqual([]);
    expect(d.nurNeu).toEqual([]);
  });

  it('trägt der Zielstand die Nummer doppelt, wird nichts umgeschrieben (konstruiert)', () => {
    const doppelt = extrahiereArtikel(
      art('art_1_a', '1a', BANK) + art('art_1_b', '1b', FINTECH) + art('art_1_bis', '1<i>bis</i>', '…')
      + art('art_1_b_2', '1b', 'zweiter Träger der Nummer'),
    );
    expect(gleicheKennungenAn(stand2024, doppelt)).toBe(stand2024);
  });
});

describe('Nummern-Wächter (check:entstehung)', () => {
  const shard = (label: string): SynopseShard => ({
    schritte: [{
      von: '2024-01-01', bis: '2026-10-01',
      artikel: [{ eId: 'art_1_a', token: '1_a', label, art: 'geaendert', alt: [['', '', FINTECH]] }],
    }],
  } as unknown as SynopseShard);

  it('rot, wenn eine Kennung Alt und Neu verschiedener Artikelnummern paart; sonst still', () => {
    expect(nummernKonflikte(shard('Art. 1b'), () => 'Art. 1a').map((k) => k.eId)).toEqual(['art_1_a']);
    expect(nummernKonflikte(shard('Art. 1a'), () => 'Art. 1a')).toEqual([]);
  });
});

describe('Auslassungszeichen in leerer Unterteilung (BetmKV Art. 87)', () => {
  it('«…» als Überschrift oder als Absatz ist derselbe Wortlaut', () => {
    const kopf = '<article eId="art_87"><num>Art. 87</num>';
    const satz = '<p>Die nachstehenden Verordnungen werden wie folgt geändert:</p>';
    const fn = '<authorialNote><p>AS 2011 2561</p></authorialNote>';
    const alt = extrahiereArtikel(
      `${kopf}<subdivision><paragraph><content>${satz}</content></paragraph></subdivision>`
      + `<subdivision><heading><inline>…</inline><i>${fn}</i></heading></subdivision></article>`,
    );
    const neu = extrahiereArtikel(`${kopf}<paragraph><content>${satz}<p>…${fn}</p></content></paragraph></article>`);
    expect(diffStaende(alt, neu).geaendert).toEqual([]);
  });

  it('ohne <paragraph> im Artikel bleibt der übrige Text neben «…» erhalten (konstruiert)', () => {
    const a = extrahiereArtikel(
      '<article eId="art_1"><num>Art. 1</num><subdivision><content><p>Erster Satz.</p></content></subdivision>'
      + '<subdivision><heading>…</heading></subdivision></article>',
    );
    expect(a.get('art_1')!.bloecke).toEqual([['', '', 'Erster Satz. …']]);
  });
});
