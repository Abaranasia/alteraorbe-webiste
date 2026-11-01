import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toFrontmatter, toMarkdownFile } from '../lib/frontmatter.ts';

test('toFrontmatter: scalars, quoting and omitted undefined', () => {
  const yaml = toFrontmatter({
    title: 'Ran Kirlian: "Cosmos" #1',
    count: 3,
    draft: false,
    missing: undefined,
    nothing: null,
  });
  assert.equal(
    yaml,
    ['---', 'title: "Ran Kirlian: \\"Cosmos\\" #1"', 'count: 3', 'draft: false', 'nothing: null', '---', ''].join('\n'),
  );
});

test('toFrontmatter: arrays of strings and empty arrays', () => {
  const yaml = toFrontmatter({ artists: ['Ran Kirlian', 'Landru'], tags: [] });
  assert.equal(yaml, ['---', 'artists:', '  - "Ran Kirlian"', '  - "Landru"', 'tags: []', '---', ''].join('\n'));
});

test('toFrontmatter: arrays of objects', () => {
  const yaml = toFrontmatter({
    tracks: [
      { number: 1, title: 'A', duration: '04:48' },
      { number: 2, title: 'B', duration: '5:00' },
    ],
  });
  assert.equal(
    yaml,
    [
      '---',
      'tracks:',
      '  - number: 1',
      '    title: "A"',
      '    duration: "04:48"',
      '  - number: 2',
      '    title: "B"',
      '    duration: "5:00"',
      '---',
      '',
    ].join('\n'),
  );
});

test('toFrontmatter: unicode stays readable, control characters are escaped', () => {
  const yaml = toFrontmatter({ name: 'Joxan Ruíz – Oöphoi', odd: 'a\nb\tc' });
  assert.ok(yaml.includes('name: "Joxan Ruíz – Oöphoi"'));
  assert.ok(yaml.includes('odd: "a\\nb\\tc"'));
});

test('toMarkdownFile: frontmatter, blank line, body and trailing newline', () => {
  assert.equal(toMarkdownFile({ title: 'X' }, 'Hello\n\n'), '---\ntitle: "X"\n---\n\nHello\n');
  assert.equal(toMarkdownFile({ title: 'X' }, ''), '---\ntitle: "X"\n---\n');
});
