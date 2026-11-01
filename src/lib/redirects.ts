/** Turns the migrated legacy-URL map into Astro `redirects`, dropping entries that would shadow real pages. */

export type SkippedRedirect = { from: string; to: string; reason: string };

export function buildRedirects(
  legacy: Record<string, string>,
  routes: ReadonlySet<string>,
): { redirects: Record<string, string>; skipped: SkippedRedirect[] } {
  const redirects: Record<string, string> = {};
  const skipped: SkippedRedirect[] = [];
  for (const [from, to] of Object.entries(legacy)) {
    for (const path of [from, to]) {
      if (!path.startsWith('/')) throw new Error(`Redirect path "${path}" must start with "/"`);
    }
    if (from === '/') skipped.push({ from, to, reason: 'the root is a real page' });
    else if (from === to) skipped.push({ from, to, reason: 'self-redirect' });
    else if (routes.has(from)) skipped.push({ from, to, reason: 'source is a real route' });
    else if (!routes.has(to)) skipped.push({ from, to, reason: 'target is not a route' });
    else redirects[from] = to;
  }
  return { redirects, skipped };
}
