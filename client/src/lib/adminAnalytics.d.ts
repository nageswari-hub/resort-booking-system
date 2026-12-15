export const adminAnalyticsRanges: ReadonlyArray<7 | 30 | 90>;
export function getAdminAnalyticsPath(days: number): string;

export interface AdminAnalyticsPoint {
  date: string;
  bookings: number;
  userRegistrations: number;
  resortCreations: number;
}

export function hasAnalyticsActivity(points: AdminAnalyticsPoint[]): boolean;
