// Vercel Cron sends "Authorization: Bearer <CRON_SECRET>".
// https://vercel.com/docs/cron-jobs/manage-cron-jobs
import { timingSafeEqual } from "node:crypto";

export function cronAuthorised(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(header);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
