SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateIndex
CREATE INDEX "games_search_idx" ON "games" USING GIN (to_tsvector('english', "title" || ' ' || coalesce("description", '')));

-- CreateIndex
CREATE INDEX "games_title_trgm_idx" ON "games" USING GIN ("title" gin_trgm_ops);
