import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Keep SQL migrations next to the compiled migrator so the production image
// only needs the dist folder plus node_modules.
const source = fileURLToPath(new URL('../src/db/migrations', import.meta.url));
const destination = fileURLToPath(new URL('../dist/db/migrations', import.meta.url));

rmSync(destination, { recursive: true, force: true });
cpSync(source, destination, { recursive: true });
console.log('[build] Copied Drizzle migrations to dist/db/migrations');
