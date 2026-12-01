SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- CreateEnum
CREATE TYPE "game_orientation" AS ENUM ('landscape', 'portrait', 'both');

-- AlterTable
ALTER TABLE "games" ADD COLUMN     "description" TEXT,
ADD COLUMN     "has_in_game_purchases" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "how_to_play" TEXT,
ADD COLUMN     "orientation" "game_orientation",
ADD COLUMN     "plays_on_pc" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "plays_on_phone" BOOLEAN NOT NULL DEFAULT false;
