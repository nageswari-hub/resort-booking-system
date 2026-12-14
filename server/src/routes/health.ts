import { Router } from 'express';
import mongoose from 'mongoose';
import { getConnectionMode } from '../config/db.js';
import { Resort } from '../models/Resort.js';
import { Booking } from '../models/Booking.js';
import { User } from '../models/User.js';

const router = Router();

router.get('/', async (_req, res) => {
  const readyState = mongoose.connection.readyState;
  const dbStatus = readyState === 1 ? 'connected' : readyState === 2 ? 'connecting' : 'disconnected';

  let counts = { resorts: 0, bookings: 0, users: 0 };
  if (readyState === 1) {
    const [resorts, bookings, users] = await Promise.all([
      Resort.countDocuments(),
      Booking.countDocuments(),
      User.countDocuments(),
    ]);
    counts = { resorts, bookings, users };
  }

  res.json({
    status: 'ok',
    dbStatus,
    connectionMode: getConnectionMode(),
    databaseName: mongoose.connection.name || null,
    counts,
    timestamp: new Date().toISOString(),
  });
});

export default router;
