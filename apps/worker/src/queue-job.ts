import type { JobQueue } from '@wgp/jobs';
import { type Env, thumbnailStorageSettings } from './common/env.js';
import { configuredFeeds } from './feed-sync/feeds.js';
import { checkedFeeds } from './health-check/check-feed-health.js';

export const queueableJobs = [
  'feed-sync',
  'health-check',
  'reported-games-check',
  'thumbnails',
  'chat-retention',
  'site-stats-rollup',
] as const;

export type QueueableJob = (typeof queueableJobs)[number];

export async function queueJob(
  jobName: QueueableJob,
  env: Env,
  jobQueue: JobQueue,
  logger: { log(message: string): void },
): Promise<void> {
  if (
    jobName === 'reported-games-check' ||
    jobName === 'chat-retention' ||
    jobName === 'site-stats-rollup'
  ) {
    const jobId = await jobQueue.add(jobName, { version: 1 });
    logger.log(`Queued ${jobName} job ${jobId}`);
    return;
  }
  if (jobName === 'thumbnails' && !thumbnailStorageSettings(env)) {
    logger.log('Thumbnail copies are off because THUMBNAIL_STORAGE_* is not set');
    return;
  }
  const feedNames =
    jobName === 'health-check'
      ? Object.keys(checkedFeeds(env))
      : configuredFeeds(env).map(({ name }) => name);
  if (feedNames.length === 0) {
    logger.log(`No Feed is on, so no ${jobName} job is queued`);
  }
  for (const name of feedNames) {
    const jobId = await jobQueue.add(jobName, { version: 1, feedName: name });
    logger.log(`Queued ${jobName} job ${jobId} for the ${name} Feed`);
  }
}
