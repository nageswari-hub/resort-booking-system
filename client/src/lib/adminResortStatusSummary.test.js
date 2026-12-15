import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getAdminResortStatusSummary } from './adminResortStatusSummary.js';

describe('getAdminResortStatusSummary', () => {
  it('counts total, active, and inactive resorts from the full list', () => {
    assert.deepEqual(getAdminResortStatusSummary([
      { status: 'active' },
      { status: 'maintenance' },
      { status: 'archived' },
      { status: 'active' },
    ]), { total: 4, active: 2, inactive: 2 });
  });

  it('returns zero counts when the resort list is empty or unavailable', () => {
    assert.deepEqual(getAdminResortStatusSummary([]), { total: 0, active: 0, inactive: 0 });
    assert.deepEqual(getAdminResortStatusSummary(), { total: 0, active: 0, inactive: 0 });
  });
});
