import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrate, type MigrationResult } from '../lib/migrate.ts';

const sql = readFileSync(new URL('./fixtures/mini-dump.sql', import.meta.url), 'utf8');

const archiveFiles = new Set([
  'wp-content/uploads/2019/08/Exobiology.jpg',
  'wp-content/uploads/2019/07/landru.jpg',
  'wp-content/uploads/2019/07/landru-300x196.jpg',
  'wp-content/uploads/2012/04/news.jpg',
  'wp-content/uploads/2012/04/news-300x200.jpg',
  'wp-content/uploads/2019/09/thumb.jpg',
  'images/AOR.png',
  'images/bgimage.jpg',
]);
const lookupFile = (p: string): string | undefined => (archiveFiles.has(p) ? p : undefined);

const run = (): MigrationResult => migrate({ sql, prefix: 'tp_', lookupFile });
const result = run();
const file = (path: string): string => {
  const found = result.files.find((f) => f.path === path);
  assert.ok(found, `expected output file ${path}; got ${result.files.map((f) => f.path).join(', ')}`);
  return found.content;
};

test('release: frontmatter fields and clean body', () => {
  const md = file('src/content/releases/landru-exobiology.md');
  assert.match(md, /^title: "Exobiology"$/m);
  assert.match(md, /^catalogNumber: "AOR0001"$/m);
  assert.match(md, /^series: "AOR"$/m);
  assert.match(md, /^artists:\n {2}- "Landru"$/m);
  assert.match(md, /^date: "2019-08-16"$/m);
  assert.match(md, /^cover: "\.\.\/\.\.\/assets\/releases\/2019\/08\/Exobiology\.jpg"$/m);
  assert.match(md, / {2}- number: 1\n {4}title: "Change of Attitude"\n {4}duration: "04:48"/);
  assert.match(md, /^totalTime: "09:05"$/m);
  assert.match(md, /^bandcampUrl: "https:\/\/landru\.bandcamp\.com\/album\/exobiology"$/m);
  assert.match(md, /^tags:\n {2}- "ambient"\n {2}- "dark ambient"$/m);
  assert.match(md, /^legacyUrl: "\/2019\/08\/16\/landru-exobiology-aor0001\/"$/m);
  const body = md.split('---\n')[2];
  assert.equal(body.trim(), 'Exobiology is the first work by Landru.');
});

test('release anomalies are reported (no bandcamp, missing cover)', () => {
  const anomaly = result.report.releaseAnomalies.find((a) => a.slug === 'joxan-ruiz-blue-radiance');
  assert.ok(anomaly);
  assert.ok(anomaly.issues.some((i) => /tracklist/i.test(i)));
  assert.ok(anomaly.issues.some((i) => /bandcamp/i.test(i)));
  assert.ok(result.report.unresolvedImages.some((u) => u.src.endsWith('Missing.jpg')));
});

test('artist: photo resolved from -WxH variant, links extracted', () => {
  const md = file('src/content/artists/landru.md');
  assert.match(md, /^name: "Landru"$/m);
  assert.match(md, /^photo: "\.\.\/\.\.\/assets\/artists\/2019\/07\/landru\.jpg"$/m);
  assert.match(md, /^links:\n {2}- label: "Landru on Bandcamp"\n {4}url: "https:\/\/landru\.bandcamp\.com\/"$/m);
  assert.ok(md.trim().endsWith('Landru is an audiovisual concept.'));
});

test('news: classic content, local images, rewritten internal links, kept iframes', () => {
  const md = file('src/content/news/new-releases.md');
  assert.match(md, /^cover: "\.\.\/\.\.\/assets\/news\/2012\/04\/news\.jpg"$/m);
  assert.match(md, /^tags:\n {2}- "ambient"$/m);
  assert.ok(md.includes('![](../../assets/news/2012/04/news.jpg)'));
  assert.ok(md.includes('[Landru](/releases/landru-exobiology/)'));
  assert.ok(md.includes('<iframe src="https://w.soundcloud.com/player/?url=x"'));
});

test('news: numeric post name gets a slug from its title; featured image is the cover', () => {
  const md = file('src/content/news/video-mix.md');
  assert.match(md, /^cover: "\.\.\/\.\.\/assets\/news\/2019\/09\/thumb\.jpg"$/m);
  assert.ok(md.includes('https://www.youtube.com/embed/abcdefghijk'));
});

test('pages: front page becomes home, blog becomes news, cookie page is dropped', () => {
  assert.match(file('src/content/pages/home.md'), /Altera Orbe is a label\./);
  file('src/content/pages/news.md');
  assert.ok(!result.files.some((f) => f.path.includes('politica-de-cookies')));
  assert.ok(result.report.droppedPages.some((p) => p.slug === 'politica-de-cookies'));
});

test('uncategorized duplicate of the front page is skipped and redirected home', () => {
  assert.ok(!result.files.some((f) => f.path.includes('hola-mundo')));
  const redirects = JSON.parse(file('src/data/redirects.json')) as Record<string, string>;
  assert.equal(redirects['/2019/07/29/hola-mundo/'], '/');
});

test('redirects cover dated permalinks, short names and pages', () => {
  const redirects = JSON.parse(file('src/data/redirects.json')) as Record<string, string>;
  assert.equal(redirects['/2019/08/16/landru-exobiology-aor0001/'], '/releases/landru-exobiology/');
  assert.equal(redirects['/landru-exobiology-aor0001/'], '/releases/landru-exobiology/');
  assert.equal(redirects['/2019/07/30/landru/'], '/artists/landru/');
  assert.equal(redirects['/2019/10/05/987/'], '/news/video-mix/');
  assert.equal(redirects['/altera-orbe-home/'], '/');
  assert.equal(redirects['/blog/'], '/news/');
  assert.equal(redirects['/politica-de-cookies/'], '/');
  assert.equal(redirects['/category/blog/'], '/news/');
  assert.equal(redirects['/category/catalog/'], '/catalog/');
});

test('release description starting mid-sentence is flagged', () => {
  const anomaly = result.report.releaseAnomalies.find((a) => a.slug === 'joxan-ruiz-blue-radiance');
  assert.ok(anomaly?.issues.some((i) => /mid-sentence/i.test(i)));
});

test('size-variant resolutions are reported once per page and file', () => {
  assert.deepEqual(result.report.variantResolutions, [
    {
      where: 'artists/landru',
      from: 'wp-content/uploads/2019/07/landru-300x196.jpg',
      to: 'wp-content/uploads/2019/07/landru.jpg',
    },
    {
      where: 'news/new-releases',
      from: 'wp-content/uploads/2012/04/news-300x200.jpg',
      to: 'wp-content/uploads/2012/04/news.jpg',
    },
  ]);
});

test('links.json groups visible links by category, sorted by name', () => {
  const links = JSON.parse(file('src/data/links.json'));
  assert.deepEqual(links, [
    {
      category: 'Supporting Media',
      slug: 'supporting-media',
      links: [
        { name: 'Alpha Mag', url: 'http://alpha.example/' },
        { name: 'Zeta Radio', url: 'http://zeta.example/', description: 'Ambient radio' },
      ],
    },
  ]);
  assert.equal(result.report.hiddenLinks, 1);
});

test('only referenced images are copied, plus site logo and header', () => {
  assert.deepEqual(
    result.copies.map((c) => `${c.from} -> ${c.to}`),
    [
      'images/AOR.png -> src/assets/site/AOR.png',
      'images/bgimage.jpg -> src/assets/site/bgimage.jpg',
      'wp-content/uploads/2012/04/news.jpg -> src/assets/news/2012/04/news.jpg',
      'wp-content/uploads/2019/07/landru.jpg -> src/assets/artists/2019/07/landru.jpg',
      'wp-content/uploads/2019/08/Exobiology.jpg -> src/assets/releases/2019/08/Exobiology.jpg',
      'wp-content/uploads/2019/09/thumb.jpg -> src/assets/news/2019/09/thumb.jpg',
    ],
  );
});

test('skipped items list private and draft posts but not revisions', () => {
  const ids = result.report.skipped.map((s) => s.id).sort((a, b) => a - b);
  assert.deepEqual(ids, [50, 52]);
});

test('counts per collection', () => {
  assert.deepEqual(result.report.counts, {
    releases: 2,
    artists: 1,
    news: 2,
    pages: 2,
    links: 2,
    redirects: Object.keys(JSON.parse(file('src/data/redirects.json'))).length,
    images: 6,
  });
});

test('output is deterministic', () => {
  assert.deepEqual(run(), result);
});
