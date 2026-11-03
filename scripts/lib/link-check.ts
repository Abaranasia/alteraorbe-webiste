/** Helpers for scripts/check-links.ts: find references in built HTML and map them to dist/ files. */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

export type Resolved =
  | { kind: 'internal'; file: string; fragment: string }
  | { kind: 'invalid'; reason: string }
  | { kind: 'external' }
  | { kind: 'skip' };

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };

function decodeEntities(value: string): string {
  return value.replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, name: string) => ENTITIES[name]);
}

const ATTR = /\s(href|src|srcset|content)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;

/** Every URL referenced by href, src, srcset (each candidate) and absolute-URL `content` (og:image, og:url). */
export function extractRefs(html: string): string[] {
  const refs: string[] = [];
  for (const m of html.matchAll(ATTR)) {
    const attr = m[1].toLowerCase();
    const value = decodeEntities(m[2] ?? m[3] ?? '').trim();
    if (!value) continue;
    if (attr === 'srcset') {
      for (const candidate of value.split(',')) {
        const url = candidate.trim().split(/\s+/)[0];
        if (url) refs.push(url);
      }
    } else if (attr === 'content') {
      if (/^https?:\/\//.test(value)) refs.push(value);
    } else {
      refs.push(value);
    }
  }
  return refs;
}

/**
 * Maps a reference found on `pagePath` (e.g. "/news/x/") to the dist/ file that must exist.
 * Directory URLs map to their index.html; there is no fallback for missing trailing slashes.
 * The decoded path is NFC-normalized to match the keys returned by listFiles().
 */
export function resolveRef(ref: string, pagePath: string, site: string): Resolved {
  if (/^(mailto|tel|javascript|data|blob):/i.test(ref)) return { kind: 'skip' };
  const origin = new URL(site).origin;
  let url: URL;
  try {
    url = new URL(ref, new URL(pagePath, origin));
  } catch {
    return { kind: 'internal', file: ref, fragment: '' }; // unparsable: reported as missing
  }
  if (url.origin !== origin) return { kind: 'external' };
  let path: string;
  let fragment: string;
  try {
    path = decodeURIComponent(url.pathname).normalize('NFC');
    fragment = decodeURIComponent(url.hash.slice(1));
  } catch {
    return { kind: 'invalid', reason: 'malformed percent-encoding' };
  }
  if (path.endsWith('/')) path += 'index.html';
  return { kind: 'internal', file: path.replace(/^\/+/, ''), fragment };
}

/**
 * Every regular file under `dir`, keyed by its NFC-normalized POSIX path relative to it and
 * mapped to the on-disk spelling (for reading). Lookups are exact string matches, so
 * directories never count as files and case mismatches fail on every OS.
 */
export function listFiles(dir: string, prefix = ''): Map<string, string> {
  const files = new Map<string, string>();
  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) for (const [key, file] of listFiles(dir, path)) files.set(key, file);
    else if (entry.isFile()) files.set(path.normalize('NFC'), path);
  }
  return files;
}

export function collectIds(html: string): Set<string> {
  const ids = new Set<string>();
  for (const m of html.matchAll(/\s(?:id|name)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) ids.add(m[1] ?? m[2]);
  return ids;
}
