-- CreateTable
CREATE TABLE "CommunityEvent" (
    "id" TEXT NOT NULL,
    "communityId" TEXT NOT NULL,
    "actorId" TEXT,
    "type" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommunityEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CommunityEvent_communityId_createdAt_id_idx" ON "CommunityEvent"("communityId", "createdAt", "id");

-- The log is append-only: rows can be inserted but never changed or removed.
CREATE FUNCTION "community_event_is_immutable"() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'CommunityEvent is append-only: % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "CommunityEvent_append_only"
BEFORE UPDATE OR DELETE ON "CommunityEvent"
FOR EACH ROW EXECUTE FUNCTION "community_event_is_immutable"();
