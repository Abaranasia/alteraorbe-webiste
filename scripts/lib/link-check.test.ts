import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collectIds, extractRefs, listFiles, resolveRef } from './link-check.ts';

const SITE = 'https://alteraorbe.es';

test('extractRefs finds href, src, every srcset candidate and absolute og/canonical URLs', () => {
  const html = [
    '<link rel="canonical" href="https://alteraorbe.es/news/">',
    '<meta property="og:image" content="https://alteraorbe.es/_astro/a.jpg">',
    '<meta name="description" content="not a url">',
    '<a href="/catalog/#albums">x</a>',
    '<img src="/_astro/b.webp" srcset="/_astro/b-1.webp 240w, /_astro/b-2.webp 480w">',
    "<source srcset='/_astro/c.avif 1x'>",
  ].join('\n');
  assert.deepEqual(extractRefs(html), [
    'https://alteraorbe.es/news/',
    'https://alteraorbe.es/_astro/a.jpg',
    '/catalog/#albums',
    '/_astro/b.webp',
    '/_astro/b-1.webp',
    '/_astro/b-2.webp',
    '/_astro/c.avif',
  ]);
});

test('extractRefs decodes HTML entities in attribute values', () => {
  assert.deepEqual(extractRefs('<a href="/a/?x=1&amp;y=2">'), ['/a/?x=1&y=2']);
});

test('resolveRef: root-relative and same-origin absolute URLs are internal', () => {
  assert.deepEqual(resolveRef('/catalog/#albums', '/news/', SITE), { kind: 'internal', file: 'catalog/index.html', fragment: 'albums' });
  assert.deepEqual(resolveRef('https://alteraorbe.es/_astro/a.jpg', '/', SITE), { kind: 'internal', file: '_astro/a.jpg', fragment: '' });
  assert.deepEqual(resolveRef('#top', '/news/x/', SITE), { kind: 'internal', file: 'news/x/index.html', fragment: 'top' });
});

test('resolveRef: relative paths resolve against the page, percent-encoding is decoded', () => {
  assert.deepEqual(resolveRef('../b/', '/a/x/', SITE), { kind: 'internal', file: 'a/b/index.html', fragment: '' });
  assert.deepEqual(resolveRef('/download/A%20B.zip', '/', SITE), { kind: 'internal', file: 'download/A B.zip', fragment: '' });
});

test('resolveRef: other origins and non-http schemes are not checked', () => {
  assert.deepEqual(resolveRef('https://landru.bandcamp.com/', '/', SITE), { kind: 'external' });
  assert.deepEqual(resolveRef('//cdn.example.com/x.js', '/', SITE), { kind: 'external' });
  assert.deepEqual(resolveRef('mailto:contact@alteraorbe.es', '/', SITE), { kind: 'skip' });
  assert.deepEqual(resolveRef('data:image/png;base64,AA', '/', SITE), { kind: 'skip' });
});

test('resolveRef: malformed percent-encoding is reported as invalid instead of throwing', () => {
  assert.deepEqual(resolveRef('/a%E0%A4%A/', '/', SITE), { kind: 'invalid', reason: 'malformed percent-encoding' });
  assert.deepEqual(resolveRef('/a/#%zz', '/', SITE), { kind: 'invalid', reason: 'malformed percent-encoding' });
});

test('listFiles returns regular files only, as exact case-sensitive POSIX paths', () => {
  const dir = mkdtempSync(join(tmpdir(), 'link-check-'));
  try {
    mkdirSync(join(dir, 'news', 'x'), { recursive: true });
    writeFileSync(join(dir, 'news', 'x', 'index.html'), '');
    writeFileSync(join(dir, 'Logo.svg'), '');
    const files = listFiles(dir);
    assert.deepEqual([...files.keys()].sort(), ['Logo.svg', 'news/x/index.html']);
    // A directory URL without trailing slash resolves to the directory itself, which is not a file.
    assert.deepEqual(resolveRef('/news', '/', SITE), { kind: 'internal', file: 'news', fragment: '' });
    assert.equal(files.has('news'), false);
    // Lookups are exact, so a case mismatch fails even on case-insensitive file systems.
    assert.equal(files.has('logo.svg'), false);
    assert.equal(files.has('News/x/index.html'), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('resolveRef normalizes the decoded path to NFC, keeping case', () => {
  const nfd = 'Ruíz';
  assert.deepEqual(resolveRef(`/artists/${encodeURIComponent(nfd)}/`, '/', SITE), {
    kind: 'internal',
    file: 'artists/Ruíz/index.html',
    fragment: '',
  });
  assert.deepEqual(resolveRef('/A/', '/', SITE), { kind: 'internal', file: 'A/index.html', fragment: '' });
});

test('listFiles keys files by their NFC path and maps them to the on-disk spelling', () => {
  const dir = mkdtempSync(join(tmpdir(), 'link-check-'));
  try {
    writeFileSync(join(dir, 'Ruíz.txt'), '');
    writeFileSync(join(dir, 'Ruíz.md'), '');
    const files = listFiles(dir);
    assert.deepEqual([...files.keys()].sort(), ['Ruíz.md', 'Ruíz.txt']);
    assert.equal(files.get('Ruíz.txt'), 'Ruíz.txt');
    assert.equal(files.get('Ruíz.md'), 'Ruíz.md');
    // An NFD href resolves to the NFC key, so it matches either on-disk spelling.
    const target = resolveRef('/Rui%CC%81z.txt', '/', SITE);
    assert.ok(target.kind === 'internal' && files.has(target.file));
    assert.equal(files.has('ruíz.txt'), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('collectIds gathers id and name attributes for fragment checks', () => {
  assert.deepEqual([...collectIds('<h2 id="albums"></h2><a name="old"></a><div data-id="no">')], ['albums', 'old']);
});
