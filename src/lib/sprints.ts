// Sprint date helpers. All dates are IST calendar dates as "YYYY-MM-DD" strings,
// so no time zone conversion happens in the arithmetic.

export const SPRINT_LENGTH_DAYS = 14;
/** Thursday 12 Nov 2026. Sprints run Thursday to Wednesday. */
export const SPRINT_ANCHOR = "2026-11-12";
/** Seed sprints back to the one that contains this date. */
export const SEED_FROM = "2026-04-01";

const DAY_MS = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type SprintDates = { name: string; startDate: string; endDate: string };

function toDays(date: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Invalid date: ${date}`);
  const ms = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(ms)) throw new Error(`Invalid date: ${date}`);
  return Math.round(ms / DAY_MS);
}

function fromDays(days: number): string {
  return new Date(days * DAY_MS).toISOString().slice(0, 10);
}

export function addDays(date: string, n: number): string {
  return fromDays(toDays(date) + n);
}

/** Today's date in IST. */
export function todayIST(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
}

/** "Sprint 26 Nov – 9 Dec 2026", or with both years when the sprint crosses a year. */
export function sprintName(startDate: string, endDate: string): string {
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  const start = sy === ey ? `${sd} ${MONTHS[sm - 1]}` : `${sd} ${MONTHS[sm - 1]} ${sy}`;
  return `Sprint ${start} – ${ed} ${MONTHS[em - 1]} ${ey}`;
}

/** Start date of the anchored sprint that contains `date`. */
export function sprintStartFor(date: string, anchor = SPRINT_ANCHOR): string {
  const offset = toDays(date) - toDays(anchor);
  const index = Math.floor(offset / SPRINT_LENGTH_DAYS);
  return fromDays(toDays(anchor) + index * SPRINT_LENGTH_DAYS);
}

/** All anchored sprints from the one containing `from` to the one containing `to`. */
export function generateSprints(from: string, to: string, anchor = SPRINT_ANCHOR): SprintDates[] {
  if (toDays(from) > toDays(to)) throw new Error(`from (${from}) is after to (${to})`);
  const sprints: SprintDates[] = [];
  const last = toDays(sprintStartFor(to, anchor));
  for (let d = toDays(sprintStartFor(from, anchor)); d <= last; d += SPRINT_LENGTH_DAYS) {
    const startDate = fromDays(d);
    const endDate = fromDays(d + SPRINT_LENGTH_DAYS - 1);
    sprints.push({ name: sprintName(startDate, endDate), startDate, endDate });
  }
  return sprints;
}
