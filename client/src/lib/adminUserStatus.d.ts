export type AdminUserStatus = 'active' | 'suspended' | 'unknown';
export function getAdminUserStatus(isActive: boolean | null | undefined): AdminUserStatus;
