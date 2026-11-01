/**
 * Crawls the built site and verifies that every internal href/src/srcset (and same-origin
 * og:image / canonical URL) resolves to a file in dist/, including #fragment targets.
 *
 *   pnpm build && pnpm check:links [--dist dist] [--site https://alteraorbe.es]
 *
 * Exits with code 1 when a broken link is found.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { collectIds, extractRefs, resolveRef } from './lib/link-check.ts';

/**
 * Files referenced by the migrated content that do not exist yet (see scripts/migrate/report.md,
 * "Required download files"). Reported as warnings until they are placed in public/.
 */
const KNOWN_MISSING = new Set(['download/Altera Orbe - Synergy 1.zip']);

const { values } = parseArgs({
  options: {
    dist: { type: 'string', default: 'dist' },
    site: { type: 'string', default: 'https://alteraorbe.es' },
  },
});
const dist = values.dist as string;
const site = values.site as string;

function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(full);
    return entry.name.endsWith('.html') ? [full] : [];
  });
}

if (!existsSync(dist)) {
  process.stderr.write(`check-links: "${dist}" not found; run \`pnpm build\` first.\n`);
  process.exit(1);
}

const pages = htmlFiles(dist);
const html = new Map(pages.map((file) => [relative(dist, file).split(sep).join('/'), readFileSync(file, 'utf8')]));
const idCache = new Map<string, Set<string>>();
const idsOf = (file: string): Set<string> => {
  let ids = idCache.get(file);
  if (!ids) {
    ids = collectIds(html.get(file) ?? '');
    idCache.set(file, ids);
  }
  return ids;
};

const broken: { page: string; ref: string; reason: string }[] = [];
const warnings = new Map<string, string[]>();
let checked = 0;
let external = 0;

for (const [file, source] of html) {
  const pagePath = `/${file.replace(/(^|\/)index\.html$/, '$1')}`;
  for (const ref of extractRefs(source)) {
    const target = resolveRef(ref, pagePath, site);
    if (target.kind === 'external') external += 1;
    if (target.kind !== 'internal') continue;
    checked += 1;
    if (!existsSync(join(dist, target.file))) {
      if (KNOWN_MISSING.has(target.file)) warnings.set(target.file, [...(warnings.get(target.file) ?? []), pagePath]);
      else broken.push({ page: pagePath, ref, reason: 'missing file' });
      continue;
    }
    if (target.fragment && target.file.endsWith('.html') && !idsOf(target.file).has(target.fragment)) {
      broken.push({ page: pagePath, ref, reason: `missing #${target.fragment}` });
    }
  }
}

process.stdout.write(
  `check-links: ${pages.length} pages, ${checked} internal references checked, ${external} external skipped.\n`,
);
for (const [file, from] of warnings) {
  process.stdout.write(`  WARNING known missing file /${file} (linked from ${[...new Set(from)].join(', ')})\n`);
}
if (broken.length) {
  for (const b of broken) process.stdout.write(`  BROKEN ${b.page} -> ${b.ref} (${b.reason})\n`);
  process.stdout.write(`check-links: ${broken.length} broken reference(s).\n`);
  process.exitCode = 1;
} else {
  process.stdout.write('check-links: no broken links.\n');
}
