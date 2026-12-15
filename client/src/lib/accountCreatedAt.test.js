import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatAccountCreatedAt } from './accountCreatedAt.js';

describe('formatAccountCreatedAt', () => {
  it('formats a valid account creation date as a readable UTC date', () => {
    assert.equal(formatAccountCreatedAt('2026-12-15T23:30:00.000Z'), '15 Dec 2026');
  });

  it('shows an em dash for missing and invalid dates', () => {
    assert.equal(formatAccountCreatedAt(null), '—');
    assert.equal(formatAccountCreatedAt(undefined), '—');
    assert.equal(formatAccountCreatedAt('not-a-date'), '—');
  });
});
