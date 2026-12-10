import { Logger, type Provider } from '@nestjs/common';
import { BullMqJobQueue } from '@wgp/jobs';
import { Env } from './env.js';

export const JOB_QUEUE = Symbol('JobQueue');

const logger = new Logger('JobQueue');

export const jobQueueProvider: Provider = {
  provide: JOB_QUEUE,
  inject: [Env],
  useFactory: (env: Env) =>
    new BullMqJobQueue(env.REDIS_URL, (error) => logger.warn(`JobQueue: ${error.message}`)),
};
