-- CreateEnum
CREATE TYPE "VoteChoice" AS ENUM ('YES', 'NO');

-- CreateEnum
CREATE TYPE "VoteObjection" AS ENUM ('CHANGE', 'VETO');

-- CreateTable
CREATE TABLE "Vote" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "choice" "VoteChoice" NOT NULL,
    "objection" "VoteObjection",
    "comment" TEXT,
    "eventId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Vote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Vote_eventId_key" ON "Vote"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "Vote_proposalId_userId_key" ON "Vote"("proposalId", "userId");

-- AddForeignKey
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_proposalId_userId_fkey" FOREIGN KEY ("proposalId", "userId") REFERENCES "ProposalVoter"("proposalId", "userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A Yes carries nothing else. A No says what it asks for and why.
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_shape" CHECK (
  ("choice" = 'YES' AND "objection" IS NULL AND "comment" IS NULL)
  OR ("choice" = 'NO' AND "objection" IS NOT NULL AND "comment" IS NOT NULL AND length(btrim("comment")) > 0)
);

-- A registered vote never changes. The application has no code path that updates it; this
-- keeps it true even for a stray query.
CREATE FUNCTION "reject_vote_update"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Votes are immutable';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Vote_immutable"
  BEFORE UPDATE ON "Vote"
  FOR EACH ROW EXECUTE FUNCTION "reject_vote_update"();
