import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { copyTextToClipboard } from './clipboard.js';

describe('copyTextToClipboard', () => {
  it('copies the exact audit event ID', async () => {
    let copied = '';
    await copyTextToClipboard('65a1c4f03931a62e8a204b17', {
      writeText: async (value) => { copied = value; },
    });
    assert.equal(copied, '65a1c4f03931a62e8a204b17');
  });

  it('propagates clipboard failures for the UI to handle', async () => {
    const failure = new Error('Clipboard unavailable');
    await assert.rejects(
      copyTextToClipboard('65a1c4f03931a62e8a204b17', {
        writeText: async () => { throw failure; },
      }),
      failure
    );
  });
});
