// The automatic watch scan's schedule, set on the Settings page and stored in AppSetting.
// Vercel Cron calls /api/cron/watch once a day (vercel.json; the Hobby plan allows no more);
// the route runs the scan only when this schedule says today is a scan day.
// No database code here: the Settings editor imports it in the browser. See schedule-db.ts.
import { z } from "zod";

export const WATCH_SCHEDULE_KEY = "watchSchedule";
/** When Vercel Cron calls the scan route ("45 0 * * *" UTC). Hobby plans run it within that hour. */
export const CRON_TIME_IST = "6:15 AM IST";

export const FREQUENCIES = [
  { id: "daily", label: "Every day" },
  { id: "weekdays", label: "Weekdays (Mon to Fri)" },
  { id: "twice_weekly", label: "Twice a week (Mon and Thu)" },
  { id: "weekly", label: "Once a week" },
] as const;
export type Frequency = (typeof FREQUENCIES)[number]["id"];

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export const WatchSchedule = z.object({
  enabled: z.boolean(),
  frequency: z.enum(FREQUENCIES.map((f) => f.id) as [Frequency, ...Frequency[]]),
  /** Once a week only: 0 = Sunday … 6 = Saturday. */
  weekday: z.number().int().min(0).max(6),
});
export type WatchSchedule = z.infer<typeof WatchSchedule>;

export const DEFAULT_WATCH_SCHEDULE: WatchSchedule = { enabled: true, frequency: "daily", weekday: 1 };

/** Day of the week of an IST date (YYYY-MM-DD), 0 = Sunday. */
export function weekdayOf(dateIst: string): number {
  return new Date(`${dateIst}T00:00:00Z`).getUTCDay();
}

/** Whether the daily cron call on this IST date should run the scan. */
export function isScanDay(s: WatchSchedule, dateIst: string): boolean {
  if (!s.enabled) return false;
  const d = weekdayOf(dateIst);
  switch (s.frequency) {
    case "daily":
      return true;
    case "weekdays":
      return d >= 1 && d <= 5;
    case "twice_weekly":
      return d === 1 || d === 4;
    case "weekly":
      return d === s.weekday;
  }
}

/** One line for the Settings page and the cron's skip reason. */
export function describeSchedule(s: WatchSchedule): string {
  if (!s.enabled) return "Automatic scan is off. Use Scan now on the watch page to scan by hand.";
  const when =
    s.frequency === "weekly" ? `every ${WEEKDAYS[s.weekday]}` : s.frequency === "daily" ? "every day" : s.frequency === "weekdays" ? "Monday to Friday" : "every Monday and Thursday";
  return `Scans ${when} at about ${CRON_TIME_IST}.`;
}
