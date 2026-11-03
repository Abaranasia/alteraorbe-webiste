/**
 * Hand-maintained corrections (see scripts/migrate/overrides.json).
 * Overrides always win over values extracted from the dump.
 */
import { urlKey } from './link-policy.ts';

export type ReleaseOverride = {
  /** Correct Bandcamp album URL, or null to force "no link". */
  bandcampUrl?: string | null;
  /** Release year, or null to force "unknown". */
  year?: number | null;
  /** Free text explaining the correction; not written to the output. */
  note?: string;
  /** Literal replacements in the Markdown body; each `find` must occur exactly once. */
  textReplacements?: TextReplacement[];
};

export type TextReplacement = { find: string; replace: string };

export type Overrides = {
  /** Spelling variant -> canonical artist name (must match the artist file `name`). */
  artistNameAliases: Record<string, string>;
  /** Keyed by catalog number, e.g. "AOREP101". */
  releases: Record<string, ReleaseOverride>;
  /** Old external URL -> new URL, applied wherever the old URL appears. */
  linkReplacements: Record<string, string>;
  /** External URLs to unlink everywhere (anchor text kept, list entries and embeds dropped). */
  deadLinks: string[];
};

export const EMPTY_OVERRIDES: Overrides = { artistNameAliases: {}, releases: {}, linkReplacements: {}, deadLinks: [] };

const HTTP_URL = /^https?:\/\/[^/\s]+/i;
const DEAD_LINK_FIELDS = new Set(['url', 'note']);

const RELEASE_FIELDS = new Set(['bandcampUrl', 'year', 'note', 'textReplacements']);
const TEXT_REPLACEMENT_FIELDS = new Set(['find', 'replace']);
const CATALOG_NUMBER = /^AOR(?:EP|S)?\d+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Validates the raw JSON. Keys starting with "$" or "//" are documentation and ignored. */
export function parseOverrides(raw: unknown): Overrides {
  if (!isRecord(raw)) throw new Error('overrides: expected a JSON object');
  const isDoc = (key: string): boolean => key.startsWith('$') || key.startsWith('//');

  const artistNameAliases: Record<string, string> = {};
  const aliases = raw.artistNameAliases ?? {};
  if (!isRecord(aliases)) throw new Error('overrides: artistNameAliases must be an object');
  for (const [from, to] of Object.entries(aliases)) {
    if (isDoc(from)) continue;
    if (typeof to !== 'string' || !to.trim()) throw new Error(`overrides: artistNameAliases["${from}"] must be a string`);
    artistNameAliases[from] = to;
  }

  const releases: Record<string, ReleaseOverride> = {};
  const rawReleases = raw.releases ?? {};
  if (!isRecord(rawReleases)) throw new Error('overrides: releases must be an object');
  for (const [catalogNumber, value] of Object.entries(rawReleases)) {
    if (isDoc(catalogNumber)) continue;
    if (!CATALOG_NUMBER.test(catalogNumber)) {
      throw new Error(`overrides: "${catalogNumber}" is not a catalog number (e.g. AOR0001, AOREP101, AORS001)`);
    }
    if (!isRecord(value)) throw new Error(`overrides: releases.${catalogNumber} must be an object`);
    const entry: ReleaseOverride = {};
    for (const [field, fieldValue] of Object.entries(value)) {
      if (isDoc(field)) continue;
      if (!RELEASE_FIELDS.has(field)) {
        throw new Error(`overrides: releases.${catalogNumber}.${field} is not a known field (${[...RELEASE_FIELDS].join(', ')})`);
      }
      if (field === 'year') {
        const ok = fieldValue === null || (Number.isInteger(fieldValue) && (fieldValue as number) >= 1900 && (fieldValue as number) <= 2100);
        if (!ok) throw new Error(`overrides: releases.${catalogNumber}.year must be a 4-digit number or null`);
        entry.year = fieldValue as number | null;
      } else if (field === 'bandcampUrl') {
        const ok = fieldValue === null || (typeof fieldValue === 'string' && /^https:\/\/[^/]+\.bandcamp\.com\//.test(fieldValue));
        if (!ok) throw new Error(`overrides: releases.${catalogNumber}.bandcampUrl must be an https Bandcamp URL or null`);
        entry.bandcampUrl = fieldValue as string | null;
      } else if (field === 'textReplacements') {
        entry.textReplacements = parseTextReplacements(fieldValue, `releases.${catalogNumber}.textReplacements`, isDoc);
      } else {
        if (typeof fieldValue !== 'string') throw new Error(`overrides: releases.${catalogNumber}.note must be a string`);
        entry.note = fieldValue;
      }
    }
    releases[catalogNumber] = entry;
  }
  const { linkReplacements, deadLinks } = parseLinkOverrides(raw, isDoc);
  return { artistNameAliases, releases, linkReplacements, deadLinks };
}

function parseTextReplacements(value: unknown, path: string, isDoc: (key: string) => boolean): TextReplacement[] {
  if (!Array.isArray(value)) throw new Error(`overrides: ${path} must be an array of { "find": ..., "replace": ... }`);
  return value.map((item: unknown, index) => {
    if (!isRecord(item)) throw new Error(`overrides: ${path}[${index}] must be an object with "find" and "replace"`);
    const unknown = Object.keys(item).filter((k) => !isDoc(k) && !TEXT_REPLACEMENT_FIELDS.has(k));
    if (unknown.length) throw new Error(`overrides: ${path}[${index}].${unknown[0]} is not a known field (find, replace)`);
    for (const key of ['find', 'replace'] as const) {
      if (typeof item[key] !== 'string' || !item[key]) throw new Error(`overrides: ${path}[${index}].${key} must be a non-empty string`);
    }
    return { find: item.find as string, replace: item.replace as string };
  });
}

/** Applies literal replacements; throws unless each `find` occurs exactly once (avoids silent no-ops). */
export function applyTextReplacements(text: string, replacements: TextReplacement[], where: string): string {
  return replacements.reduce((current, { find, replace }) => {
    const count = current.split(find).length - 1;
    if (count !== 1) {
      throw new Error(`${where} textReplacements: "${find}" must occur exactly once in the body, found ${count} times`);
    }
    return current.replace(find, () => replace);
  }, text);
}

function parseLinkOverrides(
  raw: Record<string, unknown>,
  isDoc: (key: string) => boolean,
): Pick<Overrides, 'linkReplacements' | 'deadLinks'> {
  const linkReplacements: Record<string, string> = {};
  const rawReplacements = raw.linkReplacements ?? {};
  if (!isRecord(rawReplacements)) throw new Error('overrides: linkReplacements must be an object');
  for (const [from, to] of Object.entries(rawReplacements)) {
    if (isDoc(from)) continue;
    if (!HTTP_URL.test(from) || typeof to !== 'string' || !HTTP_URL.test(to)) {
      throw new Error(`overrides: linkReplacements["${from}"] must map an http(s) URL to an http(s) URL`);
    }
    linkReplacements[from] = to;
  }

  const rawDead = raw.deadLinks ?? [];
  if (!Array.isArray(rawDead)) throw new Error('overrides: deadLinks must be an array');
  const deadLinks: string[] = [];
  rawDead.forEach((value: unknown, index) => {
    let url: unknown = value;
    if (isRecord(value)) {
      const unknown = Object.keys(value).filter((k) => !isDoc(k) && !DEAD_LINK_FIELDS.has(k));
      if (unknown.length) throw new Error(`overrides: deadLinks[${index}].${unknown[0]} is not a known field (url, note)`);
      if (value.note !== undefined && typeof value.note !== 'string') throw new Error(`overrides: deadLinks[${index}].note must be a string`);
      url = value.url;
    }
    if (typeof url !== 'string' || !HTTP_URL.test(url)) {
      throw new Error(`overrides: deadLinks[${index}] must be an http(s) URL or { "url": ..., "note": ... }`);
    }
    if (deadLinks.some((d) => urlKey(d) === urlKey(url))) throw new Error(`overrides: "${url}" is listed twice in deadLinks`);
    deadLinks.push(url);
  });

  const dead = new Set(deadLinks.map(urlKey));
  const replaced = new Set(Object.keys(linkReplacements).map(urlKey));
  for (const [from, to] of Object.entries(linkReplacements)) {
    if (dead.has(urlKey(from))) throw new Error(`overrides: "${from}" is both in linkReplacements and deadLinks`);
    if (dead.has(urlKey(to))) throw new Error(`overrides: linkReplacements["${from}"] points at a URL listed in deadLinks`);
    if (urlKey(to) !== urlKey(from) && replaced.has(urlKey(to))) {
      throw new Error(`overrides: linkReplacements["${from}"] -> "${to}" would chain; map "${from}" to the final URL`);
    }
  }
  return { linkReplacements, deadLinks };
}

export function aliasName(name: string, aliases: Record<string, string>): string {
  return aliases[name] ?? name;
}

/** Applies aliases and removes duplicates created by them (first occurrence wins). */
export function aliasNames(names: string[], aliases: Record<string, string>): string[] {
  return [...new Set(names.map((n) => aliasName(n, aliases)))];
}
