SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- AlterEnum
ALTER TYPE "hidden_reason" ADD VALUE 'duplicate' AFTER 'low-quality';
