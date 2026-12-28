-- CreateEnum
CREATE TYPE "TaskParticipationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REFUSED', 'LEFT');

-- CreateTable
CREATE TABLE "TaskParticipation" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "TaskParticipationStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaskParticipation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TaskParticipation_taskId_status_idx" ON "TaskParticipation"("taskId", "status");

-- CreateIndex
CREATE INDEX "TaskParticipation_userId_idx" ON "TaskParticipation"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "TaskParticipation_taskId_userId_key" ON "TaskParticipation"("taskId", "userId");

-- AddForeignKey
ALTER TABLE "TaskParticipation" ADD CONSTRAINT "TaskParticipation_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "ProjectTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskParticipation" ADD CONSTRAINT "TaskParticipation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
