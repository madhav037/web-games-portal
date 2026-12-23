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
    expect(await response.json()).toEqual({
      error: { code: 'VALIDATION_FAILED', message: 'Invalid request', requestId: '' },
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
});
