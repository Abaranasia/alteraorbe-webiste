/**
 * Pure helpers for scripts/check-external-links.ts: collect external URLs from built HTML,
 * throttle requests per host and classify probe results. No network access here.
 */
import { extractRefs, resolveRef } from './link-check.ts';

export const STATUSES = ['ok', 'redirected', 'moved', 'dead', 'unverifiable'] as const;
export type Status = (typeof STATUSES)[number];

/** What the network layer observed for one URL (after following redirects). */
export type Probe = {
  url: string;
  method: 'HEAD' | 'GET';
  attempts: number;
  httpStatus?: number;
  finalUrl?: string;
  /** Start of the HTML body, when it was read to look for parked or soft 404 pages. */
  body?: string;
  /** Network error code: ENOTFOUND, ECONNREFUSED, TIMEOUT, CERT_HAS_EXPIRED, ... */
  error?: string;
};

export type Classification = { status: Status; reason: string };

export type CheckedUrl = Classification & {
  url: string;
  httpStatus?: number;
  finalUrl?: string;
  pages: string[];
};

// --- Collection ----------------------------------------------------------------------

/**
 * Every unique external http(s) URL referenced by href/src in the given pages, mapped to the
 * sorted page paths that use it. `pages` maps dist-relative file paths to their HTML.
 */
export function collectExternalUrls(pages: Map<string, string>, site: string): Map<string, string[]> {
  const found = new Map<string, Set<string>>();
  for (const [file, html] of pages) {
    const pagePath = `/${file.replace(/(^|\/)index\.html$/, '$1')}`;
    for (const ref of extractRefs(html)) {
      if (resolveRef(ref, pagePath, site).kind !== 'external') continue;
      const url = ref.startsWith('//') ? `https:${ref}` : ref;
      if (!/^https?:\/\//i.test(url)) continue;
      found.set(url, (found.get(url) ?? new Set()).add(pagePath));
    }
  }
  return new Map([...found].map(([url, used]) => [url, [...used].sort()]));
}

// --- Politeness --------------------------------------------------------------------------

const SECOND_LEVEL = new Set(['co', 'com', 'org', 'net', 'ac', 'gov', 'edu']);

/** Requests are throttled per registrable domain, so all *.bandcamp.com pages share one queue. */
export function throttleKey(url: string): string {
  const labels = new URL(url).hostname.toLowerCase().split('.');
  if (labels.length <= 2) return labels.join('.');
  const keep = labels.at(-1)!.length === 2 && SECOND_LEVEL.has(labels.at(-2)!) ? 3 : 2;
  return labels.slice(-keep).join('.');
}

/** Hands out start times so that requests to the same host are at least `intervalMs` apart. */
export class HostThrottle {
  private readonly next = new Map<string, number>();
  private readonly intervalMs: number;

  constructor(intervalMs: number) {
    this.intervalMs = intervalMs;
  }

  /** Reserves the next slot for `host`; returns how long to wait (ms) from `now`. */
  reserve(host: string, now: number): number {
    const start = Math.max(now, this.next.get(host) ?? 0);
    this.next.set(host, start + this.intervalMs);
    return start - now;
  }
}

/** Maps `items` with at most `concurrency` calls of `fn` in flight; results keep input order. */
export async function mapPool<T, R>(items: T[], concurrency: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const worker = async (): Promise<void> => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

// --- Classification -------------------------------------------------------------------------

/** Sites that block or wall automated requests: their answers are never proof of a dead link. */
const BOT_GUARDED = ['facebook.com', 'fb.com', 'twitter.com', 'x.com', 't.co', 'instagram.com', 'bandcamp.com', 'linkedin.com'];

function hostOf(url: string): string {
  return new URL(url).hostname.toLowerCase();
}

function hostMatches(host: string, domains: string[]): boolean {
  return domains.some((d) => host === d || host.endsWith(`.${d}`));
}

export function isBotGuarded(url: string): boolean {
  return hostMatches(hostOf(url), BOT_GUARDED);
}

const PARKING_HOSTS = [
  'hugedomains.com',
  'sedo.com',
  'sedoparking.com',
  'dan.com',
  'afternic.com',
  'parkingcrew.net',
  'bodis.com',
  'above.com',
  'domainmarket.com',
  'undeveloped.com',
  'buydomains.com',
];
const PARKED_BODY =
  /domain (?:name )?(?:is|may be) for sale|buy this domain|this domain (?:is|has been) (?:parked|registered)|parked free|domain parking|sedoparking|parkingcrew|window\.park\b/i;
const SOFT_404_TITLE = /<title[^>]*>[^<]*(?:\b404\b|not found|no encontrada)[^<]*<\/title>/i;

/** Bot challenges and explicitly temporary outages: not evidence that a page is gone. */
const CHALLENGE_BODY = /temporarily unavailable|just a moment\.\.\.|checking your browser|attention required|cf-chl|ddos protection/i;

const withoutWww = (host: string): string => host.replace(/^www\./, '');
/** Path without trailing slash or index file, so "/", "/index.html" and "/index.php" are all "/". */
const pathOf = (url: URL): string => url.pathname.replace(/\/index\.(?:html?|php)$/i, '/').replace(/\/+$/, '') || '/';

/**
 * How a redirect relates to the original URL: `redirected` stays on the same site (scheme,
 * www or path changes), `landing` drops to that site's home page, `moved` goes to another host.
 */
export function redirectKind(from: string, to: string): 'redirected' | 'landing' | 'moved' {
  const a = new URL(from);
  const b = new URL(to);
  if (withoutWww(a.hostname.toLowerCase()) !== withoutWww(b.hostname.toLowerCase())) return 'moved';
  return pathOf(b) === '/' && pathOf(a) !== '/' ? 'landing' : 'redirected';
}

/** Same host (ignoring www), path (ignoring a trailing slash) and query: only the scheme or www changed. */
function isPureRedirect(from: string, to: string): boolean {
  const a = new URL(from);
  const b = new URL(to);
  return (
    withoutWww(a.hostname.toLowerCase()) === withoutWww(b.hostname.toLowerCase()) &&
    pathOf(a) === pathOf(b) &&
    a.search === b.search
  );
}

export function classify(probe: Probe): Classification {
  const guarded = isBotGuarded(probe.url);
  const status = probe.httpStatus;

  if (probe.error) {
    if (guarded) return { status: 'unverifiable', reason: `network error ${probe.error} from a bot-guarded site` };
    if (probe.error === 'ENOTFOUND') return { status: 'dead', reason: 'DNS lookup failed (ENOTFOUND)' };
    if (probe.error === 'ECONNREFUSED') return { status: 'dead', reason: 'connection refused (ECONNREFUSED)' };
    return { status: 'unverifiable', reason: `network error ${probe.error}` };
  }
  if (status === undefined) return { status: 'unverifiable', reason: 'no response' };

  if (status >= 400) {
    if (guarded) return { status: 'unverifiable', reason: `HTTP ${status} from a bot-guarded site` };
    if (probe.body && CHALLENGE_BODY.test(probe.body)) {
      return { status: 'unverifiable', reason: `HTTP ${status} with a bot challenge or "temporarily unavailable" page` };
    }
    if (status === 404 || status === 410) return { status: 'dead', reason: `HTTP ${status}` };
    if (status >= 500) {
      return probe.attempts > 1
        ? { status: 'dead', reason: `HTTP ${status} (after ${probe.attempts} attempts)` }
        : { status: 'unverifiable', reason: `HTTP ${status} (not retried)` };
    }
    return { status: 'unverifiable', reason: `HTTP ${status}` };
  }

  const finalUrl = probe.finalUrl ?? probe.url;
  if (hostMatches(hostOf(finalUrl), PARKING_HOSTS)) return { status: 'moved', reason: `parked domain: ${finalUrl}` };
  if (probe.body && PARKED_BODY.test(probe.body)) return { status: 'moved', reason: `parked domain page at ${finalUrl}` };
  if (probe.body && SOFT_404_TITLE.test(probe.body)) return { status: 'moved', reason: `soft 404 page at ${finalUrl}` };

  if (finalUrl === probe.url) return { status: 'ok', reason: `HTTP ${status}` };
  if (guarded) {
    return isPureRedirect(probe.url, finalUrl)
      ? { status: 'redirected', reason: `redirected to ${finalUrl}` }
      : { status: 'unverifiable', reason: `bot-guarded site redirected to ${finalUrl}` };
  }
  const kind = redirectKind(probe.url, finalUrl);
  if (kind === 'redirected') return { status: 'redirected', reason: `redirected to ${finalUrl}` };
  if (kind === 'landing') return { status: 'moved', reason: `redirected to the site's home page (likely soft 404): ${finalUrl}` };
  return { status: 'moved', reason: `redirected to another site: ${finalUrl}` };
}

// --- Report ------------------------------------------------------------------------------------

export type Totals = Record<Status, number> & { total: number };

export function summarize(entries: CheckedUrl[]): Totals {
  const totals = { ok: 0, redirected: 0, moved: 0, dead: 0, unverifiable: 0, total: entries.length };
  for (const entry of entries) totals[entry.status] += 1;
  return totals;
}

const TITLES: Record<Status, string> = {
  dead: 'Dead',
  moved: 'Moved',
  unverifiable: 'Unverifiable',
  redirected: 'Redirected',
  ok: 'OK',
};

function item(entry: CheckedUrl, withStatus = false): string {
  const label = withStatus ? `${entry.url} (${entry.status})` : entry.url;
  return `- ${label} — ${entry.reason}\n  - pages: ${entry.pages.join(', ')}`;
}

/** Deterministic Markdown report (no timestamps); entries are listed in the given order. */
export function renderMarkdown(entries: CheckedUrl[]): string {
  const totals = summarize(entries);
  const parts = [
    '# External link report\n\nGenerated by `pnpm check:external` from `dist/` (needs network; not part of the build).\n',
    ['## Totals', '', '| Status | URLs |', '| --- | --- |', ...STATUSES.map((s) => `| ${s} | ${totals[s]} |`), `| total | ${totals.total} |`, ''].join('\n'),
  ];
  const review = entries.filter((e) => e.status === 'moved' || e.status === 'unverifiable');
  parts.push(
    `## Needs human review (${review.length})\n\nMoved and unverifiable URLs are never removed automatically; check them in a browser.\n\n${
      review.length ? review.map((e) => item(e, true)).join('\n') : 'None.'
    }\n`,
  );
  for (const status of ['dead', 'moved', 'unverifiable', 'redirected', 'ok'] as const) {
    const list = entries.filter((e) => e.status === status);
    parts.push(`## ${TITLES[status]} (${list.length})\n\n${list.length ? list.map((e) => item(e)).join('\n') : 'None.'}\n`);
  }
  return parts.join('\n');
}
