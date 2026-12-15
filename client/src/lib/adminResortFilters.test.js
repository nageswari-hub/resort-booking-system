import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filterResortsByStatus } from './adminResortFilters.js';

const resorts = [
  { _id: 'active-1', status: 'active' },
  { _id: 'maintenance-1', status: 'maintenance' },
  { _id: 'archived-1', status: 'archived' },
  { _id: 'active-2', status: 'active' },
];

describe('filterResortsByStatus', () => {
  it('returns all resorts for the All filter', () => {
    assert.deepEqual(filterResortsByStatus(resorts, 'all'), resorts);
  });

  it('filters active resorts', () => {
    assert.deepEqual(filterResortsByStatus(resorts, 'active'), [resorts[0], resorts[3]]);
  });

  it('filters inactive resorts using the existing archived status', () => {
    assert.deepEqual(filterResortsByStatus(resorts, 'inactive'), [resorts[2]]);
  });

  it('filters maintenance resorts independently from inactive resorts', () => {
    assert.deepEqual(filterResortsByStatus(resorts, 'maintenance'), [resorts[1]]);
  });

  it('returns an empty list when no resorts match', () => {
    assert.deepEqual(filterResortsByStatus([resorts[1]], 'active'), []);
    assert.deepEqual(filterResortsByStatus([], 'active'), []);
  });
});
