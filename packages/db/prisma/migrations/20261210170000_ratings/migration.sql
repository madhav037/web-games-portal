SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- squawk-ignore-file prefer-bigint-over-smallint
-- CreateTable
CREATE TABLE "ratings" (
    "user_id" UUID NOT NULL,
    "game_id" UUID NOT NULL,
    "value" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ratings_pkey" PRIMARY KEY ("user_id","game_id"),
    CONSTRAINT "ratings_value_check" CHECK ("value" IN (1, -1))
);

-- CreateIndex
CREATE INDEX "ratings_game_id_value_idx" ON "ratings"("game_id", "value");

-- AddForeignKey
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;
