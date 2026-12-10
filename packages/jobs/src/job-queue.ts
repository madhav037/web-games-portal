export interface FeedSyncPayloadV1 {
  version: 1;
  feedName: string;
}

export interface CachePurgePayloadV1 {
  version: 1;
  gameSlugs: string[];
}

export interface JobPayloads {
  'feed-sync': FeedSyncPayloadV1;
  'cache-purge': CachePurgePayloadV1;
}

export type JobName = keyof JobPayloads;

export const jobNames = Object.keys({
  'feed-sync': true,
  'cache-purge': true,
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
  schedule<N extends JobName>(name: N, payload: JobPayloads[N], cron: string): Promise<void>;
  process<N extends JobName>(name: N, processor: JobProcessor<N>): void;
  counts(): Promise<Record<JobName, QueueCounts>>;
  close(): Promise<void>;
}
