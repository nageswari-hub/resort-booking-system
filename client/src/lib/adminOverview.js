export const adminNavigation = [
  { id: 'overview', label: 'Overview', href: '/admin' },
  { id: 'analytics', label: 'Analytics & Trends', href: '/admin/analytics' },
  { id: 'users', label: 'User Management', href: '/admin/users' },
  { id: 'resorts', label: 'Resort Management', href: '/admin/resorts' },
  { id: 'bookings', label: 'Booking Management', href: '/admin/bookings' },
  { id: 'audit', label: 'Audit Logs', href: '/admin/audit' },
  { id: 'monitoring', label: 'System Monitoring', href: '/admin/monitoring' },
];

export function getAdminSection(pathname) {
  const segment = pathname.replace(/^\/admin\/?/, '').split('/')[0];
  return adminNavigation.some((item) => item.id === segment) ? segment || 'overview' : 'overview';
}

export function getAdminOverviewStats(data) {
  return {
    totalUsers: data.users.length,
    totalOrganizers: data.users.filter((user) => user.role === 'manager').length,
    totalResorts: data.resorts.length,
    pendingApprovals: data.resorts.filter((resort) => String(resort.status) === 'pending').length,
    approvedResorts: data.resorts.filter((resort) => resort.status === 'active').length,
    totalBookings: data.globalAnalytics.kpis.totalBookings,
  };
}
