import { Body, Controller, Get, Logger, Module, Post, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, IsUrl, Max, Min, ValidateNested } from 'class-validator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Page } from '../src/common/page.js';
import { captureLogs } from '@wgp/observability/testing';
import { type StartedApi, startApi, webOrigin } from './start-api.js';

class SearchQuery {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit!: number;
}

class Thumbnail {
  @IsUrl()
  url!: string;
}

class CreateGameBody {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ValidateNested()
  @Type(() => Thumbnail)
  thumbnail!: Thumbnail;
}

@Controller('probe')
class ProbeController {
  private readonly logger = new Logger('Probe');

  @Get('log')
  log(): null {
    this.logger.log('probe served');
    return null;
  }

  @Get('item')
  item(): { name: string } {
    return { name: 'Mahjong Lines' };
  }

  @Get('list')
  list(): Page<{ name: string }> {
    return new Page([{ name: 'Tile Valley' }, { name: 'Backgammon' }], 'next-page');
  }

  @Get('search')
  search(@Query() query: SearchQuery): { limit: number } {
    return { limit: query.limit };
  }

  @Post('games')
  create(@Body() body: CreateGameBody): { title: string } {
    this.logger.log('game created');
    return { title: body.title };
  }

  @Get('boom')
  boom(): never {
    throw new Error('probe exploded in ProbeController internals');
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

describe('API request conventions', () => {
  let api: StartedApi;

  beforeAll(async () => {
    api = await startApi([ProbeModule]);
  });

  afterAll(async () => {
    await api?.stop();
  });

  describe('x-request-id', () => {
    it('echoes a valid incoming request ID', async () => {
      const response = await fetch(`${api.baseUrl}/v1/probe/item`, {
        headers: { 'x-request-id': 'trace-123:abc.DEF_9' },
      });

      expect(response.headers.get('x-request-id')).toBe('trace-123:abc.DEF_9');
    });

    it('generates a request ID when none is sent', async () => {
      const response = await fetch(`${api.baseUrl}/v1/probe/item`);

      expect(response.headers.get('x-request-id')).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    });

    it.each([
      ['too long', 'a'.repeat(129)],
      ['with forbidden characters', 'abc def<script>'],
    ])('replaces a request ID that is %s', async (_case, incoming) => {
      const response = await fetch(`${api.baseUrl}/v1/probe/item`, {
        headers: { 'x-request-id': incoming },
      });

      const requestId = response.headers.get('x-request-id');
      expect(requestId).not.toBe(incoming);
      expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('is set on unknown routes inside and outside /v1', async () => {
      for (const path of ['/v1/nope', '/nope']) {
        const response = await fetch(`${api.baseUrl}${path}`, {
          headers: { 'x-request-id': 'missing-route' },
        });

        expect(response.status).toBe(404);
        expect(response.headers.get('x-request-id')).toBe('missing-route');
      }
    });
  });

  describe('success envelope', () => {
    it('wraps plain data as { data } under /v1', async () => {
      const response = await fetch(`${api.baseUrl}/v1/probe/item`);

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ data: { name: 'Mahjong Lines' } });
    });

    it('wraps a list as { data, meta: { nextCursor } }', async () => {
      const response = await fetch(`${api.baseUrl}/v1/probe/list`);

      expect(await response.json()).toEqual({
        data: [{ name: 'Tile Valley' }, { name: 'Backgammon' }],
        meta: { nextCursor: 'next-page' },
      });
    });

    it('serves versioned routes only under /v1', async () => {
      const response = await fetch(`${api.baseUrl}/probe/item`);

      expect(response.status).toBe(404);
    });
  });

  describe('error envelope', () => {
    it.each(['/v1/nope?email=player@example.com', '/nope'])(
      'renders an unknown route %s as NOT_FOUND with the header request ID',
      async (path) => {
        const response = await fetch(`${api.baseUrl}${path}`, {
          headers: { 'x-request-id': 'unknown-route' },
        });

        expect(response.status).toBe(404);
        expect(response.headers.get('cache-control')).toBe('no-store');
        expect(await response.json()).toEqual({
          error: { code: 'NOT_FOUND', message: 'Not found', requestId: 'unknown-route' },
        });
      },
    );

    it('renders an unexpected exception as INTERNAL_ERROR without internals', async () => {
      const response = await fetch(`${api.baseUrl}/v1/probe/boom`);

      expect(response.status).toBe(500);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.json()).toEqual({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Internal server error',
          requestId: response.headers.get('x-request-id'),
        },
      });
    });
  });

  describe('logs', () => {
    it('writes JSON lines carrying the request ID of the request being served', async () => {
      const lines = await captureLogs(async () => {
        await fetch(`${api.baseUrl}/v1/probe/log`, { headers: { 'x-request-id': 'log-line' } });
      });

      expect(lines).toContainEqual(
        expect.objectContaining({ level: 'log', message: 'probe served', requestId: 'log-line' }),
      );
      expect(lines.every((line) => line.requestId === 'log-line')).toBe(true);
    });

    it('logs an unexpected exception with its name, stack and request ID, without its message', async () => {
      const lines = await captureLogs(async () => {
        await fetch(`${api.baseUrl}/v1/probe/boom`, { headers: { 'x-request-id': 'boom-1' } });
      });

      expect(lines).toEqual([
        expect.objectContaining({
          level: 'error',
          requestId: 'boom-1',
          error: 'Error',
          stack: expect.arrayContaining([expect.stringContaining('ProbeController.boom')]),
        }),
        expect.objectContaining({ context: 'Request', requestId: 'boom-1', status: 500 }),
      ]);
      expect(JSON.stringify(lines)).not.toContain('probe exploded');
    });

    it('keeps the query string, headers and client address out of log lines', async () => {
      const lines = await captureLogs(async () => {
        await fetch(`${api.baseUrl}/v1/probe/boom?email=player@example.com`, {
          headers: { 'user-agent': 'PlayerPhone/1.0', cookie: 'session=abc123' },
        });
      });

      const logged = JSON.stringify(lines);
      expect(lines).toHaveLength(2);
      for (const personal of ['player@example.com', 'PlayerPhone', 'abc123', '127.0.0.1']) {
        expect(logged).not.toContain(personal);
      }
    });
  });

  describe('request log lines', () => {
    it('writes exactly one line per finished request with its route template', async () => {
      const lines = await captureLogs(async () => {
        await fetch(`${api.baseUrl}/v1/probe/search?limit=5`, {
          headers: { 'x-request-id': 'request-line' },
        });
      });

      expect(lines).toEqual([
        {
          level: 'log',
          pid: process.pid,
          timestamp: expect.any(Number),
          context: 'Request',
          requestId: 'request-line',
          method: 'GET',
          route: '/v1/probe/search',
          status: 200,
          durationMs: expect.any(Number),
        },
      ]);
    });

    it('logs an unknown route as unmatched, without the email in its query string', async () => {
      const lines = await captureLogs(async () => {
        await fetch(`${api.baseUrl}/v1/nope?email=player@example.com`, {
          headers: { 'x-request-id': 'unmatched-line' },
        });
      });

      expect(lines).toEqual([
        expect.objectContaining({
          context: 'Request',
          requestId: 'unmatched-line',
          method: 'GET',
          route: 'unmatched',
          status: 404,
        }),
      ]);
      expect(JSON.stringify(lines)).not.toContain('example.com');
    });

    it('writes no request line for /health and /ready', async () => {
      const lines = await captureLogs(async () => {
        await fetch(`${api.baseUrl}/health`);
        await fetch(`${api.baseUrl}/ready`);
      });

      expect(lines.filter((line) => line.context === 'Request')).toEqual([]);
    });
  });

  describe('validation', () => {
    it('passes a valid query through, transformed to its DTO types', async () => {
      const response = await fetch(`${api.baseUrl}/v1/probe/search?limit=5`);

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ data: { limit: 5 } });
    });

    it('rejects an invalid query with VALIDATION_FAILED and one detail per field', async () => {
      const response = await fetch(`${api.baseUrl}/v1/probe/search?limit=500&sort=title`, {
        headers: { 'x-request-id': 'bad-query' },
      });

      expect(response.status).toBe(400);
      expect(response.headers.get('cache-control')).toBe('no-store');
      const body = (await response.json()) as { error: { details: unknown[] } };
      expect(body).toMatchObject({
        error: { code: 'VALIDATION_FAILED', message: 'Invalid request', requestId: 'bad-query' },
      });
      expect(body.error.details).toHaveLength(2);
      expect(body.error.details).toEqual(
        expect.arrayContaining([
          { field: 'limit', message: 'limit must not be greater than 100' },
          { field: 'sort', message: 'property sort should not exist' },
        ]),
      );
    });

    it('rejects an invalid body with one detail per field, including nested fields', async () => {
      const response = await fetch(`${api.baseUrl}/v1/probe/games`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: '', thumbnail: { url: 'not a url' } }),
      });

      expect(response.status).toBe(400);
      const body = (await response.json()) as { error: { details: unknown[] } };
      expect(body.error.details).toEqual([
        { field: 'title', message: 'title should not be empty' },
        { field: 'thumbnail.url', message: 'url must be a URL address' },
      ]);
    });

    it('keeps the request ID on log lines written after the body is parsed', async () => {
      const lines = await captureLogs(async () => {
        const response = await fetch(`${api.baseUrl}/v1/probe/games`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-request-id': 'post-body' },
          body: JSON.stringify({
            title: 'Golf Orbit',
            thumbnail: { url: 'https://example.com/a.png' },
          }),
        });
        expect(await response.json()).toEqual({ data: { title: 'Golf Orbit' } });
      });

      expect(lines).toEqual([
        expect.objectContaining({ message: 'game created', requestId: 'post-body' }),
        expect.objectContaining({ context: 'Request', requestId: 'post-body', status: 201 }),
      ]);
    });

    it('rejects an oversized body as VALIDATION_FAILED, keeping its 413 status', async () => {
      const response = await fetch(`${api.baseUrl}/v1/probe/games`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-request-id': 'too-big' },
        body: JSON.stringify({ title: 'x'.repeat(200_000) }),
      });

      expect(response.status).toBe(413);
      expect(await response.json()).toEqual({
        error: { code: 'VALIDATION_FAILED', message: 'Invalid request', requestId: 'too-big' },
      });
    });

    it('rejects a malformed JSON body as VALIDATION_FAILED', async () => {
      const response = await fetch(`${api.baseUrl}/v1/probe/games`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-request-id': 'bad-json' },
        body: '{"title":',
      });

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: { code: 'VALIDATION_FAILED', message: 'Invalid request', requestId: 'bad-json' },
      });
    });
  });

  describe('CORS', () => {
    it('allows the configured web origin and exposes the request ID', async () => {
      const response = await fetch(`${api.baseUrl}/v1/probe/item`, {
        headers: { origin: webOrigin },
      });

      expect(response.headers.get('access-control-allow-origin')).toBe(webOrigin);
      expect(response.headers.get('access-control-expose-headers')).toBe('x-request-id');
    });

    it('answers a preflight from the web origin, with a request ID', async () => {
      const response = await fetch(`${api.baseUrl}/v1/probe/games`, {
        method: 'OPTIONS',
        headers: {
          origin: webOrigin,
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'content-type',
        },
      });

      expect(response.status).toBe(204);
      expect(response.headers.get('access-control-allow-origin')).toBe(webOrigin);
      expect(response.headers.get('x-request-id')).toBeTruthy();
    });

    it('gives any other origin no CORS permission', async () => {
      const response = await fetch(`${api.baseUrl}/v1/probe/item`, {
        headers: { origin: 'https://evil.example' },
      });

      expect(response.headers.get('access-control-allow-origin')).toBeNull();
    });
  });
});
