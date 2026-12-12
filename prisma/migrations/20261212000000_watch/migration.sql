-- CreateEnum
CREATE TYPE "WatchKind" AS ENUM ('shopify', 'competitor');

-- CreateEnum
CREATE TYPE "WatchMethod" AS ENUM ('rss', 'page', 'appStoreListing', 'versionSchedule');

-- CreateEnum
CREATE TYPE "WatchStatus" AS ENUM ('New', 'Reviewing', 'Planned', 'NotRelevant');



-- CreateTable
CREATE TABLE "WatchSource" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "WatchKind" NOT NULL,
    "competitorName" TEXT,
    "url" TEXT NOT NULL,
    "method" "WatchMethod" NOT NULL,
    "updateFrequency" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastCheckedAt" TIMESTAMPTZ(3),
    "lastSnapshotHash" TEXT,
    "lastSnapshotText" TEXT,
    "lastError" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WatchSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WatchItem" (
    "id" SERIAL NOT NULL,
    "sourceId" INTEGER NOT NULL,
    "kind" "WatchKind" NOT NULL,
    "shownAsShopify" BOOLEAN NOT NULL DEFAULT false,
    "entryKey" TEXT NOT NULL,
    "link" TEXT NOT NULL,
    "publishedAt" TIMESTAMPTZ(3),
    "firstSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rawTitle" TEXT NOT NULL,
    "rawText" TEXT NOT NULL,
    "textHash" TEXT NOT NULL,
    "categories" TEXT[],
    "aiStatus" TEXT NOT NULL DEFAULT 'pending',
    "aiError" TEXT,
    "promptVersion" TEXT,
    "model" TEXT,
    "relevant" BOOLEAN,
    "type" TEXT,
    "impact" TEXT,
    "areas" TEXT[],
    "title" TEXT,
    "whyItMatters" TEXT,
    "suggestedAction" TEXT,
    "deadline" DATE,
    "deadlineLabel" TEXT,
    "gap" TEXT,
    "relatedItemId" INTEGER,
    "status" "WatchStatus" NOT NULL DEFAULT 'New',
    "statusChangedBy" TEXT,
    "statusChangedAt" TIMESTAMPTZ(3),
    "note" TEXT,
    "jiraKey" TEXT,
    "onRoadmapAt" TIMESTAMPTZ(3),
    "alertedAt" TIMESTAMPTZ(3),

    CONSTRAINT "WatchItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WatchDecision" (
    "id" SERIAL NOT NULL,
    "itemId" INTEGER NOT NULL,
    "fromStatus" "WatchStatus" NOT NULL,
    "toStatus" "WatchStatus" NOT NULL,
    "by" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "WatchDecision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WatchSource_name_key" ON "WatchSource"("name");

-- CreateIndex
CREATE INDEX "WatchItem_publishedAt_idx" ON "WatchItem"("publishedAt");

-- CreateIndex
CREATE INDEX "WatchItem_status_idx" ON "WatchItem"("status");

-- CreateIndex
CREATE UNIQUE INDEX "WatchItem_sourceId_entryKey_key" ON "WatchItem"("sourceId", "entryKey");

-- CreateIndex
CREATE INDEX "WatchDecision_itemId_at_idx" ON "WatchDecision"("itemId", "at");


-- AddForeignKey
ALTER TABLE "WatchItem" ADD CONSTRAINT "WatchItem_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "WatchSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WatchDecision" ADD CONSTRAINT "WatchDecision_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "WatchItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
