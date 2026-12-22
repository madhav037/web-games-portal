export interface FeedSyncPayloadV1 {
  version: 1;
  feedName: string;
}

export interface CachePurgePayloadV1 {
  version: 1;
  gameSlugs: string[];
}

export type PlayEventType = 'play_start' | 'play_time';

export type PlaySource = 'swipe';

export interface PlayEvent {
  type: PlayEventType;
  gameSlug: string;
  viewId: string;
  seq: number;
  durationMs?: number;
  source?: PlaySource;
}

export interface PlayEventsPayloadV1 {
  version: 1;
  receivedAt: string;
  events: PlayEvent[];
}

export interface StatsRollupPayloadV1 {
  version: 1;
}

export interface SiteStatsRollupPayloadV1 {
  version: 1;
}

export interface HealthCheckPayloadV1 {
  version: 1;
  feedName: string;
}

export interface PlayEventsRetentionPayloadV1 {
  version: 1;
}

export interface ChatRetentionPayloadV1 {
  version: 1;
}

export interface ReportedGamesCheckPayloadV1 {
  version: 1;
}

export interface ThumbnailsPayloadV1 {
  version: 1;
  feedName: string;
}

export interface JobPayloads {
  'feed-sync': FeedSyncPayloadV1;
  'cache-purge': CachePurgePayloadV1;
  'play-events': PlayEventsPayloadV1;
  'stats-rollup': StatsRollupPayloadV1;
  'site-stats-rollup': SiteStatsRollupPayloadV1;
  'play-events-retention': PlayEventsRetentionPayloadV1;
  'chat-retention': ChatRetentionPayloadV1;
  'health-check': HealthCheckPayloadV1;
  'reported-games-check': ReportedGamesCheckPayloadV1;
  thumbnails: ThumbnailsPayloadV1;
}

export type JobName = keyof JobPayloads;

export const jobNames = Object.keys({
  'feed-sync': true,
  'cache-purge': true,
  'play-events': true,
  'stats-rollup': true,
  'site-stats-rollup': true,
  'play-events-retention': true,
  'chat-retention': true,
  'health-check': true,
  'reported-games-check': true,
  thumbnails: true,
} satisfies Record<JobName, true>) as JobName[];

export type JobOutcome = 'completed' | 'retried' | 'dead_lettered';

export interface QueueCounts {
  waiting: number;
  active: number;
  delayed: number;
  failed: number;
  deadLetter: number;
}

export interface DeadLetter<N extends JobName = JobName> {
  payload: JobPayloads[N];
  lastError: string;
  attempts: number;
}

export interface JobRef {
  name: JobName;
  id: string;
}

export interface JobHooks {
  runInContext?(job: JobRef, run: () => Promise<void>): Promise<void>;
  onDeadLetter?(job: JobRef, error: unknown): void;
  onOutcome?(job: JobRef, outcome: JobOutcome): void;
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
  counts(): Promise<Record<JobName, QueueCounts>>;
  close(): Promise<void>;
}
