/** Artist bio helpers. */
import { decodeEntities, getAttr, textContent } from './html.ts';

export type ArtistLink = { label: string; url: string };

const SITE_HOST = /^https?:\/\/(?:www\.)?alteraorbe\.es/i;

/**
 * Paragraphs made only of external links (optionally separated by <br>) are the artist's
 * "links" section: they are returned as structured links and removed from the bio.
 */
export function extractArtistLinks(html: string): { links: ArtistLink[]; html: string } {
  const links: ArtistLink[] = [];
  const out = html.replace(/<p\b[^>]*>([\s\S]*?)<\/p>\s*/gi, (paragraph, inner: string) => {
    const anchors = [...inner.matchAll(/(<a\b[^>]*>)([\s\S]*?)<\/a>/gi)];
    if (anchors.length === 0) return paragraph;
    const leftover = inner.replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, '').replace(/<br\s*\/?>|&nbsp;|\s/gi, '');
    if (leftover !== '') return paragraph;
    const found = anchors.map((a) => ({
      label: textContent(a[2]).replace(/\n/g, ' '),
      url: decodeEntities(getAttr(a[1], 'href') ?? ''),
    }));
    if (found.some((l) => !/^https?:\/\//i.test(l.url) || SITE_HOST.test(l.url))) return paragraph;
    links.push(...found);
    return '';
  });
  return links.length ? { links, html: out } : { links, html };
}
