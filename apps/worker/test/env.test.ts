import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/common/env.js';

describe('worker env schema', () => {
  const required = {
    DATABASE_URL: 'postgresql://wgp:wgp@localhost:5432/wgp',
    REDIS_URL: 'redis://localhost:6379',
  };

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

  it('boots without a Playgama game origin and refuses one that is not http(s)', () => {
    expect(loadEnv(required).PLAYGAMA_GAME_ORIGIN).toBeUndefined();
    expect(
      loadEnv({ ...required, PLAYGAMA_GAME_ORIGIN: 'http://127.0.0.1:3002' }).PLAYGAMA_GAME_ORIGIN,
    ).toBe('http://127.0.0.1:3002');
    expect(() => loadEnv({ ...required, PLAYGAMA_GAME_ORIGIN: 'playgama.com' })).toThrow(
      /^Invalid environment variables[^\n]*\n {2}PLAYGAMA_GAME_ORIGIN: [^\n]*$/,
    );
  });

  it('boots without a GamePix game origin, or with it empty, and refuses one that is not http(s)', () => {
    expect(loadEnv(required).GAMEPIX_GAME_ORIGIN).toBeUndefined();
    expect(loadEnv({ ...required, GAMEPIX_GAME_ORIGIN: '' }).GAMEPIX_GAME_ORIGIN).toBe('');
    expect(
      loadEnv({ ...required, GAMEPIX_GAME_ORIGIN: 'http://127.0.0.1:3003' }).GAMEPIX_GAME_ORIGIN,
    ).toBe('http://127.0.0.1:3003');
    expect(() => loadEnv({ ...required, GAMEPIX_GAME_ORIGIN: 'play.gamepix.com' })).toThrow(
      /^Invalid environment variables[^\n]*\n {2}GAMEPIX_GAME_ORIGIN: [^\n]*$/,
    );
  });

  it('boots without a Playgama partner ID and keeps one when set', () => {
    expect(loadEnv(required).PLAYGAMA_CLID).toBeUndefined();
    expect(loadEnv({ ...required, PLAYGAMA_CLID: 'test-clid-123' }).PLAYGAMA_CLID).toBe(
      'test-clid-123',
    );
  });

  it('boots without WEB_INTERNAL_URL and REVALIDATE_SECRET, or with them empty', () => {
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
    const load = () => loadEnv({ ...required, REVALIDATE_SECRET: 'short-secret-value' });

    expect(load).toThrow(/^Invalid environment variables[^\n]*\n {2}REVALIDATE_SECRET: [^\n]*$/);
    expect(load).not.toThrow(/short-secret-value/);
  });

  it('refuses a WEB_INTERNAL_URL that is not http(s)', () => {
    expect(() => loadEnv({ ...required, WEB_INTERNAL_URL: 'web:3000' })).toThrow(
      /^Invalid environment variables[^\n]*\n {2}WEB_INTERNAL_URL: [^\n]*$/,
    );
  });

  it('boots without the IndexNow values, or with them empty', () => {
    expect(loadEnv(required)).toMatchObject({
      SITE_URL: undefined,
      SITE_INDEXING: undefined,
      INDEXNOW_KEY: undefined,
      INDEXNOW_ENDPOINT: undefined,
    });
    expect(
      loadEnv({
        ...required,
        SITE_URL: '',
        SITE_INDEXING: '',
        INDEXNOW_KEY: '',
        INDEXNOW_ENDPOINT: '',
      }),
    ).toMatchObject({ SITE_URL: '', SITE_INDEXING: '', INDEXNOW_KEY: '', INDEXNOW_ENDPOINT: '' });
  });

  it.each([
    ['SITE_URL', 'localhost:3000'],
    ['SITE_INDEXING', 'yes'],
    ['INDEXNOW_KEY', 'short'],
    ['INDEXNOW_KEY', 'has_underscore_0123'],
    ['INDEXNOW_KEY', 'x'.repeat(129)],
    ['INDEXNOW_ENDPOINT', 'ftp://api.indexnow.org/indexnow'],
  ])('refuses %s=%s', (name, value) => {
    expect(() => loadEnv({ ...required, [name]: value })).toThrow(`\n  ${name}: `);
  });

  it('keeps an IndexNow key of 8 to 128 letters, digits and dashes', () => {
    for (const key of ['abcd-123', 'A'.repeat(128)]) {
      expect(loadEnv({ ...required, INDEXNOW_KEY: key }).INDEXNOW_KEY).toBe(key);
    }
  });

  it('boots without the GamePix values, or with them empty, and keeps them when set', () => {
    expect(loadEnv(required)).toMatchObject({
      GAMEPIX_SID: undefined,
      GAMEPIX_FEED_URL: undefined,
    });
    expect(loadEnv({ ...required, GAMEPIX_SID: '', GAMEPIX_FEED_URL: '' })).toMatchObject({
      GAMEPIX_SID: '',
      GAMEPIX_FEED_URL: '',
    });
    expect(
      loadEnv({
        ...required,
        GAMEPIX_SID: 'test-sid-123',
        GAMEPIX_FEED_URL: 'http://127.0.0.1:3003/v2/json',
      }),
    ).toMatchObject({
      GAMEPIX_SID: 'test-sid-123',
      GAMEPIX_FEED_URL: 'http://127.0.0.1:3003/v2/json',
    });
  });

  it.each([
    ['GAMEPIX_SID', 'has space'],
    ['GAMEPIX_FEED_URL', 'ftp://feeds.gamepix.com/v2/json'],
    ['GAMEPIX_FEED_URL', 'feeds.gamepix.com/v2/json'],
  ])('refuses %s=%s', (name, value) => {
    expect(() => loadEnv({ ...required, [name]: value })).toThrow(`\n  ${name}: `);
  });
});
