-- AlterTable
ALTER TABLE "feeds" ADD COLUMN     "unpurged_game_slugs" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
