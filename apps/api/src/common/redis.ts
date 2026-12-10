import { Logger, type Provider } from '@nestjs/common';
import { Redis } from 'ioredis';
import { Env } from './env.js';

const logger = new Logger('Redis');

export const redisProvider: Provider = {
  provide: Redis,
  inject: [Env],
  useFactory: (env: Env) =>
    new Redis(env.REDIS_URL, { commandTimeout: 1_000 }).on('error', (error) =>
      logger.warn(`Redis: ${error.message || error.name}`),
    ),
};
