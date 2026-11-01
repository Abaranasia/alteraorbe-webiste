/**
 * Thin data-access layer over Astro content collections. Pure logic lives in the
 * sibling modules (and is unit-tested there); this file only loads and validates.
 */
import { getCollection, type CollectionEntry } from 'astro:content';
import { assertUniqueCatalogNumbers, parseCatalogNumber, sortByCatalog } from './catalog.ts';
import { sortNewestFirst } from './news.ts';
import { tagSlug } from './tags.ts';

export type Release = CollectionEntry<'releases'>;
export type Artist = CollectionEntry<'artists'>;
export type NewsPost = CollectionEntry<'news'>;

/** All releases in catalog order. Fails the build on duplicate or inconsistent catalog numbers. */
export async function getReleases(): Promise<Release[]> {
  const releases = await getCollection('releases');
  assertUniqueCatalogNumbers(releases);
  for (const r of releases) {
    if (parseCatalogNumber(r.data.catalogNumber).series !== r.data.series) {
      throw new Error(`Release "${r.id}": catalog number ${r.data.catalogNumber} is not in series ${r.data.series}`);
    }
    // Tags must be routable.
    r.data.tags.forEach(tagSlug);
  }
  return sortByCatalog(releases);
}

export async function getArtists(): Promise<Artist[]> {
  const artists = await getCollection('artists');
  return artists.sort((a, b) => a.data.name.localeCompare(b.data.name, 'en'));
}

export async function getNews(): Promise<NewsPost[]> {
  const news = await getCollection('news');
  for (const n of news) n.data.tags.forEach(tagSlug);
  return sortNewestFirst(news);
}
