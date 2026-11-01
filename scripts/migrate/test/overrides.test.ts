import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOverrides, aliasName, aliasNames, EMPTY_OVERRIDES } from '../lib/overrides.ts';

test('parseOverrides: reads aliases and per-release corrections, ignoring documentation keys', () => {
  const overrides = parseOverrides({
    $comment: 'docs',
    artistNameAliases: { 'Joxan Ruiz': 'Joxan Ruíz' },
    releases: {
      AOREP101: { bandcampUrl: 'https://r.bandcamp.com/album/many-futures-i', note: 'why' },
      AOR0019: { year: 2013 },
      AOR0099: { year: null, bandcampUrl: null },
    },
  });
  assert.deepEqual(overrides.artistNameAliases, { 'Joxan Ruiz': 'Joxan Ruíz' });
  assert.deepEqual(overrides.releases.AOREP101, { bandcampUrl: 'https://r.bandcamp.com/album/many-futures-i', note: 'why' });
  assert.deepEqual(overrides.releases.AOR0019, { year: 2013 });
  assert.deepEqual(overrides.releases.AOR0099, { year: null, bandcampUrl: null });
});

test('parseOverrides: missing sections default to empty', () => {
  assert.deepEqual(parseOverrides({}), EMPTY_OVERRIDES);
});

test('parseOverrides: rejects unknown release fields (typo protection)', () => {
  assert.throws(() => parseOverrides({ releases: { AOR0001: { yaer: 2007 } } }), /yaer/);
});

test('parseOverrides: rejects badly typed values and catalog numbers', () => {
  assert.throws(() => parseOverrides({ releases: { AOR0001: { year: '2007' } } }), /year/);
  assert.throws(() => parseOverrides({ releases: { AOR0001: { year: 207 } } }), /year/);
  assert.throws(() => parseOverrides({ releases: { AOR0001: { bandcampUrl: 'ftp://x' } } }), /bandcampUrl/);
  assert.throws(() => parseOverrides({ releases: { 'aor-1': { year: 2007 } } }), /catalog number/);
  assert.throws(() => parseOverrides({ artistNameAliases: { A: 1 } }), /artistNameAliases/);
});

test('parseOverrides: reads per-release textReplacements', () => {
  const overrides = parseOverrides({
    releases: { AORS001: { textReplacements: [{ find: 'old text', replace: 'new text' }] } },
  });
  assert.deepEqual(overrides.releases.AORS001, { textReplacements: [{ find: 'old text', replace: 'new text' }] });
});

test('parseOverrides: rejects malformed textReplacements', () => {
  const bad = (value: unknown): (() => unknown) => () => parseOverrides({ releases: { AORS001: { textReplacements: value } } });
  assert.throws(bad({ find: 'a', replace: 'b' }), /textReplacements must be an array/);
  assert.throws(bad(['a']), /textReplacements\[0\]/);
  assert.throws(bad([{ find: '', replace: 'b' }]), /textReplacements\[0\]\.find/);
  assert.throws(bad([{ find: 'a', replace: '' }]), /textReplacements\[0\]\.replace/);
  assert.throws(bad([{ find: 'a' }]), /textReplacements\[0\]\.replace/);
  assert.throws(bad([{ find: 'a', replace: 'b', note: 'x' }]), /textReplacements\[0\]\.note is not a known field/);
});

test('parseOverrides: reads linkReplacements and deadLinks (plain URLs or { url, note })', () => {
  const overrides = parseOverrides({
    linkReplacements: {
      '// why': 'documentation',
      'http://www.example.com/x': 'https://example.com/x',
    },
    deadLinks: ['http://gone.example/', { url: 'http://parked.example/a', note: 'parked domain' }],
  });
  assert.deepEqual(overrides.linkReplacements, { 'http://www.example.com/x': 'https://example.com/x' });
  assert.deepEqual(overrides.deadLinks, ['http://gone.example/', 'http://parked.example/a']);
});

test('parseOverrides: rejects malformed link overrides', () => {
  assert.throws(() => parseOverrides({ linkReplacements: [] }), /linkReplacements must be an object/);
  assert.throws(() => parseOverrides({ linkReplacements: { 'ftp://a/': 'https://a/' } }), /linkReplacements.*http/);
  assert.throws(() => parseOverrides({ linkReplacements: { 'http://a/': 'not a url' } }), /linkReplacements.*http/);
  assert.throws(() => parseOverrides({ deadLinks: {} }), /deadLinks must be an array/);
  assert.throws(() => parseOverrides({ deadLinks: ['mailto:a@b.c'] }), /deadLinks.*http/);
  assert.throws(() => parseOverrides({ deadLinks: [{ url: 'http://a/', why: 'typo' }] }), /deadLinks.*why/);
  assert.throws(() => parseOverrides({ deadLinks: ['http://a/', 'http://a/'] }), /listed twice/);
});

test('parseOverrides: a URL cannot be both dead and replaced, and replacements do not chain', () => {
  assert.throws(
    () => parseOverrides({ linkReplacements: { 'http://a/': 'https://a/' }, deadLinks: ['http://a/'] }),
    /both/,
  );
  assert.throws(
    () => parseOverrides({ linkReplacements: { 'http://a/': 'https://b/' }, deadLinks: ['https://b/'] }),
    /dead/,
  );
  assert.throws(
    () => parseOverrides({ linkReplacements: { 'http://a/': 'http://b/', 'http://b/': 'https://c/' } }),
    /chain/,
  );
});

test('the committed overrides.json is valid', async () => {
  const { readFileSync } = await import('node:fs');
  const raw = JSON.parse(readFileSync(new URL('../overrides.json', import.meta.url), 'utf8'));
  const overrides = parseOverrides(raw);
  assert.equal(overrides.artistNameAliases['Joxan Ruiz'], 'Joxan Ruíz');
});

test('aliasName / aliasNames: map aliases and drop resulting duplicates', () => {
  const aliases = { 'Joxan Ruiz': 'Joxan Ruíz' };
  assert.equal(aliasName('Joxan Ruiz', aliases), 'Joxan Ruíz');
  assert.equal(aliasName('Landru', aliases), 'Landru');
  assert.deepEqual(aliasNames(['Joxan Ruiz', 'Joxan Ruíz', 'ambient'], aliases), ['Joxan Ruíz', 'ambient']);
});
