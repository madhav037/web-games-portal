import { type NextRequest, NextResponse } from 'next/server';
import { pathHeader } from './lib/game-path';

export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set(pathHeader, request.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: '/game/:slug' };
