export function getAdminUserStatus(isActive) {
  if (isActive === true) return 'active';
  if (isActive === false) return 'suspended';
  return 'unknown';
}
