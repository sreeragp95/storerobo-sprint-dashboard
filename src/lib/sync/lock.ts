// Sync lock rules. See docs/BUILD_SPEC.md section 6.4.

export const LOCK_MINUTES = 15;

export const SOURCE_LABELS = {
  PARTNER_API: "Partner API",
  SLACK: "Slack",
  REVIEWS: "Reviews",
} as const;

export type Source = keyof typeof SOURCE_LABELS;
/** A metrics source, or "watch:<name>" for a watch source. Each key has its own lock. */
export type SyncKey = Source | `watch:${string}`;

export function syncLabel(key: SyncKey): string {
  return key.startsWith("watch:") ? key.slice("watch:".length) : SOURCE_LABELS[key as Source];
}

export type LockDecision =
  | { action: "run" }
  | { action: "refuse"; message: string };

/** Decide whether a source may sync, given its latest run still marked `running` (if any). */
export function lockDecision(
  source: SyncKey,
  runningSince: Date | null,
  now: Date = new Date(),
): LockDecision {
  if (!runningSince) return { action: "run" };
  const minutes = (now.getTime() - runningSince.getTime()) / 60_000;
  if (minutes >= LOCK_MINUTES) return { action: "run" }; // treated as dead
  const ago = Math.max(0, Math.floor(minutes));
  const when = ago === 0 ? "less than a minute ago" : `${ago} minute${ago === 1 ? "" : "s"} ago`;
  return { action: "refuse", message: `${syncLabel(source)} ${source.startsWith("watch:") ? "scan" : "sync"} already running, started ${when}` };
}
