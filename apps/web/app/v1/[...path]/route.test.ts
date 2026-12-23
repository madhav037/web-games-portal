import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from './route';

const chunkBytes = 64 * 1024;

function streamOf(totalBytes: number): { body: ReadableStream<Uint8Array>; pulled: () => number } {
  let sent = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= totalBytes) return controller.close();
      const size = Math.min(chunkBytes, totalBytes - sent);
      sent += size;
      controller.enqueue(new Uint8Array(size).fill(97));
    },
  });
  return { body, pulled: () => sent };
}

function post(body: ReadableStream<Uint8Array> | string): Request {
  return new Request('http://localhost:3000/v1/events', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
    body,
    duplex: 'half',
  } as RequestInit);
}

describe('the /v1 proxy to the API', () => {
  let forwarded: { url: string; body: ArrayBuffer | undefined }[];

  beforeEach(() => {
    forwarded = [];
    vi.stubEnv('API_BASE_URL', 'http://api.test');
    vi.stubGlobal('fetch', async (url: URL, init?: RequestInit) => {
      forwarded.push({ url: url.href, body: init?.body as ArrayBuffer | undefined });
      return new Response(null, { status: 202 });
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('forwards a body the API accepts unchanged', async () => {
    const body = JSON.stringify({ events: [{ type: 'play_start', gameSlug: 'golf-orbit' }] });

    const response = await POST(post(body));

    expect(response.status).toBe(202);
    expect(forwarded).toHaveLength(1);
    expect(forwarded[0]?.url).toBe('http://api.test/v1/events');
    expect(new TextDecoder().decode(forwarded[0]?.body)).toBe(body);
  });

  it('refuses a body larger than the API accepts with 413, without reading it all or forwarding it', async () => {
    const huge = streamOf(20 * 1024 * 1024);

    const response = await POST(post(huge.body));

    expect(response.status).toBe(413);
    const requestId = response.headers.get('x-request-id');
    expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(await response.json()).toEqual({
      error: { code: 'VALIDATION_FAILED', message: 'Invalid request', requestId },
    });
    expect(forwarded).toHaveLength(0);
    expect(huge.pulled()).toBeLessThanOrEqual(100 * 1024 + 2 * chunkBytes);
  });

  it('refuses a body whose declared length is too large before reading any of it', async () => {
    const huge = streamOf(20 * 1024 * 1024);
    const request = post(huge.body);
    request.headers.set('content-length', String(20 * 1024 * 1024));

    const response = await POST(request);

    expect(response.status).toBe(413);
    expect(forwarded).toHaveLength(0);
    expect(huge.pulled()).toBeLessThanOrEqual(chunkBytes);
  });

  it('answers 503 with the request id the visitor sent when the API does not answer, and forwards that id', async () => {
    const sentIds: (string | null)[] = [];
    vi.stubGlobal('fetch', async (_url: URL, init?: RequestInit) => {
      sentIds.push(new Headers(init?.headers).get('x-request-id'));
      throw new TypeError('fetch failed');
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const request = post('{}');
    request.headers.set('x-request-id', 'visitor-id-1');

    const response = await POST(request);

    expect(response.status).toBe(503);
    expect(response.headers.get('x-request-id')).toBe('visitor-id-1');
    expect(await response.json()).toEqual({
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'The API is unavailable',
        requestId: 'visitor-id-1',
      },
    });
    expect(sentIds).toEqual(['visitor-id-1']);
  });

  it('gives a request without a usable id a fresh one before forwarding it to the API', async () => {
    const sentIds: (string | null)[] = [];
    vi.stubGlobal('fetch', async (_url: URL, init?: RequestInit) => {
      sentIds.push(new Headers(init?.headers).get('x-request-id'));
      return new Response(null, { status: 202 });
    });
    const request = post('{}');
    request.headers.set('x-request-id', 'not a valid id');

    await POST(request);

    expect(sentIds[0]).toMatch(/^[0-9a-f-]{36}$/);
  });
});
