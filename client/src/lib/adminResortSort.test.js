import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sortResortsByName } from './adminResortSort.js';

describe('sortResortsByName', () => {
  it('sorts resort names alphabetically in ascending order', () => {
    const resorts = [{ name: 'Cove' }, { name: 'Alpine' }, { name: 'Bay' }];
    assert.deepEqual(sortResortsByName(resorts).map((resort) => resort.name), ['Alpine', 'Bay', 'Cove']);
  });

  it('sorts resort names alphabetically in descending order', () => {
    const resorts = [{ name: 'Cove' }, { name: 'Alpine' }, { name: 'Bay' }];
    assert.deepEqual(sortResortsByName(resorts, 'desc').map((resort) => resort.name), ['Cove', 'Bay', 'Alpine']);
  });

  it('compares mixed-case names without regard to case and preserves the input array', () => {
    const resorts = [{ name: 'beta' }, { name: 'Alpha' }, { name: 'aLPINE' }];
    const original = [...resorts];
    assert.deepEqual(sortResortsByName(resorts).map((resort) => resort.name), ['Alpha', 'aLPINE', 'beta']);
    assert.deepEqual(resorts, original);
  });
});
