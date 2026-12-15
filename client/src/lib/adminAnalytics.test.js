import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { adminAnalyticsRanges, getAdminAnalyticsPath, hasAnalyticsActivity } from './adminAnalytics.js';

describe('admin analytics trend state', () => {
  it('builds a request for each supported date range', () => {
    assert.deepEqual(adminAnalyticsRanges, [7, 30, 90]);
    assert.deepEqual(adminAnalyticsRanges.map(getAdminAnalyticsPath), [
      '/admin/analytics?days=7',
      '/admin/analytics?days=30',
      '/admin/analytics?days=90',
    ]);
  });

  it('identifies an empty date range', () => {
    assert.equal(hasAnalyticsActivity([
      { bookings: 0, userRegistrations: 0, resortCreations: 0 },
      { bookings: 0, userRegistrations: 0, resortCreations: 0 },
    ]), false);
  });

  it('identifies real activity in any trend series', () => {
    assert.equal(hasAnalyticsActivity([
      { bookings: 0, userRegistrations: 1, resortCreations: 0 },
    ]), true);
  });
});
