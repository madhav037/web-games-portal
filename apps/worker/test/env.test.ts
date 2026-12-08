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

  it('refuses a Playgama export URL that is not http(s)', () => {
    expect(() =>
      loadEnv({
        DATABASE_URL: 'postgresql://wgp:wgp@localhost:5432/wgp',
        REDIS_URL: 'redis://localhost:6379',
        PLAYGAMA_EXPORT_URL: 'ftp://localhost/export',
      }),
    ).toThrow(/^Invalid environment variables[^\n]*\n {2}PLAYGAMA_EXPORT_URL: [^\n]*$/);
  });

  it('boots without a Playgama partner ID and keeps one when set', () => {
    const required = {
      DATABASE_URL: 'postgresql://wgp:wgp@localhost:5432/wgp',
      REDIS_URL: 'redis://localhost:6379',
    };

    expect(loadEnv(required).PLAYGAMA_CLID).toBeUndefined();
    expect(loadEnv({ ...required, PLAYGAMA_CLID: 'test-clid-123' }).PLAYGAMA_CLID).toBe(
      'test-clid-123',
    );
  });

  it('boots without WEB_INTERNAL_URL and REVALIDATE_SECRET, or with them empty', () => {
    const required = {
      DATABASE_URL: 'postgresql://wgp:wgp@localhost:5432/wgp',
      REDIS_URL: 'redis://localhost:6379',
    };

    expect(loadEnv(required)).toMatchObject({
      WEB_INTERNAL_URL: undefined,
      REVALIDATE_SECRET: undefined,
    });
    expect(loadEnv({ ...required, WEB_INTERNAL_URL: '', REVALIDATE_SECRET: '' })).toMatchObject({
      WEB_INTERNAL_URL: '',
      REVALIDATE_SECRET: '',
    });
  });

  it('refuses a REVALIDATE_SECRET under 32 characters without printing it', () => {
    const load = () =>
      loadEnv({
        DATABASE_URL: 'postgresql://wgp:wgp@localhost:5432/wgp',
        REDIS_URL: 'redis://localhost:6379',
        REVALIDATE_SECRET: 'short-secret-value',
      });

    expect(load).toThrow(/^Invalid environment variables[^\n]*\n {2}REVALIDATE_SECRET: [^\n]*$/);
    expect(load).not.toThrow(/short-secret-value/);
  });

  it('refuses a WEB_INTERNAL_URL that is not http(s)', () => {
    expect(() =>
      loadEnv({
        DATABASE_URL: 'postgresql://wgp:wgp@localhost:5432/wgp',
        REDIS_URL: 'redis://localhost:6379',
        WEB_INTERNAL_URL: 'web:3000',
      }),
    ).toThrow(/^Invalid environment variables[^\n]*\n {2}WEB_INTERNAL_URL: [^\n]*$/);
  });
});
