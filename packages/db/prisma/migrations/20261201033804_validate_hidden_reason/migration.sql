SET lock_timeout = '5s';
SET statement_timeout = '60s';

ALTER TABLE "games" VALIDATE CONSTRAINT "games_hidden_reason_check";
