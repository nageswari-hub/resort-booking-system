import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { copyTextToClipboard } from './clipboard.js';

describe('copyTextToClipboard', () => {
  it('writes the booking reference to the clipboard', async () => {
    let copied = '';
    await copyTextToClipboard('RB-123', {
      writeText: async (value) => { copied = value; },
    });
    assert.equal(copied, 'RB-123');
  });

  it('propagates clipboard failures for the UI to handle', async () => {
    const failure = new Error('Clipboard unavailable');
    await assert.rejects(
      copyTextToClipboard('RB-123', { writeText: async () => { throw failure; } }),
      failure
    );
  });
});
