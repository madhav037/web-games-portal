SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- CreateEnum
CREATE TYPE "chat_report_reason" AS ENUM ('bullying', 'sexual', 'personal-info', 'spam', 'under-13', 'other');

-- CreateEnum
CREATE TYPE "chat_report_status" AS ENUM ('open', 'dismissed', 'upheld');

-- CreateTable
CREATE TABLE "chat_reports" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "room_id" UUID,
    "message_id" UUID,
    "reported_user_id" UUID NOT NULL,
    "reporter_user_id" UUID NOT NULL,
    "reason" "chat_report_reason" NOT NULL,
    "status" "chat_report_status" NOT NULL DEFAULT 'open',
    "evidence" JSONB,
    "resolved_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_reports_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chat_reports_not_self_check" CHECK ("reporter_user_id" <> "reported_user_id"),
    CONSTRAINT "chat_reports_evidence_check" CHECK ("evidence" IS NULL OR jsonb_typeof("evidence") = 'array')
);

-- CreateIndex
CREATE UNIQUE INDEX "chat_reports_reporter_user_id_message_id_key" ON "chat_reports"("reporter_user_id", "message_id") WHERE "message_id" IS NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "chat_reports_open_member_report_key" ON "chat_reports"("reporter_user_id", "reported_user_id", "room_id") WHERE "message_id" IS NULL AND "status" = 'open';

-- CreateIndex
CREATE INDEX "chat_reports_reported_user_id_status_created_at_idx" ON "chat_reports"("reported_user_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "chat_reports_room_id_idx" ON "chat_reports"("room_id");

-- AddForeignKey
ALTER TABLE "chat_reports" ADD CONSTRAINT "chat_reports_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_reports" ADD CONSTRAINT "chat_reports_reported_user_id_fkey" FOREIGN KEY ("reported_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_reports" ADD CONSTRAINT "chat_reports_reporter_user_id_fkey" FOREIGN KEY ("reporter_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
