import type { ApiClient } from '@wgp/api-contract';
import { describe, expect, it } from 'vitest';
import { readAgeAnswer } from './account';
import { finishSignIn } from './finish-sign-in';
import { memoryStorage } from './memory-storage';

const api = {
  getMe: () => Promise.resolve({ email: 'sam@example.com' }),
  mergeLibrary: () => Promise.resolve({ favorites: [], recentlyPlayed: [] }),
} as unknown as ApiClient;

describe('the age answer after a login', () => {
  it('is remembered, so a returning Player is not asked on this device', async () => {
    const storage = memoryStorage();
    await finishSignIn(api, storage);
    expect(readAgeAnswer(storage)).toBe('adult');
  });

  it('never replaces an under-13 answer given on this device', async () => {
    const storage = memoryStorage({ 'age-answer': 'refused' });
    await finishSignIn(api, storage);
    expect(readAgeAnswer(storage)).toBe('refused');
  });
});
