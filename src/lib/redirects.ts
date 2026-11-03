/**
 * Turns the migrated legacy-URL map into Astro `redirects`. Entries that would shadow real pages
 * (or redirect to themselves) are skipped; a target that is not a real route fails the build.
 */

export type SkippedRedirect = { from: string; to: string; reason: string };

export function buildRedirects(
  legacy: Record<string, string>,
  routes: ReadonlySet<string>,
): { redirects: Record<string, string>; skipped: SkippedRedirect[] } {
  const redirects: Record<string, string> = {};
  const skipped: SkippedRedirect[] = [];
  const unknownTargets: string[] = [];
  for (const [from, to] of Object.entries(legacy)) {
    for (const path of [from, to]) {
      if (!path.startsWith('/')) throw new Error(`Redirect path "${path}" must start with "/"`);
    }
    if (from === '/') skipped.push({ from, to, reason: 'the root is a real page' });
    else if (from === to) skipped.push({ from, to, reason: 'self-redirect' });
    else if (routes.has(from)) skipped.push({ from, to, reason: 'source is a real route' });
    else if (!routes.has(to)) unknownTargets.push(`  ${from} -> ${to}`);
    else redirects[from] = to;
  }
  if (unknownTargets.length) {
    throw new Error(
      `${unknownTargets.length} legacy redirect(s) point to unknown routes ` +
        `(renamed or removed content? update src/data/redirects.json):\n${unknownTargets.join('\n')}`,
    );
  }
  return { redirects, skipped };
}
