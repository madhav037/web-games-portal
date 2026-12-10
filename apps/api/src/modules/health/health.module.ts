import { Logger, Module } from '@nestjs/common';
import { Pool } from 'pg';
import { Env } from '../../common/env.js';
import { redisProvider } from '../../common/redis.js';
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
    redisProvider,
  ],
})
export class HealthModule {}
