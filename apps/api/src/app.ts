import 'reflect-metadata';
import type { DynamicModule, INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import type { Clock } from './common/clock.js';
import type { Env } from './common/env.js';
import { sendNotFound } from './common/error.filter.js';
import { JsonLogger } from './common/json-logger.js';
import { sameOriginWrites } from './common/same-origin-writes.js';
import { requestIdHeader, requestIdMiddleware } from './common/request-context.js';

export async function createApp(
  env: Env,
  imports: DynamicModule['imports'] = [],
  { preview = false, clock }: { preview?: boolean; clock?: Clock } = {},
): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule.forEnv(env, imports, clock), {
    logger: preview ? false : new JsonLogger(),
    preview,
  });
  app.use(requestIdMiddleware);
  app.use(sameOriginWrites(new URL(env.WEB_ORIGIN).origin));
  app.enableCors({ origin: [new URL(env.WEB_ORIGIN).origin], exposedHeaders: [requestIdHeader] });
  app.setGlobalPrefix('v1', { exclude: ['health', 'ready'] });
  app.enableShutdownHooks();
  await app.init();
  app.use(sendNotFound);
  return app;
}
