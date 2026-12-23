import { readApiBaseUrl } from '../../../lib/env';

const timeoutMs = 5000;
const requestIdPattern = /^[A-Za-z0-9._:-]{1,128}$/;
const apiBodyLimitBytes = 100 * 1024;
const requestHeaders = [
  'accept',
  'content-type',
  'cookie',
  'origin',
  'sec-fetch-site',
  'x-request-id',
];
const responseHeaders = ['cache-control', 'content-type', 'location', 'x-request-id'];

function pick(from: Headers, names: string[]): Headers {
  const picked = new Headers();
  for (const name of names) {
    const value = from.get(name);
    if (value) picked.set(name, value);
  }
  return picked;
}

function clientIp(headers: Headers): string | undefined {
  // shortcut: trusts the client IP headers the visitor's request arrives with, set them only from the Cloudflare or proxy hop at the hosting decision (T9/T16)
  return headers.get('cf-connecting-ip') ?? headers.get('x-forwarded-for')?.split(',')[0]?.trim();
}

async function readBody(request: Request): Promise<Uint8Array<ArrayBuffer> | 'too large'> {
  if (Number(request.headers.get('content-length')) > apiBodyLimitBytes) return 'too large';
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for (let read = await reader?.read(); read && !read.done; read = await reader?.read()) {
    bytes += read.value.byteLength;
    if (bytes > apiBodyLimitBytes) {
      await reader?.cancel();
      return 'too large';
    }
    chunks.push(read.value);
  }
  const body = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

function requestIdOf(headers: Headers): string {
  const incoming = headers.get('x-request-id');
  return incoming && requestIdPattern.test(incoming) ? incoming : crypto.randomUUID();
}

function errorResponse(status: number, code: string, message: string, requestId: string) {
  return Response.json(
    { error: { code, message, requestId } },
    { status, headers: { 'x-request-id': requestId } },
  );
}

async function forward(request: Request): Promise<Response> {
  const { pathname, search } = new URL(request.url);
  const headers = pick(request.headers, requestHeaders);
  const requestId = requestIdOf(request.headers);
  headers.set('x-request-id', requestId);
  const ip = clientIp(request.headers);
  if (ip) headers.set('x-forwarded-for', ip);
  try {
    const body =
      request.method !== 'GET' && request.method !== 'HEAD' ? await readBody(request) : undefined;
    if (body === 'too large') {
      return errorResponse(413, 'VALIDATION_FAILED', 'Invalid request', requestId);
    }
    const response = await fetch(
      new URL(pathname + search, readApiBaseUrl(process.env.API_BASE_URL)),
      {
        method: request.method,
        headers,
        body,
        cache: 'no-store',
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      },
    );
    const answerHeaders = pick(response.headers, responseHeaders);
    for (const cookie of response.headers.getSetCookie())
      answerHeaders.append('set-cookie', cookie);
    return new Response(response.body, { status: response.status, headers: answerHeaders });
  } catch (error) {
    console.error(
      'Forwarding %s %s to the API failed (request %s)',
      request.method,
      pathname,
      requestId,
      error,
    );
    return errorResponse(503, 'SERVICE_UNAVAILABLE', 'The API is unavailable', requestId);
  }
}

export { forward as DELETE, forward as GET, forward as PATCH, forward as POST, forward as PUT };
