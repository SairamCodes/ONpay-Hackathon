import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../server/config/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, '..', 'server', 'migrations');

const files = fs
  .readdirSync(MIGRATIONS_DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort();

for (const file of files) {
  const already = await pool.query(
    `SELECT 1 FROM schema_migrations WHERE filename = $1 LIMIT 1`,
    [file]
  );
  if (already.rows.length > 0) {
    console.log(`[Migrate] Skipping already applied: ${file}`);
    continue;
  }

  const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
  console.log(`[Migrate] Applying ${file}...`);
  await pool.query('BEGIN');
  try {
    await pool.query(sql);
    await pool.query(
      `INSERT INTO schema_migrations (filename, applied_at) VALUES ($1, NOW())`,
      [file]
    );
    await pool.query('COMMIT');
    console.log(`[Migrate] Applied ${file} successfully.`);
  } catch (err) {
    await pool.query('ROLLBACK');
    console.error(`[Migrate] Failed on ${file}:`, err);
    await pool.end();
    process.exit(1);
  }
}

await pool.end();
