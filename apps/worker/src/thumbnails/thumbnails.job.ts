import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import type { JobQueue } from '@wgp/jobs';
import { Env, thumbnailStorageSettings } from '../common/env.js';
import { WorkerMetrics } from '../common/metrics.js';
import { JOB_QUEUE } from '../common/tokens.js';
import { copyThumbnails, imageOriginOverride } from './copy-thumbnails.js';
import { S3ObjectStorage } from './object-storage.js';

@Injectable()
export class ThumbnailsJob implements OnApplicationBootstrap {
  private readonly logger = new Logger('Thumbnails');

  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(Env) private readonly env: Env,
    @Inject(WorkerMetrics) private readonly metrics: WorkerMetrics,
  ) {}

  onApplicationBootstrap(): void {
    const settings = thumbnailStorageSettings(this.env);
    if (!settings) {
      this.logger.log('Thumbnail copies are off because THUMBNAIL_STORAGE_* is not set');
      return;
    }
    const storage = new S3ObjectStorage(settings);
    this.jobQueue.process('thumbnails', async ({ feedName }) => {
      const { gameSlugs, counts } = await copyThumbnails(this.prisma, storage, feedName, {
        imageOrigin: imageOriginOverride(this.env, feedName),
      });
      this.metrics.countThumbnailCopies(feedName, counts);
      if (gameSlugs.length > 0) {
        await this.jobQueue.add('cache-purge', { version: 1, gameSlugs });
      }
    });
  }
}
