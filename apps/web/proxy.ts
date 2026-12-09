import { type NextRequest, NextResponse } from 'next/server';
import { readIndexNowKey } from './lib/env';

export function proxy(request: NextRequest): NextResponse {
  const key = readIndexNowKey(process.env.INDEXNOW_KEY);
  if (key && request.nextUrl.pathname === `/${key}.txt`) {
    return new NextResponse(key, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
  return NextResponse.next();
}

export const config = { matcher: '/:file.txt' };
