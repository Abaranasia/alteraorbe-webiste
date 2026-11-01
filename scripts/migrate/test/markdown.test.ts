import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeWpHtml, htmlToMarkdown, isClassicContent } from '../lib/markdown.ts';

test('isClassicContent: Gutenberg content has block comments', () => {
  assert.equal(isClassicContent('<!-- wp:paragraph --><p>x</p><!-- /wp:paragraph -->'), false);
  assert.equal(isClassicContent('Line one\n\nLine two'), true);
});

test('normalizeWpHtml: strips block comments and empty paragraphs', () => {
  const html = '<!-- wp:paragraph -->\n<p>Hi</p>\n<!-- /wp:paragraph -->\n<!-- wp:paragraph -->\n<p> </p>\n<!-- /wp:paragraph --><p><!--StartFragment--></p><p><br></p>';
  assert.equal(normalizeWpHtml(html).trim(), '<p>Hi</p>');
});

test('normalizeWpHtml: classic content gets paragraphs and line breaks (wpautop)', () => {
  const html = 'First line\nsecond line\n\n<img src="a.jpg">Next para';
  assert.equal(normalizeWpHtml(html), '<p>First line<br>\nsecond line</p>\n<p><img src="a.jpg">Next para</p>');
});

test('normalizeWpHtml: classic block-level elements are not wrapped', () => {
  const html = 'Intro\n\n<h3>Title</h3>\n\n<ul>\n<li>a</li>\n</ul>';
  assert.equal(normalizeWpHtml(html), '<p>Intro</p>\n<h3>Title</h3>\n<ul>\n<li>a</li>\n</ul>');
});

test('normalizeWpHtml: YouTube embed block becomes an iframe', () => {
  const html = `<!-- wp:core-embed/youtube {"url":"https://www.youtube.com/watch?v=QIElEGuiXe8"} -->
<figure class="wp-block-embed-youtube wp-block-embed"><div class="wp-block-embed__wrapper">
https://www.youtube.com/watch?v=QIElEGuiXe8
</div></figure>
<!-- /wp:core-embed/youtube -->`;
  const out = normalizeWpHtml(html);
  assert.match(out, /<iframe[^>]+src="https:\/\/www\.youtube\.com\/embed\/QIElEGuiXe8"/);
  assert.ok(!out.includes('wp-block-embed__wrapper'));
});

test('normalizeWpHtml: drops the catlist shortcode and complianz documents', () => {
  assert.equal(normalizeWpHtml('<pre class="wp-block-code"><code>[catlist name="News"]</code></pre>').trim(), '');
  assert.equal(normalizeWpHtml('<!-- wp:complianz/document {"title":"x"} /-->').trim(), '');
});

test('htmlToMarkdown: paragraphs, emphasis, links and headings', () => {
  const md = htmlToMarkdown('<h3>Full albums</h3><p>Some <strong>bold</strong> and <em>it</em> <a href="/x/">link</a>.</p>');
  assert.equal(md, '### Full albums\n\nSome **bold** and _it_ [link](/x/).');
});

test('htmlToMarkdown: collapses runs of whitespace and non-breaking spaces', () => {
  assert.equal(htmlToMarkdown('<p>It&nbsp;is   mainly\n focused </p>'), 'It is mainly focused');
});

test('htmlToMarkdown: iframes are preserved as raw HTML blocks', () => {
  const md = htmlToMarkdown(
    '<p>Listen:</p><figure><iframe src="https://w.soundcloud.com/player/?url=x&amp;color=1" width="100%" height="166"></iframe></figure>',
  );
  assert.equal(
    md,
    'Listen:\n\n<iframe src="https://w.soundcloud.com/player/?url=x&amp;color=1" width="100%" height="166"></iframe>',
  );
});

test('htmlToMarkdown: images keep alt text', () => {
  assert.equal(htmlToMarkdown('<p><img src="../a.jpg" alt="Cover"></p>'), '![Cover](../a.jpg)');
});

test('htmlToMarkdown: single-column tables become bullet lists', () => {
  const md = htmlToMarkdown('<table><tbody><tr><td><a href="/a/">A</a></td></tr><tr><td>B</td></tr><tr><td></td></tr></tbody></table>');
  assert.equal(md, '- [A](/a/)\n- B');
});

test('htmlToMarkdown: multi-column tables become GFM tables with the first row as header', () => {
  const md = htmlToMarkdown('<table><tr><td>Name</td><td>Year</td></tr><tr><td>A|B</td><td>2012</td></tr></table>');
  assert.equal(md, '| Name | Year |\n| --- | --- |\n| A\\|B | 2012 |');
});

test('normalizeWpHtml: trailing <br> inside a paragraph is dropped', () => {
  assert.equal(normalizeWpHtml('<p>Published by AlteraOrbe <br></p>'), '<p>Published by AlteraOrbe</p>');
});

test('htmlToMarkdown: an image leading a paragraph is split from the following text', () => {
  assert.equal(htmlToMarkdown('<p><img src="a.jpg" alt="">Joxan Ruiz is</p>'), '![](a.jpg)\n\nJoxan Ruiz is');
});

test('htmlToMarkdown: a linked image leading a paragraph is split as well', () => {
  assert.equal(
    htmlToMarkdown('<p><a href="/r/"><img src="a.jpg" alt="A"></a>Distant Signals is</p>'),
    '[![A](a.jpg)](/r/)\n\nDistant Signals is',
  );
});

test('htmlToMarkdown: hard breaks at the end of a block are dropped', () => {
  assert.equal(htmlToMarkdown('<p>One<br><br></p><p>Two<br>three</p>'), 'One\n\nTwo  \nthree');
});

test('htmlToMarkdown: images inside headings stay inline', () => {
  assert.equal(htmlToMarkdown('<h5><a href="/x/"><img src="a.jpg" alt="">Title</a></h5>'), '##### [![](a.jpg)Title](/x/)');
});

test('htmlToMarkdown: lists', () => {
  assert.equal(htmlToMarkdown('<ul><li>Gaze (AOR0011, 2012)</li><li>Two</li></ul>'), '- Gaze (AOR0011, 2012)\n- Two');
});
