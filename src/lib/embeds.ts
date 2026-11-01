/**
 * Rewrites legacy `<iframe>` embeds (YouTube, SoundCloud) found in raw HTML so they are
 * lazy-loaded, titled and responsive. Pure string transform; wired into the Markdown
 * pipeline by `markdown-embeds.ts`.
 */

const IFRAME = /<iframe\b([^>]*)>\s*<\/iframe>/gi;
const ATTRIBUTE = /([a-zA-Z][\w:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

type Kind = { className: string; title: string };

function parseAttributes(source: string): Map<string, string> {
  const attrs = new Map<string, string>();
  for (const m of source.matchAll(ATTRIBUTE)) {
    const name = m[1].toLowerCase();
    if (!attrs.has(name)) attrs.set(name, m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

function kindOf(src: string): Kind {
  if (/^https?:\/\/(www\.)?(youtube\.com|youtube-nocookie\.com|youtu\.be)\//i.test(src)) {
    return { className: 'embed embed--video', title: 'YouTube video' };
  }
  if (/^https?:\/\/w\.soundcloud\.com\//i.test(src)) return { className: 'embed embed--audio', title: 'SoundCloud player' };
  return { className: 'embed', title: 'Embedded content' };
}

const escapeAttr = (value: string): string => value.replace(/"/g, '&quot;');

function rewrite(attrSource: string): string {
  const attrs = parseAttributes(attrSource);
  const src = attrs.get('src') ?? '';
  const kind = kindOf(src);
  const parts = [`src="${escapeAttr(src)}"`, `title="${escapeAttr(attrs.get('title') || kind.title)}"`, 'loading="lazy"'];
  const allow = attrs.get('allow');
  if (allow) parts.push(`allow="${escapeAttr(allow)}"`);
  if (attrs.has('allowfullscreen')) parts.push('allowfullscreen');
  // Audio players have a fixed height; video uses an aspect-ratio box instead.
  const height = attrs.get('height');
  if (kind.className.endsWith('--audio') && height && /^\d+$/.test(height)) parts.push(`height="${height}"`);
  return `<div class="${kind.className}"><iframe ${parts.join(' ')}></iframe></div>`;
}

export function enhanceEmbeds(html: string): string {
  return html.replace(IFRAME, (_, attrs: string) => rewrite(attrs));
}
