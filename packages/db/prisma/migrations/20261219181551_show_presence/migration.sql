SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "show_presence" BOOLEAN NOT NULL DEFAULT true;
