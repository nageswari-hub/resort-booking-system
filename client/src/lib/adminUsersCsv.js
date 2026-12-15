import { getAdminUserStatus } from './adminUserStatus.js';

const escapeCsvField = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;

export function buildAdminUsersCsv(users) {
  const rows = [
    ['Name', 'Email', 'Role', 'Status', 'Created At'],
    ...users.map((user) => {
      const status = getAdminUserStatus(user.isActive);
      const statusLabel = status === 'active' ? 'Active' : status === 'suspended' ? 'Suspended' : 'Unknown';
      return [user.fullName, user.email, user.role, statusLabel, user.createdAt || ''];
    }),
  ];
  return rows.map((row) => row.map(escapeCsvField).join(',')).join('\r\n');
}
