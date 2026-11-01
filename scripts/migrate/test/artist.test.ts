import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractArtistLinks } from '../lib/artist.ts';

test('extractArtistLinks: link-only paragraphs become links and are removed', () => {
  const html = `<p>Bio text with <a href="https://ref.example/">a reference</a>.</p>
<p><a href="https://landru.bandcamp.com/">Landru music on Bandcamp</a><br><a rel="noreferrer" href="http://www.landrumusic.com/index.html" target="_blank">Landru official website</a></p>
<p>More bio</p>`;
  const result = extractArtistLinks(html);
  assert.deepEqual(result.links, [
    { label: 'Landru music on Bandcamp', url: 'https://landru.bandcamp.com/' },
    { label: 'Landru official website', url: 'http://www.landrumusic.com/index.html' },
  ]);
  assert.ok(!result.html.includes('landrumusic'));
  assert.ok(result.html.includes('a reference'));
  assert.ok(result.html.includes('More bio'));
});

test('extractArtistLinks: internal and list links are not treated as artist links', () => {
  const html = '<p><a href="http://alteraorbe.es/landru/">Landru</a></p><ul><li><a href="https://x.bandcamp.com/album/a">A</a></li></ul>';
  const result = extractArtistLinks(html);
  assert.deepEqual(result.links, []);
  assert.equal(result.html, html);
});

test('extractArtistLinks: decodes entities in labels and urls', () => {
  const result = extractArtistLinks('<p><a href="http://a.example/?x=1&amp;y=2">Ran &amp; Co</a></p>');
  assert.deepEqual(result.links, [{ label: 'Ran & Co', url: 'http://a.example/?x=1&y=2' }]);
});
