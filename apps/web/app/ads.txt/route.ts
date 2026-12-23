import { adsenseClient } from '../../lib/ads';

const cacheControl = 'public, max-age=0, must-revalidate';

export function GET(): Response {
  if (!adsenseClient) {
    return new Response('Not found', { status: 404, headers: { 'cache-control': cacheControl } });
  }
  return new Response(
    `google.com, ${adsenseClient.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0\n`,
    { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': cacheControl } },
  );
}
