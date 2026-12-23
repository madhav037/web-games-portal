import type { Provider } from '@nestjs/common';
import { createPrismaClient, PrismaClient } from '@wgp/db';
import { Env } from './env.js';

const requestTimeouts = { connectionTimeoutMillis: 5_000, query_timeout: 10_000 };

export const prismaProvider: Provider = {
  provide: PrismaClient,
  inject: [Env],
  useFactory: (env: Env) => createPrismaClient(env.DATABASE_URL, requestTimeouts),
};
