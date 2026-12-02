import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { env } from '../env.js';
import * as schema from './schema/index.js';

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  application_name: 'portalone-api',
  max: 10,
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 30_000,
});

pool.on('error', (error) => {
  // Never let an idle client error take down the process. The next query will
  // surface the failure to the caller with a proper HTTP response.
  console.error('[db] Unexpected idle client error', error);
});

export const db = drizzle(pool, {
  schema,
  casing: 'snake_case',
});

export async function closeDb(): Promise<void> {
  await pool.end();
}
