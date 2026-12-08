import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import type { JobQueue } from '@wgp/jobs';
import { Env } from '../common/env.js';
import { JOB_QUEUE } from '../common/tokens.js';

const revalidateRoute = '/api/revalidate';
const callTimeoutMs = 10_000;

@Injectable()
export class CachePurgeJob implements OnApplicationBootstrap {
  private readonly logger = new Logger('CachePurge');

  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(Env) private readonly env: Env,
  ) {}

  onApplicationBootstrap(): void {
    this.jobQueue.process('cache-purge', async ({ gameSlugs }) => {
      const { WEB_INTERNAL_URL: webUrl, REVALIDATE_SECRET: secret } = this.env;
      if (!webUrl || !secret) {
        this.logger.warn(
          `WEB_INTERNAL_URL or REVALIDATE_SECRET is not set, so web's cached catalog is not refreshed after this sync (${gameSlugs.length} Games changed); pages catch up at their next background refresh`,
        );
        return;
      }
      const response = await fetch(new URL(revalidateRoute, webUrl), {
        method: 'POST',
        headers: { authorization: `Bearer ${secret}` },
        signal: AbortSignal.timeout(callTimeoutMs),
      });
      if (!response.ok) {
        throw new Error(`web answered HTTP ${response.status} to POST ${revalidateRoute}`);
      }
      this.logger.log(`Marked web's cached catalog stale after ${gameSlugs.length} Games changed`);
    });
  }
}
