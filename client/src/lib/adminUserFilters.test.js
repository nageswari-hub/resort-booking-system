import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filterAdminUsers } from './adminUserFilters.js';

const users = [
  { fullName: 'Avery Stone', email: 'avery@example.com', role: 'guest', isActive: true },
  { fullName: 'Morgan Lee', email: 'morgan@example.com', role: 'manager', isActive: false },
  { fullName: 'Jordan Kim', email: 'jordan@example.com', role: 'staff', isActive: true },
];

describe('filterAdminUsers', () => {
  it('searches by name or email without case sensitivity', () => {
    assert.deepEqual(filterAdminUsers(users, { search: 'AVERY' }), [users[0]]);
    assert.deepEqual(filterAdminUsers(users, { search: 'MORGAN@EXAMPLE' }), [users[1]]);
  });

  it('combines role and account status filters', () => {
    assert.deepEqual(filterAdminUsers(users, { role: 'manager', status: 'suspended' }), [users[1]]);
    assert.deepEqual(filterAdminUsers(users, { status: 'active' }), [users[0], users[2]]);
  });

  it('returns no users for unmatched filters and all users for cleared filters', () => {
    assert.deepEqual(filterAdminUsers(users, { search: 'missing' }), []);
    assert.deepEqual(filterAdminUsers(users), users);
  });
});
