export interface FeedSyncPayloadV1 {
  version: 1;
  feedName: string;
}

export interface CachePurgePayloadV1 {
  version: 1;
  gameSlugs: string[];
}

export interface HealthCheckPayloadV1 {
  version: 1;
  feedName: string;
}

export interface ReportedGamesCheckPayloadV1 {
  version: 1;
}

export interface JobPayloads {
  'feed-sync': FeedSyncPayloadV1;
  'cache-purge': CachePurgePayloadV1;
  'health-check': HealthCheckPayloadV1;
  'reported-games-check': ReportedGamesCheckPayloadV1;
}

export type JobName = keyof JobPayloads;

export interface DeadLetter<N extends JobName = JobName> {
  payload: JobPayloads[N];
  lastError: string;
  attempts: number;
}

export type JobProcessor<N extends JobName> = (payload: JobPayloads[N]) => Promise<void>;

export interface JobQueue {
  add<N extends JobName>(name: N, payload: JobPayloads[N]): Promise<string>;
  schedule<N extends JobName>(
    name: N,
    payload: JobPayloads[N],
    cron: string,
    key: string,
  ): Promise<void>;
  unschedule(name: JobName, key: string): Promise<void>;
  process<N extends JobName>(name: N, processor: JobProcessor<N>): void;
  close(): Promise<void>;
}
