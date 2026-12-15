import { it } from 'node:test';
import assert from 'node:assert/strict';
import { overdueCheckouts } from './overdueCheckouts.ts';

const now = new Date('2026-12-15T14:00:00Z');
const stay = due => ({ _id: due, due });

it('alerts only after the deadline, including the first minute', () => {
  const alerts = overdueCheckouts([
    stay('2026-12-15T14:00:00Z'), stay('2026-12-15T15:30:00Z'), stay('2026-12-15T13:59:59Z'),
  ], now);
  assert.deepEqual(alerts.map(a => a.duration), ['<1 min']);
});

it('shows the longest delay first and keeps elapsed hours across midnight', () => {
  const alerts = overdueCheckouts([stay('2026-12-15T13:45:00Z'), stay('2026-12-14T12:30:00Z')], now);
  assert.deepEqual(alerts.map(a => a.duration), ['25h 30m', '15 min']);
});
