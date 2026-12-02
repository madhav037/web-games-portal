SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- AlterTable
ALTER TABLE "games" ADD COLUMN "featured" BOOLEAN NOT NULL DEFAULT false;
