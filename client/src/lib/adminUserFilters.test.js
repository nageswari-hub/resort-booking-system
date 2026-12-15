import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildAdminUserQuery } from './adminUserFilters.js';

describe('buildAdminUserQuery', () => {
  it('preserves search and filters when requesting another page', () => {
    const params = new URLSearchParams(buildAdminUserQuery({
      page: 3,
      pageSize: 10,
      search: '  Avery Stone  ',
      role: 'manager',
      status: 'suspended',
    }));
    assert.equal(params.get('page'), '3');
    assert.equal(params.get('pageSize'), '10');
    assert.equal(params.get('search'), 'Avery Stone');
    assert.equal(params.get('role'), 'manager');
    assert.equal(params.get('status'), 'suspended');
  });

  it('omits cleared filters', () => {
    const params = new URLSearchParams(buildAdminUserQuery({ page: 1 }));
    assert.deepEqual([...params.entries()], [['page', '1'], ['pageSize', '10']]);
  });
});
