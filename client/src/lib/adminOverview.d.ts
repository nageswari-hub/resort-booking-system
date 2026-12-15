import type { Resort, UserRole } from '../types';

export const adminNavigation: Array<{ id: string; label: string; href: string }>;
export function getAdminSection(pathname: string): string;
export function getAdminOverviewStats(data: {
  users: Array<{ role: UserRole }>;
  resorts: Resort[];
  globalAnalytics: { kpis: { totalBookings: number } };
}): {
  totalUsers: number;
  totalOrganizers: number;
  totalResorts: number;
  pendingApprovals: number;
  approvedResorts: number;
  totalBookings: number;
};
