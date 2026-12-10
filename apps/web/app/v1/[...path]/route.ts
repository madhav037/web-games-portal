import { readApiBaseUrl } from '../../../lib/env';

const timeoutMs = 5000;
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

async function forward(request: Request): Promise<Response> {
  const { pathname, search } = new URL(request.url);
  const headers = pick(request.headers, requestHeaders);
  const ip = clientIp(request.headers);
  if (ip) headers.set('x-forwarded-for', ip);
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  try {
    const response = await fetch(
      new URL(pathname + search, readApiBaseUrl(process.env.API_BASE_URL)),
      {
        method: request.method,
        headers,
        body: hasBody ? await request.arrayBuffer() : undefined,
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
    console.error('Forwarding %s %s to the API failed', request.method, pathname, error);
    return Response.json(
      { error: { code: 'SERVICE_UNAVAILABLE', message: 'The API is unavailable', requestId: '' } },
      { status: 503 },
    );
  }
}

export { forward as DELETE, forward as GET, forward as PATCH, forward as POST, forward as PUT };
