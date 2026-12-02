import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { closeDb, db } from './client.js';

const migrationsFolder = fileURLToPath(new URL('./migrations', import.meta.url));
const maxAttempts = 10;
const retryDelayMs = 3_000;

async function wait(ms: number): Promise<void> {
  await new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

async function runMigrations(): Promise<void> {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      console.log(`[migrate] Applying pending migrations (attempt ${attempt}/${maxAttempts})...`);
      await migrate(db, { migrationsFolder });
      console.log('[migrate] Database is up to date.');
      return;
    } catch (error) {
      console.error('[migrate] Migration attempt failed.', error);

      if (attempt === maxAttempts) {
        throw error;
      }

      console.log(`[migrate] Retrying in ${retryDelayMs / 1_000}s...`);
      await wait(retryDelayMs);
    }
  }
}

try {
  await runMigrations();
} finally {
  await closeDb();
}
