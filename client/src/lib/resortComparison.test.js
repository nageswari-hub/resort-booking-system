import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatComparisonValue,
  MAX_COMPARISON_ITEMS,
  toggleComparisonSelection,
} from './resortComparison.js';

describe('resort comparison helpers', () => {
  it('caps selected items and still allows deselection', () => {
    const selected = ['resort-1', 'resort-2', 'resort-3'];
    assert.equal(MAX_COMPARISON_ITEMS, 3);
    assert.deepEqual(toggleComparisonSelection(selected, 'resort-4'), selected);
    assert.deepEqual(toggleComparisonSelection(selected, 'resort-2'), ['resort-1', 'resort-3']);
  });

  it('formats missing comparison values consistently', () => {
    assert.equal(formatComparisonValue(null), 'Not available');
    assert.equal(formatComparisonValue(undefined), 'Not available');
    assert.equal(formatComparisonValue('  '), 'Not available');
    assert.equal(formatComparisonValue(0), '0');
  });
});
