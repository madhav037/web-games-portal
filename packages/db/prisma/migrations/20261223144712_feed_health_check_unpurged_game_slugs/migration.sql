SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- AlterTable
ALTER TABLE "feeds" ADD COLUMN     "health_check_unpurged_game_slugs" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
