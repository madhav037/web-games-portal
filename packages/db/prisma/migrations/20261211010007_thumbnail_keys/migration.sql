SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- AlterTable
ALTER TABLE "games" ADD COLUMN     "square_thumbnail_key" TEXT,
ADD COLUMN     "thumbnail_key" TEXT;
