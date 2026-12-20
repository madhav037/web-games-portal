import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { open, seal } from '../src/modules/admin/secret-box.js';

const fixtureKey = Buffer.alloc(32, 7);
const boxSealedBeforeTagLengthCheck = Buffer.from(
  '+yvsxMyzI6nCBV7L/I2gMzXplyCzd1KSbF8+WTtWaqVjPo5w+Bl22ZQlnuvuZyRqO2ArvCfstwt/tjPxU+E=',
  'base64',
);

describe('secret box (AES-256-GCM)', () => {
  it('opens what it sealed', () => {
    const key = randomBytes(32);
    const plain = randomBytes(20);
    expect(open(key, seal(key, plain))).toEqual(plain);
  });

  it('still opens a box sealed before the tag length check', () => {
    expect(open(fixtureKey, boxSealedBeforeTagLengthCheck).toString()).toBe(
      'sealed before the tag length check',
    );
  });

  it('refuses a box cut short inside the tag', () => {
    const key = randomBytes(32);
    const box = seal(key, Buffer.alloc(0));
    expect(() => open(key, box.subarray(0, box.length - 4))).toThrow();
  });

  it('refuses a box shorter than its nonce and tag', () => {
    const key = randomBytes(32);
    expect(() => open(key, seal(key, randomBytes(20)).subarray(0, 20))).toThrow();
  });

  it('refuses a shortened tag in front of the ciphertext', () => {
    const key = randomBytes(32);
    const plain = randomBytes(20);
    const box = seal(key, plain);
    const shortTag = Buffer.concat([box.subarray(0, 12 + 4), box.subarray(12 + 16)]);
    expect(() => open(key, shortTag)).toThrow();
  });
});
