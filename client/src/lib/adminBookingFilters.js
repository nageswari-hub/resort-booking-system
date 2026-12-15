export const adminBookingStatuses = ['confirmed', 'checked_in', 'checked_out', 'cancelled'];

function bookingDateKey(value) {
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : new Date(timestamp).toISOString().slice(0, 10);
}

export function filterAdminBookings(
  bookings,
  { status = 'all', resortId = 'all', fromDate = '', toDate = '' } = {}
) {
  return bookings.filter((booking) => {
    if (status !== 'all' && booking.status !== status) return false;
    if (resortId !== 'all' && booking.resortId?._id !== resortId) return false;
    if (!fromDate && !toDate) return true;

    const checkInDate = bookingDateKey(booking.checkIn);
    if (!checkInDate) return false;
    if (fromDate && checkInDate < fromDate) return false;
    if (toDate && checkInDate > toDate) return false;
    return true;
  });
}
