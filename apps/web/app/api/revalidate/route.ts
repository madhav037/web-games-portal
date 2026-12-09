import { createHash, timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';
import { catalogTag } from '../../../lib/api';
import { readRevalidateSecret } from '../../../lib/env';

function sha256(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

function bearerMatches(authorization: string | null, secret: string): boolean {
  return timingSafeEqual(sha256(authorization ?? ''), sha256(`Bearer ${secret}`));
}

export function POST(request: Request): Response {
  const secret = readRevalidateSecret(process.env.REVALIDATE_SECRET);
  if (!secret || !bearerMatches(request.headers.get('authorization'), secret)) {
    return new Response(null, { status: 401, headers: { 'www-authenticate': 'Bearer' } });
  }
  revalidateTag(catalogTag, 'max');
  return Response.json({ revalidated: true });
}
