-- Settings changed from the Settings page (first: the watch scan schedule). Code falls back to
-- defaults while this table is missing, so it can be applied before or after the deploy.
CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("key")
);
