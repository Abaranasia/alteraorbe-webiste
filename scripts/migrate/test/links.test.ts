import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyHref, rewriteHtmlUrls } from '../lib/links.ts';

const routes = new Map([
  ['joxan-ruiz', '/artists/joxan-ruiz/'],
  ['joxan-ruiz-gaze-aor0011', '/releases/joxan-ruiz-gaze/'],
  ['altera-orbe-ambient-music-label', '/'],
]);

test('classifyHref: external links are left alone', () => {
  assert.deepEqual(classifyHref('https://landru.bandcamp.com/album/x', routes), { kind: 'external' });
  assert.deepEqual(classifyHref('mailto:a@b.c', routes), { kind: 'external' });
  assert.deepEqual(classifyHref('#top', routes), { kind: 'external' });
});

test('classifyHref: short and dated permalinks map to new routes', () => {
  assert.deepEqual(classifyHref('http://alteraorbe.es/joxan-ruiz-gaze-aor0011/', routes), {
    kind: 'route',
    to: '/releases/joxan-ruiz-gaze/',
  });
  assert.deepEqual(classifyHref('http://alteraorbe.es/2019/07/29/joxan-ruiz/', routes), {
    kind: 'route',
    to: '/artists/joxan-ruiz/',
  });
  assert.deepEqual(classifyHref('https://www.alteraorbe.es/joxan-ruiz', routes), {
    kind: 'route',
    to: '/artists/joxan-ruiz/',
  });
});

test('classifyHref: site root maps to /', () => {
  assert.deepEqual(classifyHref('http://alteraorbe.es/', routes), { kind: 'route', to: '/' });
});

test('classifyHref: uploads are assets', () => {
  assert.deepEqual(classifyHref('http://alteraorbe.es/wp-content/uploads/2019/07/a.jpg', routes), {
    kind: 'asset',
    path: 'wp-content/uploads/2019/07/a.jpg',
  });
});

test('classifyHref: legacy Joomla links map by their slug when known', () => {
  const href = 'http://www.alteraorbe.es/index.php?option=com_content&amp;view=category&amp;id=23:joxan-ruiz&amp;Itemid=62';
  assert.deepEqual(classifyHref(href, routes), { kind: 'route', to: '/artists/joxan-ruiz/' });
});

test('classifyHref: category archives map through "category/<slug>" routes', () => {
  const withCategory = new Map([...routes, ['category/blog', '/news/']]);
  assert.deepEqual(classifyHref('http://alteraorbe.es/category/blog/', withCategory), { kind: 'route', to: '/news/' });
  assert.deepEqual(classifyHref('http://alteraorbe.es/category/other/', withCategory), { kind: 'unresolved' });
});

test('classifyHref: /download/ files become root-relative public downloads', () => {
  assert.deepEqual(classifyHref('http://alteraorbe.es/download/Altera Orbe - Synergy 1.zip', routes), {
    kind: 'download',
    fileName: 'Altera Orbe - Synergy 1.zip',
    to: '/download/Altera%20Orbe%20-%20Synergy%201.zip',
  });
  assert.deepEqual(classifyHref('/download/a%20b.zip', routes), {
    kind: 'download',
    fileName: 'a b.zip',
    to: '/download/a%20b.zip',
  });
});

test('classifyHref: unknown internal paths are unresolved', () => {
  assert.deepEqual(classifyHref('http://alteraorbe.es/some/old/path/', routes), {
    kind: 'unresolved',
  });
  assert.deepEqual(classifyHref('http://www.alteraorbe.es/index.php?option=com_content&id=99:nope', routes), {
    kind: 'unresolved',
  });
});

test('rewriteHtmlUrls: rewrites img src and anchors, unwraps when asked', () => {
  const html =
    '<p><a href="http://x/big.jpg"><img class="a" src="http://x/a.jpg" alt="A"></a> <a href="http://x/p/" target="_blank">P</a> <a href="dead">D</a></p>';
  const out = rewriteHtmlUrls(html, {
    image: (src) => (src === 'http://x/a.jpg' ? '../a.jpg' : undefined),
    link: (href) => {
      if (href === 'http://x/p/') return { href: '/p/' };
      if (href === 'dead' || href.endsWith('.jpg')) return { unwrap: true };
      return {};
    },
  });
  assert.equal(out, '<p><img class="a" src="../a.jpg" alt="A"> <a href="/p/" target="_blank">P</a> D</p>');
});
