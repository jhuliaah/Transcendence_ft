-- CreateTable
CREATE TABLE "ProjectTask" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "stack" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "percent" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectTask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProjectTask_projectId_createdAt_idx" ON "ProjectTask"("projectId", "createdAt");

-- AddForeignKey
ALTER TABLE "ProjectTask" ADD CONSTRAINT "ProjectTask_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The database refuses values the application should never write.
ALTER TABLE "ProjectTask" ADD CONSTRAINT "ProjectTask_capacity_positive" CHECK ("capacity" >= 1);
ALTER TABLE "ProjectTask" ADD CONSTRAINT "ProjectTask_percent_range" CHECK ("percent" >= 1 AND "percent" <= 100);

-- The share of the community in the profit of the project, in whole percent. It may be 0.
ALTER TABLE "Project" ADD COLUMN "communityShare" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Project" ADD CONSTRAINT "Project_communityShare_range" CHECK ("communityShare" >= 0 AND "communityShare" <= 100);
