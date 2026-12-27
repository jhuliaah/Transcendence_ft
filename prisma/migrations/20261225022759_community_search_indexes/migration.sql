-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- CreateIndex
CREATE INDEX "Community_name_trgm_idx" ON "Community" USING GIN ("name" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "Community_description_trgm_idx" ON "Community" USING GIN ("description" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "Community_public_recent_idx" ON "Community"("createdAt" DESC, "id") WHERE ("visibility" = 'PUBLIC' AND "deletedAt" IS NULL);

-- CreateIndex
CREATE INDEX "Community_public_name_idx" ON "Community"("name", "id") WHERE ("visibility" = 'PUBLIC' AND "deletedAt" IS NULL);

-- CreateIndex
CREATE INDEX "Community_public_join_recent_idx" ON "Community"("joinPolicy", "createdAt" DESC, "id") WHERE ("visibility" = 'PUBLIC' AND "deletedAt" IS NULL);

-- CreateIndex
CREATE INDEX "CommunityMembership_active_community_idx" ON "CommunityMembership"("communityId") WHERE ("status" = 'ACTIVE');
