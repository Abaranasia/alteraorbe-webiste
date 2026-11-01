import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SERIES,
  assertUniqueCatalogNumbers,
  compareCatalogNumbers,
  groupBySeries,
  latestReleases,
  neighbours,
  parseCatalogNumber,
  sortByCatalog,
} from './catalog.ts';

const release = (id: string, catalogNumber: string, year: number | null = null) => ({
  id,
  data: { catalogNumber, series: parseCatalogNumber(catalogNumber).series, year },
});

test('parseCatalogNumber splits series and number', () => {
  assert.deepEqual(parseCatalogNumber('AOR0001'), { series: 'AOR', number: 1 });
  assert.deepEqual(parseCatalogNumber('AOREP101'), { series: 'AOREP', number: 101 });
  assert.deepEqual(parseCatalogNumber('AORS001'), { series: 'AORS', number: 1 });
  assert.throws(() => parseCatalogNumber('XYZ1'), /Invalid catalog number/);
  assert.throws(() => parseCatalogNumber('AOR'), /Invalid catalog number/);
});

test('compareCatalogNumbers orders albums, then EPs, then compilations, numerically', () => {
  const sorted = ['AORS001', 'AOREP101', 'AOR0010', 'AOREP002', 'AOR0002'].sort(compareCatalogNumbers);
  assert.deepEqual(sorted, ['AOR0002', 'AOR0010', 'AOREP002', 'AOREP101', 'AORS001']);
});

test('sortByCatalog does not mutate its input', () => {
  const input = [release('b', 'AOR0002'), release('a', 'AOR0001')];
  const sorted = sortByCatalog(input);
  assert.deepEqual(sorted.map((r) => r.id), ['a', 'b']);
  assert.deepEqual(input.map((r) => r.id), ['b', 'a']);
});

test('SERIES describes the three series with labels and anchors', () => {
  assert.deepEqual(
    SERIES.map((s) => [s.code, s.label, s.anchor]),
    [
      ['AOR', 'Albums', 'albums'],
      ['AOREP', 'Woomh EPs', 'woomh-eps'],
      ['AORS', 'Compilations', 'compilations'],
    ],
  );
});

test('groupBySeries returns non-empty groups in series order, each sorted', () => {
  const groups = groupBySeries([release('c', 'AOREP002'), release('b', 'AOR0002'), release('a', 'AOR0001')]);
  assert.deepEqual(
    groups.map((g) => [g.code, g.releases.map((r) => r.id)]),
    [
      ['AOR', ['a', 'b']],
      ['AOREP', ['c']],
    ],
  );
});

test('neighbours gives the previous and next release by catalog number', () => {
  const all = [release('ep', 'AOREP001'), release('a1', 'AOR0001'), release('a2', 'AOR0002')];
  assert.deepEqual(neighbours(all, 'a1'), { prev: undefined, next: all[2] });
  assert.deepEqual(neighbours(all, 'a2'), { prev: all[1], next: all[0] });
  assert.deepEqual(neighbours(all, 'ep'), { prev: all[2], next: undefined });
  assert.throws(() => neighbours(all, 'missing'), /Unknown release/);
});

test('latestReleases: newest year first, unknown years last, ties by catalog number descending', () => {
  const all = [
    release('old', 'AOR0001', 2007),
    release('unknown', 'AOR0030', null),
    release('new-ep', 'AOREP015', 2019),
    release('new-album', 'AOR0031', 2019),
    release('mid', 'AOR0020', 2014),
  ];
  assert.deepEqual(
    latestReleases(all, 4).map((r) => r.id),
    ['new-ep', 'new-album', 'mid', 'old'],
  );
});

test('assertUniqueCatalogNumbers fails on duplicates', () => {
  assert.doesNotThrow(() => assertUniqueCatalogNumbers([release('a', 'AOR0001'), release('b', 'AOR0002')]));
  assert.throws(
    () => assertUniqueCatalogNumbers([release('a', 'AOR0001'), release('b', 'AOR0001')]),
    /Duplicate catalog number AOR0001: a, b/,
  );
});
