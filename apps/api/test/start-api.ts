import type { DynamicModule, INestApplication } from '@nestjs/common';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { createApp, startApiSentry } from '../src/app.js';
import { type Env, loadEnv } from '../src/common/env.js';

export const webOrigin = 'http://localhost:3000';

export function testEnv(
  databaseUrl: string,
  redisUrl: string,
  overrides: Record<string, string> = {},
): Env {
  return loadEnv({
    PORT: '3001',
    DATABASE_URL: databaseUrl,
    REDIS_URL: redisUrl,
    WEB_ORIGIN: webOrigin,
    ...overrides,
  });
}

export interface StartedApi {
  app: INestApplication;
  baseUrl: string;
  postgres: StartedPostgreSqlContainer;
  redis: StartedRedisContainer;
  stop(): Promise<void>;
}

export async function startApi(
  imports: DynamicModule['imports'] = [],
  overrides: Record<string, string> = {},
): Promise<StartedApi> {
  const [postgres, redis] = await Promise.all([
    new PostgreSqlContainer('postgres:18-alpine').start(),
    new RedisContainer('redis:8-alpine').start(),
  ]);
  const env = testEnv(postgres.getConnectionUri(), redis.getConnectionUrl(), overrides);
  startApiSentry(env);
  const app = await createApp(env, imports);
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
