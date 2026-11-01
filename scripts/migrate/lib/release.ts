/** Parsing of the release (catalog) post structure: title, tracklist, Bandcamp button and cover. */
import { decodeEntities, findTables, getAttr, tableRows } from './html.ts';
import { slugify } from './slug.ts';

export type Series = 'AOR' | 'AOREP' | 'AORS';

export type ReleaseTitle = {
  artists: string[];
  title: string;
  catalogNumber: string;
  series: Series;
};

export type Track = { disc?: number; number: number; title: string; duration: string };

export type Tracklist = {
  tracks: Track[];
  totalTime: string;
  /** The original table markup that was removed. */
  tableHtml: string;
  /** Input HTML without the tracklist table. */
  html: string;
  warnings: string[];
};

const COMPILATION_ARTIST = 'Various Artists';

export function parseReleaseTitle(raw: string): ReleaseTitle | null {
  const text = decodeEntities(raw).replace(/\s+/g, ' ').trim();
  const match = /^(.+?)\s+[-–—]\s+(.+?)\s*\[(AOREP|AORS|AOR)(\d+)\]$/.exec(text);
  if (!match) return null;
  const [, artistPart, titlePart, prefix, digits] = match;
  const series = prefix as Series;
  if (series === 'AORS') {
    return {
      artists: [COMPILATION_ARTIST],
      title: `${artistPart} - ${titlePart}`,
      catalogNumber: prefix + digits,
      series,
    };
  }
  return {
    artists: artistPart.split('&').map((a) => a.trim()).filter(Boolean),
    title: titlePart,
    catalogNumber: prefix + digits,
    series,
  };
}

// --- Tracklist ---------------------------------------------------------------

const DURATION = String.raw`\d{1,3}[:.]\d{2}(?:[:.]\d{2})?`;
const TRACK_ROW = new RegExp(String.raw`^(\d+)\s*[.\-)]*\s*(.+?)\s+(${DURATION})$`);
const NUMBERED_LINE = /^(\d+)\s*[.\-)]+\s*(.+)$/;
const DURATION_ONLY = new RegExp(`^(${DURATION})$`);
const TOTAL_LABEL = /\b(total|complete set)\b/i;

function toSeconds(duration: string): number {
  return duration.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
}

function formatSeconds(total: number): string {
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function normalizeDuration(raw: string, warnings: string[]): string {
  if (!raw.includes('.')) return raw;
  const fixed = raw.replace(/\./g, ':');
  warnings.push(`Duration "${raw}" normalised to "${fixed}"`);
  return fixed;
}

function parseRows(rows: string[][]): { tracks: Track[]; total?: string; warnings: string[] } {
  const tracks: Track[] = [];
  const warnings: string[] = [];
  let total: string | undefined;
  let disc: number | undefined;

  for (const row of rows) {
    const cells = row.filter((c) => c !== '');
    if (cells.length === 0) continue;
    const joined = cells.join(' ').replace(/\s+/g, ' ').trim();

    if (/track\s*list/i.test(joined)) continue;
    const discMatch = /^disc\s*(\d+)$/i.exec(joined);
    if (discMatch) {
      disc = Number(discMatch[1]);
      continue;
    }
    if (TOTAL_LABEL.test(joined)) {
      const found = new RegExp(DURATION).exec(joined);
      if (found) total = normalizeDuration(found[0], warnings);
      continue;
    }

    // One row holding several tracks separated by <br>.
    const listCell = cells.find((c) => c.split('\n').length > 1 && c.split('\n').every((l) => NUMBERED_LINE.test(l)));
    if (listCell) {
      const titles = listCell.split('\n');
      const durationCell = cells.find(
        (c) => c !== listCell && c.split('\n').every((l) => DURATION_ONLY.test(l)),
      );
      const durations = durationCell?.split('\n') ?? [];
      if (durations.length !== titles.length) {
        warnings.push(`Multi-line track row has ${titles.length} titles but ${durations.length} durations`);
      }
      titles.forEach((line, idx) => {
        const m = NUMBERED_LINE.exec(line) as RegExpExecArray;
        tracks.push(
          withDisc(disc, {
            number: Number(m[1]),
            title: m[2].trim(),
            duration: durations[idx] ? normalizeDuration(durations[idx], warnings) : '',
          }),
        );
      });
      continue;
    }

    const m = TRACK_ROW.exec(joined);
    if (m) {
      tracks.push(
        withDisc(disc, {
          number: Number(m[1]),
          title: m[2].trim(),
          duration: normalizeDuration(m[3], warnings),
        }),
      );
    } else {
      warnings.push(`Unrecognised tracklist row: "${joined}"`);
    }
  }
  return { tracks, total, warnings };
}

function withDisc(disc: number | undefined, track: Track): Track {
  return disc === undefined ? track : { disc, ...track };
}

function looksLikeTracklist(tableHtml: string): boolean {
  const rows = tableRows(tableHtml);
  if (rows.some((r) => /track\s*list/i.test(r.join(' ')))) return true;
  return rows.some((r) => TRACK_ROW.test(r.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()));
}

export function extractTracklist(html: string): Tracklist | null {
  const tableHtml = findTables(html).find(looksLikeTracklist);
  if (!tableHtml) return null;
  const { tracks, total, warnings } = parseRows(tableRows(tableHtml));
  if (tracks.length === 0) return null;

  const sum = tracks.reduce((acc, t) => acc + (t.duration ? toSeconds(t.duration) : 0), 0);
  let totalTime = total;
  if (!totalTime) {
    totalTime = formatSeconds(sum);
    warnings.push(`Total time missing; computed ${totalTime} from tracks`);
  } else if (toSeconds(totalTime) !== sum) {
    warnings.push(`Stated total ${totalTime} differs from sum of tracks ${formatSeconds(sum)}`);
  }
  return { tracks, totalTime, tableHtml, html: html.replace(tableHtml, ''), warnings };
}

// --- Bandcamp ----------------------------------------------------------------

export type BandcampResult = {
  url?: string;
  /** Other Bandcamp links found in the removed headings. */
  extra: string[];
  /** True when the chosen link's slug shares no word with the release title. */
  mismatch: boolean;
  html: string;
};

function matchScore(url: string, titleSlug: string): number {
  const slug = url.replace(/\/+$/, '').split('/').pop() ?? '';
  if (slug === titleSlug) return 3;
  if (slug && (titleSlug.includes(slug) || slug.includes(titleSlug))) return 2;
  const words = new Set(titleSlug.split('-').filter((w) => w.length >= 3));
  return slug.split('-').some((w) => words.has(w)) ? 1 : 0;
}

/** Removes "Available at Bandcamp" headings and returns the best album link. */
export function extractBandcamp(html: string, releaseTitle: string): BandcampResult {
  const urls: string[] = [];
  const out = html.replace(/<h([1-6])\b[^>]*>[\s\S]*?<\/h\1>\s*/gi, (heading) => {
    const links = [...heading.matchAll(/<a\b[^>]*>/gi)]
      .map((a) => decodeEntities(getAttr(a[0], 'href') ?? ''))
      .filter((href) => /bandcamp\.com/i.test(href));
    if (links.length === 0) return heading;
    for (const link of links) if (!urls.includes(link)) urls.push(link);
    return '';
  });
  if (urls.length === 0) return { extra: [], mismatch: false, html };

  const titleSlug = slugify(releaseTitle);
  let best = urls[0];
  for (const url of urls) if (matchScore(url, titleSlug) > matchScore(best, titleSlug)) best = url;
  return {
    url: best,
    extra: urls.filter((u) => u !== best),
    mismatch: matchScore(best, titleSlug) === 0,
    html: out,
  };
}

/** Turns remaining button-style `<hN class="linked">` headings into plain paragraphs. */
export function demoteLinkedHeadings(html: string): string {
  return html.replace(
    /<h([1-6])\b[^>]*\bclass="[^"]*\blinked\b[^"]*"[^>]*>([\s\S]*?)<\/h\1>/gi,
    (_m, _level: string, inner: string) => `<p>${inner.trim()}</p>`,
  );
}

// --- Cover -------------------------------------------------------------------

/** Removes the first image (and an anchor wrapping it) and returns its src/alt. */
export function extractCover(html: string): { src?: string; alt?: string; html: string } {
  const match = /(?:<a\b[^>]*>\s*)?(<img\b[^>]*>)(?:\s*<\/a>)?/i.exec(html);
  if (!match) return { html };
  const tag = match[1];
  // Only drop the wrapping anchor when both the opening and closing tags were matched.
  const whole = match[0].startsWith('<a') !== match[0].endsWith('</a>') ? tag : match[0];
  const start = html.indexOf(whole, match.index);
  const src = getAttr(tag, 'src');
  const alt = getAttr(tag, 'alt');
  return {
    src: src ? decodeEntities(src) : undefined,
    alt: alt ? decodeEntities(alt) : undefined,
    html: html.slice(0, start) + html.slice(start + whole.length),
  };
}
