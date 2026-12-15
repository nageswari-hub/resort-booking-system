import type { UserRole } from '../types';

export const adminUserRoles: UserRole[];
export function filterAdminUsers<T extends {
  fullName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
}>(
  users: T[],
  filters?: { search?: string; role?: UserRole | 'all'; status?: 'all' | 'active' | 'suspended' }
): T[];
