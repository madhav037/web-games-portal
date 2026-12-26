import { describe, expect, it } from 'vitest';
import { loadEnv, thumbnailStorageSettings } from '../src/common/env.js';

describe('worker env schema', () => {
  const required = {
    DATABASE_URL: 'postgresql://wgp:wgp@localhost:5432/wgp',
    REDIS_URL: 'redis://localhost:6379',
  };

  it('leaves Sentry unset with tracing off by default and accepts the same settings as the API', () => {
    expect(loadEnv(required)).toMatchObject({
      SENTRY_DSN: undefined,
      SENTRY_ENVIRONMENT: 'development',
      SENTRY_RELEASE: undefined,
      SENTRY_TRACES_SAMPLE_RATE: 0,
    });
    expect(
      loadEnv({
        ...required,
        SENTRY_DSN: 'https://publickey@o1.ingest.us.sentry.io/42',
        SENTRY_ENVIRONMENT: 'beta',
        SENTRY_RELEASE: '512c406',
        SENTRY_TRACES_SAMPLE_RATE: '0.25',
      }),
    ).toMatchObject({
      SENTRY_DSN: 'https://publickey@o1.ingest.us.sentry.io/42',
      SENTRY_ENVIRONMENT: 'beta',
      SENTRY_RELEASE: '512c406',
      SENTRY_TRACES_SAMPLE_RATE: 0.25,
    });
  });

  it('refuses a malformed Sentry DSN', () => {
    expect(() => loadEnv({ ...required, SENTRY_DSN: 'not a dsn' })).toThrow(
      /^Invalid environment variables[^\n]*\n {2}SENTRY_DSN: [^\n]*$/,
    );
  });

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

  it('leaves the Playgama Feed off when unset or empty and keeps on and off when set', () => {
    expect(loadEnv(required).PLAYGAMA_FEED).toBeUndefined();
    for (const value of ['', 'off', 'on']) {
      expect(loadEnv({ ...required, PLAYGAMA_FEED: value }).PLAYGAMA_FEED).toBe(value);
    }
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
    ['METRICS_PORT', '0'],
    ['METRICS_PORT', '65536'],
    ['METRICS_PORT', 'nine'],
  ])('refuses %s=%s', (name, value) => {
    expect(() => loadEnv({ ...required, [name]: value })).toThrow(`\n  ${name}: `);
  });

  it('keeps an IndexNow key of 8 to 128 letters, digits and dashes', () => {
    for (const key of ['abcd-123', 'A'.repeat(128)]) {
      expect(loadEnv({ ...required, INDEXNOW_KEY: key }).INDEXNOW_KEY).toBe(key);
    }
  });

  it('leaves metrics off without METRICS_PORT or with it empty, and keeps a port when set', () => {
    expect(loadEnv(required).METRICS_PORT).toBeUndefined();
    expect(loadEnv({ ...required, METRICS_PORT: '' }).METRICS_PORT).toBeUndefined();
    expect(loadEnv({ ...required, METRICS_PORT: '9464' }).METRICS_PORT).toBe(9464);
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
  it('leaves the GameDistribution Feed off when unset or empty and keeps on, off and its URLs when set', () => {
    expect(loadEnv(required)).toMatchObject({
      GAMEDISTRIBUTION_FEED: undefined,
      GAMEDISTRIBUTION_FEED_URL: undefined,
      GAMEDISTRIBUTION_GAME_ORIGIN: undefined,
    });
    expect(
      loadEnv({
        ...required,
        GAMEDISTRIBUTION_FEED: '',
        GAMEDISTRIBUTION_FEED_URL: '',
        GAMEDISTRIBUTION_GAME_ORIGIN: '',
      }),
    ).toMatchObject({ GAMEDISTRIBUTION_FEED: '', GAMEDISTRIBUTION_FEED_URL: '' });
    expect(loadEnv({ ...required, GAMEDISTRIBUTION_FEED: 'off' }).GAMEDISTRIBUTION_FEED).toBe(
      'off',
    );
    expect(
      loadEnv({
        ...required,
        GAMEDISTRIBUTION_FEED: 'on',
        SITE_URL: 'https://www.example.com',
        GAMEDISTRIBUTION_FEED_URL: 'http://127.0.0.1:3009/api/v2.0/rss/All/',
        GAMEDISTRIBUTION_GAME_ORIGIN: 'http://127.0.0.1:3009',
      }),
    ).toMatchObject({
      GAMEDISTRIBUTION_FEED: 'on',
      GAMEDISTRIBUTION_FEED_URL: 'http://127.0.0.1:3009/api/v2.0/rss/All/',
      GAMEDISTRIBUTION_GAME_ORIGIN: 'http://127.0.0.1:3009',
    });
  });

  it.each([undefined, ''])(
    'refuses to boot with GAMEDISTRIBUTION_FEED=on and SITE_URL %j, saying why',
    (siteUrl) => {
      expect(() =>
        loadEnv({ ...required, GAMEDISTRIBUTION_FEED: 'on', SITE_URL: siteUrl }),
      ).toThrow(
        /^Invalid environment variables[^\n]*\n {2}SITE_URL: [^\n]*SITE_URL must be set while GAMEDISTRIBUTION_FEED is on[^\n]*$/,
      );
    },
  );

  it.each([
    ['PLAYGAMA_FEED', 'yes'],
    ['PLAYGAMA_FEED', 'ON'],
    ['GAMEDISTRIBUTION_FEED', 'yes'],
    ['GAMEDISTRIBUTION_FEED', 'ON'],
    ['GAMEDISTRIBUTION_FEED_URL', 'ftp://catalog.api.gamedistribution.com/api/v2.0/rss/All/'],
    ['GAMEDISTRIBUTION_FEED_URL', 'catalog.api.gamedistribution.com/api/v2.0/rss/All/'],
    ['GAMEDISTRIBUTION_GAME_ORIGIN', 'html5.gamedistribution.com'],
  ])('refuses %s=%s', (name, value) => {
    expect(() => loadEnv({ ...required, [name]: value })).toThrow(`\n  ${name}: `);
  });

  describe('thumbnail storage', () => {
    const storage = {
      THUMBNAIL_STORAGE_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
      THUMBNAIL_STORAGE_BUCKET: 'thumbnails',
      THUMBNAIL_STORAGE_ACCESS_KEY_ID: 'access-key-id',
      THUMBNAIL_STORAGE_SECRET_ACCESS_KEY: 'secret-access-key',
    };

    it('leaves copying off without the storage settings, or with them empty', () => {
      expect(thumbnailStorageSettings(loadEnv(required))).toBeNull();
      const empty = Object.fromEntries(Object.keys(storage).map((name) => [name, '']));
      expect(thumbnailStorageSettings(loadEnv({ ...required, ...empty }))).toBeNull();
    });

    it('turns copying on with all four settings, in region auto unless one is set', () => {
      expect(thumbnailStorageSettings(loadEnv({ ...required, ...storage }))).toEqual({
        endpoint: 'https://account.r2.cloudflarestorage.com',
        bucket: 'thumbnails',
        accessKeyId: 'access-key-id',
        secretAccessKey: 'secret-access-key',
        region: 'auto',
      });
      expect(
        thumbnailStorageSettings(
          loadEnv({ ...required, ...storage, THUMBNAIL_STORAGE_REGION: 'us-east-1' }),
        )?.region,
      ).toBe('us-east-1');
    });

    it('refuses a partial set, naming each missing setting and never printing a value', () => {
      const partial = () =>
        loadEnv({
          ...required,
          THUMBNAIL_STORAGE_ENDPOINT: storage.THUMBNAIL_STORAGE_ENDPOINT,
          THUMBNAIL_STORAGE_SECRET_ACCESS_KEY: storage.THUMBNAIL_STORAGE_SECRET_ACCESS_KEY,
        });
      expect(partial).toThrow(
        /^Invalid environment variables[^\n]*\n {2}THUMBNAIL_STORAGE_BUCKET: [^\n]*\n {2}THUMBNAIL_STORAGE_ACCESS_KEY_ID: [^\n]*$/,
      );
      expect(partial).not.toThrow(/secret-access-key/);
    });

    it('refuses a storage endpoint that is not http(s)', () => {
      expect(() =>
        loadEnv({ ...required, ...storage, THUMBNAIL_STORAGE_ENDPOINT: 'r2.example.com' }),
      ).toThrow(/^Invalid environment variables[^\n]*\n {2}THUMBNAIL_STORAGE_ENDPOINT: [^\n]*$/);
    });
  });
});
