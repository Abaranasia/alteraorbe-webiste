import { parseArgs } from 'node:util';
import { posix } from 'node:path';
import { DEFAULT_PREFIX } from './migrate.ts';

export const DEFAULT_OVERRIDES = 'scripts/migrate/overrides.json';

export type CliArgs = { source: string; sql: string | undefined; prefix: string; out: string; overrides: string };

export function parseCliArgs(argv: string[]): CliArgs {
  const { values } = parseArgs({
    args: argv,
    options: {
      source: { type: 'string' },
      sql: { type: 'string' },
      prefix: { type: 'string', default: DEFAULT_PREFIX },
      out: { type: 'string', default: '.' },
      overrides: { type: 'string', default: DEFAULT_OVERRIDES },
    },
    strict: true,
  });
  if (!values.source) {
    throw new Error('Missing --source "<archive root>" (the folder containing wp-content/ and dup-installer/)');
  }
  return { source: values.source, sql: values.sql, prefix: values.prefix as string, out: values.out as string, overrides: values.overrides as string };
}

/** Locates the Duplicator database dump (`dup-installer/dup-database__*.sql`) under the archive root. */
export function findDumpFile(source: string, listDir: (dir: string) => string[]): string {
  const dir = posix.join(source.replace(/\\/g, '/'), 'dup-installer');
  const candidates = listDir(dir)
    .filter((name) => /^dup-database__.*\.sql$/i.test(name))
    .sort();
  if (candidates.length === 0) throw new Error(`No SQL dump (dup-database__*.sql) found in ${dir}; pass --sql`);
  return posix.join(dir, candidates[0]);
}
