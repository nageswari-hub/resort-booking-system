import { it } from 'node:test';
import assert from 'node:assert/strict';
import { overdueCheckouts, overdueItems } from './overdueCheckouts.ts';

const now = new Date('2026-12-15T14:00:00Z');
const stay = due => ({ _id: due, due });

it('counts tickets only after their deadline and retains priority and assignee', () => {
  const ticket = { _id: 'a', priority: 'urgent', assignee: 'Sam', due: '2026-12-15T12:45:00Z' };
  const alerts = overdueItems([ticket, { ...ticket, _id: 'b', due: now.toISOString() }], now);
  assert.deepEqual(alerts, [{ ...ticket, elapsed: 4500000, duration: '1h 15m' }]);
});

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
