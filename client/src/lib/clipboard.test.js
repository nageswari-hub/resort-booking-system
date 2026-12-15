
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { copyTextToClipboard } from './clipboard.js';

describe('copyTextToClipboard', () => {
  it('writes the booking reference to the clipboard', async () => {
    let copied = '';

    await copyTextToClipboard('RB-123', {
      writeText: async (value) => {
        copied = value;
      },
    });

    assert.equal(copied, 'RB-123');
  });

  it('copies the exact audit event ID', async () => {
    let copied = '';

    await copyTextToClipboard('65a1c4f03931a62e8a204b17', {
      writeText: async (value) => {
        copied = value;
      },
    });

    assert.equal(copied, '65a1c4f03931a62e8a204b17');
  });

  it('copies the exact user email', async () => {
    let copied = '';

    await copyTextToClipboard('user@example.com', {
      writeText: async (value) => {
        copied = value;
      },
    });

    assert.equal(copied, 'user@example.com');
  });

  it('copies the exact user ID', async () => {
    let copied = '';

    await copyTextToClipboard('65a1c4f03931a62e8a204b17', {
      writeText: async (value) => {
        copied = value;
      },
    });

    assert.equal(copied, '65a1c4f03931a62e8a204b17');
  });

  it('copies the exact resort name', async () => {
    let copied = '';

    await copyTextToClipboard('Aurelia Coral Cove', {
      writeText: async (value) => {
        copied = value;
      },
    });

    assert.equal(copied, 'Aurelia Coral Cove');
  });

  it('propagates clipboard failures for the UI to handle', async () => {
    const failure = new Error('Clipboard unavailable');

    await assert.rejects(
      copyTextToClipboard('RB-123', {
        writeText: async () => {
          throw failure;
        },
      }),
      failure
    );
  });
});
