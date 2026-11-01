import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slugify, uniqueSlug } from '../lib/slug.ts';

test('slugify: lowercases, strips diacritics and punctuation', () => {
  assert.equal(slugify('Ran Kirlian – Los Bosques Sombríos'), 'ran-kirlian-los-bosques-sombrios');
  assert.equal(slugify('Oöphoi & Ran Kirlian: The Physics of Heaven!'), 'oophoi-ran-kirlian-the-physics-of-heaven');
  assert.equal(slugify('  --Ñandú--  '), 'nandu');
});

test('uniqueSlug: appends a suffix on collision and records it', () => {
  const used = new Set<string>(['a']);
  assert.equal(uniqueSlug('a', used, 'aor0001'), 'a-aor0001');
  assert.equal(uniqueSlug('b', used), 'b');
  assert.equal(uniqueSlug('b', used), 'b-2');
  assert.ok(used.has('a-aor0001') && used.has('b') && used.has('b-2'));
});
