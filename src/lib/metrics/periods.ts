// Period presets and comparison periods. See docs/BUILD_SPEC.md section 5 ("Comparison").
// All dates are IST calendar dates ("YYYY-MM-DD"), inclusive of both ends.
import { addDays } from "@/lib/sprints";

export type DateRange = { from: string; to: string };
export type SprintRow = { name: string; startDate: string; endDate: string };
export type Preset = "this_sprint" | "last_sprint" | "last_30_days" | "last_3_sprints" | "custom";

export const PRESETS: { id: Exclude<Preset, "custom">; label: string }[] = [
  { id: "this_sprint", label: "This sprint" },
  { id: "last_sprint", label: "Last sprint" },
  { id: "last_30_days", label: "Last 30 days" },
  { id: "last_3_sprints", label: "Last 3 sprints" },
];

export type Period = {
  preset: Preset;
  title: string;
  range: DateRange;
  comparison: DateRange;
  /** Sprint still running: compare elapsed days only, labelled "so far". */
  soFar: boolean;
};

const DAY_MS = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

/** Number of days in an inclusive range. */
export function rangeLength(r: DateRange): number {
  return daysBetween(r.from, r.to) + 1;
}

export function formatDay(date: string, withYear = true): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ""}`;
}

export function formatRange(r: DateRange): string {
  const sameYear = r.from.slice(0, 4) === r.to.slice(0, 4);
  return `${formatDay(r.from, !sameYear)} – ${formatDay(r.to)}`;
}

/** The same number of days just before the range. */
export function previousSameLength(r: DateRange): DateRange {
  const n = rangeLength(r);
  return { from: addDays(r.from, -n), to: addDays(r.from, -1) };
}

/** UTC instants for an IST date range: [start, endExclusive). */
export function istRangeToUtc(r: DateRange): { gte: Date; lt: Date } {
  return {
    gte: new Date(`${r.from}T00:00:00+05:30`),
    lt: new Date(`${addDays(r.to, 1)}T00:00:00+05:30`),
  };
}

/** IST calendar date of an instant. */
export function istDate(d: Date): string {
  return new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

function sortedSprints(sprints: SprintRow[]): SprintRow[] {
  return [...sprints].sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export function resolvePeriod(
  preset: Preset,
  sprints: SprintRow[],
  today: string,
  custom?: DateRange,
): Period {
  const all = sortedSprints(sprints);
  const currentIndex = all.findIndex((s) => s.startDate <= today && today <= s.endDate);
  // If today isn't inside a sprint, treat the last sprint that started before today as current.
  const idx = currentIndex !== -1 ? currentIndex : all.findLastIndex((s) => s.startDate <= today);

  const sprintRange = (s: SprintRow): DateRange => ({ from: s.startDate, to: s.endDate });

  if (preset === "custom") {
    if (!custom || custom.from > custom.to) throw new Error("Custom range needs from <= to");
    return { preset, title: formatRange(custom), range: custom, comparison: previousSameLength(custom), soFar: false };
  }

  if (preset === "last_30_days") {
    const range = { from: addDays(today, -29), to: today };
    return { preset, title: "Last 30 days", range, comparison: previousSameLength(range), soFar: false };
  }

  if (idx === -1) {
    // No sprints yet: fall back to the last 14 days.
    const range = { from: addDays(today, -13), to: today };
    return { preset, title: formatRange(range), range, comparison: previousSameLength(range), soFar: false };
  }

  if (preset === "this_sprint") {
    const cur = all[idx];
    const running = today <= cur.endDate;
    const range = { from: cur.startDate, to: running ? today : cur.endDate };
    const prev = all[idx - 1];
    let comparison: DateRange;
    if (!prev) comparison = previousSameLength(range);
    else if (running) {
      const elapsed = rangeLength(range);
      const to = addDays(prev.startDate, elapsed - 1);
      comparison = { from: prev.startDate, to: to < prev.endDate ? to : prev.endDate };
    } else comparison = sprintRange(prev);
    return { preset, title: cur.name, range, comparison, soFar: running };
  }

  if (preset === "last_sprint") {
    const s = all[idx - 1] ?? all[idx];
    const prev = all[all.indexOf(s) - 1];
    const range = sprintRange(s);
    return { preset, title: s.name, range, comparison: prev ? sprintRange(prev) : previousSameLength(range), soFar: false };
  }

  // last_3_sprints: the three completed sprints before the current one.
  const end = idx; // exclusive
  const three = all.slice(Math.max(0, end - 3), end);
  const prevThree = all.slice(Math.max(0, end - 6), Math.max(0, end - 3));
  if (three.length === 0) return resolvePeriod("this_sprint", sprints, today);
  const range = { from: three[0].startDate, to: three.at(-1)!.endDate };
  const comparison = prevThree.length
    ? { from: prevThree[0].startDate, to: prevThree.at(-1)!.endDate }
    : previousSameLength(range);
  return { preset, title: `Last 3 sprints: ${formatRange(range)}`, range, comparison, soFar: false };
}
