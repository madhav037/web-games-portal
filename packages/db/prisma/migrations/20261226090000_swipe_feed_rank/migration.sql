SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- squawk-ignore-file prefer-bigint-over-smallint
-- AlterTable
ALTER TABLE "games" ADD COLUMN     "feed_quality" DOUBLE PRECISION,
ADD COLUMN     "swipe_feed_rank" SMALLINT;

ALTER TABLE "games" ADD CONSTRAINT "games_swipe_feed_rank_check" CHECK ("swipe_feed_rank" BETWEEN 1 AND 5) NOT VALID;
