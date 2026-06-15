import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { pool, closeDb } from '../src/db.js';

// Dead-simple migration runner: applies every .sql file in db/migrations in
// name order. Idempotent because the SQL uses IF NOT EXISTS.
const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '..', 'db', 'migrations');

const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
for (const f of files) {
  const sql = await readFile(join(dir, f), 'utf8');
  await pool.query(sql);
  console.log(`applied ${f}`);
}
await closeDb();
console.log('migrations done');
