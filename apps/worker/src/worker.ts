import 'reflect-metadata';
import { ConsoleLogger, type INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import type { Env } from './common/env.js';
import type { CatalogSource } from './feed-sync/playgama-source.js';

export async function createWorker(
  env: Env,
  catalogSources?: Record<string, CatalogSource>,
): Promise<INestApplicationContext> {
  const worker = await NestFactory.createApplicationContext(AppModule.forEnv(env, catalogSources), {
    logger: new ConsoleLogger({ json: true }),
  });
  worker.enableShutdownHooks();
  return worker;
}
