import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { requireAuth, requireRole, signToken } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { recordAudit } from '../services/audit.js';

const router = Router();

const registerSchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(6).max(128),
  phone: z.string().max(30).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100),
    phone: z.string().trim().max(30),
  })
  .strict();

function formatUserResponse(user: {
  _id: { toString: () => string };
  fullName: string;
  email: string;
  role: 'guest' | 'staff' | 'manager' | 'admin';
  assignedResortId?: { toString: () => string } | null;
  phone?: string;
}) {
  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    assignedResortId: user.assignedResortId ? user.assignedResortId.toString() : null,
    phone: user.phone || '',
  };
}

router.post(
  '/register',
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { fullName, email, password, phone } = req.body;
    const normalizedEmail = email.toLowerCase();

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      throw new AppError(409, 'An account with this email already exists.');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      fullName,
      email: normalizedEmail,
      passwordHash,
      role: 'guest',
      phone: phone || '',
    });

    const token = signToken({
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
      fullName: user.fullName,
      assignedResortId: null,
    });

    await recordAudit({
      actorId: user._id.toString(),
      actorEmail: user.email,
      actorRole: user.role,
      action: 'USER_REGISTERED',
      entityType: 'User',
      entityId: user._id.toString(),
      details: `Guest registered: ${user.email}`,
    });

    res.status(201).json({ token, user: formatUserResponse(user) });
  })
);

router.post(
  '/login',
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() });

    if (!user || !user.isActive) {
      throw new AppError(401, 'Invalid email or password.');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, 'Invalid email or password.');
    }

    const assignedResortId = user.assignedResortId ? user.assignedResortId.toString() : null;
    const token = signToken({
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
      fullName: user.fullName,
      assignedResortId,
    });

    res.json({ token, user: formatUserResponse(user) });
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user!.userId).select('-passwordHash');
    if (!user) throw new AppError(404, 'User not found.');
    res.json({ user: formatUserResponse(user) });
  })
);

router.patch(
  '/me',
  requireAuth,
  requireRole('guest'),
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user!.userId);
    if (!user) throw new AppError(404, 'User not found.');

    user.fullName = req.body.fullName;
    user.phone = req.body.phone;
    await user.save();

    res.json({ user: formatUserResponse(user) });
  })
);

export default router;
