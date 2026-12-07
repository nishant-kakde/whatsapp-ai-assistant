import { describe, expect, it } from 'vitest';
import { extractMessages } from '../src/whatsapp/payload';

const textPayload = {
  entry: [
    {
      changes: [
        {
          value: {
            messages: [{ id: 'wamid.1', from: '919999999999', type: 'text', text: { body: 'Remind me at 9' } }],
          },
        },
      ],
    },
  ],
};

describe('extractMessages', () => {
  it('extracts text messages', () => {
    expect(extractMessages(textPayload)).toEqual([
      { id: 'wamid.1', from: '919999999999', type: 'text', text: 'Remind me at 9' },
    ]);
  });

  it('keeps non-text messages without a body', () => {
    const payload = { entry: [{ changes: [{ value: { messages: [{ id: 'wamid.2', from: '91', type: 'image' }] } }] }] };
    expect(extractMessages(payload)).toEqual([{ id: 'wamid.2', from: '91', type: 'image', text: undefined }]);
  });

  it('ignores status updates and malformed payloads', () => {
    expect(extractMessages({ entry: [{ changes: [{ value: { statuses: [{ id: 'x' }] } }] }] })).toEqual([]);
    expect(extractMessages(null)).toEqual([]);
    expect(extractMessages({ entry: 'nope' })).toEqual([]);
  });
});
