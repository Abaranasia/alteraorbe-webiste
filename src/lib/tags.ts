/** Tag slugs and tag indexes shared by releases and news. */

export type TagSummary = { slug: string; label: string; count: number };

type Tagged = { data: { tags: string[] } };

export function tagSlug(tag: string): string {
  const slug = tag
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!slug) throw new Error(`Cannot slugify tag "${tag}"`);
  return slug;
}

export function tagHref(tag: string): string {
  return `/tags/${tagSlug(tag)}/`;
}

export function hasTag(entry: Tagged, slug: string): boolean {
  return entry.data.tags.some((t) => tagSlug(t) === slug);
}

/**
 * Every tag used by the entries, one per slug. The label is the most frequent spelling
 * (first seen wins ties); `count` is the number of entries carrying the tag.
 */
export function collectTags(entries: readonly Tagged[]): TagSummary[] {
  const bySlug = new Map<string, { count: number; spellings: Map<string, number> }>();
  for (const entry of entries) {
    const seen = new Set<string>();
    for (const tag of entry.data.tags) {
      const slug = tagSlug(tag);
      const info = bySlug.get(slug) ?? { count: 0, spellings: new Map<string, number>() };
      info.spellings.set(tag, (info.spellings.get(tag) ?? 0) + 1);
      if (!seen.has(slug)) info.count += 1;
      seen.add(slug);
      bySlug.set(slug, info);
    }
  }
  return [...bySlug.entries()]
    .map(([slug, info]) => {
      let label = '';
      let best = 0;
      for (const [spelling, n] of info.spellings) {
        if (n > best) {
          label = spelling;
          best = n;
        }
      }
      return { slug, label, count: info.count };
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'en', { sensitivity: 'base' }) || a.slug.localeCompare(b.slug));
}
