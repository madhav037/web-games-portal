import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { writeFileSync } from 'node:fs';
import { createApp } from './app.js';
import { loadEnv } from './common/env.js';

const app = await createApp(
  loadEnv({
    PORT: '3001',
    DATABASE_URL: 'postgres://openapi.invalid/unused',
    REDIS_URL: 'redis://openapi.invalid',
    WEB_ORIGIN: 'http://openapi.invalid',
  }),
  [],
  { preview: true },
);
const document = SwaggerModule.createDocument(
  app,
  new DocumentBuilder().setTitle('Web Games Portal API').setVersion('1').build(),
  { operationIdFactory: (_controllerKey, methodKey) => methodKey },
);
await app.close();
writeFileSync(
  new URL('../../../packages/api-contract/openapi.json', import.meta.url),
  `${JSON.stringify(document, null, 2)}\n`,
);
