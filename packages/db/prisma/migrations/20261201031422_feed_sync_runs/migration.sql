SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- squawk-ignore-file prefer-bigint-over-int
-- CreateEnum
CREATE TYPE "feed_sync_run_status" AS ENUM ('ok', 'failed');

-- CreateTable
CREATE TABLE "feed_sync_runs" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "feed_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ NOT NULL,
    "finished_at" TIMESTAMPTZ NOT NULL,
    "status" "feed_sync_run_status" NOT NULL,
    "entries" INTEGER NOT NULL DEFAULT 0,
    "added" INTEGER NOT NULL DEFAULT 0,
    "updated" INTEGER NOT NULL DEFAULT 0,
    "hidden" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "uncategorised" INTEGER NOT NULL DEFAULT 0,
    "warning" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_sync_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "feed_sync_runs_feed_id_status_started_at_idx" ON "feed_sync_runs"("feed_id", "status", "started_at");

-- AddForeignKey
ALTER TABLE "feed_sync_runs" ADD CONSTRAINT "feed_sync_runs_feed_id_fkey" FOREIGN KEY ("feed_id") REFERENCES "feeds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
