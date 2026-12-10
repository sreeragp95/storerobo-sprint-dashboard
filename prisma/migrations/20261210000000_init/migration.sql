-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "SyncSource" AS ENUM ('PARTNER_API', 'SLACK', 'REVIEWS');

-- CreateEnum
CREATE TYPE "SyncStatus" AS ENUM ('running', 'success', 'failed');

-- CreateEnum
CREATE TYPE "ExclusionRuleType" AS ENUM ('domain_exact', 'domain_contains', 'owner_email_contains');

-- CreateTable
CREATE TABLE "PartnerEvent" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "occurredAt" TIMESTAMPTZ(3) NOT NULL,
    "shopId" TEXT NOT NULL,
    "shopDomain" TEXT,
    "shopName" TEXT,
    "reasons" TEXT[],
    "description" TEXT,
    "chargeId" TEXT,
    "chargeName" TEXT,
    "chargeAmount" DECIMAL(12,2),
    "chargeIsTest" BOOLEAN,
    "creditName" TEXT,
    "creditAmount" DECIMAL(12,2),
    "currency" TEXT,
    "isInternal" BOOLEAN NOT NULL DEFAULT false,
    "raw" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "PartnerEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WidgetRating" (
    "ts" TEXT NOT NULL,
    "app" TEXT NOT NULL,
    "feedbackType" TEXT,
    "comment" TEXT,
    "rating" INTEGER NOT NULL,
    "shopDomain" TEXT,
    "postedAt" TIMESTAMPTZ(3) NOT NULL,
    "isInternal" BOOLEAN NOT NULL DEFAULT false,
    "raw" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "WidgetRating_pkey" PRIMARY KEY ("ts")
);

-- CreateTable
CREATE TABLE "AppReview" (
    "id" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "reviewerName" TEXT,
    "country" TEXT,
    "postedOn" DATE NOT NULL,
    "developerReplied" BOOLEAN NOT NULL DEFAULT false,
    "raw" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AppReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sprint" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Sprint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExcludedStore" (
    "id" SERIAL NOT NULL,
    "ruleType" "ExclusionRuleType" NOT NULL,
    "value" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExcludedStore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShopOwner" (
    "shopDomain" TEXT NOT NULL,
    "ownerEmail" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ShopOwner_pkey" PRIMARY KEY ("shopDomain")
);

-- CreateTable
CREATE TABLE "SyncRun" (
    "id" SERIAL NOT NULL,
    "source" "SyncSource" NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMPTZ(3),
    "status" "SyncStatus" NOT NULL DEFAULT 'running',
    "rowsAdded" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,

    CONSTRAINT "SyncRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PartnerEvent_type_occurredAt_idx" ON "PartnerEvent"("type", "occurredAt");

-- CreateIndex
CREATE INDEX "PartnerEvent_shopId_occurredAt_idx" ON "PartnerEvent"("shopId", "occurredAt");

-- CreateIndex
CREATE INDEX "PartnerEvent_shopDomain_idx" ON "PartnerEvent"("shopDomain");

-- CreateIndex
CREATE INDEX "WidgetRating_postedAt_idx" ON "WidgetRating"("postedAt");

-- CreateIndex
CREATE INDEX "WidgetRating_shopDomain_idx" ON "WidgetRating"("shopDomain");

-- CreateIndex
CREATE INDEX "AppReview_postedOn_idx" ON "AppReview"("postedOn");

-- CreateIndex
CREATE UNIQUE INDEX "Sprint_startDate_key" ON "Sprint"("startDate");

-- CreateIndex
CREATE UNIQUE INDEX "ExcludedStore_ruleType_value_key" ON "ExcludedStore"("ruleType", "value");

-- CreateIndex
CREATE INDEX "SyncRun_source_startedAt_idx" ON "SyncRun"("source", "startedAt");

