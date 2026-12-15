import { it } from 'node:test';
import assert from 'node:assert/strict';
import { staffGreeting } from './staffGreeting.ts';

const at = hour => new Date(2026, 11, 15, hour);

it('uses local time and the assigned resort even when another resort appears first', () => {
  const user = { fullName: ' Maya Rao ', assignedResortId: 'b' };
  const resorts = [{ _id: 'a', name: 'Hill' }, { _id: 'b', name: 'Bay' }];
  assert.deepEqual(staffGreeting(user, resorts, at(11)), {
    title: 'Good morning, Maya Rao!',
    subtitle: 'Tuesday, 15 December 2026 • Bay',
  });
  assert.equal(staffGreeting(user, resorts, at(12)).title, 'Good afternoon, Maya Rao!');
  assert.equal(staffGreeting(user, resorts, at(17)).title, 'Good evening, Maya Rao!');
});

it('handles missing profiles, blank names and unresolved assignments', () => {
  assert.match(staffGreeting(null).subtitle, /No resort assigned$/);
  const result = staffGreeting({ fullName: ' ', assignedResortId: 'x' }, undefined, at(9));
  assert.equal(result.title, 'Good morning!');
  assert.match(result.subtitle, /Resort unavailable$/);
});
