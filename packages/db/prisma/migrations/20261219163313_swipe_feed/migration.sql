SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- AlterEnum
ALTER TYPE "admin_action" ADD VALUE 'approve-swipe-feed' AFTER 'second-factor-enabled';
ALTER TYPE "admin_action" ADD VALUE 'remove-swipe-feed' AFTER 'approve-swipe-feed';

-- AlterTable
ALTER TABLE "games" ADD COLUMN     "swipe_feed_approved" BOOLEAN,
ADD COLUMN     "swipe_feed_suggested" BOOLEAN NOT NULL DEFAULT false;
