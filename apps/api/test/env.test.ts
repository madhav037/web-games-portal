import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/common/env.js';

describe('env schema', () => {
  it('refuses to boot naming every missing value', () => {
    expect(() => loadEnv({})).toThrow(/PORT[\s\S]*DATABASE_URL[\s\S]*REDIS_URL[\s\S]*WEB_ORIGIN/);
  });

  it('refuses a database URL that is not Postgres', () => {
    expect(() =>
      loadEnv({
        PORT: '3001',
        DATABASE_URL: 'mysql://user:secret@localhost:3306/db',
        REDIS_URL: 'redis://localhost:6379',
        WEB_ORIGIN: 'http://localhost:3000',
      }),
    ).toThrow(/^Invalid environment variables[^\n]*\n {2}DATABASE_URL: [^\n]*$/);
  });
});
