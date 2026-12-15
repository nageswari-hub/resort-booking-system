import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getAdminUserResultCountLabel } from './adminUserResultCount.js';

describe('getAdminUserResultCountLabel', () => {
  it('reports the matching user total across pages', () => {
    assert.equal(getAdminUserResultCountLabel(12), 'Showing 12 matching users');
  });

  it('reports when no users match', () => {
    assert.equal(getAdminUserResultCountLabel(0), 'No matching users');
  });
});
