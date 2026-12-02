import { resolve } from 'node:path';
import { config as loadEnvFile } from 'dotenv';
import { defineConfig } from 'drizzle-kit';

loadEnvFile({ path: resolve(process.cwd(), '../../.env'), quiet: true });
loadEnvFile({ path: resolve(process.cwd(), '.env'), quiet: true });

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './src/db/migrations',
  casing: 'snake_case',
  dbCredentials: {
    url:
      process.env.DATABASE_URL ??
      'postgresql://onedev_app:onedev_local_dev@localhost:5432/onedev',
  },
  verbose: true,
  strict: false,
});
