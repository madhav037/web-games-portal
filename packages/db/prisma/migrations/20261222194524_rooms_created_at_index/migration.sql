SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- CreateIndex
CREATE INDEX "rooms_created_at_idx" ON "rooms"("created_at");
