import { createHash, timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';
import { catalogTag, gameTag } from '../../../lib/api';
import { readRevalidateSecret } from '../../../lib/env';

const maxLeftGames = 1000;
const maxSlugLength = 200;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function sha256(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

function bearerMatches(authorization: string | null, secret: string): boolean {
  return timingSafeEqual(sha256(authorization ?? ''), sha256(`Bearer ${secret}`));
}

function isSlug(value: unknown): value is string {
  return typeof value === 'string' && value.length <= maxSlugLength && slugPattern.test(value);
}

function readLeftGameSlugs(body: string): string[] | null {
  if (!body) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
  const slugs: unknown = 'leftGameSlugs' in parsed ? parsed.leftGameSlugs : [];
  if (!Array.isArray(slugs) || slugs.length > maxLeftGames || !slugs.every(isSlug)) return null;
  return slugs;
}

export async function POST(request: Request): Promise<Response> {
  const secret = readRevalidateSecret(process.env.REVALIDATE_SECRET);
  if (!secret || !bearerMatches(request.headers.get('authorization'), secret)) {
    return new Response(null, { status: 401, headers: { 'www-authenticate': 'Bearer' } });
  }
  const leftGameSlugs = readLeftGameSlugs(await request.text());
  if (!leftGameSlugs) return new Response(null, { status: 400 });
  revalidateTag(catalogTag, 'max');
  for (const slug of leftGameSlugs) revalidateTag(gameTag(slug), { expire: 0 });
  return Response.json({ revalidated: true });
}
