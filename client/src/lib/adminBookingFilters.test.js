import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filterAdminBookings } from './adminBookingFilters.js';

const bookings = [
  { bookingCode: 'A', status: 'confirmed', resortId: { _id: 'resort-a' }, checkIn: '2026-06-01T12:00:00.000Z' },
  { bookingCode: 'B', status: 'checked_in', resortId: { _id: 'resort-a' }, checkIn: '2026-06-15T00:00:00.000Z' },
  { bookingCode: 'C', status: 'cancelled', resortId: { _id: 'resort-b' }, checkIn: '2026-06-30T23:00:00.000Z' },
  { bookingCode: 'D', status: 'confirmed', resortId: null, checkIn: 'invalid-date' },
];

describe('filterAdminBookings', () => {
  it('combines status, resort, and inclusive check-in date filters', () => {
    assert.deepEqual(
      filterAdminBookings(bookings, {
        status: 'confirmed',
        resortId: 'resort-a',
        fromDate: '2026-06-01',
        toDate: '2026-06-01',
      }),
      [bookings[0]]
    );
  });

  it('returns all bookings when cleared and handles invalid booking dates safely', () => {
    assert.deepEqual(filterAdminBookings(bookings), bookings);
    assert.deepEqual(filterAdminBookings(bookings, { fromDate: '2026-06-01' }), bookings.slice(0, 3));
  });

  it('returns no results for an unmatched resort or reversed date range', () => {
    assert.deepEqual(filterAdminBookings(bookings, { resortId: 'missing' }), []);
    assert.deepEqual(filterAdminBookings(bookings, { fromDate: '2026-06-20', toDate: '2026-06-10' }), []);
  });
});
