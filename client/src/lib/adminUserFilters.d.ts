import type { UserRole } from '../types';

export const adminUserRoles: UserRole[];
export function buildAdminUserQuery(filters: {
  page: number;
  pageSize?: 10 | 20;
  search?: string;
  role?: UserRole | 'all';
  status?: 'all' | 'active' | 'suspended';
}): string;
