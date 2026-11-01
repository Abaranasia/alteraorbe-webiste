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
};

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
