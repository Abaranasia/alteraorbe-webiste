/**
 * Conservative release-year extraction from a release's own text.
 * Only explicit "released ..." statements count; recording, mastering or reissue years never do.
 */
import { decodeEntities } from './html.ts';
import { slugify } from './slug.ts';

/** Plain-text sentences of an HTML fragment (blocks and <br> lines first, then sentence punctuation). */
export function sentencesOf(html: string): string[] {
  const text = decodeEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|h[1-6]|li|div|figure|blockquote|tr|td)>/gi, '\n')
      .replace(/<[^>]*>/g, ''),
  );
  return text
    .split('\n')
    .flatMap((line) => line.split(/(?<=[.!?])\s+(?=\S)/))
    .map((s) => s.replace(/[\s ]+/g, ' ').trim())
    .filter((s) => s !== '');
}

const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';
/** "released [in|during|on] [Month [day][,]] YYYY" not followed by a year range. */
const RELEASED = new RegExp(
  String.raw`\breleased\s+(?:(?:in|during|on)\s+)?(?:(?:${MONTHS})\s*(?:\d{1,2}(?:st|nd|rd|th)?)?\s*,?\s*)?((?:19|20)\d{2})\b(?!\s*[-–]\s*\d)`,
  'i',
);
const LINE_START = /^(?:album\s+)?released\b/i;
const REISSUE = /\b(?:originally|first released|re-?released|reissued?|remaster(?:ed)?)\b|\breleased\s+(?:from|at)\b/i;

export type YearResult = {
  year: number | null;
  /** The sentence the accepted year came from. */
  sentence?: string;
  /** Sentences that mention a release year but were not applied, with the reason. */
  rejected: { sentence: string; reason: string }[];
};

function mentionsTitle(sentence: string, title: string): boolean {
  const sentenceSlug = slugify(sentence);
  // "Synergy 1 - An Altera Orbe Compilation" is also referred to by its leading name, "Synergy 1".
  const names = [title, title.split(/\s+[-–]\s+/)[0]].map(slugify).filter((s) => s !== '');
  return names.some((name) => sentenceSlug.includes(name));
}

export function extractReleaseYear(sentences: string[], title: string): YearResult {
  const accepted: { year: number; sentence: string }[] = [];
  const rejected: { sentence: string; reason: string }[] = [];

  for (const raw of sentences) {
    const sentence = raw.replace(/\s+/g, ' ').trim();
    if (!/\breleased\b/i.test(sentence) || !/\b(?:19|20)\d{2}\b/.test(sentence)) continue;
    if (REISSUE.test(sentence)) {
      rejected.push({ sentence, reason: 'refers to an original release, reissue or remaster' });
      continue;
    }
    const match = RELEASED.exec(sentence);
    if (!match) {
      rejected.push({ sentence, reason: 'no explicit "released <date>" statement' });
      continue;
    }
    if (!LINE_START.test(sentence) && !mentionsTitle(sentence, title)) {
      rejected.push({ sentence, reason: 'does not clearly refer to this release' });
      continue;
    }
    accepted.push({ year: Number(match[1]), sentence });
  }

  const years = [...new Set(accepted.map((a) => a.year))];
  if (years.length === 1) return { year: years[0], sentence: accepted[0].sentence, rejected };
  if (years.length > 1) {
    for (const a of accepted) rejected.push({ sentence: a.sentence, reason: `ambiguous: several release years (${years.join(', ')})` });
  }
  return { year: null, rejected };
}

/** Years mentioned in a discography list entry such as "Gaze (AOR0011, 2012)"; ranges are ignored. */
export function yearsInListItem(text: string): number[] {
  const withoutRanges = text.replace(/\b(?:19|20)\d{2}\s*[-–]\s*(?:19|20)?\d{2,4}\b/g, '');
  return [...new Set([...withoutRanges.matchAll(/\b((?:19|20)\d{2})\b/g)].map((m) => Number(m[1])))];
}
