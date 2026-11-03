/**
 * Applies the `linkReplacements` and `deadLinks` overrides to external URLs, wherever they
 * appear (post bodies, embeds, artist links, bandcampUrl, links.json, social.json), and logs
 * every use for the migration report.
 */
import type { Overrides } from './overrides.ts';

/** Where a URL was found; decides what "removing" it means. */
export type LinkUse = 'link' | 'embed' | 'artist link' | 'bandcampUrl' | 'blogroll' | 'social';

export type LinkAction = { kind: 'keep' } | { kind: 'replace'; url: string } | { kind: 'dead' };

export type LinkLog = {
  replaced: { where: string; use: LinkUse; from: string; to: string }[];
  removed: { where: string; use: LinkUse; url: string }[];
};

export type LinkPolicy = {
  /** What to do with `url`; replacements and removals are recorded in the log. */
  check(url: string, where: string, use: LinkUse): LinkAction;
  /** Override entries that matched no URL (stale or mistyped), in file order. */
  unused(): string[];
};

/**
 * Comparison key: the WHATWG-parsed URL, so "a b" and "a%20b", host case or a missing root
 * slash do not prevent a match. Spaces are encoded first because the built pages keep a
 * trailing space as "%20" while the URL parser would strip it. Unparsable values are compared as they are.
 */
export function urlKey(url: string): string {
  const value = url.replace(/^\s+/, '').replace(/ /g, '%20');
  try {
    return new URL(value).href;
  } catch {
    return url.trim();
  }
}

export function createLinkPolicy(overrides: Pick<Overrides, 'linkReplacements' | 'deadLinks'>, log: LinkLog): LinkPolicy {
  const replacements = new Map(Object.entries(overrides.linkReplacements).map(([from, to]) => [urlKey(from), { from, to }]));
  const dead = new Map(overrides.deadLinks.map((url) => [urlKey(url), url]));
  const used = new Set<string>();

  return {
    check(url, where, use) {
      if (!/^https?:\/\//i.test(url.trim())) return { kind: 'keep' };
      const key = urlKey(url);
      if (dead.has(key)) {
        used.add(key);
        log.removed.push({ where, use, url });
        return { kind: 'dead' };
      }
      const replacement = replacements.get(key);
      if (replacement) {
        used.add(key);
        if (url === replacement.to) return { kind: 'keep' };
        log.replaced.push({ where, use, from: url, to: replacement.to });
        return { kind: 'replace', url: replacement.to };
      }
      return { kind: 'keep' };
    },
    unused() {
      return [
        ...[...replacements.values()].map((r) => r.from).filter((from) => !used.has(urlKey(from))),
        ...[...dead.values()].filter((url) => !used.has(urlKey(url))),
      ];
    },
  };
}
