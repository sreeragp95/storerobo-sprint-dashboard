// Parser for the "Shopify app uninstall feedback" Slack workflow messages.
// See docs/BUILD_SPEC.md section 6.2.
import { normaliseDomain } from "@/lib/internal-stores";

export type ParsedFeedback = {
  app: string;
  feedbackType: string | null;
  comment: string | null;
  rating: number;
  shopDomain: string | null;
  postedAt: Date;
};

export type ParseResult =
  | { ok: true; value: ParsedFeedback }
  | { ok: false; reason: "not_feedback" | "other_app" | "bad_rating"; detail: string };

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

/** Remove Slack formatting: bold/italic/strike markers and &amp; style entities. */
function clean(line: string): string {
  return line
    .replace(/[*_~]/g, (m, offset, s) => {
      // Keep underscores inside words (store names, emails).
      if (m === "_" && /\w/.test(s[offset - 1] ?? "") && /\w/.test(s[offset + 1] ?? "")) return m;
      return "";
    })
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

function field(lines: string[], label: string): string | null {
  const re = new RegExp(`^${label}\\s*:\\s*(.*)$`, "i");
  for (const line of lines) {
    const m = line.match(re);
    if (m) return m[1].trim();
  }
  return null;
}

/** "2026-Dec-07 07:07:05 PM UTC" -> Date (UTC). Returns null if it doesn't match. */
export function parsePostedDate(value: string | null): Date | null {
  if (!value) return null;
  const m = value.trim().match(/^(\d{4})-([A-Za-z]{3})-(\d{1,2})\s+(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)\s*UTC$/i);
  if (!m) return null;
  const month = MONTHS[m[2].toLowerCase()];
  if (month === undefined) return null;
  let hour = Number(m[4]);
  if (hour < 1 || hour > 12) return null;
  const pm = m[7].toUpperCase() === "PM";
  if (hour === 12) hour = pm ? 12 : 0;
  else if (pm) hour += 12;
  const d = new Date(Date.UTC(Number(m[1]), month, Number(m[3]), hour, Number(m[5]), Number(m[6])));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Slack ts "1733598425.000200" -> Date. */
export function slackTsToDate(ts: string): Date {
  return new Date(Math.round(Number(ts) * 1000));
}

export function parseFeedbackMessage(text: string, ts: string, expectedApp = "Storerobo"): ParseResult {
  const lines = text.replace(/\r\n/g, "\n").split("\n").map(clean);

  const appIndex = lines.findIndex((l) => /^App\s*:/i.test(l));
  if (appIndex === -1) return { ok: false, reason: "not_feedback", detail: "No App: line" };
  const app = lines[appIndex].replace(/^App\s*:\s*/i, "").trim();
  if (app.toLowerCase() !== expectedApp.toLowerCase()) {
    return { ok: false, reason: "other_app", detail: `App is "${app}"` };
  }

  // Heading: first non-empty line after App. Comment: lines after the heading up to the dashed divider.
  const isDivider = (l: string) => /^-{5,}$/.test(l);
  const isField = (l: string) => /^(Rating|Store URL|Posted date)\s*:/i.test(l);
  let i = appIndex + 1;
  while (i < lines.length && lines[i] === "") i++;
  let feedbackType: string | null = null;
  if (i < lines.length && !isDivider(lines[i]) && !isField(lines[i])) {
    feedbackType = lines[i];
    i++;
  }
  const commentLines: string[] = [];
  while (i < lines.length && !isDivider(lines[i]) && !isField(lines[i])) {
    commentLines.push(lines[i]);
    i++;
  }
  const comment = commentLines.join("\n").trim() || null;

  const ratingRaw = field(lines, "Rating");
  const rating = ratingRaw && /^\d+$/.test(ratingRaw) ? Number(ratingRaw) : NaN;
  if (!(rating >= 1 && rating <= 5)) {
    return { ok: false, reason: "bad_rating", detail: `Rating is "${ratingRaw ?? "missing"}"` };
  }

  // Store URL must be read from the raw text so the <url|label> wrapping survives cleaning.
  const rawStore = text.match(/Store URL\*?\s*:\s*\*?\s*(<[^>]+>|\S+)/i)?.[1] ?? null;
  const shopDomain = normaliseDomain(rawStore);

  const postedAt = parsePostedDate(field(lines, "Posted date")) ?? slackTsToDate(ts);

  return { ok: true, value: { app, feedbackType, comment, rating, shopDomain, postedAt } };
}

type Block = { type?: string; text?: { text?: string } | string; elements?: Block[] };

/** Fallback when `text` is empty: flatten the message blocks into text. */
export function blocksToText(blocks: unknown): string {
  if (!Array.isArray(blocks)) return "";
  const out: string[] = [];
  const walk = (b: Block) => {
    if (typeof b.text === "string") out.push(b.text);
    else if (b.text && typeof b.text.text === "string") out.push(b.text.text);
    b.elements?.forEach(walk);
  };
  (blocks as Block[]).forEach(walk);
  return out.join("\n");
}
