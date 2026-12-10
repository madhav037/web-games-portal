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

  const base = {
    PORT: '3001',
    DATABASE_URL: 'postgresql://wgp:wgp@localhost:5432/wgp',
    REDIS_URL: 'redis://localhost:6379',
    WEB_ORIGIN: 'http://localhost:3000',
  };

  it('boots with the Resend settings left empty, pointing at the real Resend', () => {
    const env = loadEnv({ ...base, RESEND_API_KEY: '', RESEND_FROM: '', RESEND_BASE_URL: '' });

    expect(env.RESEND_BASE_URL).toBe('https://api.resend.com');
    expect(env.RESEND_API_KEY).toBeUndefined();
    expect(env.RESEND_FROM).toBeUndefined();
  });

  it('takes a Resend sender with or without a name, and refuses one without an address', () => {
    expect(loadEnv({ ...base, RESEND_FROM: 'playnest <hi@example.com>' }).RESEND_FROM).toBe(
      'playnest <hi@example.com>',
    );
    expect(loadEnv({ ...base, RESEND_FROM: 'hi@example.com' }).RESEND_FROM).toBe('hi@example.com');
    expect(() => loadEnv({ ...base, RESEND_FROM: 'playnest' })).toThrow(/RESEND_FROM/);
  });

  it('boots without Google settings, pointing at the real Google endpoints', () => {
    const env = loadEnv({ ...base, GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' });

    expect(env.GOOGLE_CLIENT_ID).toBeUndefined();
    expect(env.GOOGLE_CLIENT_SECRET).toBeUndefined();
    expect(env.GOOGLE_AUTHORIZATION_URL).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(env.GOOGLE_TOKEN_URL).toBe('https://oauth2.googleapis.com/token');
    expect(env.GOOGLE_USERINFO_URL).toBe('https://openidconnect.googleapis.com/v1/userinfo');
  });

  it('boots without an admin two-factor key, and refuses one that is not 32 bytes of base64', () => {
    expect(loadEnv({ ...base, ADMIN_TOTP_KEY: '' }).ADMIN_TOTP_KEY).toBeUndefined();
    const key = Buffer.alloc(32, 7).toString('base64');
    expect(loadEnv({ ...base, ADMIN_TOTP_KEY: key }).ADMIN_TOTP_KEY).toBe(key);
    expect(() => loadEnv({ ...base, ADMIN_TOTP_KEY: Buffer.alloc(16).toString('base64') })).toThrow(
      /ADMIN_TOTP_KEY/,
    );
  });

  it('takes Google endpoint overrides and refuses one that is not a URL', () => {
    const env = loadEnv({ ...base, GOOGLE_TOKEN_URL: 'http://127.0.0.1:3004/token' });

    expect(env.GOOGLE_TOKEN_URL).toBe('http://127.0.0.1:3004/token');
    expect(() => loadEnv({ ...base, GOOGLE_USERINFO_URL: 'not a url' })).toThrow(
      /GOOGLE_USERINFO_URL/,
    );
  });
});
