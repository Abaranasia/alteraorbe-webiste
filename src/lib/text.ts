/** Plain-text helpers for meta descriptions. */

export function markdownToPlainText(markdown: string): string {
  return markdown
    .replace(/<[^>]*>/g, ' ') // raw HTML
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ') // images
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // links -> text
    .replace(/^\s{0,3}(?:#{1,6}|[-*+]|\d+\.)\s+/gm, '') // headings and list markers
    .replace(/(\*\*|__|\*|_)(\S(?:.*?\S)?)\1/g, '$2') // emphasis
    .replace(/\\([\\`*_{}[\]()#+\-.!])/g, '$1') // escapes
    .replace(/\s+/g, ' ')
    .trim();
}

/** The first block that is neither a heading, a list, an image nor raw HTML, as plain text. */
export function firstParagraph(markdown: string): string {
  const block = markdown
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .find((b) => b && !/^(#{1,6}\s|[-*+]\s|\d+\.\s|!\[|\[!\[|<)/.test(b));
  return block ? markdownToPlainText(block) : '';
}

export function excerpt(text: string, maxLength = 160): string {
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:]+$/, '')}…`;
}
