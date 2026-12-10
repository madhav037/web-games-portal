SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- CreateEnum
CREATE TYPE "play_event_type" AS ENUM ('play_start', 'play_time');

-- CreateTable
CREATE TABLE "play_events" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "ts" TIMESTAMPTZ NOT NULL,
    "game_id" UUID NOT NULL,
    "type" "play_event_type" NOT NULL,
    "view_id" UUID NOT NULL,
    "seq" BIGINT NOT NULL,
    "duration_ms" BIGINT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "play_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "play_events_seq_check" CHECK ("seq" BETWEEN 0 AND 10000),
    CONSTRAINT "play_events_duration_ms_check" CHECK (
        CASE "type"
            WHEN 'play_time' THEN "duration_ms" BETWEEN 1 AND 65000
            ELSE "duration_ms" IS NULL
        END
    )
);

-- CreateTable
CREATE TABLE "game_stats_daily" (
    "game_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "plays" BIGINT NOT NULL DEFAULT 0,
    "minutes" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "game_stats_daily_pkey" PRIMARY KEY ("game_id","date"),
    CONSTRAINT "game_stats_daily_plays_check" CHECK ("plays" >= 0),
    CONSTRAINT "game_stats_daily_minutes_check" CHECK ("minutes" >= 0)
);

-- CreateIndex
CREATE INDEX "play_events_ts_idx" ON "play_events"("ts");

-- CreateIndex
CREATE UNIQUE INDEX "play_events_view_id_seq_key" ON "play_events"("view_id", "seq");

-- CreateIndex
CREATE INDEX "game_stats_daily_date_plays_idx" ON "game_stats_daily"("date", "plays");

-- AddForeignKey
ALTER TABLE "play_events" ADD CONSTRAINT "play_events_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_stats_daily" ADD CONSTRAINT "game_stats_daily_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
