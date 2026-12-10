import { Controller, Get, Module } from '@nestjs/common';
import { afterAll, describe, expect, it } from 'vitest';
import { startApiSentry } from '../src/app.js';
import { captureLogs } from '@wgp/observability/testing';
import { type StartedApi, startApi, testEnv } from './start-api.js';

@Controller('probe')
class ProbeController {
  @Get('boom')
  boom(): never {
    throw new Error('probe exploded');
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

describe('Sentry switched off', () => {
  let api: StartedApi | undefined;

  afterAll(async () => {
    await api?.stop();
  });

  it('says so in one start-up line', async () => {
    const lines = await captureLogs(async () => {
      startApiSentry(testEnv('postgresql://localhost/wgp', 'redis://localhost:6379'));
    });

    expect(lines).toEqual([expect.objectContaining({ level: 'log', sentry: 'off' })]);
  });

  it('still starts and renders the usual 500 without a DSN', async () => {
    api = await startApi([ProbeModule]);

    const response = await fetch(`${api.baseUrl}/v1/probe/boom`);

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
        requestId: response.headers.get('x-request-id'),
      },
    });
  }, 60_000);
});
