/**
 * Every URL the site generates, derived from content files on disk. Used by astro.config.mjs,
 * where `astro:content` is not available yet, to validate legacy redirects.
 * Keep in sync with src/pages/ (routes.test.ts fails when a page file is added or removed).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NEWS_BASE, NEWS_PAGE_SIZE } from '../data/site.ts';
import { pageUrl, paginate } from './pagination.ts';
import { tagSlug } from './tags.ts';

export type RoutedEntry = { slug: string; tags: readonly string[] };
export type RouteSources = { releases: RoutedEntry[]; artists: string[]; news: RoutedEntry[] };

const STATIC_ROUTES = ['/', '/404.html', '/catalog/', '/artists/', '/news/', '/links/', '/tags/', '/search/', '/rss.xml'];

export function siteRoutes(sources: RouteSources, newsPageSize = NEWS_PAGE_SIZE): Set<string> {
  const routes = new Set(STATIC_ROUTES);
  for (const { slug } of sources.releases) routes.add(`/releases/${slug}/`);
  for (const slug of sources.artists) routes.add(`/artists/${slug}/`);
  for (const { slug } of sources.news) routes.add(`/news/${slug}/`);
  for (const { tags } of [...sources.releases, ...sources.news]) {
    for (const tag of tags) routes.add(`/tags/${tagSlug(tag)}/`);
  }
  // Page 1 is /news/ itself; same paginate() call as src/pages/news/page/[page].astro.
  for (const page of paginate(sources.news, newsPageSize, NEWS_BASE).slice(1)) {
    routes.add(pageUrl(NEWS_BASE, page.current));
  }
  return routes;
}

/** Reads a YAML scalar list item: double-quoted (JSON-compatible), single-quoted ('' escapes ') or bare. */
function parseTagValue(value: string): string {
  if (value.startsWith('"')) return JSON.parse(value) as string;
  if (value.startsWith("'") && value.endsWith("'") && value.length > 1) return value.slice(1, -1).replaceAll("''", "'");
  return value;
}

/** Reads `tags` from frontmatter in the block-list form written by the migration (or `tags: []`). */
export function parseFrontmatterTags(markdown: string): string[] {
  const frontmatter = /^﻿?---\r?\n([\s\S]*?)\r?\n---/.exec(markdown)?.[1] ?? '';
  const lines = frontmatter.split(/\r?\n/);
  const start = lines.findIndex((line) => /^tags:/.test(line));
  if (start === -1) return [];
  const rest = lines[start].slice('tags:'.length).trim();
  if (rest === '[]') return [];
  if (rest) throw new Error(`Unsupported tags syntax "${lines[start]}"`);
  const tags: string[] = [];
  for (const line of lines.slice(start + 1)) {
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (!item) break;
    tags.push(parseTagValue(item[1].trim()));
  }
  return tags;
}

function readTags(file: URL): string[] {
  try {
    return parseFrontmatterTags(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`${fileURLToPath(file)}: ${(error as Error).message}`, { cause: error });
  }
}

function readEntries(dir: URL): RoutedEntry[] {
  return readdirSync(dir)
    .filter((file) => file.endsWith('.md'))
    .map((file) => ({ slug: file.slice(0, -3), tags: readTags(new URL(file, dir)) }));
}

/** Loads route sources from `src/content/` (filenames are the entry ids). */
export function loadRouteSources(contentDir: URL): RouteSources {
  return {
    releases: readEntries(new URL('releases/', contentDir)),
    artists: readEntries(new URL('artists/', contentDir)).map((e) => e.slug),
    news: readEntries(new URL('news/', contentDir)),
  };
}
