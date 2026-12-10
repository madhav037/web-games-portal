SET lock_timeout = '5s';
SET statement_timeout = '60s';

ALTER TABLE "challenges" VALIDATE CONSTRAINT "challenges_creator_user_id_fkey";
