SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- squawk-ignore-file prefer-bigint-over-int
-- CreateEnum
CREATE TYPE "health_check_run_status" AS ENUM ('ok', 'failed');

-- CreateTable
CREATE TABLE "health_check_runs" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "feed_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ NOT NULL,
    "finished_at" TIMESTAMPTZ NOT NULL,
    "status" "health_check_run_status" NOT NULL,
    "checked" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "newly_broken" INTEGER NOT NULL DEFAULT 0,
    "recovered" INTEGER NOT NULL DEFAULT 0,
    "cause" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "health_check_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "game_health_checks" (
    "game_id" UUID NOT NULL,
    "checked_at" TIMESTAMPTZ NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "failed_probes" INTEGER NOT NULL,
    "last_status" INTEGER,
    "last_error" TEXT,
    "broken_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "game_health_checks_pkey" PRIMARY KEY ("game_id"),
    CONSTRAINT "game_health_checks_failed_probes_check" CHECK ("failed_probes" BETWEEN 0 AND 2)
);

-- CreateIndex
CREATE INDEX "health_check_runs_feed_id_started_at_idx" ON "health_check_runs"("feed_id", "started_at");

-- AddForeignKey
ALTER TABLE "health_check_runs" ADD CONSTRAINT "health_check_runs_feed_id_fkey" FOREIGN KEY ("feed_id") REFERENCES "feeds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_health_checks" ADD CONSTRAINT "game_health_checks_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;
