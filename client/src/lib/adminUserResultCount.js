export function getAdminUserResultCountLabel(totalUsers) {
  return totalUsers > 0 ? `Showing ${totalUsers} matching users` : 'No matching users';
}
