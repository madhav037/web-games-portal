import { Logger, Module } from '@nestjs/common';
import { Redis } from 'ioredis';
import { Pool } from 'pg';
import { Env } from '../../common/env.js';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

const logger = new Logger('Health');

@Module({
  controllers: [HealthController],
  providers: [
    HealthService,
    {
      provide: Pool,
      inject: [Env],
      useFactory: (env: Env) =>
        new Pool({
          connectionString: env.DATABASE_URL,
          connectionTimeoutMillis: 1_000,
          query_timeout: 1_000,
        }).on('error', (error) => logger.warn(`Postgres: ${error.message}`)),
    },
    {
      provide: Redis,
      inject: [Env],
      useFactory: (env: Env) =>
        new Redis(env.REDIS_URL, { commandTimeout: 1_000 }).on('error', (error) =>
          logger.warn(`Redis: ${error.message || error.name}`),
        ),
    },
  ],
})
export class HealthModule {}
