import 'reflect-metadata';
import { ConsoleLogger, type INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import type { Env } from './common/env.js';
import type { CatalogSource } from './feed-sync/feed-adapter.js';

export async function createWorker(
  env: Env,
  downloads?: Partial<Record<string, CatalogSource>>,
): Promise<INestApplicationContext> {
  const worker = await NestFactory.createApplicationContext(AppModule.forEnv(env, downloads), {
    logger: new ConsoleLogger({ json: true }),
  });
  worker.enableShutdownHooks();
  return worker;
}
