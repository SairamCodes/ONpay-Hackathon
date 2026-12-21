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
  max: Number(process.env.PG_POOL_MAX ?? 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
  statement_timeout: 30000,
  query_timeout: 30000,
});

pool.on('error', (err) => {
  console.error('[ONPay DB] Unexpected pool error:', err.message);
});

export async function query(text, params = []) {
  return pool.query(text, params);
}

const TRANSIENT_SOCKET_CODES = new Set(['ECONNRESET', 'ETIMEDOUT', 'EPIPE', '57P01', '57P02', '57P03']);

export async function withTransaction(fn) {
  const client = await pool.connect();
  let destroyClient = false;
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL lock_timeout = 10000').catch(() => {});
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    if (err && TRANSIENT_SOCKET_CODES.has(err.code)) {
      destroyClient = true;
    }
    try {
      await client.query('ROLLBACK');
    } catch {
      destroyClient = true;
    }
    throw err;
  } finally {
    client.release(destroyClient);
  }
}

export async function checkDbHealth() {
  const res = await pool.query('SELECT 1 AS ok');
  return res.rows[0]?.ok === 1;
}
