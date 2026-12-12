"use server";

import { revalidatePath } from "next/cache";
import { getUser } from "@/auth";
import type { WatchMethod, WatchStatus } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { createJiraIssue, jiraConfigured, jiraOptions, jiraProject, type JiraDraft, type JiraOptions } from "@/lib/jira";
import { scanSource } from "@/lib/watch/scan";

async function requireUser() {
  const user = await getUser();
  if (!user?.email) throw new Error("Sign in required");
  return user.email;
}

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };
const STATUSES: WatchStatus[] = ["New", "Reviewing", "Planned", "NotRelevant"];

/** Save a status and log it. A decision row is written for every change; rows are never edited. */
async function changeStatus(itemId: number, to: WatchStatus, by: string, note?: string, extra: Record<string, unknown> = {}) {
  const item = await db.watchItem.findUniqueOrThrow({ where: { id: itemId }, select: { status: true } });
  await db.$transaction([
    db.watchItem.update({ where: { id: itemId }, data: { status: to, statusChangedBy: by, statusChangedAt: new Date(), ...(note !== undefined ? { note } : {}), ...extra } }),
    db.watchDecision.create({ data: { itemId, fromStatus: item.status, toStatus: to, by, note: note ?? null } }),
  ]);
}

export async function setStatus(itemId: number, status: WatchStatus, note?: string): Promise<ActionResult> {
  const by = await requireUser();
  if (!STATUSES.includes(status)) return { ok: false, error: "Unknown status" };
  await changeStatus(itemId, status, by, note?.trim() || undefined);
  revalidatePath("/watch");
  return { ok: true };
}

export async function addToRoadmap(itemId: number): Promise<ActionResult> {
  const by = await requireUser();
  const item = await db.watchItem.findUniqueOrThrow({ where: { id: itemId }, select: { status: true, onRoadmapAt: true } });
  if (item.onRoadmapAt) return { ok: true, message: "Already on the roadmap list" };
  // Adding to the roadmap list means someone is looking at it: Reviewing, unless already further on.
  if (item.status === "New" || item.status === "NotRelevant") await changeStatus(itemId, "Reviewing", by, "Added to roadmap candidates", { onRoadmapAt: new Date() });
  else await db.watchItem.update({ where: { id: itemId }, data: { onRoadmapAt: new Date() } });
  revalidatePath("/watch");
  return { ok: true };
}

export async function removeFromRoadmap(itemId: number): Promise<ActionResult> {
  await requireUser();
  await db.watchItem.update({ where: { id: itemId }, data: { onRoadmapAt: null } });
  revalidatePath("/watch");
  return { ok: true };
}

// ---------- Jira ----------

export type JiraSetup = { configured: false; project: string } | { configured: true; project: string; options: JiraOptions } | { configured: true; project: string; error: string };

export async function loadJiraSetup(): Promise<JiraSetup> {
  await requireUser();
  const project = jiraProject();
  if (!jiraConfigured()) return { configured: false, project };
  try {
    return { configured: true, project, options: await jiraOptions(project) };
  } catch (err) {
    return { configured: true, project, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Only called when the PM clicks "Create in Jira" on a draft they have read and edited. */
export async function createJiraTicket(itemId: number, draft: Omit<JiraDraft, "link">): Promise<ActionResult & { key?: string; url?: string }> {
  const by = await requireUser();
  if (!jiraConfigured()) return { ok: false, error: "Jira is not set up: add JIRA_BASE_URL, JIRA_EMAIL and JIRA_API_TOKEN" };
  if (!draft.summary.trim()) return { ok: false, error: "Summary is required" };
  if (!draft.workTypeId) return { ok: false, error: "Pick a work type" };
  const item = await db.watchItem.findUniqueOrThrow({ where: { id: itemId }, select: { link: true, jiraKey: true } });
  if (item.jiraKey) return { ok: false, error: `This item already has ${item.jiraKey}` };
  try {
    const created = await createJiraIssue({ ...draft, link: item.link });
    await changeStatus(itemId, "Planned", by, `Jira ${created.key}`, { jiraKey: created.key });
    revalidatePath("/watch");
    return { ok: true, key: created.key, url: created.url, message: `Created ${created.key}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

// ---------- Sources ----------

const METHODS: WatchMethod[] = ["rss", "page", "appStoreListing", "versionSchedule"];

export async function addSource(input: {
  name: string;
  kind: "shopify" | "competitor";
  competitorName?: string;
  url: string;
  method: WatchMethod;
  updateFrequency?: string;
}): Promise<ActionResult & { found?: string[] }> {
  await requireUser();
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Name is required" };
  let url: URL;
  try {
    url = new URL(input.url.trim());
  } catch {
    return { ok: false, error: "URL is not valid" };
  }
  if (url.protocol !== "https:") return { ok: false, error: "Use an https:// address" };
  if (!METHODS.includes(input.method)) return { ok: false, error: "Unknown method" };
  if (input.kind === "competitor" && !input.competitorName?.trim()) return { ok: false, error: "Competitor name is required" };
  if (await db.watchSource.findUnique({ where: { name } })) return { ok: false, error: "A source with that name exists" };

  const source = await db.watchSource.create({
    data: {
      name,
      kind: input.kind,
      competitorName: input.kind === "competitor" ? input.competitorName!.trim() : null,
      url: url.toString(),
      method: input.method,
      updateFrequency: input.updateFrequency?.trim() || null,
    },
  });
  // The first check runs straight away and shows what it found. The AI step runs on the next scan.
  try {
    const r = await scanSource(source, { classify: false });
    revalidatePath("/watch");
    return {
      ok: true,
      message: (r.notes ?? []).join(" · "),
      found: r.found.slice(0, 10).map((f) => f.title),
    };
  } catch (err) {
    revalidatePath("/watch");
    return { ok: false, error: `Source added, but the first check failed: ${err instanceof Error ? err.message : String(err)}` };
  }
}

export async function setSourceActive(sourceId: number, active: boolean): Promise<ActionResult> {
  await requireUser();
  await db.watchSource.update({ where: { id: sourceId }, data: { active } });
  revalidatePath("/watch");
  return { ok: true };
}
