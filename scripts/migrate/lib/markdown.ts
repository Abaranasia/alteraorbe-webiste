/** WordPress HTML normalisation and HTML → Markdown conversion. */
import TurndownService from 'turndown';
import { decodeEntities, findTables, textContent } from './html.ts';

export function isClassicContent(html: string): boolean {
  return !/<!--\s*wp:/.test(html);
}

const BLOCK_START = /^<(?:h[1-6]|ul|ol|li|table|thead|tbody|tr|div|figure|blockquote|pre|p|iframe|hr|dl|address|form|section)\b/i;

/** Minimal port of WordPress `wpautop` for classic-editor content. */
function wpautop(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => (BLOCK_START.test(chunk) ? chunk : `<p>${chunk.replace(/\n/g, '<br>\n')}</p>`))
    .join('\n');
}

export function youtubeId(url: string): string | undefined {
  const match = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/)|youtu\.be\/)([\w-]{6,})/i.exec(url);
  return match?.[1];
}

export function youtubeIframe(id: string): string {
  return `<iframe width="560" height="315" src="https://www.youtube.com/embed/${id}" title="YouTube video player" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
}

/** Turns WordPress post_content (Gutenberg or classic) into clean HTML. */
export function normalizeWpHtml(content: string): string {
  let html = content.replace(/\r\n?/g, '\n');

  // Gutenberg YouTube embeds only carry the URL; turn them into iframes.
  html = html.replace(
    /<!--\s*wp:core-embed\/youtube\s+(\{[\s\S]*?\})\s*-->[\s\S]*?<!--\s*\/wp:core-embed\/youtube\s*-->/g,
    (whole, json: string) => {
      let url = '';
      try {
        url = (JSON.parse(json) as { url?: string }).url ?? '';
      } catch {
        url = whole;
      }
      const id = youtubeId(url) ?? youtubeId(whole);
      return id ? `\n${youtubeIframe(id)}\n` : '';
    },
  );

  if (isClassicContent(html)) {
    html = wpautop(html);
    // Classic oEmbed: a paragraph that is only a YouTube URL.
    html = html.replace(/<p>\s*(https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\/\S+?)\s*<\/p>/gi, (whole, url: string) => {
      const id = youtubeId(url);
      return id ? youtubeIframe(id) : whole;
    });
  }

  html = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\[catlist\b[^\]]*\]/gi, '')
    .replace(/<pre\b[^>]*>\s*(?:<code\b[^>]*>\s*<\/code>)?\s*<\/pre>/gi, '')
    .replace(/(?:\s|&nbsp;|<br\s*\/?>)+<\/p>/gi, '</p>')
    .replace(/<p\b[^>]*>(?:\s|&nbsp;| |<br\s*\/?>)*<\/p>/gi, '')
    .replace(/\n{3,}/g, '\n\n');
  return html;
}

// --- Markdown ----------------------------------------------------------------

function createTurndown(): TurndownService {
  const service = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '_',
    strongDelimiter: '**',
  });
  service.keep(['iframe']);
  service.addRule('listItem', {
    filter: 'li',
    replacement(content, node) {
      const parent = node.parentNode as HTMLElement | null;
      let prefix = '- ';
      if (parent?.nodeName === 'OL') {
        const start = Number(parent.getAttribute('start') ?? 1);
        const index = Array.prototype.indexOf.call(parent.children, node);
        prefix = `${start + index}. `;
      }
      const body = content.replace(/^\n+/, '').replace(/\n+$/, '').replace(/\n/gm, '\n  ');
      return prefix + body + (node.nextSibling ? '\n' : '');
    },
  });
  service.addRule('image', {
    filter: 'img',
    replacement(_content, node) {
      const el = node as HTMLElement;
      const src = el.getAttribute('src') ?? '';
      if (!src) return '';
      const alt = (el.getAttribute('alt') ?? '').replace(/[\[\]]/g, '');
      const target = /[\s()]/.test(src) ? `<${src}>` : src;
      return `![${alt}](${target})`;
    },
  });
  return service;
}

const turndown = createTurndown();

function cellsOf(rowHtml: string): string[] {
  return [...rowHtml.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => m[1]);
}

function inlineMarkdown(html: string): string {
  return turndown.turndown(html).replace(/\s*\n+\s*/g, ' ').trim();
}

/** Converts a table to a list (single column) or a GFM table (first row as header). */
function tableToMarkdown(tableHtml: string): string {
  const rows = [...tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)]
    .map((m) => cellsOf(m[1]).map(inlineMarkdown))
    .filter((cells) => cells.some((c) => c !== ''));
  if (rows.length === 0) return '';
  const width = Math.max(...rows.map((r) => r.length));
  const usedColumns = [...Array(width).keys()].filter((col) => rows.some((r) => (r[col] ?? '') !== ''));
  if (usedColumns.length <= 1) {
    return rows.map((r) => `- ${r.find((c) => c !== '')}`).join('\n');
  }
  const line = (cells: string[]): string =>
    `| ${usedColumns.map((col) => (cells[col] ?? '').replace(/\|/g, '\\|')).join(' | ')} |`;
  const [head, ...body] = rows;
  return [line(head), `| ${usedColumns.map(() => '---').join(' | ')} |`, ...body.map(line)].join('\n');
}

const IMAGE_MD = String.raw`!\[[^\]]*\]\((?:<[^>]*>|[^)\s]*)\)`;
const LEADING_IMAGE = new RegExp(String.raw`^(${IMAGE_MD}|\[${IMAGE_MD}\]\([^)\s]*\))[ \t]*(?=\S)`);

// --- Italic reviews ----------------------------------------------------------

/** Shorter runs of italic paragraphs (captions, one-line taglines) keep their emphasis. */
const MIN_ITALIC_QUOTE_LENGTH = 200;

const PARAGRAPH = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
const ITALIC_PARAGRAPH =
  /^(?:\s|<br\s*\/?>)*((?:<a\b[^>]*>\s*)?<img\b[^>]*>(?:\s*<\/a>)?)?\s*<(em|i)\b[^>]*>([\s\S]*?)<\/\2>(?:\s|<br\s*\/?>)*$/i;

type ItalicParagraph = { image: string; text: string };

/** `<p><em>…</em></p>` (optionally after a leading image) split into its image and its de-italicised text. */
function wholeItalicParagraph(inner: string): ItalicParagraph | undefined {
  const match = ITALIC_PARAGRAPH.exec(inner);
  if (!match || /<\/?(?:em|i)\b/i.test(match[3])) return undefined;
  return { image: match[1] ?? '', text: match[3].trim() };
}

/**
 * Reviews and artist statements pasted into WordPress are often italic from the first to the last
 * paragraph. Runs of paragraphs that are entirely italic become one `<blockquote>` (styled in
 * regular type by the site) instead of pages set completely in italics.
 */
export function blockquoteItalicRuns(html: string): string {
  const paragraphs = [...html.matchAll(PARAGRAPH)].map((m) => ({
    start: m.index,
    end: m.index + m[0].length,
    italic: wholeItalicParagraph(m[1]),
  }));
  let out = '';
  let cursor = 0;
  for (let i = 0; i < paragraphs.length; ) {
    if (!paragraphs[i].italic) {
      i += 1;
      continue;
    }
    let j = i + 1;
    while (j < paragraphs.length && paragraphs[j].italic && html.slice(paragraphs[j - 1].end, paragraphs[j].start).trim() === '') j += 1;
    const run = paragraphs.slice(i, j);
    const italics = run.map((p) => p.italic as ItalicParagraph);
    if (italics.reduce((sum, p) => sum + textContent(p.text).length, 0) >= MIN_ITALIC_QUOTE_LENGTH) {
      const images = italics.filter((p) => p.image).map((p) => `<p>${p.image}</p>`);
      const quote = italics.map((p) => `<p>${p.text}</p>`).join('\n');
      out += html.slice(cursor, run[0].start) + [...images, `<blockquote>\n${quote}\n</blockquote>`].join('\n');
      cursor = run[run.length - 1].end;
    }
    i = j;
  }
  return out + html.slice(cursor);
}

export function htmlToMarkdown(html: string): string {
  const placeholders: string[] = [];
  let prepared = html.replace(/&nbsp;| /g, ' ');
  for (const table of findTables(prepared)) {
    const token = `MDTABLEPLACEHOLDER${placeholders.length}X`;
    placeholders.push(tableToMarkdown(table));
    prepared = prepared.replace(table, `<p>${token}</p>`);
  }
  let md = turndown.turndown(blockquoteItalicRuns(prepared));
  placeholders.forEach((value, idx) => {
    md = md.replace(`MDTABLEPLACEHOLDER${idx}X`, value);
  });
  return md
    .split('\n')
    .map((l) => (/\S {2}$/.test(l) ? l : l.replace(/\s+$/, '')))
    // An image (optionally linked) that opens a paragraph, formerly floated next to the text,
    // becomes its own block.
    .map((l) => l.replace(LEADING_IMAGE, '$1\n\n'))
    .join('\n')
    // Hard line breaks are meaningless at the end of a block.
    .replace(/ {2,}\n(?=\n|$)/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export { decodeEntities };
