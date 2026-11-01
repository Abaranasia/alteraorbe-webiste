/**
 * One-off WordPress → Astro content migration.
 *
 *   pnpm migrate --source "<archive root>" [--sql <dump.sql>] [--prefix 44Fwp_] [--out .]
 *                [--overrides scripts/migrate/overrides.json]
 *
 * Reads the dump and media from the archive (read-only), regenerates the generated
 * folders below and prints the report. Re-running produces identical output.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseCliArgs, findDumpFile } from './lib/cli-args.ts';
import { migrate } from './lib/migrate.ts';
import { parseOverrides } from './lib/overrides.ts';
import { renderReport } from './lib/report.ts';

/** Paths fully owned (and wiped on each run) by this script, relative to --out. */
const GENERATED_PATHS = [
  'src/content/releases',
  'src/content/artists',
  'src/content/news',
  'src/content/pages',
  'src/assets/releases',
  'src/assets/artists',
  'src/assets/news',
  'src/assets/pages',
  'src/assets/site',
  'src/data/links.json',
  'src/data/redirects.json',
  'src/data/social.json',
];

const REPORT_PATH = 'scripts/migrate/report.md';

/** Case-insensitive file lookup with a per-directory cache; returns the on-disk spelling. */
function createLookup(root: string): (archivePath: string) => string | undefined {
  const cache = new Map<string, Map<string, string>>();
  const listing = (dir: string): Map<string, string> => {
    let entries = cache.get(dir);
    if (!entries) {
      entries = new Map();
      try {
        for (const name of readdirSync(join(root, dir))) entries.set(name.toLowerCase(), name);
      } catch {
        // missing directory: empty listing
      }
      cache.set(dir, entries);
    }
    return entries;
  };
  return (archivePath) => {
    const parts = archivePath.split('/').filter(Boolean);
    const resolved: string[] = [];
    for (const part of parts) {
      const actual = listing(resolved.join('/')).get(part.toLowerCase());
      if (!actual) return undefined;
      resolved.push(actual);
    }
    return resolved.join('/');
  };
}

function main(): void {
  const args = parseCliArgs(process.argv.slice(2));
  const sqlPath = args.sql ?? findDumpFile(args.source, (dir) => (existsSync(dir) ? readdirSync(dir) : []));
  const sql = readFileSync(sqlPath, 'utf8');

  const overrides = parseOverrides(JSON.parse(readFileSync(args.overrides, 'utf8')));
  const result = migrate({ sql, prefix: args.prefix, lookupFile: createLookup(args.source), overrides });

  for (const path of GENERATED_PATHS) rmSync(join(args.out, path), { recursive: true, force: true });

  for (const file of result.files) {
    const target = join(args.out, file.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.content, 'utf8');
  }
  for (const copy of result.copies) {
    const target = join(args.out, copy.to);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(args.source, copy.from), target);
  }

  const report = renderReport(result.report);
  const reportTarget = join(args.out, REPORT_PATH);
  mkdirSync(dirname(reportTarget), { recursive: true });
  writeFileSync(reportTarget, report, 'utf8');
  process.stdout.write(report);
}

try {
  main();
} catch (error) {
  process.stderr.write(`migrate: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
