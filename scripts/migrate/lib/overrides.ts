/**
 * Hand-maintained corrections (see scripts/migrate/overrides.json).
 * Overrides always win over values extracted from the dump.
 */

export type ReleaseOverride = {
  /** Correct Bandcamp album URL, or null to force "no link". */
  bandcampUrl?: string | null;
  /** Release year, or null to force "unknown". */
  year?: number | null;
  /** Free text explaining the correction; not written to the output. */
  note?: string;
};

export type Overrides = {
  /** Spelling variant -> canonical artist name (must match the artist file `name`). */
  artistNameAliases: Record<string, string>;
  /** Keyed by catalog number, e.g. "AOREP101". */
  releases: Record<string, ReleaseOverride>;
};

export const EMPTY_OVERRIDES: Overrides = { artistNameAliases: {}, releases: {} };

const RELEASE_FIELDS = new Set(['bandcampUrl', 'year', 'note']);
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
      } else {
        if (typeof fieldValue !== 'string') throw new Error(`overrides: releases.${catalogNumber}.note must be a string`);
        entry.note = fieldValue;
      }
    }
    releases[catalogNumber] = entry;
  }
  return { artistNameAliases, releases };
}

export function aliasName(name: string, aliases: Record<string, string>): string {
  return aliases[name] ?? name;
}

/** Applies aliases and removes duplicates created by them (first occurrence wins). */
export function aliasNames(names: string[], aliases: Record<string, string>): string[] {
  return [...new Set(names.map((n) => aliasName(n, aliases)))];
}
