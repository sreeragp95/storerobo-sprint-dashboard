// Backfill: runs the same sync code over a long range, then prints totals for the last 4 sprints.
// Usage: npm run backfill -- --from 2026-01-01 [--to 2026-03-31] [--only partner,slack,reviews]
import "dotenv/config";
import { recomputeInternalFlags } from "@/lib/internal-stores-db";
import { classifyActivations, computeKpis, type EventRow } from "@/lib/metrics/compute";
import { loadSprints } from "@/lib/metrics/dashboard";
import { istRangeToUtc } from "@/lib/metrics/periods";
import { markClosedStoreUninstalls } from "@/lib/partner/closure";
import { syncPartnerEvents } from "@/lib/partner/sync";
import { syncAppReviews } from "@/lib/reviews/sync";
import { syncSlackRatings } from "@/lib/slack/sync";
import { runSource } from "@/lib/sync/runner";
import { todayIST } from "@/lib/sprints";
import { db } from "@/lib/db";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
}

async function main() {
  const from = arg("from") ?? "2026-04-01";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) throw new Error("--from must be YYYY-MM-DD");
  const only = new Set((arg("only") ?? "partner,slack,reviews").split(","));
  const to = arg("to");
  if (to && !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw new Error("--to must be YYYY-MM-DD");
  const fromDate = new Date(`${from}T00:00:00+05:30`);
  // End of the --to day in IST (inclusive).
  const toDate = to ? new Date(new Date(`${to}T00:00:00+05:30`).getTime() + 86_400_000 - 1) : undefined;
  console.log(`Backfill from ${from}${to ? ` to ${to}` : ""} (IST)\n`);

  if (only.has("partner")) {
    const o = await runSource("PARTNER_API", () => syncPartnerEvents({ from: fromDate, to: toDate }));
    console.log(`Partner API: ${o.status}${o.message ? ` – ${o.message}` : ""}`);
    o.notes?.forEach((n) => console.log(`  ${n}`));
  }
  if (only.has("slack")) {
    const o = await runSource("SLACK", async () => {
      const r = await syncSlackRatings({ from: fromDate, to: toDate });
      if (r.stats.skippedSamples.length) {
        console.log("  Skipped messages (first 10):");
        r.stats.skippedSamples.slice(0, 10).forEach((s) => console.log(`    ${s.ts}: ${s.reason} – ${s.detail}`));
      }
      return r;
    });
    console.log(`Slack: ${o.status}${o.message ? ` – ${o.message}` : ""}`);
    o.notes?.forEach((n) => console.log(`  ${n}`));
  }
  if (only.has("reviews")) {
    const o = await runSource("REVIEWS", () => syncAppReviews({ full: true }));
    console.log(`Reviews: ${o.status}${o.message ? ` – ${o.message}` : ""}`);
    o.notes?.forEach((n) => console.log(`  ${n}`));
  }
  await recomputeInternalFlags();
  await markClosedStoreUninstalls();

  // Totals for the last 4 completed sprints, using the section 5 definitions.
  const today = todayIST();
  const sprints = (await loadSprints()).filter((s) => s.endDate < today).slice(-4);
  if (sprints.length === 0) return;
  const { lt } = istRangeToUtc({ from: sprints[0].startDate, to: sprints.at(-1)!.endDate });
  const rows = await db.partnerEvent.findMany({ where: { isInternal: false, occurredAt: { lt } } });
  const events: EventRow[] = rows.map((e) => ({
    ...e,
    chargeAmount: e.chargeAmount === null ? null : Number(e.chargeAmount),
    creditAmount: e.creditAmount === null ? null : Number(e.creditAmount),
  }));
  const ratings = await db.widgetRating.findMany({ where: { isInternal: false } });
  const reviews = (await db.appReview.findMany()).map((r) => ({ ...r, postedOn: r.postedOn.toISOString().slice(0, 10) }));
  const activations = classifyActivations(events);

  console.log("\nLast 4 sprints (internal stores excluded):");
  console.table(
    sprints.map((s) => {
      const k = computeKpis({ from: s.startDate, to: s.endDate }, events, activations, ratings, reviews);
      return {
        Sprint: s.name.replace("Sprint ", ""),
        Installs: k.installs,
        Uninstalls: k.uninstalls,
        "Net growth": k.netGrowth,
        "New subs": k.newSubscriptions,
        "Plan changes": k.planChanges,
        Credits: k.credits.count,
        "Widget ratings": k.widgetCount,
        "Widget avg": k.widgetAverage ?? "–",
        Reviews: k.newReviews,
      };
    }),
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
