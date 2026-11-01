import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enhanceEmbeds } from './embeds.ts';

test('YouTube iframes become lazy, titled and wrapped in a 16:9 container', () => {
  const html =
    '<iframe width="560" height="315" src="https://www.youtube.com/embed/abc" title="YouTube video player" frameborder="0" allow="autoplay; encrypted-media" allowfullscreen=""></iframe>';
  assert.equal(
    enhanceEmbeds(html),
    '<div class="embed embed--video"><iframe src="https://www.youtube.com/embed/abc" title="YouTube video player" loading="lazy" allow="autoplay; encrypted-media" allowfullscreen></iframe></div>',
  );
});

test('SoundCloud iframes keep their height, get a default title and are lazy', () => {
  const html =
    '<iframe src="https://w.soundcloud.com/player/?url=a&amp;b=1" scrolling="no" width="100%" height="166" frameborder="no"></iframe>';
  assert.equal(
    enhanceEmbeds(html),
    '<div class="embed embed--audio"><iframe src="https://w.soundcloud.com/player/?url=a&amp;b=1" title="SoundCloud player" loading="lazy" height="166"></iframe></div>',
  );
});

test('malformed attributes are tolerated and dropped', () => {
  const html = '<iframe src="https://www.youtube.com/embed/x" allowfullscreen="" class="ytvideo" "="" frameborder="0"></iframe>';
  assert.equal(
    enhanceEmbeds(html),
    '<div class="embed embed--video"><iframe src="https://www.youtube.com/embed/x" title="YouTube video" loading="lazy" allowfullscreen></iframe></div>',
  );
});

test('surrounding markup is preserved and html without iframes is untouched', () => {
  assert.equal(enhanceEmbeds('<p>Hi</p>'), '<p>Hi</p>');
  const out = enhanceEmbeds('<p>a</p>\n<iframe src="https://example.com/x"></iframe>\n<p>b</p>');
  assert.equal(
    out,
    '<p>a</p>\n<div class="embed"><iframe src="https://example.com/x" title="Embedded content" loading="lazy"></iframe></div>\n<p>b</p>',
  );
});
