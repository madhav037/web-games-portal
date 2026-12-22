SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- CreateIndex
CREATE INDEX "reports_open_created_at_idx" ON "reports"("created_at") WHERE "status" = 'open';

-- CreateIndex
CREATE INDEX "chat_reports_open_created_at_idx" ON "chat_reports"("created_at") WHERE "status" = 'open';
