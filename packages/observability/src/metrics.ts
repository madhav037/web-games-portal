import { createServer } from 'node:http';
import { collectDefaultMetrics, Registry } from 'prom-client';

export const metricNames = {
  httpRequests: 'wgp_http_requests_total',
  httpRequestDuration: 'wgp_http_request_duration_seconds',
  queueJobs: 'wgp_queue_jobs',
  queueDeadLetterJobs: 'wgp_queue_dead_letter_jobs',
  jobs: 'wgp_jobs_total',
  feedSyncRuns: 'wgp_feed_sync_runs_total',
  thumbnailCopies: 'wgp_thumbnail_copies_total',
  realtimeSockets: 'wgp_realtime_sockets',
  realtimeTicketsRefused: 'wgp_realtime_tickets_refused_total',
  realtimeEvents: 'wgp_realtime_events_total',
  friendActions: 'wgp_friend_actions_total',
  voiceSeats: 'wgp_voice_seats_total',
  chatReportsOldestOpen: 'wgp_chat_reports_oldest_open_seconds',
} as const;

export interface MetricsServer {
  close(): Promise<void>;
}

export function metricsRegistry(): Registry {
  const registry = new Registry();
  collectDefaultMetrics({ register: registry });
  return registry;
}

export async function startMetricsServer(port: number, registry: Registry): Promise<MetricsServer> {
  const server = createServer((request, response) => {
    if (request.method !== 'GET' || request.url !== '/metrics') {
      response.writeHead(404).end();
      return;
    }
    registry.metrics().then(
      (body) => response.writeHead(200, { 'content-type': registry.contentType }).end(body),
      () => response.writeHead(500).end(),
    );
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject).listen(port, () => resolve());
  });
  return {
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections();
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}

export class MetricsEndpoint {
  private server?: MetricsServer;

  constructor(
    private readonly port: number | undefined,
    readonly registry: Registry,
    private readonly logger: { log(line: Record<string, unknown>): void },
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.port) {
      this.logger.log({ metrics: 'off' });
      return;
    }
    this.server = await startMetricsServer(this.port, this.registry);
    this.logger.log({ metrics: 'on', port: this.port });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.server?.close();
  }
}
