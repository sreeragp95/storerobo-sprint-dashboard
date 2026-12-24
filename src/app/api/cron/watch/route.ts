// Daily watch scan, called by Vercel Cron after the metrics sync. Each source runs separately and
// is logged in SyncRun as "watch:<name>". The schedule on the Settings page decides whether
// today is a scan day; on other days (or when it is off) the call returns without scanning.
import { cronAuthorised } from "@/lib/cron-auth";
import { todayIST } from "@/lib/sprints";
import { runWatchScan } from "@/lib/watch/runner";
import { describeSchedule, isScanDay } from "@/lib/watch/schedule";
import { loadWatchSchedule } from "@/lib/watch/schedule-db";

export const maxDuration = 300;

export async function GET(request: Request) {
  if (!cronAuthorised(request.headers.get("authorization"))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const schedule = await loadWatchSchedule();
  if (!isScanDay(schedule, todayIST())) return Response.json({ skipped: true, reason: describeSchedule(schedule) });
  const result = await runWatchScan({ budgetMs: 220_000 });
  const failed = result.outcomes.some((o) => o.status === "failed");
  return Response.json(result, { status: failed ? 500 : 200 });
}
