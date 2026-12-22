SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- CreateEnum
CREATE TYPE "play_source" AS ENUM ('swipe');

-- AlterTable
ALTER TABLE "game_stats_daily" ADD COLUMN     "swipe_minutes" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "swipe_plays" BIGINT NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "play_events" ADD COLUMN     "source" "play_source";
