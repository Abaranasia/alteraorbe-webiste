import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectTags, hasTag, tagHref, tagSlug } from './tags.ts';

test('tagSlug lowercases, strips diacritics and joins words with dashes', () => {
  assert.equal(tagSlug('ambient'), 'ambient');
  assert.equal(tagSlug('Altera Orbe'), 'altera-orbe');
  assert.equal(tagSlug('Joxan Ruíz'), 'joxan-ruiz');
  assert.equal(tagSlug('Oöphoi'), 'oophoi');
  assert.equal(tagSlug('chill-out'), 'chill-out');
  assert.equal(tagSlug('  Space / Drone!  '), 'space-drone');
});

test('tagSlug rejects tags without any letters or digits', () => {
  assert.throws(() => tagSlug('¿?'), /Cannot slugify tag/);
});

test('tagHref builds the tag route', () => {
  assert.equal(tagHref('Joxan Ruíz'), '/tags/joxan-ruiz/');
});

test('collectTags merges spellings of the same slug, counts entries and sorts by label', () => {
  const tags = collectTags([
    { data: { tags: ['ambient', 'Joxan Ruíz'] } },
    { data: { tags: ['Joxan Ruíz', 'drone'] } },
    { data: { tags: ['Joxan Ruiz', 'Ambient'] } },
  ]);
  assert.deepEqual(tags, [
    { slug: 'ambient', label: 'ambient', count: 2 },
    { slug: 'drone', label: 'drone', count: 1 },
    { slug: 'joxan-ruiz', label: 'Joxan Ruíz', count: 3 },
  ]);
});

test('collectTags counts an entry once even if it repeats a tag', () => {
  assert.deepEqual(collectTags([{ data: { tags: ['ambient', 'Ambient'] } }]), [
    { slug: 'ambient', label: 'ambient', count: 1 },
  ]);
});

test('hasTag compares by slug', () => {
  assert.equal(hasTag({ data: { tags: ['Joxan Ruiz'] } }, 'joxan-ruiz'), true);
  assert.equal(hasTag({ data: { tags: ['ambient'] } }, 'drone'), false);
});
