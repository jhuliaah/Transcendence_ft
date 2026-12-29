-- A project whose voting ended without quorum.
ALTER TYPE "ProjectStatus" ADD VALUE 'EXPIRED';

-- CreateEnum
CREATE TYPE "ProposalType" AS ENUM ('PROJECT', 'RULES');

-- CreateEnum
CREATE TYPE "ProposalStatus" AS ENUM ('OPEN', 'APPROVED', 'REJECTED', 'EXPIRED');

-- CreateTable
CREATE TABLE "Proposal" (
    "id" TEXT NOT NULL,
    "communityId" TEXT NOT NULL,
    "type" "ProposalType" NOT NULL,
    "projectId" TEXT,
    "eventId" TEXT NOT NULL,
    "resultEventId" TEXT,
    "rules" JSONB NOT NULL,
    "status" "ProposalStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closesAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "Proposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProposalVoter" (
    "proposalId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "ProposalVoter_pkey" PRIMARY KEY ("proposalId","userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Proposal_projectId_key" ON "Proposal"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "Proposal_eventId_key" ON "Proposal"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "Proposal_resultEventId_key" ON "Proposal"("resultEventId");

-- CreateIndex
CREATE INDEX "Proposal_communityId_status_closesAt_idx" ON "Proposal"("communityId", "status", "closesAt");

-- CreateIndex
CREATE INDEX "ProposalVoter_userId_idx" ON "ProposalVoter"("userId");

-- AddForeignKey
ALTER TABLE "Proposal" ADD CONSTRAINT "Proposal_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proposal" ADD CONSTRAINT "Proposal_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proposal" ADD CONSTRAINT "Proposal_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proposal" ADD CONSTRAINT "Proposal_resultEventId_fkey" FOREIGN KEY ("resultEventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposalVoter" ADD CONSTRAINT "ProposalVoter_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "Proposal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposalVoter" ADD CONSTRAINT "ProposalVoter_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The system user "Arenium" signs the events the server writes by itself (rules, results).
-- It has no password and its e-mail domain (.invalid) can never receive mail, so nobody can
-- sign in as it, not even through Google. It belongs to no community, so it never votes.
-- The id is fixed: the code refers to it (ARENIUM_USER_ID).
INSERT INTO "User" ("id", "email", "name")
VALUES ('arenium-system-user', 'arenium@system.invalid', 'Arenium')
ON CONFLICT ("id") DO NOTHING;
