import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/common/env.js';

describe('worker env schema', () => {
  it('refuses to boot naming every missing value', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL[\s\S]*REDIS_URL/);
  });

  it('refuses a Redis URL that is not Redis', () => {
    expect(() =>
      loadEnv({
        DATABASE_URL: 'postgresql://wgp:wgp@localhost:5432/wgp',
        REDIS_URL: 'http://localhost:6379',
      }),
    ).toThrow(/^Invalid environment variables[^\n]*\n {2}REDIS_URL: [^\n]*$/);
  });
});
