import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/client.js';

export { applyMigrations, migrationNames } from './apply-migrations.js';
export { type CategorySlug, categories, categorySlugList, isCategorySlug } from './categories.js';
export { firstWordIn, normalisedPadded } from './plain-words.js';
export {
  isSwipeFeedSuggestion,
  type SwipeFeedCheck,
  swipeFeedChecks,
  type SwipeFeedFacts,
  swipeFeedRank,
  type SwipeFeedRule,
  swipeFeedRules,
} from './swipe-feed.js';
export {
  shareImageFile,
  thumbnailFile,
  thumbnailFiles,
  thumbnailKey,
  type ThumbnailWidth,
  thumbnailWidths,
} from './thumbnails.js';
export {
  closeMatchMinScore,
  type GamesLikePage,
  gamesLikeLimit,
  indexableMatchCount,
  listIndexableGamesLikePages,
  rankSimilarGames,
  type SharedName,
  sharedTagLimit,
  type SimilarGameMatch,
  type SimilarGames,
} from './similar-games.js';
export { GameStatus, HiddenReason, Prisma, PrismaClient } from './generated/client.js';
export type {
  ChatReportReason,
  Feed,
  Game,
  GameOrientation,
  ReportReason,
  SiteStatsDaily,
  SwipeFeedTurnedDownReason,
} from './generated/client.js';

export interface DatabaseTimeouts {
  connectionTimeoutMillis: number;
  query_timeout: number;
}

export function createPrismaClient(databaseUrl: string, timeouts?: DatabaseTimeouts): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl, ...timeouts }),
  });
}
