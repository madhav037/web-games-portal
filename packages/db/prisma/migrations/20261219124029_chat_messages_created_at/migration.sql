SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- CreateIndex
CREATE INDEX "chat_messages_created_at_idx" ON "chat_messages"("created_at");
