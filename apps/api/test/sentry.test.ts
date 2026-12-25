import {
  Controller,
  Get,
  Headers,
  HttpException,
  HttpStatus,
  Module,
  Param,
  Query,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, Max } from 'class-validator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { captureLogs, type FakeSentry, startFakeSentry } from '@wgp/observability/testing';
import { type StartedApi, startApi } from './start-api.js';

class LimitQuery {
  @Type(() => Number)
  @IsInt()
  @Max(10)
  limit!: number;
}

@Controller('probe')
class ProbeController {
  @Get('boom/:kind')
  boom(@Param('kind') kind: string, @Headers('x-probe-player') player: string): never {
    throw new Error(`probe exploded on ${kind} for ${player}`);
  }

  @Get('busy')
  busy(): never {
    throw new HttpException('Too many requests', HttpStatus.TOO_MANY_REQUESTS);
  }

  @Get('search')
  search(@Query() query: LimitQuery): LimitQuery {
    return query;
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

describe('Sentry error reporting', () => {
  let sentry: FakeSentry;
  let api: StartedApi;

  beforeAll(async () => {
    sentry = await startFakeSentry();
    api = await startApi([ProbeModule], {
      env: {
        SENTRY_DSN: sentry.dsn,
        SENTRY_ENVIRONMENT: 'test',
        SENTRY_RELEASE: 'release-sha-1',
      },
    });
  });

  afterAll(async () => {
    await api?.stop();
    await sentry?.stop();
  });

  it('answers 404, validation errors and 429 without reporting them, then reports exactly one unexpected error, scrubbed', async () => {
    const expected = [
      [`${api.baseUrl}/v1/nope`, 404],
      [`${api.baseUrl}/v1/probe/search?limit=500`, 400],
      [`${api.baseUrl}/v1/probe/busy`, 429],
    ] as const;
    for (const [url, status] of expected) {
      expect((await fetch(url)).status).toBe(status);
    }

    const response = await fetch(
      `${api.baseUrl}/v1/probe/boom/tiles?token=link-secret&email=player%40example.com`,
      {
        headers: {
          cookie: 'wgp_session=cookie-secret',
          authorization: 'Bearer auth-secret',
          'x-forwarded-for': '203.0.113.7',
          'x-probe-player': 'player@example.com',
        },
      },
    );
    const requestId = response.headers.get('x-request-id');

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error', requestId },
    });

    const event = await sentry.waitForEvent((sent) => sent.tags?.requestId === requestId);
    expect(event).toMatchObject({
      release: 'release-sha-1',
      environment: 'test',
      tags: { requestId, method: 'GET', route: '/v1/probe/boom/:kind', app: 'api' },
      exception: { values: [{ value: 'probe exploded on tiles for [email]' }] },
    });

    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(await sentry.events()).toHaveLength(1);
    const sent = JSON.stringify(await sentry.envelopes());
    for (const secret of [
      'cookie-secret',
      'auth-secret',
      'link-secret',
      'token=',
      'example.com',
      '203.0.113.7',
    ]) {
      expect(sent).not.toContain(secret);
    }
  });

  it('logs an unexpected error by name and route, without its message or the address asked for', async () => {
    const lines = await captureLogs(async () => {
      const response = await fetch(`${api.baseUrl}/v1/probe/boom/tiles?token=link-secret`, {
        headers: { 'x-probe-player': 'player@example.com' },
      });
      expect(response.status).toBe(500);
    });

    const logged = lines.filter((line) => line.context === 'ErrorFilter');
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatchObject({
      level: 'error',
      requestId: expect.any(String),
      error: 'Error',
      method: 'GET',
      route: '/v1/probe/boom/:kind',
      stack: expect.arrayContaining([expect.stringMatching(/^at /)]),
    });
    expect(JSON.stringify(lines)).not.toMatch(/example\.com|link-secret|probe exploded|tiles/);
  });
});
