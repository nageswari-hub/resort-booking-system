export const adminAnalyticsRanges = [7, 30, 90];

export function getAdminAnalyticsPath(days) {
  return `/admin/analytics?days=${days}`;
}

export function hasAnalyticsActivity(points) {
  return points.some(
    (point) => point.bookings > 0 || point.userRegistrations > 0 || point.resortCreations > 0
  );
}
