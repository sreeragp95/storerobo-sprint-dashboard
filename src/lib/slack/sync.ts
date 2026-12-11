// Slack feedback widget sync. See docs/BUILD_SPEC.md section 6.2.
// conversations.history: https://docs.slack.dev/reference/methods/conversations.history
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requireEnv, sleep } from "@/lib/env";
import { isInternalShop } from "@/lib/internal-stores";
import { internalShops, loadRules } from "@/lib/internal-stores-db";
import type { SyncResult } from "@/lib/sync/runner";
import { blocksToText, parseFeedbackMessage } from "./parse-feedback";

type SlackMessage = { ts: string; type?: string; subtype?: string; text?: string; blocks?: unknown };
type HistoryResponse = {
  ok: boolean;
  error?: string;
  messages?: SlackMessage[];
  has_more?: boolean;
  response_metadata?: { next_cursor?: string };
};

const PAGE_SIZE = 200;
// Message subtypes that are never workflow posts.
const IGNORED_SUBTYPES = new Set(["channel_join", "channel_leave", "channel_topic", "channel_purpose", "channel_name"]);

async function fetchHistory(params: Record<string, string>, attempt = 0): Promise<HistoryResponse> {
  const url = new URL("https://slack.com/api/conversations.history");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${requireEnv("SLACK_BOT_TOKEN")}` } });
  if (res.status === 429 && attempt < 5) {
    const wait = Number(res.headers.get("retry-after") ?? "5");
    await sleep((Number.isFinite(wait) ? wait : 5) * 1000);
    return fetchHistory(params, attempt + 1);
  }
  if (!res.ok) throw new Error(`Slack conversations.history HTTP ${res.status}`);
  const body = (await res.json()) as HistoryResponse;
  if (!body.ok) throw new Error(`Slack conversations.history error: ${body.error ?? "unknown"}`);
  return body;
}

export type SlackSyncStats = {
  read: number;
  kept: number;
  skipped: Record<string, number>;
  skippedSamples: { ts: string; reason: string; detail: string }[];
};

/**
 * Reads the channel from `from` (backfill) or from the latest stored message (daily),
 * parses each message, and upserts ratings.
 */
export async function syncSlackRatings(opts: { from?: Date; to?: Date } = {}): Promise<SyncResult & { stats: SlackSyncStats }> {
  const channel = requireEnv("SLACK_CHANNEL_ID");
  let oldest: string;
  if (opts.from) {
    oldest = (opts.from.getTime() / 1000).toFixed(6);
  } else {
    const latest = await db.widgetRating.findFirst({ orderBy: { ts: "desc" }, select: { ts: true } });
    oldest = latest?.ts ?? "0";
  }

  const rules = await loadRules();
  const { domains: internalDomains } = await internalShops(rules);
  const internalSet = new Set(internalDomains);

  const stats: SlackSyncStats = { read: 0, kept: 0, skipped: {}, skippedSamples: [] };
  let rowsAdded = 0;
  let cursor: string | undefined;

  do {
    const page = await fetchHistory({
      channel,
      oldest,
      inclusive: "false",
      ...(opts.to ? { latest: (opts.to.getTime() / 1000).toFixed(6) } : {}),
      limit: String(PAGE_SIZE),
      ...(cursor ? { cursor } : {}),
    });
    const pageRows: Prisma.WidgetRatingCreateManyInput[] = [];
    for (const msg of page.messages ?? []) {
      stats.read++;
      if (msg.subtype && IGNORED_SUBTYPES.has(msg.subtype)) {
        stats.skipped[msg.subtype] = (stats.skipped[msg.subtype] ?? 0) + 1;
        continue;
      }
      let text = msg.text ?? "";
      let parsed = parseFeedbackMessage(text, msg.ts);
      if (!parsed.ok && parsed.reason === "not_feedback" && msg.blocks) {
        text = blocksToText(msg.blocks);
        parsed = parseFeedbackMessage(text, msg.ts);
      }
      if (!parsed.ok) {
        stats.skipped[parsed.reason] = (stats.skipped[parsed.reason] ?? 0) + 1;
        if (parsed.reason !== "other_app") {
          console.warn(`[slack] skipped ${msg.ts}: ${parsed.reason} (${parsed.detail})`);
          stats.skippedSamples.push({ ts: msg.ts, reason: parsed.reason, detail: parsed.detail });
        }
        continue;
      }
      const v = parsed.value;
      const isInternal =
        (v.shopDomain !== null && internalSet.has(v.shopDomain)) || isInternalShop(rules, { shopDomain: v.shopDomain });
      pageRows.push({
        ts: msg.ts,
        app: v.app,
        feedbackType: v.feedbackType,
        comment: v.comment,
        rating: v.rating,
        shopDomain: v.shopDomain,
        postedAt: v.postedAt,
        isInternal,
        raw: msg as unknown as Prisma.InputJsonValue,
      });
      stats.kept++;
    }
    if (pageRows.length) {
      const existing = new Set(
        (await db.widgetRating.findMany({ where: { ts: { in: pageRows.map((r) => r.ts) } }, select: { ts: true } })).map((r) => r.ts),
      );
      const fresh = pageRows.filter((r) => !existing.has(r.ts));
      const seen = pageRows.filter((r) => existing.has(r.ts));
      if (fresh.length) rowsAdded += (await db.widgetRating.createMany({ data: fresh, skipDuplicates: true })).count;
      for (let i = 0; i < seen.length; i += 10) {
        await Promise.all(seen.slice(i, i + 10).map(({ ts, ...data }) => db.widgetRating.update({ where: { ts }, data })));
      }
    }
    cursor = page.has_more ? page.response_metadata?.next_cursor || undefined : undefined;
  } while (cursor);

  const notes = [
    `Messages read: ${stats.read}, kept: ${stats.kept}`,
    ...Object.entries(stats.skipped).map(([reason, n]) => `Skipped (${reason}): ${n}`),
  ];
  return { rowsAdded, notes, stats };
}
