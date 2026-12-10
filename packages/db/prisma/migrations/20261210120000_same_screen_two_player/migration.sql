SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- AlterTable
ALTER TABLE "games" ADD COLUMN "same_screen_two_player" BOOLEAN NOT NULL DEFAULT false;
