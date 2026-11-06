import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildRedirects } from './redirects.ts';
import { loadRouteSources, parseFrontmatterTags, siteRoutes } from './routes.ts';
import legacyRedirects from '../data/redirects.json' with { type: 'json' };
import { SITE_REDIRECTS } from '../data/site.ts';

const CONTENT = new URL('../content/', import.meta.url);

test('siteRoutes lists static pages, content entries, tag pages and news pagination', () => {
  const routes = siteRoutes(
    {
      releases: [{ slug: 'landru-rust', tags: ['Dark Ambient', 'drone'] }],
      artists: ['landru'],
      news: [
        { slug: 'a', tags: ['drone'] },
        { slug: 'b', tags: ['Ran Kirlian'] },
        { slug: 'c', tags: [] },
      ],
    },
    2,
  );
  assert.deepEqual(
    [...routes].sort(),
    [
      '/',
      '/404.html',
      '/artists/',
      '/artists/landru/',
      '/catalog/',
      '/links/',
      '/news/',
      '/news/a/',
      '/news/b/',
      '/news/c/',
      '/news/page/2/',
      '/releases/landru-rust/',
      '/rss.xml',
      '/search/',
      '/tags/',
      '/tags/dark-ambient/',
      '/tags/drone/',
      '/tags/ran-kirlian/',
    ],
  );
});

test('parseFrontmatterTags reads the block list and the empty list forms', () => {
  assert.deepEqual(parseFrontmatterTags('---\ntitle: "x"\ntags:\n  - "dark ambient"\n  - drone\ncover: "y"\n---\nbody'), [
    'dark ambient',
    'drone',
  ]);
  assert.deepEqual(parseFrontmatterTags('---\ntags: []\n---\n'), []);
  assert.deepEqual(parseFrontmatterTags('---\ntitle: "x"\n---\n'), []);
});

test('parseFrontmatterTags accepts single-quoted values and a leading UTF-8 BOM', () => {
  assert.deepEqual(parseFrontmatterTags("---\ntags:\n  - 'dark ambient'\n  - 'it''s'\n  - \"x\"\n  - bare\n---\n"), [
    'dark ambient',
    "it's",
    'x',
    'bare',
  ]);
  assert.deepEqual(parseFrontmatterTags('﻿---\r\ntags:\r\n  - drone\r\n---\r\n'), ['drone']);
});

test('parseFrontmatterTags rejects tag syntax it cannot read', () => {
  assert.throws(() => parseFrontmatterTags('---\ntags: [a, b]\n---\n'), /Unsupported tags/);
});

test('loadRouteSources names the content file whose frontmatter cannot be parsed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'routes-'));
  try {
    for (const sub of ['releases', 'artists', 'news']) mkdirSync(join(dir, sub));
    writeFileSync(join(dir, 'news', 'bad-entry.md'), '---\ntags: [a, b]\n---\n');
    assert.throws(() => loadRouteSources(pathToFileURL(`${dir}/`)), (error: Error) => {
      assert.match(error.message, /news[\\/]bad-entry\.md/);
      assert.match(error.message, /Unsupported tags/);
      return true;
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('every page file under src/pages is covered by siteRoutes (update both together)', () => {
  const pages = readdirSync(new URL('../pages/', import.meta.url), { recursive: true, encoding: 'utf8' })
    .map((path) => path.split(sep).join('/'))
    .filter((path) => /\.(astro|ts|md|mdx|js|html)$/.test(path))
    .sort();
  assert.deepEqual(pages, [
    '404.astro',
    'artists/[slug].astro',
    'artists/index.astro',
    'catalog/index.astro',
    'index.astro',
    'links.astro',
    'news/[slug].astro',
    'news/index.astro',
    'news/page/[page].astro',
    'releases/[slug].astro',
    'rss.xml.ts',
    'search.astro',
    'tags/[tag].astro',
    'tags/index.astro',
  ]);
});

test('the real content resolves every legacy redirect target', () => {
  const routes = siteRoutes(loadRouteSources(CONTENT));
  assert.ok(routes.has('/search/') && routes.has('/news/page/2/'));
  assert.doesNotThrow(() => buildRedirects(legacyRedirects, routes));
});

test('hand-written site redirects send /releases/ to the catalog and resolve against real routes', () => {
  const routes = siteRoutes(loadRouteSources(CONTENT));
  const { redirects } = buildRedirects({ ...legacyRedirects, ...SITE_REDIRECTS }, routes);
  assert.equal(redirects['/releases/'], '/catalog/');
});
