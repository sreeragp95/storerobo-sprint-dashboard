// "Sync now": runs all three syncs for a signed-in user. Same lock as the cron route.
import { getUser } from "@/auth";
import { runAllSyncs } from "@/lib/sync/runner";

// Vercel Hobby with Fluid compute allows up to 300 seconds.
export const maxDuration = 300;

export async function POST() {
  if (!(await getUser())) return Response.json({ error: "Sign in required" }, { status: 401 });
  const outcomes = await runAllSyncs();
  return Response.json({ outcomes });
}
