SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- AlterTable
ALTER TABLE "challenges" ADD COLUMN     "creator_user_id" UUID;

-- CreateIndex
CREATE INDEX "challenges_creator_user_id_idx" ON "challenges"("creator_user_id");

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_creator_user_id_fkey" FOREIGN KEY ("creator_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE NOT VALID;
