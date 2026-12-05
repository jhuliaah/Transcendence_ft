-- AlterTable
ALTER TABLE "CommunityMembership" ADD COLUMN     "joinedAt" TIMESTAMP(3);

-- Backfill
UPDATE "CommunityMembership"
SET "joinedAt" = "createdAt"
WHERE "status" = 'ACTIVE';
