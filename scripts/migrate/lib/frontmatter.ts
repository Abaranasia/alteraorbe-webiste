/**
 * Tiny YAML frontmatter serializer for the shapes this migration produces:
 * scalars, arrays of scalars and arrays of flat objects.
 * Strings are always double-quoted so values like "04:48" or "AOR0001" never get reinterpreted.
 */

type Scalar = string | number | boolean | null;
type FlatObject = Record<string, Scalar | undefined>;
export type FrontmatterValue = Scalar | undefined | Scalar[] | FlatObject[];
export type Frontmatter = Record<string, FrontmatterValue>;

function quote(value: string): string {
  // JSON string escaping is valid YAML double-quoted syntax; keep non-ASCII readable.
  return JSON.stringify(value);
}

function scalar(value: Scalar): string {
  if (value === null) return 'null';
  if (typeof value === 'string') return quote(value);
  return String(value);
}

function isPlainObject(value: unknown): value is FlatObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function toFrontmatter(data: Frontmatter): string {
  const lines: string[] = ['---'];
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      if (value.length === 0) {
        lines.push(`${key}: []`);
        continue;
      }
      lines.push(`${key}:`);
      for (const item of value) {
        if (isPlainObject(item)) {
          const entries = Object.entries(item).filter(([, v]) => v !== undefined) as [string, Scalar][];
          entries.forEach(([k, v], idx) => {
            lines.push(`${idx === 0 ? '  - ' : '    '}${k}: ${scalar(v)}`);
          });
        } else {
          lines.push(`  - ${scalar(item as Scalar)}`);
        }
      }
      continue;
    }
    lines.push(`${key}: ${scalar(value)}`);
  }
  lines.push('---', '');
  return lines.join('\n');
}

/** Builds a complete Markdown document: frontmatter, blank line, trimmed body, trailing newline. */
export function toMarkdownFile(data: Frontmatter, body: string): string {
  const trimmed = body.trim();
  return trimmed ? `${toFrontmatter(data)}\n${trimmed}\n` : toFrontmatter(data);
}
