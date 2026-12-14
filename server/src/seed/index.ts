import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { seedDatabase } from './seedData.js';

async function run() {
  const forceReset = process.argv.includes('--reset');
  await connectDatabase();
  const result = await seedDatabase(forceReset);
  console.log(
    result.seeded
      ? '[Seed] Database seeded successfully with resorts, rooms, demo users, and bookings.'
      : '[Seed] Database already contains resorts. Pass --reset to re-seed from scratch.'
  );
  await disconnectDatabase();
}

run().catch(async (err) => {
  console.error('[Seed Failed]', err.message);
  await disconnectDatabase();
  process.exit(1);
});
