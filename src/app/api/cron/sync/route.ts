// Daily sync, called by Vercel Cron with "Authorization: Bearer <CRON_SECRET>".
// https://vercel.com/docs/cron-jobs/manage-cron-jobs
import { timingSafeEqual } from "node:crypto";
import { runAllSyncs } from "@/lib/sync/runner";

export const maxDuration = 300;

function authorised(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(header);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function GET(request: Request) {
  if (!authorised(request.headers.get("authorization"))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const outcomes = await runAllSyncs();
  const failed = outcomes.some((o) => o.status === "failed");
  return Response.json({ outcomes }, { status: failed ? 500 : 200 });
}
