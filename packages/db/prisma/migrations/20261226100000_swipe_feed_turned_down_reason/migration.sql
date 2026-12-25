SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- CreateEnum
CREATE TYPE "swipe_feed_turned_down_reason" AS ENUM ('swipe-or-drag', 'hold-or-aim', 'does-not-fit-upright', 'slow-or-broken', 'ads-in-the-way', 'not-family-safe', 'not-fun', 'other');

-- AlterEnum
ALTER TYPE "admin_action" ADD VALUE 'reset-swipe-feed' AFTER 'remove-swipe-feed';

-- AlterTable
ALTER TABLE "games" ADD COLUMN     "swipe_feed_turned_down_reason" "swipe_feed_turned_down_reason";
