import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildAdminUsersCsv } from './adminUsersCsv.js';

describe('buildAdminUsersCsv', () => {
  it('exports available user fields with correctly escaped CSV values', () => {
    const csv = buildAdminUsersCsv([{
      fullName: 'Doe, "Jane"\r\nSmith',
      email: 'jane@example.com',
      role: 'guest',
      isActive: true,
      createdAt: '2026-02-03T04:05:06.000Z',
    }]);

    assert.equal(
      csv,
      '"Name","Email","Role","Status","Created At"\r\n"Doe, ""Jane""\r\nSmith","jane@example.com","guest","Active","2026-02-03T04:05:06.000Z"'
    );
  });

  it('uses blank values for unavailable fields and exports suspended status', () => {
    assert.equal(
      buildAdminUsersCsv([{ fullName: 'No Date', email: 'no-date@example.com', role: 'manager', isActive: false }]),
      '"Name","Email","Role","Status","Created At"\r\n"No Date","no-date@example.com","manager","Suspended",""'
    );
  });
});
