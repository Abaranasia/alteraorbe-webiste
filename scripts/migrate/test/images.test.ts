import { test } from 'node:test';
import assert from 'node:assert/strict';
import { urlToArchivePath, resolveImage, assetPathFor, relativeRef } from '../lib/images.ts';

test('urlToArchivePath: absolute site URLs with and without www', () => {
  assert.equal(
    urlToArchivePath('http://alteraorbe.es/wp-content/uploads/2019/08/Exobiology.jpg'),
    'wp-content/uploads/2019/08/Exobiology.jpg',
  );
  assert.equal(
    urlToArchivePath('https://www.alteraorbe.es/images/covers/a.jpg'),
    'images/covers/a.jpg',
  );
});

test('urlToArchivePath: root-relative and relative paths', () => {
  assert.equal(urlToArchivePath('/images/AOR.png'), 'images/AOR.png');
  assert.equal(urlToArchivePath('images/AOR.png'), 'images/AOR.png');
});

test('urlToArchivePath: decodes percent-encoding and drops query strings', () => {
  assert.equal(
    urlToArchivePath('http://alteraorbe.es/wp-content/uploads/2013/01/A%20B.jpg?ver=2'),
    'wp-content/uploads/2013/01/A B.jpg',
  );
});

test('urlToArchivePath: external hosts are not local', () => {
  assert.equal(urlToArchivePath('https://f4.bcbits.com/img/a.jpg'), null);
});

const files = new Set([
  'wp-content/uploads/2019/07/landru-11.jpg',
  'wp-content/uploads/2019/07/landru-11-300x196.jpg',
  'wp-content/uploads/2012/10/only-variant-300x300.jpg',
]);
const exists = (p: string): string | undefined => (files.has(p) ? p : undefined);

test('resolveImage: original file resolves to itself', () => {
  assert.deepEqual(resolveImage('wp-content/uploads/2019/07/landru-11.jpg', exists), {
    source: 'wp-content/uploads/2019/07/landru-11.jpg',
    fromVariant: false,
  });
});

test('resolveImage: -WxH variant resolves to the original when it exists', () => {
  assert.deepEqual(resolveImage('wp-content/uploads/2019/07/landru-11-300x196.jpg', exists), {
    source: 'wp-content/uploads/2019/07/landru-11.jpg',
    fromVariant: true,
  });
});

test('resolveImage: variant without original falls back to the variant', () => {
  assert.deepEqual(resolveImage('wp-content/uploads/2012/10/only-variant-300x300.jpg', exists), {
    source: 'wp-content/uploads/2012/10/only-variant-300x300.jpg',
    fromVariant: false,
  });
});

test('resolveImage: missing file returns null', () => {
  assert.equal(resolveImage('wp-content/uploads/2001/01/nope.jpg', exists), null);
});

test('resolveImage: uses the on-disk spelling returned by the lookup', () => {
  const lookup = (p: string): string | undefined =>
    p.toLowerCase() === 'wp-content/uploads/2019/07/landru-11.jpg' ? 'wp-content/uploads/2019/07/landru-11.jpg' : undefined;
  assert.deepEqual(resolveImage('wp-content/uploads/2019/07/LANDRU-11.JPG', lookup), {
    source: 'wp-content/uploads/2019/07/landru-11.jpg',
    fromVariant: false,
  });
});

test('assetPathFor: mirrors uploads year/month under the collection', () => {
  assert.equal(
    assetPathFor('news', 'wp-content/uploads/2012/04/NL-cahokia.jpg'),
    'src/assets/news/2012/04/NL-cahokia.jpg',
  );
  assert.equal(assetPathFor('site', 'images/AOR.png'), 'src/assets/site/AOR.png');
  assert.equal(assetPathFor('news', 'images/covers/x.jpg'), 'src/assets/news/images/covers/x.jpg');
});

test('relativeRef: path from a content file to an asset', () => {
  assert.equal(
    relativeRef('src/content/news/foo.md', 'src/assets/news/2012/04/a.jpg'),
    '../../assets/news/2012/04/a.jpg',
  );
});
