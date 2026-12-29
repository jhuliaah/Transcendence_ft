-- The last chat event (Event.seq) each member has seen, used to count unread messages.
ALTER TABLE "CommunityMembership" ADD COLUMN "lastReadSeq" INTEGER NOT NULL DEFAULT 0;

-- Nobody starts with the whole history unread.
UPDATE "CommunityMembership" AS m
SET "lastReadSeq" = COALESCE(
  (SELECT MAX(e."seq") FROM "Event" AS e WHERE e."communityId" = m."communityId"),
  0
);
