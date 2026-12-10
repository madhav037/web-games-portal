import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { IncomingHttpHeaders, IncomingMessage } from 'node:http';
import { Env } from './env.js';
import { AppError } from './errors.js';

const sameSiteFetches = new Set(['same-origin', 'none']);

export function isSameSiteWrite(headers: IncomingHttpHeaders, siteOrigin: string): boolean {
  const fetchSite = headers['sec-fetch-site'];
  if (fetchSite !== undefined && !sameSiteFetches.has(fetchSite)) return false;
  return headers.origin === undefined || headers.origin === siteOrigin;
}

@Injectable()
export class SameSiteWriteGuard implements CanActivate {
  private readonly siteOrigin: string;

  constructor(env: Env) {
    this.siteOrigin = new URL(env.WEB_ORIGIN).origin;
  }

  canActivate(context: ExecutionContext): true {
    const { headers } = context.switchToHttp().getRequest<IncomingMessage>();
    if (!isSameSiteWrite(headers, this.siteOrigin)) {
      throw new AppError('FORBIDDEN_ORIGIN', 'Writes are accepted from this site only');
    }
    return true;
  }
}
