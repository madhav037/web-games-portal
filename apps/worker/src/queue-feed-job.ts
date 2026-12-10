import { ConsoleLogger } from '@nestjs/common';
import { BullMqJobQueue } from '@wgp/jobs';
import { type Env, loadEnv } from './common/env.js';
import { PLAYGAMA } from './feed-sync/sync-feed.js';

const jobs = ['feed-sync', 'health-check', 'reported-games-check'] as const;
const jobName = jobs.find((name) => name === process.argv[2]);

let env: Env;
try {
  if (!jobName) {
    throw new Error(`Name a job to queue: ${jobs.join(', ')}`);
  }
  env = loadEnv(process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const logger = new ConsoleLogger(jobName, { json: true });
const jobQueue = new BullMqJobQueue(env.REDIS_URL, (error) => logger.error(error));
try {
  const jobId =
    jobName === 'reported-games-check'
      ? await jobQueue.add(jobName, { version: 1 })
      : await jobQueue.add(jobName, { version: 1, feedName: PLAYGAMA });
  logger.log(`Queued ${jobName} job ${jobId}`);
} finally {
  await jobQueue.close();
}
