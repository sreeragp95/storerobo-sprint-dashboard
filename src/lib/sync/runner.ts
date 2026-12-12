// Runs each source's sync with the lock and SyncRun logging. See docs/BUILD_SPEC.md section 6.4.
import { db } from "@/lib/db";
import { LOCK_MINUTES, SOURCE_LABELS, lockDecision, type Source } from "./lock";

export type SyncResult = { rowsAdded: number; notes?: string[] };

export type SourceOutcome = {
  source: Source;
  label: string;
  status: "success" | "failed" | "skipped";
  rowsAdded: number;
  message?: string;
  notes?: string[];
};

// Arbitrary constant for the Postgres advisory lock that guards check-then-insert.
const ADVISORY_LOCK_KEY = 7_311_204;

/** Atomically check the lock and create a running SyncRun. Returns its ID, or a refusal message. */
async function acquire(source: Source): Promise<{ runId: number } | { refused: string }> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ADVISORY_LOCK_KEY})`;
    const running = await tx.syncRun.findFirst({
      where: { source, status: "running" },
      orderBy: { startedAt: "desc" },
    });
    const decision = lockDecision(source, running?.startedAt ?? null);
    if (decision.action === "refuse") return { refused: decision.message };

    // Any run still "running" past the lock window died without finishing.
    await tx.syncRun.updateMany({
      where: { source, status: "running", startedAt: { lt: new Date(Date.now() - LOCK_MINUTES * 60_000) } },
      data: { status: "failed", finishedAt: new Date(), error: `No result after ${LOCK_MINUTES} minutes; treated as dead` },
    });
    const run = await tx.syncRun.create({ data: { source, status: "running" } });
    return { runId: run.id };
  });
}

export async function runSource(source: Source, fn: () => Promise<SyncResult>): Promise<SourceOutcome> {
  const label = SOURCE_LABELS[source];
  const lock = await acquire(source);
  if ("refused" in lock) return { source, label, status: "skipped", rowsAdded: 0, message: lock.refused };

  try {
    const result = await fn();
    await db.syncRun.update({
      where: { id: lock.runId },
      data: { status: "success", finishedAt: new Date(), rowsAdded: result.rowsAdded },
    });
    return { source, label, status: "success", rowsAdded: result.rowsAdded, notes: result.notes };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[sync] ${label} failed:`, err);
    await db.syncRun.update({
      where: { id: lock.runId },
      data: { status: "failed", finishedAt: new Date(), error: message.slice(0, 2000) },
    });
    return { source, label, status: "failed", rowsAdded: 0, message };
  }
}

/** Daily sync: each source runs separately, so one failing does not stop the others. */
export async function runAllSyncs(): Promise<SourceOutcome[]> {
  const { syncPartnerEvents } = await import("@/lib/partner/sync");
  const { syncSlackRatings } = await import("@/lib/slack/sync");
  const { syncAppReviews } = await import("@/lib/reviews/sync");
  const { recomputeInternalFlags } = await import("@/lib/internal-stores-db");
  const { markClosedStoreUninstalls } = await import("@/lib/partner/closure");

  const outcomes = [
    await runSource("PARTNER_API", () => syncPartnerEvents()),
    await runSource("SLACK", () => syncSlackRatings()),
    await runSource("REVIEWS", () => syncAppReviews()),
  ];
  // Widget ratings use internal shops found in Partner data, so refresh flags at the end.
  await recomputeInternalFlags();
  await markClosedStoreUninstalls();
  return outcomes;
}
