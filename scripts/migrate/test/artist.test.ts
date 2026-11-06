import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractArtistLinks, normalizeArtistBio } from '../lib/artist.ts';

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

test('normalizeArtistBio: drops the "Music released on Altera Orbe" heading and its list, keeps other lists', () => {
  const html = `<p>Bio.</p>
<p><br><strong> Music released on Altera orbe: </strong></p>
<ul><li>Gaze (AOR0011, 2012)</li></ul>
<p><strong>Other albums</strong></p>
<ul><li>Deep Skies [2011]</li></ul>`;
  const result = normalizeArtistBio(html);
  assert.ok(!/Music released|Gaze/.test(result));
  assert.ok(result.includes('Deep Skies'));
  assert.ok(result.includes('<p>Bio.</p>'));
});

test('normalizeArtistBio: bold-only heading lines become headings', () => {
  const result = normalizeArtistBio('<p><strong>Other albums</strong></p>\n<ul><li>A</li></ul>\n<p><b>Other music:</b></p>\n<ul><li>B</li></ul>');
  assert.equal(result, '<h2>Other albums</h2>\n<ul><li>A</li></ul>\n<h2>Other music</h2>\n<ul><li>B</li></ul>');
});

test('normalizeArtistBio: long bold text and inline bold stay paragraphs', () => {
  const html = `<p><strong>${'Very long bold sentence that is clearly body text. '.repeat(2)}</strong></p><p>Intro with <strong>Obscurity</strong> inline.</p>`;
  assert.equal(normalizeArtistBio(html), html);
});

test('normalizeArtistBio: "Influences" becomes a heading, with or without an inline list', () => {
  assert.equal(normalizeArtistBio('<p>Influences</p>\n<p>Many artists.</p>'), '<h2>Influences</h2>\n<p>Many artists.</p>');
  assert.equal(
    normalizeArtistBio('<p><br>Influences: Carlos Nakai, Jorge Reyes</p>'),
    '<h2>Influences</h2>\n<p>Carlos Nakai, Jorge Reyes</p>',
  );
  assert.equal(normalizeArtistBio('<p>His influences include Steve Roach.</p>'), '<p>His influences include Steve Roach.</p>');
});
