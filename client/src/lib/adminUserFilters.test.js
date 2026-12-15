import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filterAdminUsers, sortAdminUsers } from './adminUserFilters.js';

const users = [
  { fullName: 'Avery Stone', email: 'avery@example.com', role: 'guest', isActive: true },
  { fullName: 'Morgan Lee', email: 'morgan@example.com', role: 'manager', isActive: false },
  { fullName: 'Jordan Kim', email: 'jordan@example.com', role: 'staff', isActive: true },
  { fullName: 'Casey Diaz', email: 'casey@example.com', role: 'guest', isActive: false },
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

describe('sortAdminUsers', () => {
  it('sorts names A–Z and Z–A without changing the supplied list', () => {
    const filteredUsers = filterAdminUsers(users, { role: 'guest' });
    assert.deepEqual(sortAdminUsers(filteredUsers, 'asc').map((user) => user.fullName), ['Avery Stone', 'Casey Diaz']);

    const orderedUsers = sortAdminUsers(users, 'asc');
    assert.deepEqual(orderedUsers.map((user) => user.fullName), ['Avery Stone', 'Casey Diaz', 'Jordan Kim', 'Morgan Lee']);
    assert.deepEqual(sortAdminUsers(users, 'desc').map((user) => user.fullName), ['Morgan Lee', 'Jordan Kim', 'Casey Diaz', 'Avery Stone']);
    assert.deepEqual(users.map((user) => user.fullName), ['Avery Stone', 'Morgan Lee', 'Jordan Kim', 'Casey Diaz']);
  });
});
