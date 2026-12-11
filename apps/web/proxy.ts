import { type NextRequest, NextResponse } from 'next/server';
import { readIndexNowKey } from './lib/env';
import { pathHeader } from './lib/game-path';

export function proxy(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  const key = readIndexNowKey(process.env.INDEXNOW_KEY);
  if (key && pathname === `/${key}.txt`) {
    return new NextResponse(key, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
  if (!pathname.startsWith('/game/') && !pathname.startsWith('/games-like/')) {
    return NextResponse.next();
  }
  const headers = new Headers(request.headers);
  headers.set(pathHeader, pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ['/game/:slug', '/games-like/:slug', '/:file.txt'] };
