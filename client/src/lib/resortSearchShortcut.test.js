import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { shouldFocusResortSearch } from './resortSearchShortcut.js';

describe('shouldFocusResortSearch', () => {
  it('activates for slash outside a typing context', () => {
    assert.equal(shouldFocusResortSearch({ key: '/', target: { tagName: 'BODY' } }), true);
  });

  it('ignores slash while typing in form controls or editable content', () => {
    for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) {
      assert.equal(shouldFocusResortSearch({ key: '/', target: { tagName } }), false);
    }
    assert.equal(shouldFocusResortSearch({ key: '/', target: { isContentEditable: true } }), false);
    assert.equal(shouldFocusResortSearch({
      key: '/',
      target: { closest: () => ({}) },
    }), false);
  });

  it('ignores slash while a dialog is open or for other keys', () => {
    assert.equal(shouldFocusResortSearch({ key: '/', target: { tagName: 'BODY' } }, true), false);
    assert.equal(shouldFocusResortSearch({ key: 'a', target: { tagName: 'BODY' } }), false);
  });
});
