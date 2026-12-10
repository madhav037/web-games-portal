import { captureLogs } from '@wgp/observability/testing';
import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/common/env.js';
import { startWorkerSentry } from '../src/worker.js';

describe('Sentry switched off in the worker', () => {
  it('says so in one start-up line', async () => {
    const lines = await captureLogs(async () => {
      startWorkerSentry(
        loadEnv({
          DATABASE_URL: 'postgresql://wgp:wgp@localhost:5432/wgp',
          REDIS_URL: 'redis://localhost:6379',
        }),
      );
    });

    expect(lines).toEqual([
      expect.objectContaining({ level: 'log', context: 'Sentry', sentry: 'off' }),
    ]);
  });
});
