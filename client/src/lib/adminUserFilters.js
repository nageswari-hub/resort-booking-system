export const adminUserRoles = ['guest', 'staff', 'manager', 'admin'];

export function buildAdminUserQuery({ page, pageSize = 10, search = '', role = 'all', status = 'all' }) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (search.trim()) params.set('search', search.trim());
  if (role !== 'all') params.set('role', role);
  if (status !== 'all') params.set('status', status);
  return params.toString();
}

export function sortAdminUsers(users, direction = 'asc') {
  const multiplier = direction === 'desc' ? -1 : 1;
  return [...users].sort(
    (left, right) => multiplier * left.fullName.localeCompare(right.fullName, undefined, { sensitivity: 'base' })
  );
}
