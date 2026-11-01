import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageUrl, paginate } from './pagination.ts';

test('pageUrl: the first page lives at the base, the rest under page/<n>/', () => {
  assert.equal(pageUrl('/news/', 1), '/news/');
  assert.equal(pageUrl('/news/', 3), '/news/page/3/');
});

test('paginate splits items into pages with prev/next links', () => {
  const pages = paginate([1, 2, 3, 4, 5], 2, '/news/');
  assert.equal(pages.length, 3);
  assert.deepEqual(pages[0], { items: [1, 2], current: 1, total: 3, prevUrl: undefined, nextUrl: '/news/page/2/' });
  assert.deepEqual(pages[1], { items: [3, 4], current: 2, total: 3, prevUrl: '/news/', nextUrl: '/news/page/3/' });
  assert.deepEqual(pages[2], { items: [5], current: 3, total: 3, prevUrl: '/news/page/2/', nextUrl: undefined });
});

test('paginate always returns at least one (possibly empty) page', () => {
  assert.deepEqual(paginate([], 10, '/news/'), [
    { items: [], current: 1, total: 1, prevUrl: undefined, nextUrl: undefined },
  ]);
});

test('paginate rejects a non-positive page size', () => {
  assert.throws(() => paginate([1], 0, '/news/'), /page size/);
});
