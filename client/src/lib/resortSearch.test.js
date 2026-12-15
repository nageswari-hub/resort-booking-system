import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filterResortsByName, shouldClearResortSearchOnEscape } from './resortSearch.js';

const resorts = [
  { name: 'Aurelia Coral Cove' },
  { name: 'Alpine Zermatt Lodge' },
  { name: 'Amalfi Coast Retreat' },
];

describe('filterResortsByName', () => {
  it('returns resorts whose names match the query', () => {
    assert.deepEqual(filterResortsByName(resorts, 'Coast'), [resorts[2]]);
  });

  it('matches resort names without regard to case', () => {
    assert.deepEqual(filterResortsByName(resorts, 'aUrElIa'), [resorts[0]]);
  });

  it('returns an empty list when no resort name matches', () => {
    assert.deepEqual(filterResortsByName(resorts, 'Mountain View'), []);
  });
});

describe('shouldClearResortSearchOnEscape', () => {
  it('clears a populated resort search on Escape', () => {
    assert.equal(shouldClearResortSearchOnEscape('Escape', 'Aurelia'), true);
  });

  it('leaves an empty search unchanged', () => {
    assert.equal(shouldClearResortSearchOnEscape('Escape', ''), false);
  });

  it('does not clear the search for other keys', () => {
    assert.equal(shouldClearResortSearchOnEscape('/', 'Aurelia'), false);
  });
});
