/** Classification and rewriting of URLs that appear in post HTML. */
import { decodeEntities, getAttr } from './html.ts';

const SITE_HOST = /^https?:\/\/(?:www\.)?alteraorbe\.es(?=\/|\?|$)/i;

export type HrefKind =
  | { kind: 'external' }
  | { kind: 'route'; to: string }
  | { kind: 'asset'; path: string }
  /** A file under the old /download/ folder, to be served from Astro's public/download/. */
  | { kind: 'download'; fileName: string; to: string }
  | { kind: 'unresolved' };

/**
 * Classifies a link target. `routes` maps legacy WordPress post names (and Joomla slugs)
 * to new site routes.
 */
export function classifyHref(rawHref: string, routes: Map<string, string>): HrefKind {
  const href = decodeEntities(rawHref.trim());
  if (href.startsWith('#') || href === '') return { kind: 'external' };

  let rest: string;
  if (SITE_HOST.test(href)) rest = href.replace(SITE_HOST, '');
  else if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//')) return { kind: 'external' };
  else rest = href;

  const [rawPath, query] = splitQuery(rest);
  const path = rawPath.replace(/^\/+/, '');

  if (/^(wp-content|images)\//i.test(path)) {
    return { kind: 'asset', path: safeDecode(path) };
  }

  const download = /^download\/([^/]+)$/i.exec(path);
  if (download) {
    const fileName = safeDecode(download[1]);
    return { kind: 'download', fileName, to: `/download/${encodeURIComponent(fileName)}` };
  }

  if (/^index\.php$/i.test(path) || path === '') {
    const joomla = /(?:^|&)id=\d+:([a-z0-9-]+)/i.exec(query);
    if (joomla) {
      const to = routes.get(joomla[1].toLowerCase());
      return to ? { kind: 'route', to } : { kind: 'unresolved' };
    }
    if (path === '' && query === '') return { kind: 'route', to: '/' };
    return { kind: 'unresolved' };
  }

  const segments = path.split('/').filter(Boolean);
  if (segments.length === 2 && segments[0] === 'category') {
    const to = routes.get(`category/${segments[1].toLowerCase()}`);
    return to ? { kind: 'route', to } : { kind: 'unresolved' };
  }
  const dated = segments.length === 4 && /^\d{4}$/.test(segments[0]) && /^\d{2}$/.test(segments[1]);
  const name = dated ? segments[3] : segments.length === 1 ? segments[0] : undefined;
  if (name) {
    const to = routes.get(name.toLowerCase()) ?? routes.get(safeDecode(name).toLowerCase());
    if (to) return { kind: 'route', to };
  }
  return { kind: 'unresolved' };
}

function splitQuery(value: string): [string, string] {
  const idx = value.search(/[?#]/);
  return idx === -1 ? [value, ''] : [value.slice(0, idx), value.slice(idx + 1)];
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export type UrlRewriters = {
  /** New src for an image, or undefined to leave it unchanged. */
  image: (src: string) => string | undefined;
  /** New href, or `unwrap` to replace the anchor by its content; `{}` leaves it unchanged. */
  link: (href: string) => { href?: string; unwrap?: boolean };
};

function setAttr(tag: string, name: string, value: string): string {
  return tag.replace(
    new RegExp(`(\\s${name}\\s*=\\s*)(?:"[^"]*"|'[^']*')`, 'i'),
    (_m, prefix: string) => `${prefix}"${value.replace(/"/g, '&quot;')}"`,
  );
}

export function rewriteHtmlUrls(html: string, rewriters: UrlRewriters): string {
  const withImages = html.replace(/<img\b[^>]*>/gi, (tag) => {
    const src = getAttr(tag, 'src');
    if (src === undefined) return tag;
    const next = rewriters.image(decodeEntities(src));
    if (next === undefined) return tag;
    return setAttr(tag, 'src', next).replace(/\s(?:srcset|sizes)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
  });
  return withImages.replace(/(<a\b[^>]*>)([\s\S]*?)<\/a>/gi, (whole, open: string, inner: string) => {
    const href = getAttr(open, 'href');
    if (href === undefined) return whole;
    const result = rewriters.link(decodeEntities(href));
    if (result.unwrap) return inner;
    if (result.href !== undefined) return `${setAttr(open, 'href', result.href)}${inner}</a>`;
    return whole;
  });
}
