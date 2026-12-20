import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  type FakeCloudflareTurn,
  startFakeCloudflareTurn,
} from '../../../infra/ci/fake-cloudflare-turn.mjs';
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
  it('gives the STUN URLs only, with policy all, while the TURN provider is none', async () => {
    const env = loadEnv({ ...base, VOICE_STUN_URLS: 'stun:stun.test:3478,stuns:stun.test:5349' });

    expect(await new IceServersProvider(env, new TestClock(), nonce).iceConfig()).toEqual({
      iceServers: [{ urls: ['stun:stun.test:3478', 'stuns:stun.test:5349'] }],
      iceTransportPolicy: 'all',
    });
  });

  it('gives no ICE servers at all by default', async () => {
    expect(await new IceServersProvider(loadEnv(base), new TestClock(), nonce).iceConfig()).toEqual(
      {
        iceServers: [],
        iceTransportPolicy: 'all',
      },
    );
  });

  it('adds the TURN URLs with fresh credentials and follows VOICE_ICE_POLICY with shared-secret', async () => {
    const env = loadEnv({ ...base, ...sharedSecret, VOICE_ICE_POLICY: 'relay' });

    expect(await new IceServersProvider(env, new TestClock(), nonce).iceConfig()).toEqual({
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

describe('IceServersProvider with Cloudflare Realtime TURN', () => {
  let fake: FakeCloudflareTurn;

  beforeAll(async () => {
    fake = await startFakeCloudflareTurn();
  });

  afterAll(async () => {
    await fake.stop();
  });

  const cloudflareEnv = (extra: Record<string, string> = {}) =>
    loadEnv({
      ...base,
      VOICE_STUN_URLS: 'stun:stun.cloudflare.com:3478',
      VOICE_TURN_PROVIDER: 'cloudflare',
      VOICE_TURN_KEY_ID: fake.keyId,
      VOICE_TURN_API_TOKEN: fake.apiToken,
      VOICE_TURN_API_URL: fake.url,
      ...extra,
    });

  const provider = (env = cloudflareEnv(), timeoutMs?: number) =>
    new IceServersProvider(env, new TestClock(), nonce, timeoutMs);

  it('asks Cloudflare for a 10-minute credential with the key and token and returns its TURN servers', async () => {
    const before = fake.requests.length;

    const config = await provider(cloudflareEnv({ VOICE_ICE_POLICY: 'relay' })).iceConfig();

    expect(fake.requests.slice(before)).toEqual([
      { keyId: fake.keyId, authorization: `Bearer ${fake.apiToken}`, body: { ttl: 600 } },
    ]);
    expect(config.iceTransportPolicy).toBe('relay');
    expect(config.iceServers).toEqual([
      { urls: ['stun:stun.cloudflare.com:3478'] },
      {
        urls: [
          'turn:turn.cloudflare.com:3478?transport=udp',
          'turn:turn.cloudflare.com:3478?transport=tcp',
          'turns:turn.cloudflare.com:5349?transport=tcp',
          'turns:turn.cloudflare.com:443?transport=tcp',
        ],
        username: expect.stringMatching(/^fake-username-\d+$/) as unknown,
        credential: expect.stringMatching(/^fake-credential-\d+$/) as unknown,
      },
    ]);
  });

  it('asks again for every seat', async () => {
    const before = fake.requests.length;

    const first = await provider().iceConfig();
    const second = await provider().iceConfig();

    expect(fake.requests.length - before).toBe(2);
    expect(first.iceServers[1]?.username).not.toBe(second.iceServers[1]?.username);
  });

  it('falls back to STUN only when Cloudflare answers an error', async () => {
    fake.failNext(500);

    expect(await provider().iceConfig()).toEqual({
      iceServers: [{ urls: ['stun:stun.cloudflare.com:3478'] }],
      iceTransportPolicy: 'all',
    });
  });

  it('falls back to STUN only when Cloudflare refuses the token', async () => {
    const env = cloudflareEnv({ VOICE_TURN_API_TOKEN: 'wrong-token' });

    expect((await provider(env).iceConfig()).iceServers).toEqual([
      { urls: ['stun:stun.cloudflare.com:3478'] },
    ]);
  });

  it('falls back to STUN only when the answer has no TURN credential', async () => {
    fake.failNext(201, { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478'] }] });
    fake.failNext(201, 'not json');

    expect((await provider().iceConfig()).iceServers).toEqual([
      { urls: ['stun:stun.cloudflare.com:3478'] },
    ]);
    expect((await provider().iceConfig()).iceServers).toEqual([
      { urls: ['stun:stun.cloudflare.com:3478'] },
    ]);
  });

  it('falls back to STUN only when Cloudflare does not answer in time', async () => {
    fake.delay(500);
    try {
      expect((await provider(cloudflareEnv(), 50).iceConfig()).iceServers).toEqual([
        { urls: ['stun:stun.cloudflare.com:3478'] },
      ]);
    } finally {
      fake.delay(0);
    }
  });

  it('falls back to STUN only when Cloudflare cannot be reached', async () => {
    const env = cloudflareEnv({ VOICE_TURN_API_URL: 'http://127.0.0.1:1' });

    expect((await provider(env).iceConfig()).iceServers).toEqual([
      { urls: ['stun:stun.cloudflare.com:3478'] },
    ]);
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

  it('refuses to start with cloudflare and no key ID or no API token', () => {
    const cloudflare = {
      VOICE_TURN_PROVIDER: 'cloudflare',
      VOICE_TURN_KEY_ID: 'test-key-id',
      VOICE_TURN_API_TOKEN: 'test-api-token',
    };

    expect(loadEnv({ ...base, ...cloudflare }).VOICE_TURN_API_URL).toBe(
      'https://rtc.live.cloudflare.com',
    );
    expect(() => loadEnv({ ...base, ...cloudflare, VOICE_TURN_KEY_ID: '' })).toThrow(
      /VOICE_TURN_KEY_ID/,
    );
    expect(() => loadEnv({ ...base, ...cloudflare, VOICE_TURN_API_TOKEN: '' })).toThrow(
      /VOICE_TURN_API_TOKEN/,
    );
    expect(() =>
      loadEnv({ ...base, ...cloudflare, VOICE_TURN_KEY_ID: '', VOICE_ICE_POLICY: 'x' }),
    ).toThrow(/^(?![\s\S]*test-api-token)/);
    expect(loadEnv({ ...base, ...cloudflare, VOICE_ICE_POLICY: 'relay' }).VOICE_ICE_POLICY).toBe(
      'relay',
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
    expect(() => loadEnv({ ...base, VOICE_TURN_PROVIDER: 'twilio' })).toThrow(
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
