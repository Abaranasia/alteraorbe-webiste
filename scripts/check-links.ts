/**
 * Crawls the built site and verifies that every internal href/src/srcset (and same-origin
 * og:image / canonical URL) resolves to a file in dist/, including #fragment targets.
 *
 *   pnpm build && pnpm check:links [--dist dist] [--site https://alteraorbe.com]
 *
 * Exits with code 1 when a broken link is found.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { collectIds, extractRefs, listFiles, resolveRef } from './lib/link-check.ts';

const { values } = parseArgs({
  options: {
    dist: { type: 'string', default: 'dist' },
    site: { type: 'string', default: 'https://alteraorbe.com' },
  },
});
const dist = values.dist as string;
const site = values.site as string;

if (!existsSync(dist)) {
  process.stderr.write(`check-links: "${dist}" not found; run \`pnpm build\` first.\n`);
  process.exit(1);
}

const files = listFiles(dist);
const pages = [...files].filter(([file]) => file.endsWith('.html'));
const html = new Map(pages.map(([file, onDisk]) => [file, readFileSync(join(dist, onDisk), 'utf8')]));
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
let checked = 0;
let external = 0;

for (const [file, source] of html) {
  const pagePath = `/${file.replace(/(^|\/)index\.html$/, '$1')}`;
  for (const ref of extractRefs(source)) {
    const target = resolveRef(ref, pagePath, site);
    if (target.kind === 'external') external += 1;
    if (target.kind === 'invalid') broken.push({ page: pagePath, ref, reason: target.reason });
    if (target.kind !== 'internal') continue;
    checked += 1;
    if (!files.has(target.file)) {
      broken.push({ page: pagePath, ref, reason: 'missing file' });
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
if (broken.length) {
  for (const b of broken) process.stdout.write(`  BROKEN ${b.page} -> ${b.ref} (${b.reason})\n`);
  process.stdout.write(`check-links: ${broken.length} broken reference(s).\n`);
  process.exitCode = 1;
} else {
  process.stdout.write('check-links: no broken links.\n');
}
