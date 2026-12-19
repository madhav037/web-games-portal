import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/common/env.js';
import { IceServersProvider, turnCredential } from '../src/modules/rooms/ice-servers.js';
import { TestClock } from './test-clock.js';

const secret = 'test-shared-secret';
const nonce = () => '0123456789abcdef';

const base = {
  PORT: '3001',
  DATABASE_URL: 'postgresql://wgp:wgp@localhost:5432/wgp',
  REDIS_URL: 'redis://localhost:6379',
  WEB_ORIGIN: 'http://localhost:3000',
};

const sharedSecret = {
  VOICE_TURN_PROVIDER: 'shared-secret',
  VOICE_TURN_URLS: 'turn:turn.test:3478?transport=udp, turns:turn.test:5349',
  VOICE_TURN_SHARED_SECRET: secret,
};

describe('TURN credentials (coturn use-auth-secret)', () => {
  it('signs <expiry>:<16 hex> with HMAC-SHA1 of the secret, ten minutes out', () => {
    const now = new Date('2026-12-10T12:00:00Z');

    const { username, credential } = turnCredential(secret, now, nonce);

    expect(username).toBe('1796904600:0123456789abcdef');
    expect(credential).toBe('vjBBDzWWO2yumt+J7qwNsvuD85s=');
    expect(Number(username.split(':')[0]) * 1000 - now.getTime()).toBe(10 * 60 * 1000);
  });

  it('puts nothing but the expiry and the random part in the username', () => {
    const { username } = turnCredential(secret, new Date(), nonce);

    expect(username).toMatch(/^\d+:[0-9a-f]{16}$/);
  });
});

describe('IceServersProvider', () => {
  it('gives the STUN URLs only, with policy all, while the TURN provider is none', () => {
    const env = loadEnv({ ...base, VOICE_STUN_URLS: 'stun:stun.test:3478,stuns:stun.test:5349' });

    expect(new IceServersProvider(env, new TestClock(), nonce).iceConfig()).toEqual({
      iceServers: [{ urls: ['stun:stun.test:3478', 'stuns:stun.test:5349'] }],
      iceTransportPolicy: 'all',
    });
  });

  it('gives no ICE servers at all by default', () => {
    expect(new IceServersProvider(loadEnv(base), new TestClock(), nonce).iceConfig()).toEqual({
      iceServers: [],
      iceTransportPolicy: 'all',
    });
  });

  it('adds the TURN URLs with fresh credentials and follows VOICE_ICE_POLICY with shared-secret', () => {
    const env = loadEnv({ ...base, ...sharedSecret, VOICE_ICE_POLICY: 'relay' });

    expect(new IceServersProvider(env, new TestClock(), nonce).iceConfig()).toEqual({
      iceServers: [
        {
          urls: ['turn:turn.test:3478?transport=udp', 'turns:turn.test:5349'],
          username: '1796904600:0123456789abcdef',
          credential: 'vjBBDzWWO2yumt+J7qwNsvuD85s=',
        },
      ],
      iceTransportPolicy: 'relay',
    });
  });
});

describe('Voice ICE env', () => {
  it('defaults to provider none, policy all and no STUN URLs', () => {
    const env = loadEnv({
      ...base,
      VOICE_STUN_URLS: '',
      VOICE_TURN_PROVIDER: '',
      VOICE_TURN_URLS: '',
      VOICE_TURN_SHARED_SECRET: '',
      VOICE_ICE_POLICY: '',
    });

    expect(env.VOICE_TURN_PROVIDER).toBe('none');
    expect(env.VOICE_ICE_POLICY).toBe('all');
    expect(env.VOICE_STUN_URLS).toEqual([]);
    expect(env.VOICE_TURN_URLS).toEqual([]);
  });

  it('refuses to start with shared-secret and no secret or no TURN URLs', () => {
    expect(() => loadEnv({ ...base, ...sharedSecret, VOICE_TURN_SHARED_SECRET: '' })).toThrow(
      /VOICE_TURN_SHARED_SECRET/,
    );
    expect(() => loadEnv({ ...base, ...sharedSecret, VOICE_TURN_URLS: '' })).toThrow(
      /VOICE_TURN_URLS/,
    );
  });

  it('refuses to start with policy relay and provider none', () => {
    expect(() => loadEnv({ ...base, VOICE_ICE_POLICY: 'relay' })).toThrow(/VOICE_ICE_POLICY/);
  });

  it('refuses URLs of the wrong scheme and unknown provider or policy values', () => {
    expect(() => loadEnv({ ...base, VOICE_STUN_URLS: 'turn:turn.test' })).toThrow(
      /VOICE_STUN_URLS/,
    );
    expect(() =>
      loadEnv({ ...base, ...sharedSecret, VOICE_TURN_URLS: 'stun:stun.test:3478' }),
    ).toThrow(/VOICE_TURN_URLS/);
    expect(() => loadEnv({ ...base, VOICE_TURN_PROVIDER: 'cloudflare' })).toThrow(
      /VOICE_TURN_PROVIDER/,
    );
    expect(() => loadEnv({ ...base, VOICE_ICE_POLICY: 'direct' })).toThrow(/VOICE_ICE_POLICY/);
  });

  it('never prints the shared secret when it refuses to start', () => {
    expect(() =>
      loadEnv({ ...base, ...sharedSecret, VOICE_TURN_URLS: 'http://bad', VOICE_ICE_POLICY: 'x' }),
    ).toThrow(/^(?![\s\S]*test-shared-secret)/);
  });
});
