// Reads and writes the watch scan schedule (AppSetting "watchSchedule"). Server only.
import { db } from "@/lib/db";
import { DEFAULT_WATCH_SCHEDULE, WATCH_SCHEDULE_KEY, WatchSchedule } from "./schedule";

export type LoadedSchedule = WatchSchedule & { updatedBy: string | null; updatedAt: Date | null; stored: boolean };

/** The saved schedule, or the default (daily) if none is saved or the table is not migrated yet. */
export async function loadWatchSchedule(): Promise<LoadedSchedule> {
  try {
    const row = await db.appSetting.findUnique({ where: { key: WATCH_SCHEDULE_KEY } });
    const parsed = row ? WatchSchedule.safeParse(row.value) : null;
    if (row && parsed?.success) return { ...parsed.data, updatedBy: row.updatedBy, updatedAt: row.updatedAt, stored: true };
  } catch (err) {
    // A missing AppSetting table must not stop the daily scan.
    console.error("Could not read the watch schedule; using the default", err);
  }
  return { ...DEFAULT_WATCH_SCHEDULE, updatedBy: null, updatedAt: null, stored: false };
}

export async function saveWatchSchedule(s: WatchSchedule, by: string): Promise<void> {
  const value = WatchSchedule.parse(s);
  await db.appSetting.upsert({
    where: { key: WATCH_SCHEDULE_KEY },
    create: { key: WATCH_SCHEDULE_KEY, value, updatedBy: by },
    update: { value, updatedBy: by },
  });
}
