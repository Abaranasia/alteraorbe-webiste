import { posix } from 'node:path';

/** Hosts that served the legacy site. */
const SITE_HOST = /^https?:\/\/(?:www\.)?alteraorbe\.es(?=\/|$)/i;

/**
 * Maps an image URL from post content to a path relative to the archive root,
 * or null when it points to an external host.
 */
export function urlToArchivePath(url: string): string | null {
  let path = url.trim().replace(/&amp;/g, '&');
  if (SITE_HOST.test(path)) path = path.replace(SITE_HOST, '');
  else if (/^[a-z][a-z0-9+.-]*:/i.test(path) || path.startsWith('//')) return null;
  path = path.split(/[?#]/)[0].replace(/^\/+/, '');
  try {
    path = decodeURIComponent(path);
  } catch {
    // keep the raw path if it is not valid percent-encoding
  }
  return path || null;
}

/**
 * Resolves an archive-relative image path to the file that should be copied.
 * `lookup` returns the on-disk spelling of an existing file, or undefined.
 * WordPress `-WxH` size variants resolve to their original when it exists.
 */
export function resolveImage(
  relPath: string,
  lookup: (relPath: string) => string | undefined,
): { source: string; fromVariant: boolean } | null {
  const variant = /^(.*)-\d+x\d+(\.[a-z0-9]+)$/i.exec(relPath);
  if (variant) {
    const original = lookup(variant[1] + variant[2]);
    if (original) return { source: original, fromVariant: true };
  }
  const direct = lookup(relPath);
  return direct ? { source: direct, fromVariant: false } : null;
}

/** Destination of a copied image inside the Astro project. */
export function assetPathFor(collection: string, archivePath: string): string {
  const uploads = /^wp-content\/uploads\/(.+)$/.exec(archivePath);
  if (uploads) return `src/assets/${collection}/${uploads[1]}`;
  if (collection === 'site') return `src/assets/site/${posix.basename(archivePath)}`;
  return `src/assets/${collection}/${archivePath}`;
}

/** Relative reference from one project file to another (POSIX separators). */
export function relativeRef(fromFile: string, toFile: string): string {
  const rel = posix.relative(posix.dirname(fromFile), toFile);
  return rel.startsWith('.') ? rel : `./${rel}`;
}
