import pg from 'pg';
import { config } from './env.js';

const { Pool } = pg;

if (!config.databaseUrl) {
  console.error('[ONPay DB] DATABASE_URL is not configured in environment variables.');
}

export const pool = new Pool({
  connectionString: config.databaseUrl || undefined,
  ssl: config.databaseUrl.includes('supabase') || config.databaseUrl.includes('sslmode=require')
    ? { rejectUnauthorized: false }
    : undefined,
  max: Number(process.env.PG_POOL_MAX ?? 4),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (err) => {
  console.error('[ONPay DB] Unexpected pool error:', err.message);
});

export async function query(text, params = []) {
  return pool.query(text, params);
}

export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function checkDbHealth() {
  const res = await pool.query('SELECT 1 AS ok');
  return res.rows[0]?.ok === 1;
}
