import type { IncomingMessage, ServerResponse } from 'node:http';
import { Counter, Histogram, metricNames, type Registry } from '@wgp/observability';
import { routeTemplate } from './request-context.js';

export function requestMetricsMiddleware(registry: Registry) {
  const requests = new Counter({
    name: metricNames.httpRequests,
    help: 'HTTP requests answered, by method, route template and status',
    labelNames: ['method', 'route', 'status'],
    registers: [registry],
  });
  const duration = new Histogram({
    name: metricNames.httpRequestDuration,
    help: 'HTTP request duration in seconds, by method and route template',
    labelNames: ['method', 'route'],
    registers: [registry],
  });
  return (request: IncomingMessage, response: ServerResponse, next: () => void): void => {
    const stopTimer = duration.startTimer();
    response.once('finish', () => {
      const labels = { method: request.method ?? 'unknown', route: routeTemplate(request) };
      stopTimer(labels);
      requests.inc({ ...labels, status: response.statusCode });
    });
    next();
  };
}
