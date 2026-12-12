// Daily watch scan, called by Vercel Cron after the metrics sync. Each source runs separately and
// is logged in SyncRun as "watch:<name>".
import { cronAuthorised } from "@/lib/cron-auth";
import { runWatchScan } from "@/lib/watch/runner";

export const maxDuration = 300;

export async function GET(request: Request) {
  if (!cronAuthorised(request.headers.get("authorization"))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const result = await runWatchScan({ budgetMs: 220_000 });
  const failed = result.outcomes.some((o) => o.status === "failed");
  return Response.json(result, { status: failed ? 500 : 200 });
}
