SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- CreateEnum
CREATE TYPE "hidden_reason" AS ENUM ('brand', 'not-family-safe', 'unsupported-host', 'removed-from-feed', 'manual');

-- AlterTable
ALTER TABLE "games" ADD COLUMN     "hidden_reason" "hidden_reason";

UPDATE "games" SET "hidden_reason" = 'manual' WHERE "status" = 'hidden';

ALTER TABLE "games" ADD CONSTRAINT "games_hidden_reason_check" CHECK (("status" = 'hidden') = ("hidden_reason" IS NOT NULL)) NOT VALID;
