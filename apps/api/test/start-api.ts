import type { DynamicModule, INestApplication } from '@nestjs/common';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/common/env.js';

export const webOrigin = 'http://localhost:3000';

export interface StartedApi {
  app: INestApplication;
  baseUrl: string;
  postgres: StartedPostgreSqlContainer;
  redis: StartedRedisContainer;
  stop(): Promise<void>;
}

export async function startApi(imports: DynamicModule['imports'] = []): Promise<StartedApi> {
  const [postgres, redis] = await Promise.all([
    new PostgreSqlContainer('postgres:18-alpine').start(),
    new RedisContainer('redis:8-alpine').start(),
  ]);
  const app = await createApp(
    loadEnv({
      PORT: '3001',
      DATABASE_URL: postgres.getConnectionUri(),
      REDIS_URL: redis.getConnectionUrl(),
      WEB_ORIGIN: webOrigin,
    }),
    imports,
  );
  await app.listen(0);
  return {
    app,
    baseUrl: await app.getUrl(),
    postgres,
    redis,
    async stop() {
      await app.close();
      await Promise.all([postgres.stop(), redis.stop()]);
    },
  };
}
