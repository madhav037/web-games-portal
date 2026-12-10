import 'reflect-metadata';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { JsonLogger, startSentry } from '@wgp/observability';
import { AppModule } from './app.module.js';
import type { Env } from './common/env.js';
import type { CatalogSource } from './feed-sync/playgama-source.js';

export function startWorkerSentry(env: Env): void {
  const started = startSentry(env, { app: 'worker', release: env.SENTRY_RELEASE });
  new JsonLogger().log({ sentry: started ? 'on' : 'off' }, 'Sentry');
}

export async function createWorker(
  env: Env,
  catalogSources?: Record<string, CatalogSource>,
): Promise<INestApplicationContext> {
  const worker = await NestFactory.createApplicationContext(AppModule.forEnv(env, catalogSources), {
    logger: new JsonLogger(),
  });
  worker.enableShutdownHooks();
  return worker;
}
