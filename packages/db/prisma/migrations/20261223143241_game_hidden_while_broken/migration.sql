SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- AlterTable
ALTER TABLE "games" ADD COLUMN     "hidden_while_broken" BOOLEAN NOT NULL DEFAULT false;
