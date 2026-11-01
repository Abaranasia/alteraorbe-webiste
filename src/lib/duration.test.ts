import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDuration, groupByDisc, parseDuration, sumDurations } from './duration.ts';

test('parseDuration: m:ss, mm:ss and h:mm:ss', () => {
  assert.equal(parseDuration('4:43'), 283);
  assert.equal(parseDuration('04:48'), 288);
  assert.equal(parseDuration('117:57'), 7077);
  assert.equal(parseDuration('1:02:03'), 3723);
});

test('parseDuration: rejects malformed values', () => {
  assert.throws(() => parseDuration(''), /Invalid duration/);
  assert.throws(() => parseDuration('4:7'), /Invalid duration/);
  assert.throws(() => parseDuration('4:60'), /Invalid duration/);
  assert.throws(() => parseDuration('abc'), /Invalid duration/);
});

test('formatDuration: minutes are not wrapped into hours, seconds are padded', () => {
  assert.equal(formatDuration(283), '4:43');
  assert.equal(formatDuration(7077), '117:57');
  assert.equal(formatDuration(5), '0:05');
});

test('sumDurations adds up track durations', () => {
  assert.equal(sumDurations(['4:48', '4:17']), 545);
  assert.equal(sumDurations([]), 0);
});

test('groupByDisc: single-disc releases form one group without a disc number', () => {
  const groups = groupByDisc([
    { number: 1, title: 'A', duration: '4:48' },
    { number: 2, title: 'B', duration: '4:17' },
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].disc, null);
  assert.equal(groups[0].tracks.length, 2);
  assert.equal(groups[0].totalSeconds, 545);
});

test('groupByDisc: multi-disc releases are grouped and ordered by disc then track', () => {
  const groups = groupByDisc([
    { disc: 2, number: 1, title: 'C', duration: '1:00' },
    { disc: 1, number: 2, title: 'B', duration: '2:00' },
    { disc: 1, number: 1, title: 'A', duration: '3:00' },
  ]);
  assert.deepEqual(
    groups.map((g) => [g.disc, g.tracks.map((t) => t.title), g.totalSeconds]),
    [
      [1, ['A', 'B'], 300],
      [2, ['C'], 60],
    ],
  );
});
