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

  const required = {
    PORT: '3001',
    DATABASE_URL: 'postgresql://wgp:wgp@localhost:5432/wgp',
    REDIS_URL: 'redis://localhost:6379',
    WEB_ORIGIN: 'http://localhost:3000',
  };

  it('leaves Sentry unset with tracing off by default', () => {
    expect(loadEnv(required)).toMatchObject({
      SENTRY_DSN: undefined,
      SENTRY_ENVIRONMENT: 'development',
      SENTRY_RELEASE: undefined,
      SENTRY_TRACES_SAMPLE_RATE: 0,
    });
  });

  it('accepts a Sentry DSN, environment, release and sample rate', () => {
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

  it.each([
    ['SENTRY_DSN', 'not a dsn'],
    ['SENTRY_DSN', 'https://o1.ingest.us.sentry.io/42'],
    ['SENTRY_DSN', 'https://public-key@o1.ingest.us.sentry.io/42'],
    ['SENTRY_TRACES_SAMPLE_RATE', '1.5'],
    ['SENTRY_TRACES_SAMPLE_RATE', 'half'],
  ])('refuses to boot with a malformed %s of %j', (name, value) => {
    expect(() => loadEnv({ ...required, [name]: value })).toThrow(
      new RegExp(`^Invalid environment variables[^\\n]*\\n {2}${name}: [^\\n]*$`),
    );
  });
});
