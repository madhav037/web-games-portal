SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- CreateEnum
CREATE TYPE "report_target_type" AS ENUM ('game');

-- CreateEnum
CREATE TYPE "report_reason" AS ENUM ('not-loading', 'stuck', 'not-family-safe', 'other');

-- CreateEnum
CREATE TYPE "report_status" AS ENUM ('open', 'resolved');

-- CreateTable
CREATE TABLE "reports" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "target_type" "report_target_type" NOT NULL,
    "game_id" UUID,
    "reason" "report_reason" NOT NULL,
    "status" "report_status" NOT NULL DEFAULT 'open',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "reports_target_check" CHECK (("target_type" = 'game') = ("game_id" IS NOT NULL))
);

-- CreateIndex
CREATE INDEX "reports_game_id_created_at_idx" ON "reports"("game_id", "created_at");

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;
