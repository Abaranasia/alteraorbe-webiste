import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coverAlt, joinArtists, releasesByArtist, resolveArtists } from './artists.ts';

const artists = [
  { id: 'landru', data: { name: 'Landru' } },
  { id: 'ran-kirlian', data: { name: 'Ran Kirlian' } },
];

test('resolveArtists links label artists and keeps guests as plain names', () => {
  assert.deepEqual(resolveArtists(['Ran Kirlian', 'Jaja'], artists), [
    { name: 'Ran Kirlian', href: '/artists/ran-kirlian/' },
    { name: 'Jaja' },
  ]);
});

test('resolveArtists matches names exactly (no fuzzy matching)', () => {
  assert.deepEqual(resolveArtists(['landru'], artists), [{ name: 'landru' }]);
});

test('joinArtists uses an ampersand before the last name', () => {
  assert.equal(joinArtists(['Landru']), 'Landru');
  assert.equal(joinArtists(['Ran Kirlian', 'Landru']), 'Ran Kirlian & Landru');
  assert.equal(joinArtists(['A', 'B', 'C']), 'A, B & C');
  assert.equal(joinArtists([]), '');
});

test('coverAlt follows "<Title> by <Artists> cover"', () => {
  assert.equal(coverAlt('Waterfront', ['Ran Kirlian', 'Landru']), 'Waterfront by Ran Kirlian & Landru cover');
});

test('releasesByArtist keeps releases that credit the artist', () => {
  const releases = [
    { id: 'a', data: { artists: ['Landru'] } },
    { id: 'b', data: { artists: ['Ran Kirlian', 'Landru'] } },
    { id: 'c', data: { artists: ['Ran Kirlian'] } },
  ];
  assert.deepEqual(releasesByArtist(releases, 'Landru').map((r) => r.id), ['a', 'b']);
});
