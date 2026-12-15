import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatResortLocation } from './resortLocationLabel.js';

describe('formatResortLocation', () => {
  it('combines the city and country into a compact label', () => {
    assert.equal(formatResortLocation(' Malé ', ' Maldives '), 'Malé, Maldives');
  });

  it('reports unavailable when either location value is missing', () => {
    assert.equal(formatResortLocation('', 'Maldives'), 'Location unavailable');
    assert.equal(formatResortLocation('Malé', null), 'Location unavailable');
  });

  it('treats whitespace-only values as missing', () => {
    assert.equal(formatResortLocation('  ', '   '), 'Location unavailable');
  });
});
