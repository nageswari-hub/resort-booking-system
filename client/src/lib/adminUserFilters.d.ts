
import type { UserRole } from '../types';

export const adminUserRoles: UserRole[];

export function buildAdminUserQuery(filters: {
  page: number;
  pageSize?: 10 | 20;
  search?: string;
  role?: UserRole | 'all';
  status?: 'all' | 'active' | 'suspended';
}): string;

export function filterAdminUsers<
  T extends {
    fullName: string;
    email: string;
    role: UserRole;
    isActive: boolean;
  }
>(
  users: T[],
  filters?: {
    search?: string;
    role?: UserRole | 'all';
    status?: 'all' | 'active' | 'suspended';
  }
): T[];

export function sortAdminUsers<
  T extends { fullName: string }
>(
  users: T[],
  direction?: 'asc' | 'desc'
): T[];
