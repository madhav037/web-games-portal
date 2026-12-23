import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { listIndexableGamesLikePages, PrismaClient } from '@wgp/db';
import type { JobQueue } from '@wgp/jobs';
import { Env } from '../common/env.js';
import { gamePagePath } from '../common/game-page-path.js';
import { JOB_QUEUE } from '../common/tokens.js';

const revalidateRoute = '/api/revalidate';
const callTimeoutMs = 10_000;
const defaultIndexNowEndpoint = 'https://api.indexnow.org/indexnow';
const maxUrlsPerPing = 10_000;
const minActiveGamesOfIndexableTag = 3;
const maxLeftGamesPerCall = 1000;
const gamesLikeBatch = 500;

function linkedToGames(gameSlugs: string[]) {
  return { games: { some: { game: { slug: { in: gameSlugs } } } } };
}

@Injectable()
export class CachePurgeJob implements OnApplicationBootstrap {
  private readonly logger = new Logger('CachePurge');

  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(Env) private readonly env: Env,
  ) {}

  onApplicationBootstrap(): void {
    this.jobQueue.process('cache-purge', async ({ gameSlugs }) => {
      await this.refreshWebCache(gameSlugs);
      await this.pingIndexNow(gameSlugs);
    });
  }

  private async refreshWebCache(gameSlugs: string[]): Promise<void> {
    const { WEB_INTERNAL_URL: webUrl, REVALIDATE_SECRET: secret } = this.env;
    if (!webUrl || !secret) {
      this.logger.warn(
        `WEB_INTERNAL_URL or REVALIDATE_SECRET is not set, so web's cached catalog is not refreshed after this sync (${gameSlugs.length} Games changed); pages catch up at their next background refresh`,
      );
      return;
    }
    const leftGameSlugs = await this.leftGameSlugs(gameSlugs);
    let start = 0;
    do {
      const response = await fetch(new URL(revalidateRoute, webUrl), {
        method: 'POST',
        headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          leftGameSlugs: leftGameSlugs.slice(start, start + maxLeftGamesPerCall),
        }),
        signal: AbortSignal.timeout(callTimeoutMs),
      });
      if (!response.ok) {
        throw new Error(`web answered HTTP ${response.status} to POST ${revalidateRoute}`);
      }
      start += maxLeftGamesPerCall;
    } while (start < leftGameSlugs.length);
    this.logger.log(
      `Marked web's cached catalog stale after ${gameSlugs.length} Games changed and expired ${leftGameSlugs.length} that left the Catalog`,
    );
  }

  private async leftGameSlugs(gameSlugs: string[]): Promise<string[]> {
    const active = await this.prisma.game.findMany({
      where: { slug: { in: gameSlugs }, status: 'active' },
      select: { slug: true },
    });
    const activeSlugs = new Set(active.map(({ slug }) => slug));
    return gameSlugs.filter((slug) => !activeSlugs.has(slug));
  }

  private async pingIndexNow(gameSlugs: string[]): Promise<void> {
    const { SITE_URL: siteUrl, SITE_INDEXING: indexing, INDEXNOW_KEY: key } = this.env;
    if (indexing !== 'on' || !siteUrl || !key) {
      return;
    }
    try {
      const urlList = (await this.changedPaths(gameSlugs)).map((path) =>
        new URL(path, siteUrl).href.replace(/\/$/, ''),
      );
      const host = new URL(siteUrl).host;
      for (let start = 0; start < urlList.length; start += maxUrlsPerPing) {
        const response = await fetch(this.env.INDEXNOW_ENDPOINT || defaultIndexNowEndpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json; charset=utf-8' },
          body: JSON.stringify({
            host,
            key,
            urlList: urlList.slice(start, start + maxUrlsPerPing),
          }),
          signal: AbortSignal.timeout(callTimeoutMs),
        });
        if (!response.ok) {
          throw new Error(`IndexNow answered HTTP ${response.status}`);
        }
      }
      this.logger.log(`Pinged IndexNow with ${urlList.length} changed URLs`);
    } catch (error) {
      this.logger.warn(
        `IndexNow ping failed (${error instanceof Error ? error.message : String(error)}); search engines find the changes through the sitemap instead`,
      );
    }
  }

  private async changedPaths(gameSlugs: string[]): Promise<string[]> {
    const [categories, tags, gamesLikePages] = await Promise.all([
      this.prisma.category.findMany({
        where: linkedToGames(gameSlugs),
        select: { slug: true },
        orderBy: { slug: 'asc' },
      }),
      this.prisma.tag.findMany({
        where: linkedToGames(gameSlugs),
        select: {
          slug: true,
          _count: { select: { games: { where: { game: { status: 'active' } } } } },
        },
        orderBy: { slug: 'asc' },
      }),
      this.gamesLikePages(gameSlugs),
    ]);
    return [
      '/',
      '/browse',
      ...gameSlugs.map(gamePagePath),
      ...categories.map(({ slug }) => `/category/${slug}`),
      ...tags
        .filter(({ _count }) => _count.games >= minActiveGamesOfIndexableTag)
        .map(({ slug }) => `/tag/${slug}`),
      ...gamesLikePages.map(({ slug }) => `/games-like/${slug}`),
    ];
  }

  private async gamesLikePages(gameSlugs: string[]) {
    const games = await this.prisma.game.findMany({
      where: { slug: { in: gameSlugs } },
      select: { id: true },
      orderBy: { slug: 'asc' },
    });
    const pages = [];
    for (let start = 0; start < games.length; start += gamesLikeBatch) {
      const batch = games.slice(start, start + gamesLikeBatch);
      pages.push(
        ...(await listIndexableGamesLikePages(this.prisma, {
          gameIds: batch.map(({ id }) => id),
          limit: batch.length,
        })),
      );
    }
    return pages;
  }
}
