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

const MUSIC_RELEASED_HEADING = /^music released on altera ?orbe:?$/i;
const INFLUENCES_HEADING = /^influences:?$/i;
const INFLUENCES_LABEL = /^influences:\s*/i;
/** A bold-only line this short is a section heading, not body text. */
const MAX_HEADING_LENGTH = 60;

/** Inner HTML of a paragraph that is nothing but one bold run (leading/trailing `<br>` ignored). */
function boldOnlyText(inner: string): string | undefined {
  const match = /^(?:\s|<br\s*\/?>)*<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>(?:\s|<br\s*\/?>)*$/i.exec(inner);
  return match && !/<(?:strong|b)\b/i.test(match[2]) ? textContent(match[2]) : undefined;
}

/**
 * Bio clean-up: the "Music released on Altera Orbe" list duplicates the releases grid the artist
 * page renders, so it is dropped; pseudo-headings (a plain "Influences" paragraph, bold-only lines
 * such as "Other albums") become real `<h2>` headings.
 */
export function normalizeArtistBio(html: string): string {
  const withoutReleased = html.replace(
    /<p\b[^>]*>((?:(?!<\/p>)[\s\S])*)<\/p>\s*<(ul|ol)\b[^>]*>[\s\S]*?<\/\2>\s*/gi,
    (whole, inner: string) => (MUSIC_RELEASED_HEADING.test(textContent(boldOnlyText(inner) ?? inner)) ? '' : whole),
  );
  return withoutReleased.replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, (whole, inner: string) => {
    const text = textContent(inner);
    if (INFLUENCES_HEADING.test(text)) return '<h2>Influences</h2>';
    if (INFLUENCES_LABEL.test(text)) {
      const rest = inner.replace(/^(?:\s|<br\s*\/?>)*influences:\s*/i, '');
      return `<h2>Influences</h2>\n<p>${rest}</p>`;
    }
    const bold = boldOnlyText(inner);
    if (bold && bold.length <= MAX_HEADING_LENGTH) return `<h2>${bold.replace(/:$/, '')}</h2>`;
    return whole;
  });
}
