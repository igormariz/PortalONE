import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Keep migrations and the static IBGE dataset next to the compiled seed so the
// production image only needs the dist folder plus node_modules.
const migrationsSource = fileURLToPath(
  new URL('../src/db/migrations', import.meta.url),
);
const migrationsDestination = fileURLToPath(
  new URL('../dist/db/migrations', import.meta.url),
);
const dataSource = fileURLToPath(new URL('../src/db/data', import.meta.url));
const dataDestination = fileURLToPath(new URL('../dist/db/data', import.meta.url));

rmSync(migrationsDestination, { recursive: true, force: true });
cpSync(migrationsSource, migrationsDestination, { recursive: true });
rmSync(dataDestination, { recursive: true, force: true });
cpSync(dataSource, dataDestination, { recursive: true });

console.log('[build] Copied Drizzle migrations and IBGE locations to dist/db');
