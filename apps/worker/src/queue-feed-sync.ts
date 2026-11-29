import { BullMqJobQueue } from '@wgp/jobs';
import { type Env, loadEnv } from './common/env.js';

let env: Env;
try {
  env = loadEnv(process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const jobQueue = new BullMqJobQueue(env.REDIS_URL);
try {
  const jobId = await jobQueue.add('feed-sync', { version: 1, feedName: 'Playgama' });
  console.log(`Queued feed-sync job ${jobId} for the Playgama Feed`);
} finally {
  await jobQueue.close();
}
