export const adminUserRoles = ['guest', 'staff', 'manager', 'admin'];

export function filterAdminUsers(users, { search = '', role = 'all', status = 'all' } = {}) {
  const query = search.trim().toLowerCase();

  return users.filter((user) => {
    const matchesSearch =
      !query ||
      user.fullName.toLowerCase().includes(query) ||
      user.email.toLowerCase().includes(query);
    const matchesRole = role === 'all' || user.role === role;
    const matchesStatus =
      status === 'all' || (status === 'active' ? user.isActive : !user.isActive);
    return matchesSearch && matchesRole && matchesStatus;
  });
}
