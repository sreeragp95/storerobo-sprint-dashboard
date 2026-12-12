// Shopify API version schedule: parse the table on the versioning page and work out deadlines.
// https://shopify.dev/docs/api/usage/versioning
import { parse } from "node-html-parser";
import { htmlToText } from "./text";

export type VersionRow = {
  version: string; // "2026-01"
  releasedOn: string; // YYYY-MM-DD
  /** When Shopify stops serving it (ISO instant, UTC). */
  accessibleUntil: string;
  status: string; // "Stable", "Latest stable", "Release candidate", "Unsupported"
};

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

function isoDate(text: string): string | null {
  const m = text.toLowerCase().match(/([a-z]+) (\d{1,2}), (\d{4})/);
  if (!m) return null;
  const month = MONTHS.indexOf(m[1]) + 1;
  if (month < 1) return null;
  return `${m[3]}-${String(month).padStart(2, "0")}-${m[2].padStart(2, "0")}`;
}

export function parseVersionSchedule(html: string): VersionRow[] {
  const root = parse(html);
  for (const table of root.querySelectorAll("table")) {
    const head = table.querySelectorAll("th").map((th) => htmlToText(th).toLowerCase());
    if (!head.some((h) => h.includes("accessible until"))) continue;
    const col = (name: string) => head.findIndex((h) => h.includes(name));
    const [cv, cr, cu, cs] = [col("version"), col("release"), col("accessible until"), col("status")];
    const rows: VersionRow[] = [];
    for (const tr of table.querySelectorAll("tr")) {
      const cells = tr.querySelectorAll("td").map((td) => htmlToText(td));
      if (cells.length < head.length) continue;
      const version = cells[cv]?.match(/\d{4}-\d{2}/)?.[0];
      const releasedOn = isoDate(cells[cr] ?? "");
      const untilDay = isoDate(cells[cu] ?? "");
      const time = (cells[cu] ?? "").match(/(\d{1,2}):(\d{2}) UTC/);
      if (!version || !releasedOn || !untilDay) continue;
      const hhmm = time ? `${time[1].padStart(2, "0")}:${time[2]}` : "00:00";
      rows.push({ version, releasedOn, accessibleUntil: `${untilDay}T${hhmm}:00.000Z`, status: cells[cs] ?? "" });
    }
    if (rows.length) return rows;
  }
  return [];
}

/** Whole days from today (IST date) to a date, rounding down. */
export function daysUntil(dateIso: string, todayIst: string): number {
  const target = Date.parse(dateIso.length === 10 ? `${dateIso}T00:00:00Z` : dateIso);
  const today = Date.parse(`${todayIst}T00:00:00Z`);
  return Math.floor((target - today) / 86_400_000);
}

export type VersionItem = {
  entryKey: string;
  title: string;
  text: string;
  deadline: string; // YYYY-MM-DD
  deadlineLabel: string;
};

/**
 * Items the schedule itself produces: when the version StoreRobo calls stops being served, and
 * each release candidate (when it becomes stable). Deadlines come from the table, never the AI.
 */
export function versionItems(rows: VersionRow[], storeRoboVersion: string | null): VersionItem[] {
  const out: VersionItem[] = [];
  const oldestServed = rows.filter((r) => !/unsupported/i.test(r.status)).sort((a, b) => a.version.localeCompare(b.version))[0];
  const ours = storeRoboVersion ? rows.find((r) => r.version === storeRoboVersion) : undefined;
  if (ours) {
    const day = ours.accessibleUntil.slice(0, 10);
    const when = new Date(ours.accessibleUntil).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC", hour12: false });
    out.push({
      entryKey: `version-end:${ours.version}`,
      title: `Admin API ${ours.version} stops being served on ${when} UTC`,
      text:
        `StoreRobo's backend calls Shopify Admin API version ${ours.version} (from docs/storerobo-profile.md). ` +
        `Shopify's version schedule says ${ours.version} is accessible until ${when} UTC (status: ${ours.status}). ` +
        `After that, Shopify answers requests for ${ours.version} with the oldest version it still supports` +
        (oldestServed && oldestServed.version !== ours.version ? ` (currently ${oldestServed.version})` : "") +
        `, so any field removed or changed since ${ours.version} can make jobs fail.`,
      deadline: day,
      deadlineLabel: "Due",
    });
  }
  for (const r of rows.filter((x) => /release candidate/i.test(x.status))) {
    out.push({
      entryKey: `version-rc:${r.version}`,
      title: `API version ${r.version} is a release candidate, stable on ${r.releasedOn}`,
      text: `Shopify's version schedule lists ${r.version} as a release candidate. It becomes the latest stable version on ${r.releasedOn} and is supported until ${r.accessibleUntil.slice(0, 10)}. Read its release notes for changes to the data types StoreRobo imports and exports.`,
      deadline: r.releasedOn,
      deadlineLabel: "Stable on",
    });
  }
  return out;
}
