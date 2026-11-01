/** Catalog ordering, series grouping and release navigation. */

export type SeriesCode = 'AOR' | 'AOREP' | 'AORS';

export type SeriesInfo = { code: SeriesCode; label: string; anchor: string; description: string };

/** Series in catalog order. */
export const SERIES: readonly SeriesInfo[] = [
  { code: 'AOR', label: 'Albums', anchor: 'albums', description: 'Full-length albums' },
  { code: 'AOREP', label: 'Woomh EPs', anchor: 'woomh-eps', description: 'Mini-albums and EPs of the Woomh series' },
  { code: 'AORS', label: 'Compilations', anchor: 'compilations', description: 'Label sampler compilations' },
];

type CatalogItem = { id: string; data: { catalogNumber: string } };
type DatedItem = CatalogItem & { data: { year: number | null } };

const CATALOG_NUMBER = /^(AOREP|AORS|AOR)(\d+)$/;

export function parseCatalogNumber(catalogNumber: string): { series: SeriesCode; number: number } {
  const match = CATALOG_NUMBER.exec(catalogNumber);
  if (!match) throw new Error(`Invalid catalog number "${catalogNumber}"`);
  return { series: match[1] as SeriesCode, number: Number(match[2]) };
}

const seriesIndex = (code: SeriesCode): number => SERIES.findIndex((s) => s.code === code);

export function compareCatalogNumbers(a: string, b: string): number {
  const pa = parseCatalogNumber(a);
  const pb = parseCatalogNumber(b);
  return seriesIndex(pa.series) - seriesIndex(pb.series) || pa.number - pb.number;
}

export function sortByCatalog<T extends CatalogItem>(releases: readonly T[]): T[] {
  return [...releases].sort((a, b) => compareCatalogNumbers(a.data.catalogNumber, b.data.catalogNumber));
}

export function groupBySeries<T extends CatalogItem>(releases: readonly T[]): (SeriesInfo & { releases: T[] })[] {
  const sorted = sortByCatalog(releases);
  return SERIES.map((series) => ({
    ...series,
    releases: sorted.filter((r) => parseCatalogNumber(r.data.catalogNumber).series === series.code),
  })).filter((group) => group.releases.length > 0);
}

/** Previous and next release in catalog order (across series). */
export function neighbours<T extends CatalogItem>(releases: readonly T[], id: string): { prev?: T; next?: T } {
  const sorted = sortByCatalog(releases);
  const index = sorted.findIndex((r) => r.id === id);
  if (index === -1) throw new Error(`Unknown release "${id}"`);
  return { prev: sorted[index - 1], next: sorted[index + 1] };
}

/** Newest first by release year (unknown years last); ties broken by catalog number, highest first. */
export function latestReleases<T extends DatedItem>(releases: readonly T[], count: number): T[] {
  return [...releases]
    .sort(
      (a, b) =>
        (b.data.year ?? -Infinity) - (a.data.year ?? -Infinity) ||
        compareCatalogNumbers(b.data.catalogNumber, a.data.catalogNumber),
    )
    .slice(0, count);
}

export function assertUniqueCatalogNumbers(releases: readonly CatalogItem[]): void {
  const seen = new Map<string, string[]>();
  for (const r of releases) seen.set(r.data.catalogNumber, [...(seen.get(r.data.catalogNumber) ?? []), r.id]);
  for (const [catalogNumber, ids] of seen) {
    if (ids.length > 1) throw new Error(`Duplicate catalog number ${catalogNumber}: ${ids.join(', ')}`);
  }
}
