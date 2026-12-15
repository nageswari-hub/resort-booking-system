export const adminBookingStatuses: Array<'confirmed' | 'checked_in' | 'checked_out' | 'cancelled'>;
export interface AdminBookingFilterRecord {
  status: string;
  resortId?: { _id?: string } | null;
  checkIn: string;
}
export function filterAdminBookings<T extends AdminBookingFilterRecord>(
  bookings: T[],
  filters?: { status?: string | 'all'; resortId?: string | 'all'; fromDate?: string; toDate?: string }
): T[];
