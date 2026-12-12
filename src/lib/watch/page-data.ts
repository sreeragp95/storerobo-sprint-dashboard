// Everything the Market and platform watch page shows for one period.
import { db } from "@/lib/db";
import { loadSprints } from "@/lib/metrics/dashboard";
import { formatRange, istRangeToUtc, resolvePeriod, type DateRange } from "@/lib/metrics/periods";
import { addDays, todayIST } from "@/lib/sprints";
import { daysUntil } from "./versions";

export const WATCH_PRESETS = [
  { id: "this_sprint", label: "This sprint" },
  { id: "last_30_days", label: "Last 30 days" },
  { id: "last_quarter", label: "Last quarter" },
] as const;
export type WatchPreset = (typeof WATCH_PRESETS)[number]["id"];
export type WatchTab = "all" | "shopify" | "competitors";

export async function watchPeriod(preset: WatchPreset): Promise<{ title: string; range: DateRange }> {
  const today = todayIST();
  if (preset === "last_quarter") {
    // The last three months up to today.
    const range = { from: addDays(today, -90), to: today };
    return { title: `Last quarter: ${formatRange(range)}`, range };
  }
  const p = resolvePeriod(preset, await loadSprints(), today);
  return { title: preset === "this_sprint" ? p.title : `Last 30 days: ${formatRange(p.range)}`, range: p.range };
}

const itemInclude = { source: { select: { id: true, name: true, competitorName: true, method: true, kind: true } } } as const;

export async function loadWatchPage(preset: WatchPreset, showFiltered: boolean) {
  const period = await watchPeriod(preset);
  const { gte, lt } = istRangeToUtc(period.range);
  const today = todayIST();

  // An item belongs to the period by its published date, or when it was first seen if undated.
  // Items with a deadline still ahead always show, so a deadline never drops out of view.
  const inPeriod = {
    OR: [
      { publishedAt: { gte, lt } },
      { publishedAt: null, firstSeenAt: { gte, lt } },
      { deadline: { gte: new Date(`${today}T00:00:00Z`) } },
    ],
  };
  const all = await db.watchItem.findMany({
    where: inPeriod,
    include: itemInclude,
    orderBy: [{ deadline: { sort: "asc", nulls: "last" } }, { publishedAt: { sort: "desc", nulls: "first" } }, { id: "desc" }],
  });

  const pendingAi = all.filter((i) => i.aiStatus !== "done");
  const classified = all.filter((i) => i.aiStatus === "done");
  const hidden = (i: (typeof all)[number]) => i.relevant === false || i.status === "NotRelevant";
  const visible = showFiltered ? classified : classified.filter((i) => !hidden(i));
  const isShopify = (i: (typeof all)[number]) => i.kind === "shopify" || i.shownAsShopify;
  const impactRank = (i: (typeof all)[number]) => (i.impact === "High" ? 0 : i.impact === "Medium" ? 1 : 2);
  const shopify = visible.filter(isShopify).sort((a, b) => impactRank(a) - impactRank(b));
  const competitor = visible.filter((i) => !isShopify(i));

  // Notes for items whose related earlier item was dismissed.
  const relatedIds = [...new Set(visible.map((i) => i.relatedItemId).filter((x): x is number => x !== null))];
  const related = relatedIds.length
    ? await db.watchItem.findMany({ where: { id: { in: relatedIds } }, select: { id: true, status: true, statusChangedAt: true, title: true, rawTitle: true } })
    : [];
  const relatedNotes = new Map<number, string>();
  for (const i of visible) {
    const r = related.find((x) => x.id === i.relatedItemId);
    if (r?.status === "NotRelevant" && r.statusChangedAt)
      relatedNotes.set(i.id, `An earlier related item was marked Not relevant on ${r.statusChangedAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}`);
    else if (r) relatedNotes.set(i.id, `Related to an earlier item: ${r.title ?? r.rawTitle}`);
  }

  const notHidden = classified.filter((i) => !hidden(i));
  const kpis = {
    needsAction: notHidden.filter((i) => isShopify(i) && i.impact === "High" && i.deadline && i.status !== "Planned").length,
    competitorMoves: notHidden.filter((i) => !isShopify(i)).length,
    possibleGaps: notHidden.filter((i) => !isShopify(i) && i.gap === "Possible gap").length,
    notReviewed: notHidden.filter((i) => i.status === "New").length,
  };

  // Banner: the nearest High impact Shopify deadline within 60 days, whatever the period.
  const bannerItem = await db.watchItem.findFirst({
    where: {
      aiStatus: "done",
      impact: "High",
      relevant: true,
      status: { not: "NotRelevant" },
      OR: [{ kind: "shopify" }, { shownAsShopify: true }],
      deadline: { gte: new Date(`${today}T00:00:00Z`), lte: new Date(`${addDays(today, 60)}T00:00:00Z`) },
    },
    orderBy: { deadline: "asc" },
  });
  const banner = bannerItem
    ? {
        title: bannerItem.title ?? bannerItem.rawTitle,
        text: bannerItem.whyItMatters ?? bannerItem.rawText.slice(0, 300),
        daysLeft: daysUntil(bannerItem.deadline!.toISOString().slice(0, 10), today),
        deadline: bannerItem.deadline!.toISOString().slice(0, 10),
      }
    : null;

  const sources = await db.watchSource.findMany({ orderBy: { id: "asc" } });
  const newBySource = new Map<number, number>();
  for (const i of all) {
    const inRange = (i.publishedAt ?? i.firstSeenAt) >= gte && (i.publishedAt ?? i.firstSeenAt) < lt;
    if (inRange) newBySource.set(i.sourceId, (newBySource.get(i.sourceId) ?? 0) + 1);
  }
  const competitorsQuiet = [
    ...new Set(sources.filter((s) => s.kind === "competitor" && s.active && !competitor.some((i) => i.sourceId === s.id)).map((s) => s.competitorName ?? s.name)),
  ];

  const roadmap = await db.watchItem.findMany({
    where: { onRoadmapAt: { not: null } },
    include: itemInclude,
    orderBy: { onRoadmapAt: "desc" },
  });

  const lastScan = await db.syncRun.findFirst({ where: { source: { startsWith: "watch:" } }, orderBy: { startedAt: "desc" } });

  return {
    period,
    banner,
    kpis,
    shopify,
    competitor,
    relatedNotes,
    pendingAiCount: pendingAi.length,
    pendingAiError: !process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN ? "ANTHROPIC_API_KEY is not set" : (pendingAi.find((i) => i.aiError)?.aiError ?? null),
    hiddenCount: classified.filter(hidden).length,
    competitorsQuiet,
    sources: sources.map((s) => ({ ...s, newThisPeriod: newBySource.get(s.id) ?? 0 })),
    roadmap,
    lastScanAt: lastScan?.finishedAt ?? lastScan?.startedAt ?? null,
  };
}

/** One status line for the top bar: last successful watch scan, red if any source failed last time. */
export async function loadWatchStatus() {
  const sources = await db.watchSource.findMany({ where: { active: true }, select: { name: true } });
  const runs = await Promise.all(
    sources.map((s) => db.syncRun.findFirst({ where: { source: `watch:${s.name}` }, orderBy: { startedAt: "desc" } })),
  );
  const lastOk = await db.syncRun.findFirst({ where: { source: { startsWith: "watch:" }, status: "success" }, orderBy: { finishedAt: "desc" } });
  const failed = runs.filter((r) => r?.status === "failed");
  return [
    {
      source: "WATCH",
      label: "Sources",
      lastSuccessAt: lastOk?.finishedAt?.toISOString() ?? null,
      lastStatus: failed.length ? ("failed" as const) : lastOk ? ("success" as const) : null,
      lastError: failed.map((r) => `${r!.source.slice(6)}: ${r!.error ?? "failed"}`).join("; ") || null,
    },
  ];
}

export type WatchPageData = Awaited<ReturnType<typeof loadWatchPage>>;
export type WatchItemRow = WatchPageData["shopify"][number];
