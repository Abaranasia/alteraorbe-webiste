import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HostThrottle,
  classify,
  collectExternalUrls,
  isBotGuarded,
  mapPool,
  redirectKind,
  renderMarkdown,
  summarize,
  throttleKey,
  type CheckedUrl,
  type Probe,
} from './external-links.ts';

const SITE = 'https://alteraorbe.es';

// --- collection ----------------------------------------------------------------

test('collectExternalUrls: unique http(s) URLs from href and src (iframes too), with the pages using them', () => {
  const pages = new Map([
    [
      'news/a/index.html',
      [
        '<link rel="canonical" href="https://alteraorbe.es/news/a/">',
        '<a href="https://landru.bandcamp.com/album/x">x</a>',
        '<a href="/catalog/">internal</a>',
        '<iframe src="https://w.soundcloud.com/player/?url=a&amp;b=1"></iframe>',
        '<a href="mailto:a@b.c">mail</a>',
        '<img src="//cdn.example.com/i.png">',
      ].join('\n'),
    ],
    ['index.html', '<a href="https://landru.bandcamp.com/album/x">x</a><a href="https://landru.bandcamp.com/album/x">again</a>'],
  ]);
  const found = collectExternalUrls(pages, SITE);
  assert.deepEqual([...found.keys()].sort(), [
    'https://cdn.example.com/i.png',
    'https://landru.bandcamp.com/album/x',
    'https://w.soundcloud.com/player/?url=a&b=1',
  ]);
  assert.deepEqual(found.get('https://landru.bandcamp.com/album/x'), ['/', '/news/a/']);
  assert.deepEqual(found.get('https://w.soundcloud.com/player/?url=a&b=1'), ['/news/a/']);
});

// --- throttling ----------------------------------------------------------------

test('throttleKey groups subdomains of the same registrable domain', () => {
  assert.equal(throttleKey('https://landru.bandcamp.com/album/x'), 'bandcamp.com');
  assert.equal(throttleKey('http://www.morpheusmusic.co.uk/'), 'morpheusmusic.co.uk');
  assert.equal(throttleKey('https://en.wikipedia.org/wiki/X'), 'wikipedia.org');
  assert.equal(throttleKey('http://localhost:8080/'), 'localhost');
});

test('HostThrottle spaces requests to the same host and leaves other hosts alone', () => {
  const throttle = new HostThrottle(1000);
  assert.equal(throttle.reserve('a.com', 0), 0);
  assert.equal(throttle.reserve('a.com', 0), 1000);
  assert.equal(throttle.reserve('a.com', 200), 1800);
  assert.equal(throttle.reserve('b.com', 200), 0);
  assert.equal(throttle.reserve('a.com', 5000), 0);
});

test('mapPool keeps results in input order and never exceeds the concurrency limit', async () => {
  let running = 0;
  let peak = 0;
  const out = await mapPool([30, 10, 20, 5, 15], 2, async (ms, index) => {
    running += 1;
    peak = Math.max(peak, running);
    await new Promise((resolve) => setTimeout(resolve, ms));
    running -= 1;
    return index * 10;
  });
  assert.deepEqual(out, [0, 10, 20, 30, 40]);
  assert.equal(peak, 2);
});

// --- classification --------------------------------------------------------------

const probe = (extra: Partial<Probe>): Probe => ({ url: 'http://www.example.org/page/', method: 'HEAD', attempts: 1, ...extra });

test('isBotGuarded: social networks and Bandcamp, including subdomains', () => {
  for (const url of [
    'http://www.facebook.com/AlteraOrbe',
    'https://twitter.com/x',
    'https://x.com/x',
    'https://www.instagram.com/x/',
    'https://landru.bandcamp.com/album/x',
  ]) {
    assert.equal(isBotGuarded(url), true, url);
  }
  assert.equal(isBotGuarded('https://en.wikipedia.org/wiki/X'), false);
  assert.equal(isBotGuarded('https://notfacebook.com/'), false);
});

test('redirectKind: scheme, www and same-host path changes are redirects; other hosts and home pages are moves', () => {
  assert.equal(redirectKind('http://www.a.com/x/', 'https://a.com/x/'), 'redirected');
  assert.equal(redirectKind('http://a.com/x', 'https://www.a.com/x/'), 'redirected');
  assert.equal(redirectKind('http://a.com/old/x', 'https://a.com/new/x'), 'redirected');
  assert.equal(redirectKind('http://a.com/old/x', 'https://a.com/'), 'landing');
  assert.equal(redirectKind('http://a.com/', 'https://a.com/'), 'redirected');
  assert.equal(redirectKind('http://a.com/x', 'https://b.com/x'), 'moved');
});

test('redirectKind: index files count as the home page', () => {
  assert.equal(redirectKind('http://a.com/Playlists/x/index.htm', 'http://www.a.com/index.html'), 'landing');
  assert.equal(redirectKind('http://a.com/index.php', 'https://a.com/'), 'redirected');
});

test('classify: a 5xx "temporarily unavailable" or bot challenge page is unverifiable, even after a retry', () => {
  const body = '<title>The page is temporarily unavailable</title><p>Please try again later.</p>';
  const result = classify(probe({ httpStatus: 503, attempts: 2, body }));
  assert.equal(result.status, 'unverifiable');
  assert.match(result.reason, /temporarily unavailable|challenge/);
  assert.equal(classify(probe({ httpStatus: 503, attempts: 2, body: '<title>Just a moment...</title>' })).status, 'unverifiable');
  assert.equal(classify(probe({ httpStatus: 502, attempts: 2, body: '<h1>502 Bad Gateway</h1>' })).status, 'dead');
});

test('classify: 2xx without a redirect is ok', () => {
  assert.deepEqual(classify(probe({ httpStatus: 200, finalUrl: 'http://www.example.org/page/' })), {
    status: 'ok',
    reason: 'HTTP 200',
  });
});

test('classify: pure http→https / www redirects are "redirected" and carry the final URL', () => {
  const result = classify(probe({ httpStatus: 200, finalUrl: 'https://example.org/page/' }));
  assert.equal(result.status, 'redirected');
  assert.match(result.reason, /https:\/\/example\.org\/page\//);
});

test('classify: a redirect to another host, or to the home page, is "moved"', () => {
  assert.equal(classify(probe({ httpStatus: 200, finalUrl: 'https://other.net/page/' })).status, 'moved');
  const landing = classify(probe({ httpStatus: 200, finalUrl: 'https://www.example.org/' }));
  assert.equal(landing.status, 'moved');
  assert.match(landing.reason, /home page/);
});

test('classify: parked domains and soft 404 pages are "moved" and say why', () => {
  const parked = classify(
    probe({ httpStatus: 200, finalUrl: 'http://www.example.org/page/', body: '<html><h1>This domain is for sale!</h1></html>' }),
  );
  assert.equal(parked.status, 'moved');
  assert.match(parked.reason, /parked/);
  const parkingHost = classify(probe({ httpStatus: 200, finalUrl: 'https://www.hugedomains.com/domain_profile.cfm?d=example' }));
  assert.equal(parkingHost.status, 'moved');
  assert.match(parkingHost.reason, /parked/);
  const soft404 = classify(
    probe({ httpStatus: 200, finalUrl: 'http://www.example.org/page/', body: '<title>Page Not Found | Example</title>' }),
  );
  assert.equal(soft404.status, 'moved');
  assert.match(soft404.reason, /soft 404/);
});

test('classify: DNS failure, refused connection, 404, 410 and repeated 5xx are dead', () => {
  assert.equal(classify(probe({ error: 'ENOTFOUND' })).status, 'dead');
  assert.equal(classify(probe({ error: 'ECONNREFUSED' })).status, 'dead');
  assert.equal(classify(probe({ httpStatus: 404 })).status, 'dead');
  assert.equal(classify(probe({ httpStatus: 410 })).status, 'dead');
  assert.equal(classify(probe({ httpStatus: 503, attempts: 2 })).status, 'dead');
  assert.equal(classify(probe({ httpStatus: 503, attempts: 1 })).status, 'unverifiable');
});

test('classify: 401/403/429, other 4xx and other network errors are unverifiable', () => {
  for (const httpStatus of [401, 403, 429, 400, 405]) {
    assert.equal(classify(probe({ httpStatus })).status, 'unverifiable', String(httpStatus));
  }
  assert.equal(classify(probe({ error: 'TIMEOUT' })).status, 'unverifiable');
  assert.equal(classify(probe({ error: 'CERT_HAS_EXPIRED' })).status, 'unverifiable');
});

test('classify: bot-guarded hosts are never dead or moved, only unverifiable', () => {
  const fb = (extra: Partial<Probe>): Probe => probe({ url: 'http://www.facebook.com/AlteraOrbe', ...extra });
  assert.equal(classify(fb({ httpStatus: 404 })).status, 'unverifiable');
  assert.equal(classify(fb({ error: 'ENOTFOUND' })).status, 'unverifiable');
  assert.equal(classify(fb({ httpStatus: 200, finalUrl: 'https://www.facebook.com/login/?next=x' })).status, 'unverifiable');
  assert.equal(classify(fb({ httpStatus: 200, finalUrl: 'https://www.facebook.com/AlteraOrbe' })).status, 'redirected');
  assert.equal(
    classify(probe({ url: 'https://landru.bandcamp.com/album/x', httpStatus: 404 })).status,
    'unverifiable',
  );
});

// --- report ------------------------------------------------------------------------

const entries: CheckedUrl[] = [
  { url: 'https://a.com/', status: 'ok', reason: 'HTTP 200', httpStatus: 200, finalUrl: 'https://a.com/', pages: ['/'] },
  { url: 'http://b.com/x', status: 'redirected', reason: 'redirected to https://b.com/x', httpStatus: 200, finalUrl: 'https://b.com/x', pages: ['/news/b/'] },
  { url: 'http://c.com/x', status: 'dead', reason: 'DNS lookup failed (ENOTFOUND)', pages: ['/artists/c/', '/links/'] },
  { url: 'http://d.com/x', status: 'moved', reason: 'redirected to another site: https://e.com/', finalUrl: 'https://e.com/', pages: ['/'] },
  { url: 'https://www.facebook.com/x', status: 'unverifiable', reason: 'HTTP 403', httpStatus: 403, pages: ['/'] },
];

test('summarize counts every status, including empty ones', () => {
  assert.deepEqual(summarize(entries), { ok: 1, redirected: 1, moved: 1, dead: 1, unverifiable: 1, total: 5 });
  assert.deepEqual(summarize([]), { ok: 0, redirected: 0, moved: 0, dead: 0, unverifiable: 0, total: 0 });
});

test('renderMarkdown: totals, one section per status with pages, and a needs-review list', () => {
  const md = renderMarkdown(entries);
  assert.match(md, /^# External link report/m);
  assert.match(md, /\| dead \| 1 \|/);
  assert.match(md, /\| total \| 5 \|/);
  assert.match(md, /## Dead \(1\)\n\n- http:\/\/c\.com\/x — DNS lookup failed \(ENOTFOUND\)\n  - pages: \/artists\/c\/, \/links\//);
  assert.match(md, /## Needs human review \(2\)/);
  assert.match(md, /- http:\/\/d\.com\/x \(moved\) — redirected to another site/);
  assert.match(md, /- https:\/\/www\.facebook\.com\/x \(unverifiable\) — HTTP 403/);
});
