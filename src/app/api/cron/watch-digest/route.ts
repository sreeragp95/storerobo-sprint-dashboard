// Weekly watch digest, Monday 9 AM IST (03:30 UTC) by Vercel Cron.
import { cronAuthorised } from "@/lib/cron-auth";
import { db } from "@/lib/db";
import { sendWeeklyDigest } from "@/lib/watch/alerts";

export async function GET(request: Request) {
  if (!cronAuthorised(request.headers.get("authorization"))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  let runId: number | null = null;
  try {
    runId = (await db.syncRun.create({ data: { source: "watch:weekly digest", status: "running" } })).id;
    const message = await sendWeeklyDigest();
    await db.syncRun.update({ where: { id: runId }, data: { status: "success", finishedAt: new Date() } });
    return Response.json({ message });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[watch-digest]", err);
    if (runId !== null) await db.syncRun.update({ where: { id: runId }, data: { status: "failed", finishedAt: new Date(), error: message } }).catch(() => {});
    return Response.json({ error: message }, { status: 500 });
  }
}
