import { test } from 'node:test';
import assert from 'node:assert/strict';
import { excerpt, firstParagraph, markdownToPlainText } from './text.ts';

test('firstParagraph returns the first prose block as plain text, skipping lists and headings', () => {
  const md = '### Title\n\n- a\n- b\n\nThis is the [intro](/x/)\nover two lines.\n\nSecond.';
  assert.equal(firstParagraph(md), 'This is the intro over two lines.');
  assert.equal(firstParagraph('- only\n- lists'), '');
});

test('markdownToPlainText drops images, html, emphasis and keeps link text', () => {
  const md = [
    '[![](../../assets/x.jpg)](/releases/x/)',
    '',
    '**Altera Orbe** is a _label_ by [Ran Kirlian](/artists/ran-kirlian/).',
    '',
    '<iframe src="https://example.com"></iframe>',
    '### Heading',
    '- item one',
    'Blue\\_Room',
  ].join('\n');
  assert.equal(markdownToPlainText(md), 'Altera Orbe is a label by Ran Kirlian. Heading item one Blue_Room');
});

test('excerpt truncates on a word boundary with an ellipsis', () => {
  assert.equal(excerpt('one two three four', 13), 'one two…');
  assert.equal(excerpt('short text', 160), 'short text');
});
