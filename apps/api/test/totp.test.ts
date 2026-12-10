import { describe, expect, it } from 'vitest';
import { base32Decode, base32Encode, totpCode, totpStep } from '../src/modules/admin/totp.js';

const rfcSecret = Buffer.from('12345678901234567890', 'ascii');

describe('TOTP codes (RFC 6238, SHA-1)', () => {
  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
    [20000000000, '65353130'],
  ])('at %i seconds gives the RFC test vector %s', (seconds, eightDigits) => {
    const step = totpStep(new Date(seconds * 1000));
    expect(totpCode(rfcSecret, step)).toBe(eightDigits.slice(-6));
  });

  it('uses 30-second steps', () => {
    expect(totpStep(new Date(29_999))).toBe(0);
    expect(totpStep(new Date(30_000))).toBe(1);
  });

  it('round-trips a key through base32 as authenticator apps expect', () => {
    expect(base32Encode(rfcSecret)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(base32Decode('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ')).toEqual(rfcSecret);
  });
});
