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

export function sortAdminUsers(users, direction = 'asc') {
  const multiplier = direction === 'desc' ? -1 : 1;
  return [...users].sort(
    (left, right) => multiplier * left.fullName.localeCompare(right.fullName, undefined, { sensitivity: 'base' })
  );
}
