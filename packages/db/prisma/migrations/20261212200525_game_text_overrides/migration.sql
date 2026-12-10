SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- AlterTable
ALTER TABLE "games" ADD COLUMN     "description_override" TEXT,
ADD COLUMN     "how_to_play_override" TEXT;
