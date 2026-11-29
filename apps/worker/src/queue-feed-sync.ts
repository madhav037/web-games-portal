import { ConsoleLogger } from '@nestjs/common';
import { BullMqJobQueue } from '@wgp/jobs';
import { type Env, loadEnv } from './common/env.js';
import { PLAYGAMA } from './feed-sync/sync-feed.js';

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
  const jobId = await jobQueue.add('feed-sync', { version: 1, feedName: PLAYGAMA });
  logger.log(`Queued job ${jobId} for the ${PLAYGAMA} Feed`);
} finally {
  await jobQueue.close();
}
