// Ersatz-Server für die ESTV-MWST-Webpublikationen (kein Netz): 22 MWST-Infos und 27 Branchen-Infos
// mit je zwei Ziffern, gebaut nach den Live-Formen in materialien-adapter-estv-mwst.test.ts.
export const FUELL = `<!--${'x'.repeat(5000)}-->`;
const nr = (i: number): string => String(i).padStart(2, '0');

/** publicationId des Ersatz-Servers ↔ Dokument-Key. */
export const idVonPid = (pid: string): string => `ESTV-MWST-${pid.startsWith('1') ? 'INFO' : 'BRANCHEN-INFO'}-${pid.slice(-2)}`;

export interface MwstZustand {
  /** Publikationen, deren Ziffern HTTP 503 liefern. */
  tot?: ReadonlySet<string>;
  /** Publikationen, deren Inhaltsverzeichnis HTTP 503 liefert. */
  tocTot?: ReadonlySet<string>;
  /** Publikationen, deren Seiten umgebaut sind (kein «Publiziert am»). */
  umgebaut?: ReadonlySet<string>;
  /** Alles antwortet mit 503. */
  weg?: boolean;
  /** «Publiziert am» je Key (Default 01.02.2026). */
  stand?: ReadonlyMap<string, string>;
}

export function mwstAntwort(url: string, z: MwstZustand): Response {
  const seite = (html: string, status = 200): Response => new Response(html + FUELL, { status, headers: { 'content-type': 'text/html' } });
  if (z.weg) return seite('', 503);
  const kurz = /public\/(MI|MBI)\/(\d+)$/.exec(url);
  if (kurz) return new Response(null, { status: 302, headers: { location: `/x?publicationId=${kurz[1] === 'MI' ? 10 : 20}${kurz[2]}` } });
  const tag = /pages\/(\w+)\//.exec(url)![1];
  const [basis, anzahl] = tag === 'taxInfos' ? [10, 22] : [20, 27];
  if (url.endsWith('label=true')) {
    return seite(Array.from({ length: anzahl }, (_, i) =>
      `<a href="/mwst-webpublikationen/public/pages/${tag}/tableOfContent.xhtml?publicationId=${basis}${nr(i + 1)}">${nr(i + 1)} T</a>`).join(''));
  }
  const pid = /publicationId=(\d+)/.exec(url)![1];
  const id = idVonPid(pid);
  if (url.includes('tableOfContent')) {
    if (z.tocTot?.has(id)) return seite('', 503);
    return seite([1, 2].map((c) => `<a href="cipherDisplay.xhtml?publicationId=${pid}&amp;componentId=${pid}${c}">${c} Z</a>`).join(''));
  }
  if (z.tot?.has(id)) return seite('', 503);
  return seite(z.umgebaut?.has(id) ? 'umgebaut' : `Publiziert am: ${z.stand?.get(id) ?? '01.02.2026'}`);
}
