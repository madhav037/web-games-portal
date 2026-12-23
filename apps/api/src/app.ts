import 'reflect-metadata';
import type { DynamicModule, INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { JsonLogger, Registry, startSentry } from '@wgp/observability';
import { AppModule } from './app.module.js';
import type { Clock } from './common/clock.js';
import { DrainingExpressAdapter } from './common/draining-express-adapter.js';
import type { Env } from './common/env.js';
import { sendNotFound } from './common/error.filter.js';
import { sameOriginWrites } from './common/same-origin-writes.js';
import { requestIdHeader, requestIdMiddleware } from './common/request-context.js';
import { requestLogMiddleware } from './common/request-log.js';
import { requestMetricsMiddleware } from './common/request-metrics.js';

export function startApiSentry(env: Env): void {
  const started = startSentry(env, { app: 'api', release: env.SENTRY_RELEASE });
  new JsonLogger().log({ sentry: started ? 'on' : 'off' }, 'Sentry');
}

export async function createApp(
  env: Env,
  imports: DynamicModule['imports'] = [],
  { preview = false, clock }: { preview?: boolean; clock?: Clock } = {},
): Promise<INestApplication> {
  const app = await NestFactory.create(
    AppModule.forEnv(env, imports, clock),
    new DrainingExpressAdapter(),
    {
      logger: preview ? false : new JsonLogger(),
      preview,
    },
  );
  app.use(requestIdMiddleware);
  app.use(sameOriginWrites(new URL(env.WEB_ORIGIN).origin));
  app.use(requestLogMiddleware);
  if (env.METRICS_PORT) app.use(requestMetricsMiddleware(app.get(Registry)));
  app.enableCors({ origin: [new URL(env.WEB_ORIGIN).origin], exposedHeaders: [requestIdHeader] });
  app.setGlobalPrefix('v1', { exclude: ['health', 'ready'] });
  app.enableShutdownHooks();
  await app.init();
  app.use(sendNotFound);
  return app;
}
