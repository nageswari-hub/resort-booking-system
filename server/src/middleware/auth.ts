import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User, UserRole } from '../models/User.js';
import { AppError } from './errorHandler.js';

export interface AuthPayload {
  userId: string;
  email: string;
  role: UserRole;
  fullName: string;
  assignedResortId?: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

export function signToken(payload: AuthPayload): string {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: '7d' });
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new AppError(401, 'Authentication token required'));
    return;
  }

  const token = header.slice(7);
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as AuthPayload;
    const dbUser = await User.findById(decoded.userId).select('isActive role assignedResortId fullName email');
    if (!dbUser || !dbUser.isActive) {
      next(new AppError(401, 'User account is inactive or missing'));
      return;
    }
    req.user = {
      userId: dbUser._id.toString(),
      email: dbUser.email,
      role: dbUser.role,
      fullName: dbUser.fullName,
      assignedResortId: dbUser.assignedResortId ? dbUser.assignedResortId.toString() : null,
    };
    next();
  } catch {
    next(new AppError(401, 'Invalid or expired authentication token'));
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new AppError(403, `Access denied. Required role: ${roles.join(' or ')}`));
      return;
    }
    next();
  };
}

export function getScopedResortId(req: Request, explicitResortId?: string): string | undefined {
  if (!req.user) return explicitResortId;
  if (req.user.role === 'admin') {
    return explicitResortId || undefined;
  }
  return explicitResortId || req.user.assignedResortId || undefined;
}
