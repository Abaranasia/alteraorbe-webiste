import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderReport } from '../lib/report.ts';
import type { Report } from '../lib/migrate.ts';

const empty: Report = {
  counts: { releases: 2, artists: 1, news: 3, pages: 4, links: 5, redirects: 6, images: 7 },
  skipped: [],
  ignored: {},
  droppedPages: [],
  uncategorized: [],
  releaseAnomalies: [],
  unresolvedImages: [],
  externalImages: [],
  unresolvedLinks: [],
  duplicateSlugs: [],
  redirectConflicts: [],
  hiddenLinks: 0,
  variantResolutions: [],
  notes: [],
  releaseYears: [],
  yearSuggestions: [],
  overridesApplied: [],
  unknownOverrides: [],
  unmatchedArtists: [],
  skippedMenuItems: [],
  linkReplacementsApplied: [],
  deadLinksRemoved: [],
  unusedLinkOverrides: [],
};

test('renderReport: link replacements and dead links grouped by URL, unused entries flagged', () => {
  const md = renderReport({
    ...empty,
    linkReplacementsApplied: [
      { where: 'links.json', use: 'blogroll', from: 'http://a.com/', to: 'https://a.com/' },
      { where: 'news/x', use: 'link', from: 'http://a.com/', to: 'https://a.com/' },
    ],
    deadLinksRemoved: [
      { where: 'artists/c', use: 'artist link', url: 'http://c.com/' },
      { where: 'news/y', use: 'embed', url: 'http://c.com/' },
    ],
    unusedLinkOverrides: ['http://stale.com/'],
  });
  assert.match(md, /## Link replacements applied\n\n- http:\/\/a\.com\/ → https:\/\/a\.com\/: links\.json \(blogroll\), news\/x \(link\)\n/);
  assert.match(md, /## Dead links removed\n\n- http:\/\/c\.com\/: artists\/c \(artist link\), news\/y \(embed\)\n/);
  assert.match(md, /- WARNING: http:\/\/stale\.com\/ is in overrides\.json but matched no link/);
  assert.match(renderReport(empty), /## Dead links removed\n\nNone\./);
});

test('renderReport: year table, suggestions, overrides and unmatched artists', () => {
  const md = renderReport({
    ...empty,
    releaseYears: [
      { catalogNumber: 'AOR0001', slug: 'a', year: 2007, source: 'text', sentence: 'A was released in 2007.' },
      { catalogNumber: 'AOR0002', slug: 'b', year: 2011, source: 'override' },
      { catalogNumber: 'AOR0003', slug: 'c', year: null, source: 'missing' },
    ],
    yearSuggestions: [{ catalogNumber: 'AOR0003', slug: 'c', hints: [{ year: 2012, source: 'news "X" (2012-01-01) links to this release' }] }],
    overridesApplied: [{ catalogNumber: 'AOREP101', field: 'bandcampUrl', from: 'old', to: 'new' }],
    unknownOverrides: ['AOR0999'],
    unmatchedArtists: [{ name: 'Steve Brand', releases: ['AOREP006'] }],
  });
  assert.match(md, /\| AOR0001 \| 2007 \| text: "A was released in 2007\." \|/);
  assert.match(md, /\| AOR0002 \| 2011 \| override \|/);
  assert.match(md, /\| AOR0003 \| MISSING \| — \|/);
  assert.match(md, /## Year suggestions \(NOT applied\)/);
  assert.match(md, /- AOR0003 \(c\): 2012 — news "X" \(2012-01-01\) links to this release/);
  assert.match(md, /- AOREP101 bandcampUrl: old → new/);
  assert.match(md, /AOR0999/);
  assert.match(md, /- Steve Brand: AOREP006/);
  assert.doesNotMatch(md, /Required download files/);
});

test('renderReport: counts table and empty sections say None', () => {
  const md = renderReport(empty);
  assert.match(md, /^# Migration report/m);
  assert.match(md, /\| releases \| 2 \|/);
  assert.match(md, /\| images copied \| 7 \|/);
  assert.match(md, /## Skipped posts and pages\n\nNone\./);
  assert.match(md, /## Release anomalies\n\nNone\./);
});

test('renderReport: lists anomalies, skipped items and duplicates', () => {
  const md = renderReport({
    ...empty,
    skipped: [{ id: 42, type: 'post', status: 'private', title: 'Max Corbacho' }],
    releaseAnomalies: [{ slug: 'joxan-ruiz-gaze', title: 'Joxan Ruiz - Gaze [AOR0011]', issues: ['No Bandcamp link found'] }],
    duplicateSlugs: [{ collection: 'news', base: 'a', assigned: 'a-2', title: 'A' }],
    unresolvedImages: [{ where: 'news/x', src: 'http://alteraorbe.es/missing.jpg' }],
  });
  assert.match(md, /- #42 post \(private\): Max Corbacho/);
  assert.match(md, /### joxan-ruiz-gaze — Joxan Ruiz - Gaze \[AOR0011\]\n\n- No Bandcamp link found/);
  assert.match(md, /- news: `a` → `a-2` \(A\)/);
  assert.match(md, /- news\/x: http:\/\/alteraorbe\.es\/missing\.jpg/);
});

test('renderReport: skipped social menu items', () => {
  const md = renderReport({
    ...empty,
    skippedMenuItems: [{ id: 938, label: 'Do Not Sell', reason: 'target #936 was not migrated' }],
  });
  assert.match(md, /## Social menu items skipped\n\n- #938 Do Not Sell: target #936 was not migrated/);
  assert.match(renderReport(empty), /## Social menu items skipped\n\nNone\./);
});
