import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrate, type MigrationResult } from '../lib/migrate.ts';
import { parseOverrides, type Overrides } from '../lib/overrides.ts';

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

const overrides: Overrides = parseOverrides({
  artistNameAliases: { 'Joxan Ruiz': 'Joxan Ruíz' },
  releases: {
    AOR0001: { bandcampUrl: 'https://landru.bandcamp.com/album/exobiology-remastered', note: 'test' },
    AOR0999: { year: 2001 },
  },
});
const run = (extra: Partial<Overrides> = {}): MigrationResult =>
  migrate({ sql, prefix: 'tp_', lookupFile, overrides: { ...overrides, ...extra } });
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
  assert.match(md, /^year: 2007$/m);
  assert.doesNotMatch(md, /^date:/m);
  assert.match(md, /^cover: "\.\.\/\.\.\/assets\/releases\/2019\/08\/Exobiology\.jpg"$/m);
  assert.match(md, / {2}- number: 1\n {4}title: "Change of Attitude"\n {4}duration: "04:48"/);
  assert.match(md, /^totalTime: "09:05"$/m);
  assert.match(md, /^bandcampUrl: "https:\/\/landru\.bandcamp\.com\/album\/exobiology-remastered"$/m);
  assert.match(md, /^tags:\n {2}- "ambient"\n {2}- "dark ambient"$/m);
  assert.match(md, /^legacyUrl: "\/2019\/08\/16\/landru-exobiology-aor0001\/"$/m);
  const body = md.split('---\n')[2];
  assert.equal(body.trim(), 'Exobiology is the first work by Landru, released in 2007.');
});

test('release anomalies are reported (missing tracklist and cover), a missing Bandcamp link is not', () => {
  const anomaly = result.report.releaseAnomalies.find((a) => a.slug === 'joxan-ruiz-blue-radiance');
  assert.ok(anomaly);
  assert.ok(anomaly.issues.some((i) => /tracklist/i.test(i)));
  assert.ok(!anomaly.issues.some((i) => /bandcamp/i.test(i)));
  assert.doesNotMatch(file('src/content/releases/joxan-ruiz-blue-radiance.md'), /bandcampUrl/);
  assert.ok(result.report.unresolvedImages.some((u) => u.src.endsWith('Missing.jpg')));
});

test('artist: photo resolved from -WxH variant, links extracted', () => {
  const md = file('src/content/artists/landru.md');
  assert.match(md, /^name: "Landru"$/m);
  assert.match(md, /^photo: "\.\.\/\.\.\/assets\/artists\/2019\/07\/landru\.jpg"$/m);
  assert.match(md, /^links:\n {2}- label: "Landru on Bandcamp"\n {4}url: "https:\/\/landru\.bandcamp\.com\/"$/m);
  assert.ok(md.includes('Landru is an audiovisual concept.'));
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

test('overrides win over extracted values and are reported', () => {
  assert.deepEqual(result.report.overridesApplied, [
    {
      catalogNumber: 'AOR0001',
      field: 'bandcampUrl',
      from: 'https://landru.bandcamp.com/album/exobiology',
      to: 'https://landru.bandcamp.com/album/exobiology-remastered',
    },
  ]);
  assert.deepEqual(result.report.unknownOverrides, ['AOR0999']);
});

test('textReplacements rewrite the release body and are reported', () => {
  const replaced = run({
    releases: { AOR0001: { textReplacements: [{ find: 'the first work', replace: 'the debut album' }] } },
  });
  const md = replaced.files.find((f) => f.path === 'src/content/releases/landru-exobiology.md')?.content ?? '';
  assert.equal(md.split('---\n')[2].trim(), 'Exobiology is the debut album by Landru, released in 2007.');
  assert.deepEqual(replaced.report.overridesApplied, [
    { catalogNumber: 'AOR0001', field: 'textReplacements', from: 'the first work', to: 'the debut album' },
  ]);
});

test('textReplacements fail the migration unless the text occurs exactly once', () => {
  const withFind = (find: string): (() => unknown) => () =>
    run({ releases: { AOR0001: { textReplacements: [{ find, replace: 'x' }] } } });
  assert.throws(withFind('not in the body'), /AOR0001.*textReplacements.*found 0 times/);
  assert.throws(withFind('o'), /AOR0001.*textReplacements.*found 4 times/);
});

test('year override replaces a missing year', () => {
  const withYear = run({ releases: { AOREP005: { year: 2013 } } });
  const md = withYear.files.find((f) => f.path === 'src/content/releases/joxan-ruiz-blue-radiance.md')?.content ?? '';
  assert.match(md, /^year: 2013$/m);
  const row = withYear.report.releaseYears.find((y) => y.catalogNumber === 'AOREP005');
  assert.deepEqual(row, { catalogNumber: 'AOREP005', slug: 'joxan-ruiz-blue-radiance', year: 2013, source: 'override' });
});

test('release years: found sentence or MISSING (recording years are not release years)', () => {
  assert.deepEqual(result.report.releaseYears, [
    {
      catalogNumber: 'AOR0001',
      slug: 'landru-exobiology',
      year: 2007,
      source: 'text',
      sentence: 'Exobiology is the first work by Landru, released in 2007.',
    },
    { catalogNumber: 'AOREP005', slug: 'joxan-ruiz-blue-radiance', year: null, source: 'missing' },
  ]);
  assert.match(file('src/content/releases/joxan-ruiz-blue-radiance.md'), /^year: null$/m);
});

test('year suggestions for missing years come from artist bios and linking news (not applied)', () => {
  assert.deepEqual(result.report.yearSuggestions, [
    {
      catalogNumber: 'AOREP005',
      slug: 'joxan-ruiz-blue-radiance',
      hints: [
        { year: 2013, source: 'artist bio "Landru": Blue Radiance (Woomh EP - AOREP005, 2013)' },
        { year: 2012, source: 'news "New releases" (2012-04-27) links to this release' },
      ],
    },
  ]);
});

test('artist name aliases apply to release artists and tags', () => {
  const md = file('src/content/releases/joxan-ruiz-blue-radiance.md');
  assert.match(md, /^artists:\n {2}- "Joxan Ruíz"$/m);
  assert.match(md, /^tags:\n {2}- "Joxan Ruíz"$/m);
  assert.match(file('src/content/news/new-releases.md'), /- "Joxan Ruíz"/);
  assert.doesNotMatch(file('src/content/news/new-releases.md'), /"Joxan Ruiz"/);
});

test('release artists without an artist file are listed', () => {
  assert.deepEqual(result.report.unmatchedArtists, [{ name: 'Joxan Ruíz', releases: ['AOREP005'] }]);
});

test('download links are removed: the anchor goes and a paragraph left with only its text is dropped', () => {
  const md = file('src/content/releases/joxan-ruiz-blue-radiance.md');
  assert.ok(!md.includes('/download/'));
  assert.ok(!md.includes('Download Blue Radiance'));
  assert.ok(!md.includes('####'));
  assert.ok(!('requiredDownloads' in result.report));
  assert.ok(!result.report.unresolvedLinks.some((l) => l.href.includes('download')));
});

// --- linkReplacements / deadLinks ------------------------------------------------

const linked = run({
  releases: {},
  linkReplacements: {
    'http://old.example/page': 'https://new.example/page',
    'https://landru.bandcamp.com': 'https://landru.bandcamp.com/music',
    'http://alpha.example/': 'https://alpha.example/',
    'https://twitter.com/AlteraOrbe': 'https://x.com/AlteraOrbe',
  },
  deadLinks: [
    'http://gone.example/x',
    'https://w.soundcloud.com/player/?url=x',
    'https://landru.bandcamp.com/album/exobiology',
    'http://zeta.example/',
    'http://www.facebook.com/AlteraOrbe',
    'http://never-used.example/',
  ],
});
const linkedFile = (path: string): string => {
  const found = linked.files.find((f) => f.path === path);
  assert.ok(found, `expected output file ${path}`);
  return found.content;
};

test('deadLinks: body links are unwrapped (text kept) and dead embeds are dropped; replacements rewrite hrefs', () => {
  const md = linkedFile('src/content/news/new-releases.md');
  assert.ok(md.includes('Second line with a gone site and [a moved site](https://new.example/page).'), md);
  assert.ok(!md.includes('gone.example'));
  assert.ok(!md.includes('<iframe'));
  assert.ok(md.includes('[Landru](/releases/landru-exobiology/)'));
});

test('deadLinks / linkReplacements apply to artist links, bandcampUrl, links.json and social.json', () => {
  assert.match(linkedFile('src/content/artists/landru.md'), /url: "https:\/\/landru\.bandcamp\.com\/music"/);
  assert.doesNotMatch(linkedFile('src/content/releases/landru-exobiology.md'), /bandcampUrl/);
  assert.deepEqual(JSON.parse(linkedFile('src/data/links.json')), [
    { category: 'Supporting Media', slug: 'supporting-media', links: [{ name: 'Alpha Mag', url: 'https://alpha.example/' }] },
  ]);
  assert.deepEqual(JSON.parse(linkedFile('src/data/social.json')), [
    { label: 'Twitter', url: 'https://x.com/AlteraOrbe' },
    { label: 'Landru', url: '/artists/landru/' },
  ]);
});

test('deadLinks / linkReplacements are reported with their locations, and unused entries are flagged', () => {
  const { deadLinksRemoved, linkReplacementsApplied, unusedLinkOverrides } = linked.report;
  assert.deepEqual(
    deadLinksRemoved.map((d) => `${d.url} | ${d.where} | ${d.use}`),
    [
      'http://gone.example/x | news/new-releases | link',
      'http://www.facebook.com/AlteraOrbe | social.json | social',
      'http://zeta.example/ | links.json | blogroll',
      'https://landru.bandcamp.com/album/exobiology | releases/landru-exobiology | bandcampUrl',
      'https://w.soundcloud.com/player/?url=x | news/new-releases | embed',
    ],
  );
  assert.deepEqual(
    linkReplacementsApplied.map((r) => `${r.from} -> ${r.to} | ${r.where} | ${r.use}`),
    [
      'http://alpha.example/ -> https://alpha.example/ | links.json | blogroll',
      'http://old.example/page -> https://new.example/page | news/new-releases | link',
      'https://landru.bandcamp.com/ -> https://landru.bandcamp.com/music | artists/landru | artist link',
      'https://twitter.com/AlteraOrbe -> https://x.com/AlteraOrbe | social.json | social',
    ],
  );
  assert.deepEqual(unusedLinkOverrides, ['http://never-used.example/']);
});

test('without link overrides nothing is replaced or removed', () => {
  assert.deepEqual(result.report.deadLinksRemoved, []);
  assert.deepEqual(result.report.linkReplacementsApplied, []);
  assert.ok(file('src/content/news/new-releases.md').includes('[a gone site](http://gone.example/x)'));
});

test('social.json lists the published Social nav menu items in menu order', () => {
  const social = JSON.parse(file('src/data/social.json'));
  assert.deepEqual(social, [
    { label: 'Facebook', url: 'http://www.facebook.com/AlteraOrbe' },
    { label: 'Twitter', url: 'https://twitter.com/AlteraOrbe' },
    // Items pointing at migrated content resolve to the new route; an empty label falls back to the target title.
    { label: 'Landru', url: '/artists/landru/' },
  ]);
});

test('social menu items pointing at content that was not migrated are skipped and reported', () => {
  assert.deepEqual(result.report.skippedMenuItems, [
    { id: 72, label: 'Política de cookies', reason: 'target #42 was not migrated' },
  ]);
});
