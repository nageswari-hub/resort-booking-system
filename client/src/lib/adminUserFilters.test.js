
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildAdminUserQuery,
  filterAdminUsers,
  sortAdminUsers,
} from './adminUserFilters.js';

const users = [
  {
    fullName: 'Avery Stone',
    email: 'avery@example.com',
    role: 'guest',
    isActive: true,
  },
  {
    fullName: 'Morgan Lee',
    email: 'morgan@example.com',
    role: 'manager',
    isActive: false,
  },
  {
    fullName: 'Jordan Kim',
    email: 'jordan@example.com',
    role: 'staff',
    isActive: true,
  },
  {
    fullName: 'Casey Diaz',
    email: 'casey@example.com',
    role: 'guest',
    isActive: false,
  },
];

describe('buildAdminUserQuery', () => {
  it('preserves search and filters when requesting another page', () => {
    const params = new URLSearchParams(
      buildAdminUserQuery({
        page: 3,
        pageSize: 10,
        search: '  Avery Stone  ',
        role: 'manager',
        status: 'suspended',
      })
    );

    assert.equal(params.get('page'), '3');
    assert.equal(params.get('pageSize'), '10');
    assert.equal(params.get('search'), 'Avery Stone');
    assert.equal(params.get('role'), 'manager');
    assert.equal(params.get('status'), 'suspended');
  });

  it('omits cleared filters', () => {
    const params = new URLSearchParams(
      buildAdminUserQuery({ page: 1 })
    );

    assert.deepEqual([...params.entries()], [
      ['page', '1'],
      ['pageSize', '10'],
    ]);
  });
});

describe('filterAdminUsers', () => {
  it('searches by name or email without case sensitivity', () => {
    assert.deepEqual(
      filterAdminUsers(users, { search: 'AVERY' }),
      [users[0]]
    );

    assert.deepEqual(
      filterAdminUsers(users, { search: 'MORGAN@EXAMPLE' }),
      [users[1]]
    );
  });

  it('combines role and account status filters', () => {
    assert.deepEqual(
      filterAdminUsers(users, {
        role: 'manager',
        status: 'suspended',
      }),
      [users[1]]
    );

    assert.deepEqual(
      filterAdminUsers(users, { status: 'active' }),
      [users[0], users[2]]
    );
  });
});

describe('sortAdminUsers', () => {
  it('sorts names A–Z and Z–A without changing the supplied list', () => {
    const filteredUsers = filterAdminUsers(users, {
      role: 'guest',
    });

    assert.deepEqual(
      sortAdminUsers(filteredUsers, 'asc').map(
        (user) => user.fullName
      ),
      ['Avery Stone', 'Casey Diaz']
    );

    const orderedUsers = sortAdminUsers(users, 'asc');

    assert.deepEqual(
      orderedUsers.map((user) => user.fullName),
      [
        'Avery Stone',
        'Casey Diaz',
        'Jordan Kim',
        'Morgan Lee',
      ]
    );

    assert.deepEqual(
      sortAdminUsers(users, 'desc').map(
        (user) => user.fullName
      ),
      [
        'Morgan Lee',
        'Jordan Kim',
        'Casey Diaz',
        'Avery Stone',
      ]
    );

    assert.deepEqual(
      users.map((user) => user.fullName),
      [
        'Avery Stone',
        'Morgan Lee',
        'Jordan Kim',
        'Casey Diaz',
      ]
    );
  });
});
