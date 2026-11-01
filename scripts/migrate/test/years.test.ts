import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sentencesOf, extractReleaseYear, yearsInListItem } from '../lib/years.ts';

test('sentencesOf: splits blocks, <br> lines and sentences, decoding entities', () => {
  assert.deepEqual(
    sentencesOf('<p>First one. Second&nbsp;one!</p><p>Released in 2017<br>Cover art by X</p>'),
    ['First one.', 'Second one!', 'Released in 2017', 'Cover art by X'],
  );
});

const year = (sentences: string[], title = 'Exobiology') => extractReleaseYear(sentences, title);

test('extractReleaseYear: "Released <Month> <day>, <year>" line', () => {
  assert.deepEqual(year(['Recorded in 2013.', 'Released June 29, 2013']), {
    year: 2013,
    sentence: 'Released June 29, 2013',
    rejected: [],
  });
});

test('extractReleaseYear: "Released in <year>" and "Album released in <Month> <day>, <year>"', () => {
  assert.equal(year(['Released in 2015.']).year, 2015);
  assert.equal(year(['Album released in December 31, 2018']).year, 2018);
  assert.equal(year(['Released December, 2018']).year, 2018);
});

test('extractReleaseYear: sentence about the release itself naming its title', () => {
  const result = year(['Exobiology is the first published work by Landru which was released  in 2007.']);
  assert.equal(result.year, 2007);
  assert.equal(result.sentence, 'Exobiology is the first published work by Landru which was released in 2007.');
  assert.equal(
    extractReleaseYear(['"Fimbria" is his second solo ambient installment, released  during September 2012.'], 'Fimbria').year,
    2012,
  );
});

test('extractReleaseYear: compilation titles match on their leading name ("Synergy 1 - ...")', () => {
  const result = extractReleaseYear(
    ['Synergy 1 is an AlteraOrbe ambient compilation released in 2012 featuring music by Max Corbacho.'],
    'Synergy 1 - An Altera Orbe Compilation',
  );
  assert.equal(result.year, 2012);
});

test('extractReleaseYear: "released in" about something else is not applied', () => {
  const result = year(['His first band record was released in 1999 on cassette.']);
  assert.equal(result.year, null);
  assert.equal(result.rejected.length, 1);
});

test('extractReleaseYear: recording years never count', () => {
  assert.equal(year(['All music recorded in 2012.', 'Mastered in 2013.']).year, null);
});

test('extractReleaseYear: original releases, reissues, ranges and "from" are rejected', () => {
  const result = year([
    'Exobiology was originally released in 2013 for another project.',
    'First released at artist website as free download in 2004-2005; remastered version released at ad21music during 2010-2011.',
    'Exobiology music was released from 2012 onwards.',
  ]);
  assert.equal(result.year, null);
  assert.equal(result.rejected.length, 3);
});

test('extractReleaseYear: conflicting accepted years are ambiguous', () => {
  const result = year(['Released in 2017', 'Released in 2018']);
  assert.equal(result.year, null);
  assert.match(result.rejected.map((r) => r.reason).join(' '), /ambiguous/i);
});

test('extractReleaseYear: the same year twice is fine', () => {
  assert.equal(year(['Exobiology was released in 2007.', 'Released in 2007']).year, 2007);
});

test('yearsInListItem: single year in a discography entry', () => {
  assert.deepEqual(yearsInListItem('Gaze (AOR0011, 2012)'), [2012]);
  assert.deepEqual(yearsInListItem('Selected works (1999-2007)'), []);
  assert.deepEqual(yearsInListItem('No year here'), []);
});
