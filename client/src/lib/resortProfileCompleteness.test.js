import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getResortProfileCompleteness } from './resortProfileCompleteness.js';

describe('getResortProfileCompleteness', () => {
  it('calculates a complete profile from populated fields', () => {
    assert.deepEqual(getResortProfileCompleteness({
      name: 'Coast Resort',
      description: 'A comfortable resort by the sea.',
      location: 'Malé',
      country: 'Maldives',
      contactPhone: '+960 555 0144',
      heroImage: 'https://example.com/resort.jpg',
    }), { percentage: 100, status: 'complete' });
  });

  it('counts missing fields and marks a partially complete profile', () => {
    assert.deepEqual(getResortProfileCompleteness({
      name: 'Coast Resort',
      description: 'A comfortable resort by the sea.',
      location: 'Malé',
      country: 'Maldives',
      heroImage: 'https://example.com/resort.jpg',
    }), { percentage: 80, status: 'partial' });
  });

  it('treats empty and whitespace-only values as incomplete', () => {
    assert.deepEqual(getResortProfileCompleteness({
      name: '  ',
      description: '',
      location: 'Malé',
      country: ' ',
      contactPhone: '   ',
      heroImage: '',
      gallery: [' ', ''],
    }), { percentage: 0, status: 'incomplete' });
  });

  it('returns an incomplete profile for missing data', () => {
    assert.deepEqual(getResortProfileCompleteness({}), { percentage: 0, status: 'incomplete' });
  });
});
