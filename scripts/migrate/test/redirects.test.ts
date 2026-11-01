import { test } from 'node:test';
import assert from 'node:assert/strict';
import { postPermalink, pagePermalink, buildRedirects } from '../lib/redirects.ts';

test('postPermalink: /YYYY/MM/DD/slug/ from the local post date', () => {
  assert.equal(
    postPermalink({ postDate: '2019-08-16 03:41:25', postName: 'landru-exobiology-aor0001' }),
    '/2019/08/16/landru-exobiology-aor0001/',
  );
});

test('postPermalink: keeps percent-encoded post names as WordPress stored them', () => {
  assert.equal(postPermalink({ postDate: '2012-01-02 00:00:00', postName: 'caf%c3%a9' }), '/2012/01/02/caf%c3%a9/');
});

test('pagePermalink: nested pages include parent slugs', () => {
  const pages = new Map([
    [10, { postName: 'about', parent: 0 }],
    [11, { postName: 'team', parent: 10 }],
  ]);
  assert.equal(pagePermalink(11, pages), '/about/team/');
  assert.equal(pagePermalink(10, pages), '/about/');
});

test('buildRedirects: sorted, skips identity mappings and reports conflicts', () => {
  const result = buildRedirects([
    { from: '/2019/08/16/b/', to: '/releases/b/' },
    { from: '/catalog/', to: '/catalog/' },
    { from: '/2019/08/16/a/', to: '/news/a/' },
    { from: '/x/', to: '/news/x/' },
    { from: '/x/', to: '/releases/x/' },
    { from: '/2019/08/16/a/', to: '/news/a/' },
  ]);
  assert.deepEqual(Object.keys(result.map), ['/2019/08/16/a/', '/2019/08/16/b/', '/x/']);
  assert.equal(result.map['/x/'], '/news/x/');
  assert.deepEqual(result.conflicts, [{ from: '/x/', kept: '/news/x/', dropped: '/releases/x/' }]);
});
