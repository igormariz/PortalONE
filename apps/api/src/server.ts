import { buildApp } from './app.js';
import { seedDatabase } from './db/seed.js';
import { env } from './env.js';

async function main(): Promise<void> {
  try {
    const seedResult = await seedDatabase();
    console.log('[seed] Catalog is up to date.', seedResult);
  } catch (error) {
    console.error('[seed] Failed to seed the database.', error);
    process.exit(1);
  }

  const app = await buildApp();

  async function shutdown(signal: NodeJS.Signals): Promise<void> {
    app.log.info({ signal }, 'Shutting down API');
    try {
      await app.close();
      process.exit(0);
    } catch (error) {
      app.log.error({ err: error }, 'Graceful shutdown failed');
      process.exit(1);
    }
  }

  process.on('SIGINT', (signal) => void shutdown(signal));
  process.on('SIGTERM', (signal) => void shutdown(signal));

  try {
    await app.listen({
      host: '0.0.0.0',
      port: env.PORT,
    });
  } catch (error) {
    app.log.error({ err: error }, 'Failed to start API');
    process.exit(1);
  }
}

await main();
