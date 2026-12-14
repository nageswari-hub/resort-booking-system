import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServerInstance: { stop: () => Promise<boolean | void>; getUri: () => string } | null = null;
let connectionMode: 'atlas' | 'memory' | 'disconnected' = 'disconnected';

export function getConnectionMode() {
  return connectionMode;
}

export async function connectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1) return;

  const hasPlaceholder =
    !env.mongoUri ||
    env.mongoUri.includes('<username>') ||
    env.mongoUri.includes('<cluster-host>');

  if (env.demoInMemory) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const instance = await MongoMemoryServer.create();
    memoryServerInstance = instance;
    const uri = instance.getUri();
    await mongoose.connect(uri);
    connectionMode = 'memory';
    console.log('[DB] Connected in DEMO_IN_MEMORY mode (ephemeral local MongoDB).');
    return;
  }

  if (hasPlaceholder) {
    throw new Error(
      'MONGODB_URI is not configured with a MongoDB Atlas connection string. Update server/.env or run "npm run dev:demo" for an in-memory preview.'
    );
  }

  await mongoose.connect(env.mongoUri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 8000,
    socketTimeoutMS: 45000,
  });

  connectionMode = 'atlas';
  console.log(`[DB] Connected to MongoDB Atlas (${mongoose.connection.name}).`);
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServerInstance) {
    await memoryServerInstance.stop();
    memoryServerInstance = null;
  }
  connectionMode = 'disconnected';
}
