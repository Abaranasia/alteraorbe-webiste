import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRedirects } from './redirects.ts';

test('buildRedirects keeps legacy URLs, including ones that point to the home page', () => {
  const result = buildRedirects(
    {
      '/2012/02/20/altera-orbe-opening/': '/news/altera-orbe-opening/',
      '/hola-mundo/': '/',
    },
    new Set(['/', '/news/altera-orbe-opening/']),
  );
  assert.deepEqual(result.redirects, {
    '/2012/02/20/altera-orbe-opening/': '/news/altera-orbe-opening/',
    '/hola-mundo/': '/',
  });
  assert.deepEqual(result.skipped, []);
});

test('buildRedirects skips sources that are real routes, self-redirects and the root', () => {
  const result = buildRedirects(
    {
      '/catalog/': '/catalog/',
      '/artists/': '/news/',
      '/': '/news/',
      '/old/': '/new/',
    },
    new Set(['/', '/catalog/', '/artists/', '/new/']),
  );
  assert.deepEqual(result.redirects, { '/old/': '/new/' });
  assert.deepEqual(
    result.skipped.map((s) => s.from),
    ['/catalog/', '/artists/', '/'],
  );
});

test('buildRedirects fails, listing every entry, when a target is not a real route', () => {
  assert.throws(
    () => buildRedirects({ '/old/': '/gone/', '/ok/': '/', '/older/': '/missing/' }, new Set(['/'])),
    (error: Error) =>
      /2 legacy redirect\(s\) point to unknown routes/.test(error.message) &&
      error.message.includes('/old/ -> /gone/') &&
      error.message.includes('/older/ -> /missing/') &&
      !error.message.includes('/ok/'),
  );
});

test('buildRedirects rejects malformed paths', () => {
  assert.throws(() => buildRedirects({ 'old/': '/' }, new Set(['/'])), /must start with "\/"/);
});
