import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/env.js';

function thrownLines(run: () => unknown): string[] {
  try {
    run();
  } catch (error) {
    return error instanceof Error ? error.message.split('\n') : [];
  }
  throw new Error('expected a throw');
}

const base = {
  PORT: '3008',
  REDIS_URL: 'redis://localhost:6379',
  WEB_ORIGIN: 'http://localhost:3000',
};

describe('realtime env schema', () => {
  it('reads the port, Redis, the web origin and an optional metrics port', () => {
    expect(loadEnv(base)).toMatchObject({ ...base, PORT: 3008, METRICS_PORT: undefined });
    expect(loadEnv({ ...base, METRICS_PORT: '9464' }).METRICS_PORT).toBe(9464);
  });

  it.each([
    ['PORT', undefined],
    ['PORT', 'nine'],
    ['REDIS_URL', undefined],
    ['REDIS_URL', 'http://localhost:6379'],
    ['WEB_ORIGIN', undefined],
    ['WEB_ORIGIN', 'localhost:3000'],
    ['METRICS_PORT', '70000'],
  ])('refuses to boot with %s of %j', (name, value) => {
    const [first, second] = thrownLines(() => loadEnv({ ...base, [name]: value }));
    expect(first?.startsWith('Invalid environment variables')).toBe(true);
    expect(second?.startsWith(`  ${name}: `)).toBe(true);
  });
});
