import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLinkPolicy, urlKey, type LinkLog } from '../lib/link-policy.ts';

const newLog = (): LinkLog => ({ replaced: [], removed: [] });

test('urlKey: equal for spellings a browser treats as the same URL', () => {
  assert.equal(urlKey('https://en.wikipedia.org/wiki/Ixtab '), urlKey('https://en.wikipedia.org/wiki/Ixtab%20'));
  assert.equal(urlKey('https://steve-brand.bandcamp.com'), urlKey('https://steve-brand.bandcamp.com/'));
  assert.equal(urlKey('HTTP://WWW.Example.com/A'), urlKey('http://www.example.com/A'));
  assert.notEqual(urlKey('http://example.com/a'), urlKey('http://example.com/A'));
  assert.equal(urlKey('not a url'), 'not a url');
});

test('createLinkPolicy: replaces, removes and keeps, logging each use with its location', () => {
  const log = newLog();
  const policy = createLinkPolicy(
    { linkReplacements: { 'http://old.example/a': 'https://new.example/a' }, deadLinks: ['http://gone.example/'] },
    log,
  );
  assert.deepEqual(policy.check('http://old.example/a', 'news/x', 'link'), { kind: 'replace', url: 'https://new.example/a' });
  assert.deepEqual(policy.check('http://gone.example', 'links.json', 'blogroll'), { kind: 'dead' });
  assert.deepEqual(policy.check('https://fine.example/', 'news/x', 'link'), { kind: 'keep' });
  assert.deepEqual(policy.check('mailto:a@b.c', 'news/x', 'link'), { kind: 'keep' });
  assert.deepEqual(log.replaced, [{ where: 'news/x', use: 'link', from: 'http://old.example/a', to: 'https://new.example/a' }]);
  assert.deepEqual(log.removed, [{ where: 'links.json', use: 'blogroll', url: 'http://gone.example' }]);
});

test('createLinkPolicy: a URL already spelled like its replacement is kept and not logged', () => {
  const log = newLog();
  const policy = createLinkPolicy({ linkReplacements: { 'https://a.example': 'https://a.example/' }, deadLinks: [] }, log);
  assert.deepEqual(policy.check('https://a.example/', 'news/x', 'link'), { kind: 'keep' });
  assert.deepEqual(policy.check('https://a.example', 'news/y', 'link'), { kind: 'replace', url: 'https://a.example/' });
  assert.deepEqual(log.replaced.map((r) => r.where), ['news/y']);
  assert.deepEqual(policy.unused(), []);
});

test('createLinkPolicy: unused() lists override entries that matched nothing', () => {
  const policy = createLinkPolicy(
    { linkReplacements: { 'http://old.example/a': 'https://new.example/a' }, deadLinks: ['http://gone.example/', 'http://stale.example/'] },
    newLog(),
  );
  policy.check('http://gone.example/', 'x', 'link');
  assert.deepEqual(policy.unused(), ['http://old.example/a', 'http://stale.example/']);
});
