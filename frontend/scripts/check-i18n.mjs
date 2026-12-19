// Fails if the translation files do not have the same keys, or if a translation is empty (ADR-0006).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = join(import.meta.dirname, '../src/i18n');

function flatten(node, prefix = '') {
  return Object.entries(node).flatMap(([key, value]) =>
    value !== null && typeof value === 'object'
      ? flatten(value, `${prefix}${key}.`)
      : [[`${prefix}${key}`, value]],
  );
}

const files = readdirSync(folder)
  .filter((name) => name.endsWith('.json'))
  .map((name) => ({
    name,
    entries: new Map(flatten(JSON.parse(readFileSync(join(folder, name), 'utf8')))),
  }));
const allKeys = new Set(files.flatMap(({ entries }) => [...entries.keys()]));

const problems = files.flatMap(({ name, entries }) =>
  [...allKeys].flatMap((key) => {
    if (!entries.has(key)) return [`${name}: missing "${key}"`];
    const value = entries.get(key);
    return typeof value === 'string' && value.trim() ? [] : [`${name}: empty "${key}"`];
  }),
);

if (files.length < 2) problems.push(`expected at least two translation files in ${folder}`);

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`${files.length} translation files, ${allKeys.size} keys each.`);
