import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function ticketHours(priority: string, fallback: number) {
  const hours = Number(process.env[`TICKET_${priority}_HOURS`]);
  return Number.isFinite(hours) && hours > 0 ? hours : fallback;
}

export const env = {
  ticketHours: {
    urgent: ticketHours('URGENT', 1),
    high: ticketHours('HIGH', 4),
    normal: ticketHours('NORMAL', 24),
    low: ticketHours('LOW', 48),
  },
  port: Number(process.env.PORT || 5000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'aurelia-resort-booking-dev-jwt-secret-2026',
  mongoUri: process.env.MONGODB_URI || '',
  demoInMemory: process.env.DEMO_IN_MEMORY === 'true',
  nodeEnv: process.env.NODE_ENV || 'development',
};
