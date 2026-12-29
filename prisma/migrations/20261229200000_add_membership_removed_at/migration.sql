-- AlterTable
ALTER TABLE "CommunityMembership" ADD COLUMN     "removedAt" TIMESTAMP(3);

-- Backfill: whoever is removed today also needs an approval or an invitation to come back.
UPDATE "CommunityMembership"
SET "removedAt" = "updatedAt"
WHERE "status" = 'REMOVED';
