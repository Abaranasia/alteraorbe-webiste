import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDate, sortNewestFirst } from './news.ts';

test('sortNewestFirst orders by date descending, then id for stable output', () => {
  const items = [
    { id: 'a', data: { date: new Date('2012-02-20') } },
    { id: 'c', data: { date: new Date('2019-10-05') } },
    { id: 'b', data: { date: new Date('2019-10-05') } },
  ];
  assert.deepEqual(sortNewestFirst(items).map((i) => i.id), ['b', 'c', 'a']);
  assert.deepEqual(items.map((i) => i.id), ['a', 'c', 'b']);
});

test('formatDate renders a UTC calendar date in English', () => {
  assert.equal(formatDate(new Date('2012-12-21')), 'December 21, 2012');
});
