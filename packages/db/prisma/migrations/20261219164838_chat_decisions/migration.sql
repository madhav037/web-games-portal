SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- AlterEnum
ALTER TYPE "admin_action" ADD VALUE 'dismiss-chat-reports' AFTER 'second-factor-enabled';
ALTER TYPE "admin_action" ADD VALUE 'chat-strike' AFTER 'dismiss-chat-reports';
ALTER TYPE "admin_action" ADD VALUE 'hide-chat-message' AFTER 'chat-strike';
ALTER TYPE "admin_action" ADD VALUE 'remove-chat-access' AFTER 'hide-chat-message';
ALTER TYPE "admin_action" ADD VALUE 'restore-chat-access' AFTER 'remove-chat-access';
ALTER TYPE "admin_action" ADD VALUE 'clear-chat-name' AFTER 'restore-chat-access';

-- AlterTable
ALTER TABLE "admin_actions" ADD COLUMN     "target_user_id" UUID;

-- AlterTable
ALTER TABLE "chat_messages" ADD COLUMN     "hidden_at" TIMESTAMPTZ;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "chat_paused_until" TIMESTAMPTZ,
ADD COLUMN     "chat_removed_at" TIMESTAMPTZ;

-- CreateTable
CREATE TABLE "chat_strikes" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "admin_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_strikes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "chat_strikes_user_id_created_at_idx" ON "chat_strikes"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "chat_strikes_admin_user_id_idx" ON "chat_strikes"("admin_user_id");

-- CreateIndex
CREATE INDEX "admin_actions_target_user_id_idx" ON "admin_actions"("target_user_id");

-- AddForeignKey
ALTER TABLE "admin_actions" ADD CONSTRAINT "admin_actions_target_user_id_fkey" FOREIGN KEY ("target_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE NOT VALID;

-- AddForeignKey
ALTER TABLE "chat_strikes" ADD CONSTRAINT "chat_strikes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_strikes" ADD CONSTRAINT "chat_strikes_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
