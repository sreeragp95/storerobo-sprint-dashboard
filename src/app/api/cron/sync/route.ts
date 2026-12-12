// Daily sync, called by Vercel Cron with "Authorization: Bearer <CRON_SECRET>".
// https://vercel.com/docs/cron-jobs/manage-cron-jobs
import { cronAuthorised } from "@/lib/cron-auth";
import { runAllSyncs } from "@/lib/sync/runner";

export const maxDuration = 300;

export async function GET(request: Request) {
  if (!cronAuthorised(request.headers.get("authorization"))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const outcomes = await runAllSyncs();
  const failed = outcomes.some((o) => o.status === "failed");
  return Response.json({ outcomes }, { status: failed ? 500 : 200 });
}
