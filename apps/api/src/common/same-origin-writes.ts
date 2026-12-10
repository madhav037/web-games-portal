import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendError } from './error.filter.js';
import { AppError } from './errors.js';

const readMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

export function sameOriginWrites(siteOrigin: string) {
  return (request: IncomingMessage, response: ServerResponse, next: () => void): void => {
    const { origin, 'sec-fetch-site': fetchSite } = request.headers;
    const foreign =
      !readMethods.has(request.method ?? 'GET') &&
      ((origin !== undefined && origin !== siteOrigin) ||
        (fetchSite !== undefined && fetchSite !== 'same-origin'));
    if (!foreign) return next();
    sendError(response, new AppError('FORBIDDEN_ORIGIN', 'Writes are only accepted from the site'));
  };
}
