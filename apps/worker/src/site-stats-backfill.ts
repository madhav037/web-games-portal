import { ConsoleLogger } from '@nestjs/common';
import { createPrismaClient } from '@wgp/db';
import { type Env, loadEnv } from './common/env.js';
import { backfillSiteStats } from './site-stats-rollup/backfill-site-stats.js';

let env: Env;
try {
  env = loadEnv(process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const logger = new ConsoleLogger('site-stats-backfill', { json: true });
const prisma = createPrismaClient(env.DATABASE_URL);
try {
  const filled = await backfillSiteStats(prisma);
  logger.log(
    `Filled Plays and minutes on ${filled.plays} days, new Accounts on ${filled.newAccounts} days`,
  );
} finally {
  await prisma.$disconnect();
}
