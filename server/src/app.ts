import express from 'express';
import path from 'path';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import healthRoutes from './routes/health.js';
import authRoutes from './routes/auth.js';
import resortRoutes from './routes/resorts.js';
import bookingRoutes from './routes/bookings.js';
import guestServiceRoutes from './routes/guestServices.js';
import guestRoutes from './routes/guest.js';
import staffRoutes from './routes/staff.js';
import managerRoutes from './routes/manager.js';
import adminRoutes from './routes/admin.js';

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: env.clientUrl,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '8mb' }));
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/resorts', resortRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/guest-services', guestServiceRoutes);
  app.use('/api/guest', guestRoutes);
  app.use('/api/staff', staffRoutes);
  app.use('/api/manager', managerRoutes);
  app.use('/api/admin', adminRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use(errorHandler);

  return app;
}
