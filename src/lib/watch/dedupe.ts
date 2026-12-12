// Decide which scanned entries are new, which changed, and which are already stored.
import { textHash } from "./text";
import type { ScannedEntry } from "./types";

export type Existing = { id: number; entryKey: string; textHash: string };
export type Plan = {
  create: (ScannedEntry & { textHash: string })[];
  update: { id: number; entry: ScannedEntry & { textHash: string } }[];
  unchanged: number;
};

export function planUpserts(entries: ScannedEntry[], existing: Existing[]): Plan {
  const byKey = new Map(existing.map((e) => [e.entryKey, e]));
  const plan: Plan = { create: [], update: [], unchanged: 0 };
  const seen = new Set<string>();
  for (const e of entries) {
    if (seen.has(e.entryKey)) continue; // the same link twice in one feed
    seen.add(e.entryKey);
    const hashed = { ...e, textHash: textHash(`${e.title}\n${e.text}`) };
    const old = byKey.get(e.entryKey);
    if (!old) plan.create.push(hashed);
    else if (old.textHash !== hashed.textHash) plan.update.push({ id: old.id, entry: hashed });
    else plan.unchanged++;
  }
  return plan;
}

/**
 * Entries worth storing from one scan. Dated entries must fall on or after `since`. Undated
 * entries (page sections, listing changes) count only when a previous snapshot exists, so the
 * first check of a page stores a baseline instead of reporting the whole page as new.
 */
export function selectEntries(entries: ScannedEntry[], since: Date, previousKeys: Set<string> | null): ScannedEntry[] {
  return entries.filter((e) => {
    if (e.publishedAt) return Date.parse(e.publishedAt.length === 10 ? `${e.publishedAt}T00:00:00Z` : e.publishedAt) >= since.getTime();
    return previousKeys !== null && !previousKeys.has(e.entryKey);
  });
}
