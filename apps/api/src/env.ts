import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadEnvFile } from 'dotenv';
import { z } from 'zod';

// In development the API may be started from apps/api via pnpm, while the
// canonical environment file lives at the repository root. Real process
// variables (Docker/EasyPanel) always take precedence over .env files.
const rootEnvFile = fileURLToPath(new URL('../../../.env', import.meta.url));
loadEnvFile({ path: resolve(process.cwd(), '.env'), quiet: true });
loadEnvFile({ path: rootEnvFile, quiet: true });

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const booleanFromEnv = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((value) => value === true || value === 'true' || value === '1');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  DATABASE_URL: z
    .string()
    .min(1)
    .refine(
      (value) => value.startsWith('postgres://') || value.startsWith('postgresql://'),
      'DATABASE_URL must be a PostgreSQL connection string',
    ),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  UPLOAD_DIR: z.string().min(1).default('/data/uploads'),
  CHROMIUM_EXECUTABLE_PATH: z.preprocess(
    emptyToUndefined,
    z.string().min(1).optional(),
  ),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must have at least 32 characters'),
  ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().min(1).max(1_440).default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(7),
  COOKIE_SECURE: booleanFromEnv.optional(),
  COOKIE_SAME_SITE: z.enum(['lax', 'none', 'strict']).default('lax'),

  BOOTSTRAP_ADMIN_NAME: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(1).max(120).optional(),
  ),
  BOOTSTRAP_ADMIN_EMAIL: z.preprocess(
    emptyToUndefined,
    z.string().trim().toLowerCase().pipe(z.email()).optional(),
  ),
  BOOTSTRAP_ADMIN_PASSWORD: z.preprocess(
    emptyToUndefined,
    z.string().min(8, 'BOOTSTRAP_ADMIN_PASSWORD must have at least 8 characters').max(200).optional(),
  ),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('\n');

  throw new Error(`Invalid environment variables:\n${details}`);
}

const cookieSecure =
  parsed.data.COOKIE_SECURE ?? parsed.data.NODE_ENV === 'production';

if (parsed.data.COOKIE_SAME_SITE === 'none' && !cookieSecure) {
  throw new Error('COOKIE_SAME_SITE=none requires COOKIE_SECURE=true');
}

export const env = {
  ...parsed.data,
  COOKIE_SECURE: cookieSecure,
};
