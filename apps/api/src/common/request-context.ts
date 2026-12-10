import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { runWithRequestId } from '@wgp/observability';

export const requestIdHeader = 'x-request-id';

const requestIdPattern = /^[A-Za-z0-9._:-]{1,128}$/;

export function requestIdMiddleware(
  request: IncomingMessage,
  response: ServerResponse,
  next: () => void,
): void {
  const incoming = request.headers[requestIdHeader];
  const requestId =
    typeof incoming === 'string' && requestIdPattern.test(incoming) ? incoming : randomUUID();
  response.setHeader(requestIdHeader, requestId);
  runWithRequestId(requestId, next);
}

export function routeTemplate(request: IncomingMessage): string {
  const route = 'route' in request ? request.route : undefined;
  const path =
    typeof route === 'object' && route !== null && 'path' in route ? route.path : undefined;
  return typeof path === 'string' && !path.startsWith('*') ? path : 'unmatched';
}
