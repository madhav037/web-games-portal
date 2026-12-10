import { ConsoleLogger } from '@nestjs/common';
import { BullMqJobQueue } from '@wgp/jobs';
import { type Env, loadEnv } from './common/env.js';
import { configuredFeeds } from './feed-sync/feeds.js';
import { checkedFeeds } from './health-check/check-feed-health.js';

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
  if (jobName === 'reported-games-check') {
    const jobId = await jobQueue.add(jobName, { version: 1 });
    logger.log(`Queued ${jobName} job ${jobId}`);
  } else {
    const feedNames =
      jobName === 'health-check'
        ? Object.keys(checkedFeeds(env))
        : configuredFeeds(env).map(({ name }) => name);
    for (const name of feedNames) {
      const jobId = await jobQueue.add(jobName, { version: 1, feedName: name });
      logger.log(`Queued ${jobName} job ${jobId} for the ${name} Feed`);
    }
  }
} finally {
  await jobQueue.close();
}
