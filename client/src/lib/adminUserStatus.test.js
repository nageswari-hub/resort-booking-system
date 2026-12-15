import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getAdminUserStatus } from './adminUserStatus.js';

describe('getAdminUserStatus', () => {
  it('maps account activity to the supported readable statuses', () => {
    assert.equal(getAdminUserStatus(true), 'active');
    assert.equal(getAdminUserStatus(false), 'suspended');
  });

  it('uses an unknown status for missing or unexpected values', () => {
    assert.equal(getAdminUserStatus(undefined), 'unknown');
    assert.equal(getAdminUserStatus(null), 'unknown');
    assert.equal(getAdminUserStatus('pending'), 'unknown');
  });
});
