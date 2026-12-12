// "Scan now": runs the watch scan for a signed-in user, with the same per-source lock as the cron.
import { getUser } from "@/auth";
import { runWatchScan } from "@/lib/watch/runner";

export const maxDuration = 300;

export async function POST() {
  if (!(await getUser())) return Response.json({ error: "Sign in required" }, { status: 401 });
  // Leave headroom under the 300 s limit; items not reached stay pending for the next scan.
  const result = await runWatchScan({ budgetMs: 220_000 });
  return Response.json(result);
}
