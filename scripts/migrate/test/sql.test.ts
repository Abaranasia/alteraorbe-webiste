import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCreateTableColumns, parseTuples, parseDump } from '../lib/sql.ts';

test('parseTuples: numbers, strings and NULL', () => {
  const rows = parseTuples("(1,'abc',NULL,-2.5),(2,'',NULL,0)");
  assert.deepEqual(rows, [
    [1, 'abc', null, -2.5],
    [2, '', null, 0],
  ]);
});

test('parseTuples: backslash escapes', () => {
  const rows = parseTuples(String.raw`(1,'a\'b\"c\\d\ne\tf\rg\0h\Zi')`);
  assert.deepEqual(rows, [[1, 'a\'b"c\\d\ne\tf\rg\0h\x1ai']]);
});

test('parseTuples: doubled single quote escape', () => {
  assert.deepEqual(parseTuples("(1,'it''s')"), [[1, "it's"]]);
});

test('parseTuples: structural characters inside strings are literal', () => {
  const rows = parseTuples("(1,'a),(b, c'),(2,'x;y')");
  assert.deepEqual(rows, [
    [1, 'a),(b, c'],
    [2, 'x;y'],
  ]);
});

test('parseTuples: keeps multibyte UTF-8 text intact', () => {
  assert.deepEqual(parseTuples("(1,'Joxan Ruíz – Ñandú ✓')"), [[1, 'Joxan Ruíz – Ñandú ✓']]);
});

test('parseTuples: unquoted large ids stay numbers, NULL is case-insensitive', () => {
  assert.deepEqual(parseTuples('(12345,null)'), [[12345, null]]);
});

test('parseTuples: throws on unterminated string', () => {
  assert.throws(() => parseTuples("(1,'abc"), /Unterminated/);
});

test('parseCreateTableColumns reads column names in order', () => {
  const ddl = [
    'CREATE TABLE `p_posts` (',
    '  `ID` bigint(20) unsigned NOT NULL AUTO_INCREMENT,',
    "  `post_title` text COLLATE utf8mb4_unicode_ci NOT NULL,",
    "  `post_status` varchar(20) NOT NULL DEFAULT 'publish',",
    '  PRIMARY KEY (`ID`),',
    '  KEY `type_status` (`post_status`)',
    ') ENGINE=InnoDB;',
  ].join('\n');
  assert.deepEqual(parseCreateTableColumns(ddl), ['ID', 'post_title', 'post_status']);
});

test('parseDump maps rows to objects keyed by column, across several INSERTs', () => {
  const sql = [
    'CREATE TABLE `x_terms` (',
    '  `term_id` bigint(20) NOT NULL,',
    '  `name` varchar(200) NOT NULL,',
    '  PRIMARY KEY (`term_id`)',
    ');',
    "INSERT INTO `x_terms` VALUES (1,'One'),(2,'Two; (two)');",
    "INSERT INTO `x_terms` VALUES (3,'Three\\'s');",
    'CREATE TABLE `x_other` (',
    '  `id` int NOT NULL',
    ');',
  ].join('\n');
  const dump = parseDump(sql, 'x_');
  assert.deepEqual(dump.get('terms'), [
    { term_id: 1, name: 'One' },
    { term_id: 2, name: 'Two; (two)' },
    { term_id: 3, name: "Three's" },
  ]);
  assert.deepEqual(dump.get('other'), []);
});

test('parseDump throws when a row width does not match the column count', () => {
  const sql = 'CREATE TABLE `x_t` (\n  `a` int,\n  `b` int\n);\nINSERT INTO `x_t` VALUES (1);';
  assert.throws(() => parseDump(sql, 'x_'), /column/);
});
