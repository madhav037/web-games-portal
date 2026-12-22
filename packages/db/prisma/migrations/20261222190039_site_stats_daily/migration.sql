SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- CreateTable
CREATE TABLE "site_stats_daily" (
    "date" DATE NOT NULL,
    "plays" BIGINT,
    "minutes" BIGINT,
    "swipe_plays" BIGINT,
    "swipe_minutes" BIGINT,
    "new_accounts" BIGINT,
    "likes" BIGINT,
    "dislikes" BIGINT,
    "rooms_created" BIGINT,
    "messages_sent" BIGINT,
    "voice_joins" BIGINT,
    "voice_minutes" BIGINT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "site_stats_daily_pkey" PRIMARY KEY ("date")
);
