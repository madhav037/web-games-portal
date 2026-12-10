import type { Provider } from '@nestjs/common';
import { createPrismaClient, PrismaClient } from '@wgp/db';
import { Env } from './env.js';

export const prismaProvider: Provider = {
  provide: PrismaClient,
  inject: [Env],
  useFactory: (env: Env) => createPrismaClient(env.DATABASE_URL),
};
