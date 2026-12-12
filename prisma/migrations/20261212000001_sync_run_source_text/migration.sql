-- SyncRun.source holds "watch:<source name>" as well as the three metrics sources, so it becomes text.
-- Existing rows keep their values. Applied separately from the watch tables so the running
-- deployment (which still sends the enum type) keeps working until the new code is live.
ALTER TABLE "SyncRun" ALTER COLUMN "source" TYPE TEXT USING "source"::text;

DROP TYPE "SyncSource";
