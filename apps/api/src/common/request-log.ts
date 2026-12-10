import { Logger } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { requestIdHeader, routeTemplate } from './request-context.js';

const logger = new Logger('Request');
const probeRoutes = new Set(['/health', '/ready']);

export function requestLogMiddleware(
  request: IncomingMessage,
  response: ServerResponse,
  next: () => void,
): void {
  const started = performance.now();
  response.once('finish', () => {
    const route = routeTemplate(request);
    if (probeRoutes.has(route)) return;
    logger.log({
      requestId: response.getHeader(requestIdHeader),
      method: request.method,
      route,
      status: response.statusCode,
      durationMs: Math.round(performance.now() - started),
    });
  });
  next();
}
