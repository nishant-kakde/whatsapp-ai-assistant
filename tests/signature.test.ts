import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifySignature } from '../src/whatsapp/signature';

const secret = 'test-app-secret';
const body = Buffer.from(JSON.stringify({ hello: 'world' }));
const sign = (b: Buffer, s = secret) => 'sha256=' + crypto.createHmac('sha256', s).update(b).digest('hex');

describe('verifySignature', () => {
  it('accepts a valid signature', () => {
    expect(verifySignature(body, sign(body), secret)).toBe(true);
  });

  it('rejects a tampered body', () => {
    expect(verifySignature(Buffer.from('{"hello":"evil"}'), sign(body), secret)).toBe(false);
  });

  it('rejects a signature made with the wrong secret', () => {
    expect(verifySignature(body, sign(body, 'other-secret'), secret)).toBe(false);
  });

  it('rejects a missing header or wrong prefix', () => {
    expect(verifySignature(body, undefined, secret)).toBe(false);
    expect(verifySignature(body, sign(body).replace('sha256=', 'sha1='), secret)).toBe(false);
  });

  it('rejects a signature of the wrong length without throwing', () => {
    expect(verifySignature(body, 'sha256=abc123', secret)).toBe(false);
  });
});
