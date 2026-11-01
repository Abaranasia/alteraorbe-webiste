/** URL-safe ASCII slug: lowercase, diacritics removed, non-alphanumerics collapsed to "-". */
export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ñ/gi, 'n')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Returns `slug` if unused, otherwise `slug-<suffix>` (when given) or `slug-2`, `slug-3`...
 * The chosen slug is added to `used`.
 */
export function uniqueSlug(slug: string, used: Set<string>, suffix?: string): string {
  let candidate = slug;
  if (used.has(candidate) && suffix) candidate = `${slug}-${suffix}`;
  let n = 2;
  while (used.has(candidate)) candidate = `${slug}-${n++}`;
  used.add(candidate);
  return candidate;
}
