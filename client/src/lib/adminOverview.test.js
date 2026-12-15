import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { adminNavigation, getAdminOverviewStats, getAdminSection } from './adminOverview.js';

describe('admin navigation and overview', () => {
  it('provides all requested admin sections and resolves their active route', () => {
    assert.deepEqual(adminNavigation.map((item) => item.id), [
      'overview', 'analytics', 'users', 'resorts', 'bookings', 'audit', 'monitoring',
    ]);
    assert.equal(getAdminSection('/admin'), 'overview');
    assert.equal(getAdminSection('/admin/users'), 'users');
    assert.equal(getAdminSection('/admin/analytics'), 'analytics');
    assert.equal(getAdminSection('/admin/bookings'), 'bookings');
  });

  it('derives summary counts from the admin API data', () => {
    const data = {
      users: [{ role: 'guest' }, { role: 'manager' }, { role: 'admin' }],
      resorts: [{ status: 'active' }, { status: 'maintenance' }, { status: 'pending' }],
      globalAnalytics: { kpis: { totalBookings: 12 } },
    };
    assert.deepEqual(getAdminOverviewStats(data), {
      totalUsers: 3,
      totalOrganizers: 1,
      totalResorts: 3,
      pendingApprovals: 1,
      approvedResorts: 1,
      totalBookings: 12,
    });
  });
});
