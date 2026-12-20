SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- AlterTable
ALTER TABLE "users" ALTER COLUMN "show_presence" SET DEFAULT false;
