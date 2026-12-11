import { ConsoleLogger } from '@nestjs/common';
import { BullMqJobQueue } from '@wgp/jobs';
import { type Env, loadEnv } from './common/env.js';
import { queueableJobs, queueJob } from './queue-job.js';

const jobName = queueableJobs.find((name) => name === process.argv[2]);

let env: Env;
try {
  if (!jobName) {
    throw new Error(`Name a job to queue: ${queueableJobs.join(', ')}`);
  }
  env = loadEnv(process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const logger = new ConsoleLogger(jobName, { json: true });
const jobQueue = new BullMqJobQueue(env.REDIS_URL, (error) => logger.error(error));
try {
  await queueJob(jobName, env, jobQueue, logger);
} finally {
  await jobQueue.close();
}
