import type { IncomingMessage } from 'node:http';

export function clientIp(request: IncomingMessage): string {
  const forwarded = request.headers['x-forwarded-for'];
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim();
  // shortcut: trusts x-forwarded-for from any caller because only web reaches the API today, restrict it to the web and Cloudflare hops at the hosting decision (T9/T16)
  return first || request.socket.remoteAddress || 'unknown';
}
