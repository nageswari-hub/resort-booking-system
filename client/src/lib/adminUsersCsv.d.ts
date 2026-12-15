import type { UserRole } from '../types';

export function buildAdminUsersCsv(users: Array<{
  fullName: string;
  email: string;
  role: UserRole;
  isActive?: boolean;
  createdAt?: string | null;
}>): string;
