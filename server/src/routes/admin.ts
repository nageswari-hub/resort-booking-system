import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Resort } from '../models/Resort.js';
import { User } from '../models/User.js';
import { Booking } from '../models/Booking.js';
import { AuditLog } from '../models/AuditLog.js';
import { RoomType } from '../models/RoomType.js';
import { Room } from '../models/Room.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { getResortAnalytics } from '../services/analytics.js';
import { recordAudit } from '../services/audit.js';
import { getConnectionMode } from '../config/db.js';
import resortOnboardingRoutes from './adminResortOnboarding.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

const createResortSchema = z.object({
  name: z.string().min(3).max(120),
  location: z.string().min(2).max(120),
  country: z.string().min(2).max(80),
  tagline: z.string().max(200).optional(),
  description: z.string().min(10),
  heroImage: z.string().url().optional(),
  amenities: z.array(z.string()).optional(),
});

const updateResortStatusSchema = z.object({
  status: z.enum(['active', 'maintenance', 'archived']),
});

const updateUserRoleSchema = z.object({
  role: z.enum(['guest', 'staff', 'manager', 'admin']),
  assignedResortId: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

const adminAnalyticsQuerySchema = z.object({
  days: z.enum(['7', '30', '90']).default('30'),
});

const adminUserListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  pageSize: z.enum(['10', '20']).default('10').transform(Number),
  search: z.string().trim().max(120).default(''),
  role: z.enum(['guest', 'staff', 'manager', 'admin']).optional(),
  status: z.enum(['active', 'suspended']).optional(),
});

router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const [resorts, users, recentBookings, auditLogs, globalAnalytics, roomTypeCount, roomCount] =
      await Promise.all([
        Resort.find().sort({ createdAt: -1 }).lean(),
        User.find()
          .select('-passwordHash')
          .populate('assignedResortId', 'name')
          .sort({ createdAt: -1 })
          .lean(),
        Booking.find()
          .populate('resortId', 'name')
          .populate('guestId', 'fullName email')
          .populate('roomTypeId', 'name')
          .sort({ createdAt: -1 })
          .limit(50)
          .lean(),
        AuditLog.find().sort({ createdAt: -1 }).limit(60).lean(),
        getResortAnalytics(undefined),
        RoomType.countDocuments(),
        Room.countDocuments(),
      ]);

    res.json({
      resorts,
      users,
      recentBookings,
      auditLogs,
      globalAnalytics,
      system: {
        dbStatus: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
        connectionMode: getConnectionMode(),
        databaseName: mongoose.connection.name || null,
        collections: {
          resorts: resorts.length,
          roomTypes: roomTypeCount,
          rooms: roomCount,
          users: users.length,
          bookings: globalAnalytics.kpis.totalBookings,
          auditLogs: auditLogs.length,
        },
      },
    });
  })
);

router.get(
  '/analytics',
  asyncHandler(async (req, res) => {
    const { days: requestedDays } = adminAnalyticsQuerySchema.parse(req.query);
    const days = Number(requestedDays);
    const todayUtc = new Date();
    const endExclusive = new Date(
      Date.UTC(todayUtc.getUTCFullYear(), todayUtc.getUTCMonth(), todayUtc.getUTCDate() + 1)
    );
    const startInclusive = new Date(endExclusive);
    startInclusive.setUTCDate(startInclusive.getUTCDate() - days);
    const dateRange = { $gte: startInclusive, $lt: endExclusive };
    const groupByUtcDate = {
      $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' },
    };

    const [bookingCounts, userCounts, resortCounts] = await Promise.all([
      Booking.aggregate([
        { $match: { createdAt: dateRange } },
        { $group: { _id: groupByUtcDate, count: { $sum: 1 } } },
      ]),
      User.aggregate([
        { $match: { createdAt: dateRange } },
        { $group: { _id: groupByUtcDate, count: { $sum: 1 } } },
      ]),
      Resort.aggregate([
        { $match: { createdAt: dateRange } },
        { $group: { _id: groupByUtcDate, count: { $sum: 1 } } },
      ]),
    ]);

    const countMap = (rows: Array<{ _id: string; count: number }>) =>
      new Map(rows.map((row) => [row._id, row.count]));
    const bookingsByDate = countMap(bookingCounts);
    const usersByDate = countMap(userCounts);
    const resortsByDate = countMap(resortCounts);
    const trends = Array.from({ length: days }, (_, index) => {
      const date = new Date(startInclusive);
      date.setUTCDate(date.getUTCDate() + index);
      const key = date.toISOString().slice(0, 10);
      return {
        date: key,
        bookings: bookingsByDate.get(key) || 0,
        userRegistrations: usersByDate.get(key) || 0,
        resortCreations: resortsByDate.get(key) || 0,
      };
    });

    res.json({
      days,
      startDate: trends[0]?.date,
      endDate: trends[trends.length - 1]?.date,
      trends,
    });
  })
);

router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const { page, pageSize, search, role, status } = adminUserListQuerySchema.parse(req.query);
    const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const userFilter = {
      ...(search
        ? {
            $or: [
              { fullName: { $regex: escapedSearch, $options: 'i' } },
              { email: { $regex: escapedSearch, $options: 'i' } },
            ],
          }
        : {}),
      ...(role ? { role } : {}),
      ...(status ? { isActive: status === 'active' } : {}),
    };

    const [users, totalUsers] = await Promise.all([
      User.find(userFilter)
        .select('-passwordHash')
        .populate('assignedResortId', 'name')
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      User.countDocuments(userFilter),
    ]);

    res.json({
      users,
      pagination: {
        page,
        pageSize,
        totalUsers,
        totalPages: Math.ceil(totalUsers / pageSize),
      },
    });
  })
);

router.post(
  '/resorts',
  validateBody(createResortSchema),
  asyncHandler(async (req, res) => {
    const slugBase = req.body.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const slug = `${slugBase}-${Math.floor(100 + Math.random() * 900)}`;

    const resort = await Resort.create({
      ...req.body,
      slug,
      heroImage:
        req.body.heroImage ||
        'https://images.unsplash.com/photo-1573843981267-be1999ff37cd?auto=format&fit=crop&w=1400&q=80',
      amenities: req.body.amenities?.length
        ? req.body.amenities
        : ['Infinity Pool', 'Oceanfront Spa', 'Private Beach', '24/7 Concierge'],
    });

    await recordAudit({
      req,
      action: 'RESORT_ONBOARDED',
      entityType: 'Resort',
      entityId: resort._id.toString(),
      details: `Onboarded resort "${resort.name}" in ${resort.location}, ${resort.country}`,
    });

    res.status(201).json({ resort });
  })
);

router.patch(
  '/resorts/:id/status',
  validateBody(updateResortStatusSchema),
  asyncHandler(async (req, res) => {
    const resort = await Resort.findByIdAndUpdate(
      req.params.id,
      { status: req.body.status },
      { new: true }
    );
    if (!resort) throw new AppError(404, 'Resort not found.');

    await recordAudit({
      req,
      action: 'RESORT_STATUS_CHANGED',
      entityType: 'Resort',
      entityId: resort._id.toString(),
      details: `${resort.name} -> ${req.body.status}`,
    });

    res.json({ resort });
  })
);

router.patch(
  '/users/:id/role',
  validateBody(updateUserRoleSchema),
  asyncHandler(async (req, res) => {
    const { role, assignedResortId, isActive } = req.body;
    const user = await User.findByIdAndUpdate(
      req.params.id,
      {
        role,
        assignedResortId: assignedResortId || null,
        ...(typeof isActive === 'boolean' ? { isActive } : {}),
      },
      { new: true }
    )
      .select('-passwordHash')
      .populate('assignedResortId', 'name')
      .lean();

    if (!user) throw new AppError(404, 'User not found.');

    await recordAudit({
      req,
      action: 'USER_ROLE_UPDATED',
      entityType: 'User',
      entityId: user._id.toString(),
      details: `${user.email} role -> ${role}`,
    });

    res.json({ user });
  })
);

router.use('/resort-onboarding', resortOnboardingRoutes);

export default router;
