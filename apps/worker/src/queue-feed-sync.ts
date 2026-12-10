import { ConsoleLogger } from '@nestjs/common';
import { BullMqJobQueue } from '@wgp/jobs';
import { type Env, loadEnv } from './common/env.js';
import { configuredFeeds } from './feed-sync/feeds.js';

let env: Env;
try {
  env = loadEnv(process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const logger = new ConsoleLogger('feed-sync', { json: true });
const jobQueue = new BullMqJobQueue(env.REDIS_URL, (error) => logger.error(error));
try {
  for (const { name } of configuredFeeds(env)) {
    const jobId = await jobQueue.add('feed-sync', { version: 1, feedName: name });
    logger.log(`Queued job ${jobId} for the ${name} Feed`);
  }
} finally {
  await jobQueue.close();
}
