import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { seedDatabaseIfEmpty } from './seed/seedData.js';

async function bootstrap() {
  await connectDatabase();

  if (env.demoInMemory) {
    await seedDatabaseIfEmpty();
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[API] Resort Booking Server listening on http://localhost:${env.port}`);
  });

  const shutdown = async () => {
    console.log('\n[API] Shutting down gracefully...');
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[Bootstrap Failed]', err.message);
  process.exit(1);
});
