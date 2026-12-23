// Scan one watch source: fetch, split into entries, store new or changed ones, then run the AI step.
import { db } from "@/lib/db";
import type { WatchItem, WatchSource } from "@/generated/prisma/client";
import { todayIST } from "@/lib/sprints";
import type { SyncResult } from "@/lib/sync/runner";
import { PROMPT_VERSION, aiConfig, applyRules, suggestForBatch, suggestForItem, type AiResult, type RelatedCandidate } from "./ai";
import { planUpserts, selectEntries } from "./dedupe";
import { politeFetch } from "./fetch";
import { listingBlocks, listingChanges } from "./parse-listing";
import { parsePage } from "./parse-page";
import { parseRss } from "./parse-rss";
import { loadProfile, type Profile } from "./profile";
import { sha } from "./text";
import type { ScannedEntry } from "./types";
import { parseVersionSchedule, versionItems } from "./versions";

export type ScanOptions = {
  /** How far back dated entries count. Default: 60 days on a source's first check, 30 after. */
  sinceDays?: number;
  /** Run the AI step on new and changed items. */
  classify?: boolean;
  /** Stop starting AI calls after this many milliseconds (serverless time limit). */
  aiBudgetMs?: number;
};

type Snapshot = { keys?: string[]; blocks?: string[]; versions?: unknown };

function readSnapshot(s: WatchSource): Snapshot | null {
  if (!s.lastSnapshotText) return null;
  try {
    return JSON.parse(s.lastSnapshotText) as Snapshot;
  } catch {
    return null;
  }
}

async function entriesFor(source: WatchSource, html: string, profile: Profile, previous: Snapshot | null) {
  const deadlines = new Map<string, { deadline: string; label: string }>();
  let entries: ScannedEntry[];
  let snapshot: Snapshot;
  switch (source.method) {
    case "rss":
      entries = parseRss(html);
      snapshot = { keys: entries.map((e) => e.entryKey) };
      break;
    case "page":
      entries = parsePage(html, source.url);
      snapshot = { keys: entries.map((e) => e.entryKey) };
      break;
    case "appStoreListing": {
      const blocks = listingBlocks(html);
      if (blocks.length < 3) throw new Error("Listing page had almost no text; the page layout may have changed");
      const change = listingChanges(blocks, previous?.blocks ?? null, source.url, source.competitorName ?? source.name);
      entries = change ? [change] : [];
      snapshot = { blocks };
      break;
    }
    case "versionSchedule": {
      const rows = parseVersionSchedule(html);
      if (rows.length === 0) throw new Error("No version table found; the page layout may have changed");
      const items = versionItems(rows, profile.apiVersion);
      entries = items.map((v) => ({ entryKey: v.entryKey, link: source.url, title: v.title, text: v.text, publishedAt: null, categories: ["Version schedule"] }));
      for (const v of items) deadlines.set(v.entryKey, { deadline: v.deadline, label: v.deadlineLabel });
      snapshot = { versions: rows, keys: entries.map((e) => e.entryKey) };
      break;
    }
  }
  return { entries, snapshot, deadlines };
}

export async function scanSource(source: WatchSource, opts: ScanOptions = {}): Promise<SyncResult & { found: { title: string; isNew: boolean }[] }> {
  const profile = loadProfile();
  const previous = readSnapshot(source);
  const firstCheck = source.lastCheckedAt === null;
  const sinceDays = opts.sinceDays ?? (firstCheck ? 60 : 30);
  const since = new Date(Date.now() - sinceDays * 86_400_000);

  let html: string;
  try {
    html = await politeFetch(source.url);
  } catch (err) {
    await db.watchSource.update({ where: { id: source.id }, data: { lastError: err instanceof Error ? err.message : String(err) } });
    throw err;
  }
  const { entries, snapshot, deadlines } = await entriesFor(source, html, profile, previous);

  // Version items have no date but must always be kept current; everything else goes through the filter.
  const previousKeys = previous ? new Set(previous.keys ?? []) : null;
  const chosen =
    source.method === "versionSchedule" ? entries : source.method === "appStoreListing" ? entries : selectEntries(entries, since, previousKeys);

  const existing = await db.watchItem.findMany({
    where: { sourceId: source.id, entryKey: { in: chosen.map((e) => e.entryKey) } },
    select: { id: true, entryKey: true, textHash: true },
  });
  const plan = planUpserts(chosen, existing);
  const now = new Date();

  if (plan.create.length) {
    await db.watchItem.createMany({
      data: plan.create.map((e) => ({
        sourceId: source.id,
        kind: source.kind,
        entryKey: e.entryKey,
        link: e.link || source.url,
        publishedAt: e.publishedAt ? new Date(e.publishedAt.length === 10 ? `${e.publishedAt}T00:00:00+05:30` : e.publishedAt) : null,
        firstSeenAt: now,
        rawTitle: e.title.slice(0, 500),
        rawText: e.text,
        textHash: e.textHash,
        categories: e.categories,
        deadline: deadlines.get(e.entryKey) ? new Date(`${deadlines.get(e.entryKey)!.deadline}T00:00:00Z`) : null,
        deadlineLabel: deadlines.get(e.entryKey)?.label ?? null,
      })),
      skipDuplicates: true,
    });
  }
  for (const u of plan.update) {
    // Text changed: keep the PM's status, but ask the AI again.
    await db.watchItem.update({
      where: { id: u.id },
      data: {
        rawTitle: u.entry.title.slice(0, 500),
        rawText: u.entry.text,
        textHash: u.entry.textHash,
        link: u.entry.link || source.url,
        aiStatus: "pending",
        deadline: deadlines.get(u.entry.entryKey) ? new Date(`${deadlines.get(u.entry.entryKey)!.deadline}T00:00:00Z`) : undefined,
      },
    });
  }

  const snapshotText = JSON.stringify(snapshot);
  await db.watchSource.update({
    where: { id: source.id },
    data: { lastCheckedAt: now, lastSnapshotText: snapshotText, lastSnapshotHash: sha(snapshotText), lastError: null },
  });

  const notes = [
    `Entries on the page or feed: ${entries.length}`,
    `New: ${plan.create.length}, changed: ${plan.update.length}, already stored: ${plan.unchanged}`,
  ];
  if (firstCheck && (source.method === "page" || source.method === "appStoreListing")) notes.push("First check: undated sections stored as the baseline");

  if (opts.classify !== false) {
    const ai = await classifyPending({ sourceId: source.id, budgetMs: opts.aiBudgetMs, profile });
    notes.push(
      ai.lastError && !ai.done && !ai.failed
        ? `AI step skipped: ${ai.lastError} (${ai.left} waiting)`
        : `AI step: ${ai.done} done${ai.failed ? `, ${ai.failed} failed (${ai.lastError})` : ""}${ai.left ? `, ${ai.left} left for the next scan` : ""}`,
    );
  }

  return {
    rowsAdded: plan.create.length,
    notes,
    found: [...plan.create.map((e) => ({ title: e.title, isNew: true })), ...plan.update.map((u) => ({ title: u.entry.title, isNew: false }))],
  };
}

async function relatedCandidates(item: WatchItem): Promise<RelatedCandidate[]> {
  const since = new Date(Date.now() - 180 * 86_400_000);
  const rows = await db.watchItem.findMany({
    where: { id: { not: item.id }, aiStatus: "done", relevant: true, firstSeenAt: { gte: since } },
    orderBy: { firstSeenAt: "desc" },
    take: 60,
    select: { id: true, title: true, rawTitle: true, publishedAt: true, firstSeenAt: true, source: { select: { name: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    title: r.title ?? r.rawTitle,
    source: r.source.name,
    date: (r.publishedAt ?? r.firstSeenAt).toISOString().slice(0, 10),
  }));
}

/** Run the AI step on items still pending (and failed ones, once a day). */
export async function classifyPending(opts: { sourceId?: number; budgetMs?: number; limit?: number; profile?: Profile } = {}) {
  const profile = opts.profile ?? loadProfile();
  const started = Date.now();
  const config = aiConfig();
  if (config.missingKey) {
    // Leave everything pending; it is read once the key is set.
    const left = await db.watchItem.count({ where: { aiStatus: { in: ["pending", "failed"] }, ...(opts.sourceId ? { sourceId: opts.sourceId } : {}) } });
    return { done: 0, failed: 0, lastError: config.missingKey, left };
  }
  // Gemini's free tier allows few requests a minute and a day: one request at a time, spaced out,
  // with several items in each request. Claude: one item per request, four at a time.
  const gemini = config.provider === "gemini";
  const workers = gemini ? 1 : 4;
  const batchSize = gemini ? Math.max(1, Number(process.env.GEMINI_BATCH_SIZE ?? 8)) : 1;
  const gapMs = gemini ? Number(process.env.GEMINI_MIN_INTERVAL_MS ?? 6500) : 0;
  let lastCallAt = 0;
  const pending = await db.watchItem.findMany({
    where: { aiStatus: { in: ["pending", "failed"] }, ...(opts.sourceId ? { sourceId: opts.sourceId } : {}) },
    orderBy: [{ publishedAt: "asc" }, { id: "asc" }],
    take: opts.limit ?? 500,
    include: { source: true },
  });
  let done = 0;
  let failed = 0;
  let lastError = "";
  const today = todayIST();
  const queue = [...pending];
  type Pending = (typeof pending)[number];
  const forAi = (item: Pending) => ({
    sourceName: item.source.name,
    kind: item.kind,
    competitorName: item.source.competitorName,
    title: item.rawTitle,
    date: item.publishedAt?.toISOString().slice(0, 10) ?? null,
    categories: item.categories,
    link: item.link,
    text: item.rawText,
  });

  const save = async (item: Pending, result: AiResult, related: RelatedCandidate[]) => {
    if (!result.ok) {
      failed++;
      lastError = result.error;
      await db.watchItem.update({ where: { id: item.id }, data: { aiStatus: "failed", aiError: result.error } });
      return;
    }
    const r = applyRules(result.suggestion, {
      kind: item.kind,
      profileAreas: profile.areas,
      candidateIds: new Set(related.map((c) => c.id)),
      scheduleDeadline: item.source.method === "versionSchedule" && item.deadline ? item.deadline.toISOString().slice(0, 10) : null,
      todayIst: today,
    });
    await db.watchItem.update({
      where: { id: item.id },
      data: {
        aiStatus: "done",
        aiError: null,
        promptVersion: PROMPT_VERSION,
        model: result.model ?? config.model,
        relevant: r.relevant,
        shownAsShopify: r.shownAsShopify,
        type: r.type,
        impact: r.impact,
        areas: r.areas,
        title: r.title,
        whyItMatters: r.whyItMatters,
        suggestedAction: r.suggestedAction,
        deadline: r.deadline ? new Date(`${r.deadline}T00:00:00Z`) : null,
        gap: r.gap,
        relatedItemId: r.relatedItemId,
      },
    });
    done++;
  };

  const worker = async () => {
    while (queue.length) {
      if (opts.budgetMs && Date.now() - started > opts.budgetMs) return;
      const batch = queue.splice(0, batchSize);
      const wait = lastCallAt + gapMs - Date.now();
      if (wait > 0) {
        if (opts.budgetMs && Date.now() + wait - started > opts.budgetMs) {
          queue.unshift(...batch);
          return;
        }
        await new Promise((r) => setTimeout(r, wait));
      }
      const ids = new Set(batch.map((i) => i.id));
      const related = (await relatedCandidates(batch[0])).filter((c) => !ids.has(c.id));
      lastCallAt = Date.now();
      const results =
        batch.length > 1
          ? await suggestForBatch(batch.map((item) => ({ id: item.id, item: forAi(item) })), profile, related, config)
          : new Map([[batch[0].id, await suggestForItem(forAi(batch[0]), profile, related, config)]]);
      let stop = false;
      for (const item of batch) {
        const result = results.get(item.id)!;
        await save(item, result, related);
        if (!result.ok && (/API key/.test(result.error) || result.rateLimited)) stop = true;
      }
      if (stop) queue.length = 0; // no point trying the rest now
    }
  };
  await Promise.all(Array.from({ length: workers }, worker));
  return { done, failed, lastError, left: pending.length - done - failed };
}
