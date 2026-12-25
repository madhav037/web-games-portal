import { Injectable } from '@nestjs/common';
import { type Prisma, PrismaClient } from '@wgp/db';
import { Env } from '../../common/env.js';
import type { AdminGameDetailDto, GameTextBody } from '../catalog/admin-game.dto.js';
import { CatalogService, type GameChange } from '../catalog/catalog.service.js';
import { SwipeFeedService } from '../catalog/swipe-feed.service.js';
import type { TurnedDownReasonKey } from '../catalog/turned-down-reasons.js';
import { AdminActionsService, type AdminActionRecord } from './admin-actions.service.js';
import { CachePurgeQueue } from './cache-purge-queue.js';

type GameAction = (db: Prisma.TransactionClient, slug: string) => Promise<GameChange>;

@Injectable()
export class AdminGamesService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly catalog: CatalogService,
    private readonly actions: AdminActionsService,
    private readonly cachePurge: CachePurgeQueue,
    private readonly swipeFeed: SwipeFeedService,
    private readonly env: Env,
  ) {}

  async game(slug: string): Promise<AdminGameDetailDto> {
    const game = await this.catalog.anyGame(slug);
    return { ...game, publicUrl: new URL(`/game/${game.slug}`, this.env.WEB_ORIGIN).href };
  }

  hide(userId: string, slug: string): Promise<AdminGameDetailDto> {
    return this.change(userId, slug, 'hide', (db, game) => this.catalog.hideGame(db, game));
  }

  async show(userId: string, slug: string): Promise<AdminGameDetailDto> {
    const game = await this.change(userId, slug, 'show', (db, game) =>
      this.catalog.showGame(db, game),
    );
    if (game.status === 'broken') await this.cachePurge.checkHealth(game.feedName);
    return game;
  }

  feature(userId: string, slug: string): Promise<AdminGameDetailDto> {
    return this.change(userId, slug, 'feature', (db, game) => this.catalog.featureGame(db, game));
  }

  unfeature(userId: string, slug: string): Promise<AdminGameDetailDto> {
    return this.change(userId, slug, 'unfeature', (db, game) =>
      this.catalog.unfeatureGame(db, game),
    );
  }

  setText(userId: string, slug: string, text: GameTextBody): Promise<AdminGameDetailDto> {
    const action = (text.description ?? text.howToPlay) ? 'editText' : 'clearText';
    return this.change(userId, slug, action, (db, game) =>
      this.catalog.setGameText(db, game, text),
    );
  }

  setSameScreen(userId: string, slug: string, sameScreen: boolean): Promise<AdminGameDetailDto> {
    return this.change(
      userId,
      slug,
      sameScreen ? 'markSameScreen' : 'unmarkSameScreen',
      (db, game) => this.catalog.setSameScreenTwoPlayer(db, game, sameScreen),
    );
  }

  approveSwipeFeed(userId: string, slug: string): Promise<AdminGameDetailDto> {
    return this.changeSwipeFeed(userId, slug, 'approveSwipeFeed', (db, game) =>
      this.catalog.setSwipeFeedVerdict(db, game, true),
    );
  }

  turnDownSwipeFeed(
    userId: string,
    slug: string,
    reason?: TurnedDownReasonKey,
  ): Promise<AdminGameDetailDto> {
    return this.changeSwipeFeed(userId, slug, 'removeSwipeFeed', (db, game) =>
      this.catalog.setSwipeFeedVerdict(db, game, false, reason),
    );
  }

  resetSwipeFeed(userId: string, slug: string): Promise<AdminGameDetailDto> {
    return this.changeSwipeFeed(userId, slug, 'resetSwipeFeed', (db, game) =>
      this.catalog.setSwipeFeedVerdict(db, game, null),
    );
  }

  private async changeSwipeFeed(
    userId: string,
    slug: string,
    action: AdminActionRecord['action'],
    apply: GameAction,
  ): Promise<AdminGameDetailDto> {
    const game = await this.change(userId, slug, action, apply);
    await this.swipeFeed.forget();
    return game;
  }

  private async change(
    userId: string,
    slug: string,
    action: AdminActionRecord['action'],
    apply: GameAction,
  ): Promise<AdminGameDetailDto> {
    const changed = await this.prisma.$transaction(async (db) => {
      const change = await apply(db, slug);
      if (change.changed) {
        await this.actions.record(db, { userId, action, game: { id: change.gameId, slug } });
      }
      return change.changed;
    });
    if (changed) await this.cachePurge.purge(slug);
    return this.game(slug);
  }
}
