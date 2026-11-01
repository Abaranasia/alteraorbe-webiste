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
