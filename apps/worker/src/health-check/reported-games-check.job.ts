import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import type { JobQueue } from '@wgp/jobs';
import { Env } from '../common/env.js';
import { JOB_QUEUE } from '../common/tokens.js';
import { PLAYGAMA } from '../feed-sync/playgama-source.js';
import { checkReportedGames } from './check-reported-games.js';
import { forgetPurgedGameSlugs, unpurgedGameSlugs } from './unpurged-game-slugs.js';

const everyQuarterHour = '*/15 * * * *';

@Injectable()
export class ReportedGamesCheckJob implements OnApplicationBootstrap {
  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(Env) private readonly env: Env,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.jobQueue.process('reported-games-check', async () => {
      await checkReportedGames(this.prisma, this.env.PLAYGAMA_GAME_ORIGIN);
      const gameSlugs = await unpurgedGameSlugs(this.prisma, PLAYGAMA);
      if (gameSlugs.length > 0) {
        await this.jobQueue.add('cache-purge', { version: 1, gameSlugs });
        await forgetPurgedGameSlugs(this.prisma, PLAYGAMA, gameSlugs);
      }
    });
    await this.jobQueue.schedule(
      'reported-games-check',
      { version: 1 },
      everyQuarterHour,
      'reported-games-check',
    );
  }
}
