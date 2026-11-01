/**
 * Minimal parser for MySQL dumps made of `CREATE TABLE` statements and
 * extended `INSERT INTO ... VALUES (...),(...);` statements.
 * It never evaluates SQL; it only tokenizes literal values.
 */

export type SqlValue = string | number | null;
export type Row = Record<string, SqlValue>;

const ESCAPES: Record<string, string> = {
  '0': '\0',
  b: '\b',
  n: '\n',
  r: '\r',
  t: '\t',
  Z: '\x1a',
};

/** Parses the text after `VALUES` into an array of tuples. */
export function parseTuples(input: string): SqlValue[][] {
  const rows: SqlValue[][] = [];
  let i = 0;
  const len = input.length;

  const skipWhitespace = (): void => {
    while (i < len && /\s/.test(input[i])) i++;
  };

  const readString = (): string => {
    // input[i] is the opening quote
    i++;
    let out = '';
    let chunkStart = i;
    while (i < len) {
      const ch = input[i];
      if (ch === '\\') {
        out += input.slice(chunkStart, i);
        const next = input[i + 1];
        if (next === undefined) break;
        out += ESCAPES[next] ?? next;
        i += 2;
        chunkStart = i;
      } else if (ch === "'") {
        if (input[i + 1] === "'") {
          out += input.slice(chunkStart, i) + "'";
          i += 2;
          chunkStart = i;
        } else {
          out += input.slice(chunkStart, i);
          i++;
          return out;
        }
      } else {
        i++;
      }
    }
    throw new Error(`Unterminated string literal starting near offset ${chunkStart}`);
  };

  const readBare = (): SqlValue => {
    const start = i;
    while (i < len && input[i] !== ',' && input[i] !== ')') i++;
    const token = input.slice(start, i).trim();
    if (/^null$/i.test(token)) return null;
    const num = Number(token);
    if (token !== '' && Number.isFinite(num)) return num;
    throw new Error(`Unexpected bare token "${token}" at offset ${start}`);
  };

  while (i < len) {
    skipWhitespace();
    if (i >= len) break;
    const ch = input[i];
    if (ch === ',' || ch === ';') {
      i++;
      continue;
    }
    if (ch !== '(') throw new Error(`Expected "(" at offset ${i}, got "${ch}"`);
    i++;
    const tuple: SqlValue[] = [];
    for (;;) {
      skipWhitespace();
      if (i >= len) throw new Error('Unterminated tuple');
      tuple.push(input[i] === "'" ? readString() : readBare());
      skipWhitespace();
      if (input[i] === ',') {
        i++;
        continue;
      }
      if (input[i] === ')') {
        i++;
        break;
      }
      throw new Error(`Expected "," or ")" at offset ${i}`);
    }
    rows.push(tuple);
  }
  return rows;
}

/** Extracts column names (in declaration order) from a CREATE TABLE statement. */
export function parseCreateTableColumns(ddl: string): string[] {
  const columns: string[] = [];
  for (const line of ddl.split('\n')) {
    const match = /^\s*`([^`]+)`\s+\w+/.exec(line);
    if (match) columns.push(match[1]);
  }
  return columns;
}

/**
 * Parses a whole dump into a map of table name (without prefix) to row objects.
 * Only tables whose name starts with `prefix` are returned.
 */
export function parseDump(sql: string, prefix: string): Map<string, Row[]> {
  const tables = new Map<string, Row[]>();
  const columnsByTable = new Map<string, string[]>();

  const createRe = /CREATE TABLE `([^`]+)` \(([\s\S]*?)\n\)[^;]*;/g;
  for (const match of sql.matchAll(createRe)) {
    const name = match[1];
    if (!name.startsWith(prefix)) continue;
    const short = name.slice(prefix.length);
    columnsByTable.set(short, parseCreateTableColumns(match[2]));
    tables.set(short, []);
  }

  const insertHead = /INSERT INTO `([^`]+)` VALUES /g;
  for (const match of sql.matchAll(insertHead)) {
    const name = match[1];
    if (!name.startsWith(prefix)) continue;
    const short = name.slice(prefix.length);
    const columns = columnsByTable.get(short);
    if (!columns) throw new Error(`INSERT for unknown table ${name}`);
    const start = (match.index ?? 0) + match[0].length;
    const end = findStatementEnd(sql, start);
    const target = tables.get(short) ?? [];
    for (const tuple of parseTuples(sql.slice(start, end))) {
      if (tuple.length !== columns.length) {
        throw new Error(
          `Row in ${name} has ${tuple.length} values but table has ${columns.length} column(s)`,
        );
      }
      const row: Row = {};
      columns.forEach((col, idx) => {
        row[col] = tuple[idx];
      });
      target.push(row);
    }
    tables.set(short, target);
  }
  return tables;
}

/** Finds the `;` that terminates a statement, ignoring semicolons inside string literals. */
function findStatementEnd(sql: string, from: number): number {
  let inString = false;
  for (let i = from; i < sql.length; i++) {
    const ch = sql[i];
    if (inString) {
      if (ch === '\\') i++;
      else if (ch === "'") {
        if (sql[i + 1] === "'") i++;
        else inString = false;
      }
    } else if (ch === "'") inString = true;
    else if (ch === ';') return i;
  }
  return sql.length;
}
