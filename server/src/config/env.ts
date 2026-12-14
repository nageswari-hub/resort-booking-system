import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  port: Number(process.env.PORT || 5000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'aurelia-resort-booking-dev-jwt-secret-2026',
  mongoUri: process.env.MONGODB_URI || '',
  demoInMemory: process.env.DEMO_IN_MEMORY === 'true',
  nodeEnv: process.env.NODE_ENV || 'development',
};
