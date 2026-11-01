import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseReleaseTitle,
  extractTracklist,
  extractBandcamp,
  extractCover,
  demoteLinkedHeadings,
} from '../lib/release.ts';

// --- parseReleaseTitle -------------------------------------------------------

test('parseReleaseTitle: single artist album', () => {
  assert.deepEqual(parseReleaseTitle('Landru - Exobiology [AOR0001]'), {
    artists: ['Landru'],
    title: 'Exobiology',
    catalogNumber: 'AOR0001',
    series: 'AOR',
  });
});

test('parseReleaseTitle: collaboration split on ampersand', () => {
  assert.deepEqual(parseReleaseTitle('Ran Kirlian & Landru - Waterfront [AOR0006]')?.artists, [
    'Ran Kirlian',
    'Landru',
  ]);
});

test('parseReleaseTitle: en dash separator and double spaces', () => {
  assert.deepEqual(parseReleaseTitle('Ran Kirlian –  Many  Futures 1 [AOREP101]'), {
    artists: ['Ran Kirlian'],
    title: 'Many Futures 1',
    catalogNumber: 'AOREP101',
    series: 'AOREP',
  });
});

test('parseReleaseTitle: whitespace before the catalog bracket', () => {
  assert.equal(parseReleaseTitle('Landru - Neurotransmitters  [AOR0002]')?.title, 'Neurotransmitters');
});

test('parseReleaseTitle: compilation series keeps full title and uses Various Artists', () => {
  assert.deepEqual(parseReleaseTitle('Synergy 1 - An Altera Orbe Compilation [AORS001]'), {
    artists: ['Various Artists'],
    title: 'Synergy 1 - An Altera Orbe Compilation',
    catalogNumber: 'AORS001',
    series: 'AORS',
  });
});

test('parseReleaseTitle: returns null when there is no catalog number', () => {
  assert.equal(parseReleaseTitle('Landru - Exobiology'), null);
});

// --- extractTracklist --------------------------------------------------------

const TWO_COLUMN = `<p>Intro</p><table class="wp-block-table"><tbody>
<tr><td> <strong>Track list</strong> </td><td></td></tr>
<tr><td>1. Change of Attitude</td><td>04:48</td></tr>
<tr><td>2. In the Middle</td><td>04:46</td></tr>
<tr><td><strong>Total running time: 09:34</strong></td></tr>
</tbody></table><p>After</p>`;

test('extractTracklist: "N. Title | duration" rows with total row', () => {
  const result = extractTracklist(TWO_COLUMN);
  assert.ok(result);
  assert.deepEqual(result.tracks, [
    { number: 1, title: 'Change of Attitude', duration: '04:48' },
    { number: 2, title: 'In the Middle', duration: '04:46' },
  ]);
  assert.equal(result.totalTime, '09:34');
  assert.equal(result.html.replace(result.tableHtml, ''), '<p>Intro</p><p>After</p>');
  assert.deepEqual(result.warnings, []);
});

test('extractTracklist: four-column "N.- | Title | | duration" rows and "Complete set"', () => {
  const html = `<table><tbody>
<tr><td></td><td><strong>Track list</strong></td><td></td><td></td></tr>
<tr><td>1.-</td><td>Blue&nbsp;Light</td><td><br></td><td>6:54</td></tr>
<tr><td>2.- <br></td><td>Gone from <a href="https://x.bandcamp.com/track/g">Here</a>.<br></td><td><br></td><td> 2:00<br></td></tr>
<tr><td><br></td><td> <strong>Complete set: 8:54</strong> <br></td><td> </td></tr>
</tbody></table>`;
  const result = extractTracklist(html);
  assert.ok(result);
  assert.deepEqual(result.tracks, [
    { number: 1, title: 'Blue Light', duration: '6:54' },
    { number: 2, title: 'Gone from Here.', duration: '2:00' },
  ]);
  assert.equal(result.totalTime, '8:54');
});

test('extractTracklist: title and duration in the same cell', () => {
  const html = `<table><tr><td></td><td>Track list</td></tr>
<tr><td>1.</td><td> Trust And Remember        24:08   </td></tr>
<tr><td></td><td>Total time: 24:08</td></tr></table>`;
  assert.deepEqual(extractTracklist(html)?.tracks, [
    { number: 1, title: 'Trust And Remember', duration: '24:08' },
  ]);
});

test('extractTracklist: one row holding <br>-separated titles and durations', () => {
  const html = `<table><tr><td></td><td>Track list</td></tr>
<tr><td><br></td><td>1.- SeteBos<br>2.- 168 SiBylla</td><td><br></td><td>12:25<br>5:34</td></tr>
<tr><td></td><td>Total time: 17:59</td></tr></table>`;
  const result = extractTracklist(html);
  assert.deepEqual(result?.tracks, [
    { number: 1, title: 'SeteBos', duration: '12:25' },
    { number: 2, title: '168 SiBylla', duration: '5:34' },
  ]);
  assert.equal(result?.totalTime, '17:59');
});

test('extractTracklist: disc headers number tracks per disc and total in its own cell', () => {
  const html = `<table><tr><td>Track list</td></tr>
<tr><td></td><td><strong>Disc 1</strong></td></tr>
<tr><td>1.-</td><td>A</td><td></td><td>4:00</td></tr>
<tr><td></td><td>Disc 2</td></tr>
<tr><td>1.-</td><td>B</td><td></td><td>5:00</td></tr>
<tr><td><br></td><td>Total running time:</td><td></td><td>9:00</td></tr></table>`;
  const result = extractTracklist(html);
  assert.deepEqual(result?.tracks, [
    { disc: 1, number: 1, title: 'A', duration: '4:00' },
    { disc: 2, number: 1, title: 'B', duration: '5:00' },
  ]);
  assert.equal(result?.totalTime, '9:00');
});

test('extractTracklist: table without header is detected by numbered rows', () => {
  const html = `<table class="wp-block-table is-style-regular"><tbody>
<tr><td>1.-</td><td>Sirius Passet</td><td><br></td><td>12:39</td></tr>
<tr><td><br></td><td><br></td><td>
Complete set: 12:39</td></tr></tbody></table>`;
  assert.equal(extractTracklist(html)?.tracks.length, 1);
});

test('extractTracklist: dotted duration is normalised and warned about', () => {
  const html = `<table><tr><td>Track list</td></tr>
<tr><td>1.-</td><td>Part II</td><td>16.17</td></tr>
<tr><td>Complete set: 16:17</td></tr></table>`;
  const result = extractTracklist(html);
  assert.equal(result?.tracks[0].duration, '16:17');
  assert.match(result?.warnings.join(' ') ?? '', /16\.17/);
});

test('extractTracklist: missing total is computed from tracks with a warning', () => {
  const html = `<table><tr><td>Track list</td></tr>
<tr><td>1.</td><td>First</td><td>4:54</td></tr>
<tr><td>2.</td><td>Second</td><td>5:47</td></tr></table>`;
  const result = extractTracklist(html);
  assert.equal(result?.totalTime, '10:41');
  assert.match(result?.warnings.join(' ') ?? '', /computed/i);
});

test('extractTracklist: warns when stated total differs from the sum of tracks', () => {
  const html = `<table><tr><td>Track list</td></tr>
<tr><td>1.</td><td>First</td><td>4:00</td></tr>
<tr><td>Total time: 5:00</td></tr></table>`;
  assert.match(extractTracklist(html)?.warnings.join(' ') ?? '', /differs/);
});

test('extractTracklist: totals above one hour use minutes:seconds sum', () => {
  const html = `<table><tr><td>Track list</td></tr>
<tr><td>1.</td><td>A</td><td>60:00</td></tr>
<tr><td>2.</td><td>B</td><td>57:57</td></tr></table>`;
  assert.equal(extractTracklist(html)?.totalTime, '117:57');
});

test('extractTracklist: returns null without a tracklist table', () => {
  assert.equal(extractTracklist('<p>No table</p><table><tr><td>a</td><td>b</td></tr></table>'), null);
});

// --- extractBandcamp ---------------------------------------------------------

test('extractBandcamp: takes the album link from the linked heading and removes it', () => {
  const html = `<p>Body with <a href="https://landru.bandcamp.com/track/x">a track</a></p>
<h4 class="linked"><strong><a rel="noreferrer noopener" href="https://landru.bandcamp.com/album/exobiology" target="_blank"><strong>Available at Bandcamp</strong></a></strong></h4>
<p>Tail</p>`;
  const result = extractBandcamp(html, 'Exobiology');
  assert.equal(result.url, 'https://landru.bandcamp.com/album/exobiology');
  assert.deepEqual(result.extra, []);
  assert.ok(!result.html.includes('Available at Bandcamp'));
  assert.ok(result.html.includes('a track'));
  assert.ok(result.html.includes('Tail'));
});

test('extractBandcamp: split anchors prefer the slug matching the release title', () => {
  const html = `<h4 class="linked"><a href="https://r.bandcamp.com/album/ethernautica-ii">A</a><a href="https://r.bandcamp.com/album/ethernautica-iii">vailable at Bandcamp</a></h4>`;
  const result = extractBandcamp(html, 'Ethernautica III');
  assert.equal(result.url, 'https://r.bandcamp.com/album/ethernautica-iii');
  assert.deepEqual(result.extra, ['https://r.bandcamp.com/album/ethernautica-ii']);
});

test('extractBandcamp: several headings keep the first as url and report the rest', () => {
  const html = `<h4 class="linked"><a href="https://landru.bandcamp.com/album/waterfront">Available at Landru Bandcamp</a></h4>
<h4 class="linked"><a href="https://rankirlian.bandcamp.com/album/waterfront">Available at Ran Kirlian Bandcamp</a></h4>`;
  const result = extractBandcamp(html, 'Waterfront');
  assert.equal(result.url, 'https://landru.bandcamp.com/album/waterfront');
  assert.deepEqual(result.extra, ['https://rankirlian.bandcamp.com/album/waterfront']);
  assert.equal(result.html.trim(), '');
});

test('extractBandcamp: flags a link whose slug does not match the title', () => {
  const html = `<h4 class="linked"><a href="https://r.bandcamp.com/album/maalesbark">Available at Bandcamp</a></h4>`;
  const result = extractBandcamp(html, 'Many Futures 1');
  assert.equal(result.url, 'https://r.bandcamp.com/album/maalesbark');
  assert.equal(result.mismatch, true);
});

test('extractBandcamp: non-Bandcamp headings are left untouched', () => {
  const html = `<h4 class="linked"><a href="http://alteraorbe.es/download/x.zip">Download</a></h4>`;
  const result = extractBandcamp(html, 'X');
  assert.equal(result.url, undefined);
  assert.equal(result.html, html);
});

// --- demoteLinkedHeadings ----------------------------------------------------

test('demoteLinkedHeadings: button-style "linked" headings become plain paragraphs', () => {
  assert.equal(
    demoteLinkedHeadings('<h3>Real heading</h3><h4 class="linked"><a href="/download/x.zip">Download X</a></h4>'),
    '<h3>Real heading</h3><p><a href="/download/x.zip">Download X</a></p>',
  );
});

// --- extractCover ------------------------------------------------------------

test('extractCover: removes the first image and returns its src', () => {
  const html = `<p><img class="wp-image-337" style="float:right" src="http://alteraorbe.es/wp-content/uploads/2019/08/Exobiology.jpg" alt="Exobiology">Exobiology is</p>`;
  const result = extractCover(html);
  assert.equal(result.src, 'http://alteraorbe.es/wp-content/uploads/2019/08/Exobiology.jpg');
  assert.equal(result.alt, 'Exobiology');
  assert.equal(result.html, '<p>Exobiology is</p>');
});

test('extractCover: no image returns html unchanged', () => {
  assert.deepEqual(extractCover('<p>x</p>'), { html: '<p>x</p>' });
});
