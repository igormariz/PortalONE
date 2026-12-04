import { closeDb } from './client.js';
import { seedDatabase } from './seed.js';

try {
  const result = await seedDatabase();
  console.log('[seed] Completed.', result);
} finally {
  await closeDb();
}
