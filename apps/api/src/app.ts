import 'reflect-metadata';
import type { DynamicModule, INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import type { Env } from './common/env.js';
import { sendNotFound } from './common/error.filter.js';
import { JsonLogger } from './common/json-logger.js';
import { requestIdHeader, requestIdMiddleware } from './common/request-context.js';

export async function createApp(
  env: Env,
  imports: DynamicModule['imports'] = [],
  { preview = false }: { preview?: boolean } = {},
): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule.forEnv(env, imports), {
    logger: preview ? false : new JsonLogger(),
    preview,
  });
  app.use(requestIdMiddleware);
  app.enableCors({ origin: [new URL(env.WEB_ORIGIN).origin], exposedHeaders: [requestIdHeader] });
  app.setGlobalPrefix('v1', { exclude: ['health', 'ready'] });
  app.enableShutdownHooks();
  await app.init();
  app.use(sendNotFound);
  return app;
}
