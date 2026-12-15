Resolved `client/src/lib/resortSearch.test.js` (all tests preserved):

```js
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  filterResortsByName,
  getResortSearchResultLabel,
  shouldClearResortSearchOnEscape,
} from './resortSearch.js';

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

  it('restores the full resort list when the search is cleared', () => {
    assert.deepEqual(filterResortsByName(resorts, ''), resorts);
  });
});

describe('getResortSearchResultLabel', () => {
  it('shows the matching resort count with singular and plural wording', () => {
    assert.equal(getResortSearchResultLabel(1), '1 resort found');
    assert.equal(getResortSearchResultLabel(4), '4 resorts found');
  });

  it('shows the empty result message for zero matches', () => {
    assert.equal(getResortSearchResultLabel(0), 'No resorts found');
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
```