/**
 * Audits every external http(s) URL referenced by the built site. Needs network access, so it
 * is a separate command and not part of the build.
 *
 *   pnpm build && pnpm check:external [--dist dist] [--site https://alteraorbe.com]
 *
 * Polite by design: at most 6 requests in flight, requests to the same domain at least 1s apart,
 * 15s timeout, HEAD first with GET as fallback, one retry for 5xx and network errors.
 * Writes scripts/check-external-report.{json,md} and exits with code 1 when a URL is dead.
 * Classification rules live in scripts/lib/external-links.ts.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { listFiles } from './lib/link-check.ts';
import {
  HostThrottle,
  classify,
  collectExternalUrls,
  isBotGuarded,
  mapPool,
  renderMarkdown,
  summarize,
  throttleKey,
  type CheckedUrl,
  type Probe,
} from './lib/external-links.ts';

const CONCURRENCY = 6;
const HOST_INTERVAL_MS = 1000;
const TIMEOUT_MS = 15_000;
const RETRY_DELAY_MS = 3000;
const BODY_LIMIT = 64 * 1024;
const REPORT_BASE = 'scripts/check-external-report';
const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9,es;q=0.8',
};

const { values } = parseArgs({
  options: {
    dist: { type: 'string', default: 'dist' },
    site: { type: 'string', default: 'https://alteraorbe.com' },
  },
});
const dist = values.dist as string;
const site = values.site as string;

const throttle = new HostThrottle(HOST_INTERVAL_MS);
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

type Answer = { response?: Response; error?: string };

function errorCode(error: unknown): string {
  if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) return 'TIMEOUT';
  const cause = (error as { cause?: { code?: string } }).cause;
  if (cause?.code === 'EAI_AGAIN' || cause?.code === 'ENOTFOUND') return 'ENOTFOUND';
  return cause?.code ?? (error instanceof Error ? error.message : String(error));
}

async function request(url: string, method: 'HEAD' | 'GET'): Promise<Answer> {
  await sleep(throttle.reserve(throttleKey(url), Date.now()));
  try {
    const response = await fetch(url, { method, headers: HEADERS, redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS) });
    return { response };
  } catch (error) {
    return { error: errorCode(error) };
  }
}

async function readStart(response: Response): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (size < BODY_LIMIT) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
    }
  } catch {
    // A body that fails mid-way still tells us the status; keep what was read.
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return Buffer.concat(chunks).toString('utf8');
}

const isHtml = (response: Response): boolean => /html/i.test(response.headers.get('content-type') ?? '');

/** HEAD first; GET when HEAD fails, or to read the start of an HTML page (parked/soft 404/challenge check). */
async function probeOnce(url: string, attempts: number): Promise<Probe> {
  const guarded = isBotGuarded(url);
  const head = await request(url, 'HEAD');
  if (head.response && head.response.ok && (guarded || !isHtml(head.response))) {
    return { url, method: 'HEAD', attempts, httpStatus: head.response.status, finalUrl: head.response.url || url };
  }
  if (head.error === 'ENOTFOUND') return { url, method: 'HEAD', attempts, error: head.error };

  const get = await request(url, 'GET');
  if (!get.response) return { url, method: 'GET', attempts, error: get.error };
  const { response } = get;
  // Error pages are read too: a bot challenge or "temporarily unavailable" page is not a dead link.
  const body = !guarded && isHtml(response) ? await readStart(response) : undefined;
  if (body === undefined) await response.body?.cancel().catch(() => undefined);
  return { url, method: 'GET', attempts, httpStatus: response.status, finalUrl: response.url || url, body };
}

const retryable = (probe: Probe): boolean =>
  (probe.error !== undefined && probe.error !== 'ENOTFOUND') || (probe.httpStatus ?? 0) >= 500;

async function probe(url: string): Promise<Probe> {
  const first = await probeOnce(url, 1);
  if (!retryable(first)) return first;
  await sleep(RETRY_DELAY_MS);
  return probeOnce(url, 2);
}

async function main(): Promise<void> {
  if (!existsSync(dist)) {
    process.stderr.write(`check-external: "${dist}" not found; run \`pnpm build\` first.\n`);
    process.exitCode = 1;
    return;
  }
  const pages = new Map(
    [...listFiles(dist)]
      .filter(([f]) => f.endsWith('.html'))
      .map(([f, onDisk]) => [f, readFileSync(join(dist, onDisk), 'utf8')]),
  );
  const used = collectExternalUrls(pages, site);
  const urls = [...used.keys()].sort();
  process.stdout.write(`check-external: ${pages.size} pages, ${urls.length} unique external URLs.\n`);

  let done = 0;
  const entries = await mapPool(urls, CONCURRENCY, async (url): Promise<CheckedUrl> => {
    const result = await probe(url);
    const { status, reason } = classify(result);
    done += 1;
    if (done % 25 === 0 || done === urls.length) process.stdout.write(`  ${done}/${urls.length}\n`);
    return {
      url,
      status,
      reason,
      ...(result.httpStatus !== undefined ? { httpStatus: result.httpStatus } : {}),
      ...(result.finalUrl && result.finalUrl !== url ? { finalUrl: result.finalUrl } : {}),
      pages: used.get(url) ?? [],
    };
  });

  const totals = summarize(entries);
  writeFileSync(`${REPORT_BASE}.json`, `${JSON.stringify({ site, totals, urls: entries }, null, 2)}\n`, 'utf8');
  writeFileSync(`${REPORT_BASE}.md`, renderMarkdown(entries), 'utf8');

  process.stdout.write(
    `check-external: ${Object.entries(totals)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ')}.\n  Report: ${REPORT_BASE}.md\n`,
  );
  for (const entry of entries.filter((e) => e.status === 'dead')) {
    process.stdout.write(`  DEAD ${entry.url} (${entry.reason})\n`);
  }
  if (totals.dead > 0) process.exitCode = 1;
}

await main();
