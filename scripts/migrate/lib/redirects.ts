/** Legacy WordPress permalinks (`/%year%/%monthnum%/%day%/%postname%/`) and redirect map building. */

export function postPermalink(post: { postDate: string; postName: string }): string {
  const [date] = post.postDate.split(' ');
  const [year, month, day] = date.split('-');
  return `/${year}/${month}/${day}/${post.postName}/`;
}

export function pagePermalink(
  id: number,
  pages: Map<number, { postName: string; parent: number }>,
): string {
  const parts: string[] = [];
  let current = pages.get(id);
  const seen = new Set<number>();
  let currentId = id;
  while (current && !seen.has(currentId)) {
    seen.add(currentId);
    parts.unshift(current.postName);
    currentId = current.parent;
    current = current.parent ? pages.get(current.parent) : undefined;
  }
  return `/${parts.join('/')}/`;
}

export type RedirectEntry = { from: string; to: string };
export type RedirectConflict = { from: string; kept: string; dropped: string };

/** Sorted redirect map; identity mappings are skipped, first mapping wins on conflict. */
export function buildRedirects(entries: RedirectEntry[]): {
  map: Record<string, string>;
  conflicts: RedirectConflict[];
} {
  const chosen = new Map<string, string>();
  const conflicts: RedirectConflict[] = [];
  for (const { from, to } of entries) {
    if (from === to) continue;
    const existing = chosen.get(from);
    if (existing === undefined) chosen.set(from, to);
    else if (existing !== to) conflicts.push({ from, kept: existing, dropped: to });
  }
  const map: Record<string, string> = {};
  for (const key of [...chosen.keys()].sort()) map[key] = chosen.get(key) as string;
  return { map, conflicts };
}
