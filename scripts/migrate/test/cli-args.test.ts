import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCliArgs, findDumpFile } from '../lib/cli-args.ts';

test('parseCliArgs: --source with derived defaults', () => {
  assert.deepEqual(parseCliArgs(['--source', 'G:/archive']), {
    source: 'G:/archive',
    sql: undefined,
    prefix: '44Fwp_',
    out: '.',
    overrides: 'scripts/migrate/overrides.json',
  });
});

test('parseCliArgs: explicit --sql, --prefix and --out', () => {
  assert.deepEqual(parseCliArgs(['--source=G:/a', '--sql', 'G:/a/d.sql', '--prefix', 'x_', '--out', 'tmp', '--overrides', 'o.json']), {
    source: 'G:/a',
    sql: 'G:/a/d.sql',
    prefix: 'x_',
    out: 'tmp',
    overrides: 'o.json',
  });
});

test('parseCliArgs: --source is required', () => {
  assert.throws(() => parseCliArgs(['--sql', 'd.sql']), /--source/);
});

test('findDumpFile: picks the Duplicator database file inside dup-installer', () => {
  const listDir = (dir: string): string[] =>
    dir === 'G:/a/dup-installer' ? ['main.installer.php', 'dup-database__3acbbb8-15122953.sql'] : [];
  assert.equal(findDumpFile('G:/a', listDir), 'G:/a/dup-installer/dup-database__3acbbb8-15122953.sql');
});

test('findDumpFile: errors when no dump is found', () => {
  assert.throws(() => findDumpFile('G:/a', () => []), /No SQL dump/);
});
