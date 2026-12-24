"use server";

import { revalidatePath } from "next/cache";
import { getUser } from "@/auth";
import { db } from "@/lib/db";
import { ruleMatches, type ExclusionRule, type RuleType } from "@/lib/internal-stores";
import { loadShops, recomputeInternalFlags } from "@/lib/internal-stores-db";
import { SPRINT_LENGTH_DAYS, addDays, sprintName } from "@/lib/sprints";
import { WatchSchedule, describeSchedule } from "@/lib/watch/schedule";
import { saveWatchSchedule } from "@/lib/watch/schedule-db";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const RULE_TYPES: RuleType[] = ["domain_exact", "domain_contains", "owner_email_contains"];

async function requireUser() {
  const user = await getUser();
  if (!user) throw new Error("Sign in required");
  return user;
}

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

// ---------- Sprints ----------

export async function updateSprint(id: number, input: { name: string; startDate: string; endDate: string }): Promise<ActionResult> {
  await requireUser();
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Name is required" };
  if (!DATE.test(input.startDate) || !DATE.test(input.endDate)) return { ok: false, error: "Dates must be YYYY-MM-DD" };
  if (input.startDate > input.endDate) return { ok: false, error: "Start must be on or before end" };

  const others = await db.sprint.findMany({ where: { id: { not: id } } });
  const start = new Date(`${input.startDate}T00:00:00Z`);
  const end = new Date(`${input.endDate}T00:00:00Z`);
  const clash = others.find((s) => s.startDate <= end && s.endDate >= start);
  if (clash) return { ok: false, error: `Overlaps ${clash.name}. Adjust that sprint first.` };

  await db.sprint.update({ where: { id }, data: { name, startDate: start, endDate: end } });
  revalidatePath("/", "layout");
  return { ok: true, message: "Sprint saved" };
}

export async function addNextSprint(): Promise<ActionResult> {
  await requireUser();
  const last = await db.sprint.findFirst({ orderBy: { startDate: "desc" } });
  const startDate = last ? addDays(last.endDate.toISOString().slice(0, 10), 1) : new Date().toISOString().slice(0, 10);
  const endDate = addDays(startDate, SPRINT_LENGTH_DAYS - 1);
  await db.sprint.create({
    data: { name: sprintName(startDate, endDate), startDate: new Date(`${startDate}T00:00:00Z`), endDate: new Date(`${endDate}T00:00:00Z`) },
  });
  revalidatePath("/", "layout");
  return { ok: true, message: `Added ${sprintName(startDate, endDate)}` };
}

export async function deleteSprint(id: number): Promise<ActionResult> {
  await requireUser();
  await db.sprint.delete({ where: { id } });
  revalidatePath("/", "layout");
  return { ok: true, message: "Sprint deleted" };
}

// ---------- Internal store rules ----------

export type RulePreview = {
  matches: { label: string; domains: string[] }[];
  totalShops: number;
  warning?: string;
};

function validRule(ruleType: string, value: string): ExclusionRule | string {
  if (!RULE_TYPES.includes(ruleType as RuleType)) return "Unknown rule type";
  const v = value.trim().toLowerCase();
  if (v.length < 3) return "Enter at least 3 characters";
  return { ruleType: ruleType as RuleType, value: v };
}

/** Which known stores a rule would mark as internal. Shown before the rule is saved. */
export async function previewRule(ruleType: string, value: string): Promise<RulePreview | { error: string }> {
  await requireUser();
  const rule = validRule(ruleType, value);
  if (typeof rule === "string") return { error: rule };
  const shops = await loadShops();
  const matches = shops
    .filter((s) => [...s.domains.map((d) => ({ shopDomain: d })), ...s.emails.map((e) => ({ ownerEmail: e }))].some((id) => ruleMatches(rule, id)))
    .map((s) => ({ label: s.domains[0] ?? s.shopId ?? "unknown", domains: s.domains }));
  const ownerCount = await db.shopOwner.count();
  return {
    matches,
    totalShops: shops.length,
    warning:
      rule.ruleType === "owner_email_contains" && ownerCount === 0
        ? "No shop owner emails are loaded yet (the Partner API doesn't provide them), so this rule matches nothing until owner emails are imported."
        : undefined,
  };
}

export async function addRule(ruleType: string, value: string, note: string): Promise<ActionResult> {
  await requireUser();
  const rule = validRule(ruleType, value);
  if (typeof rule === "string") return { ok: false, error: rule };
  const exists = await db.excludedStore.findUnique({ where: { ruleType_value: rule } });
  if (exists) return { ok: false, error: "That rule already exists" };
  await db.excludedStore.create({ data: { ...rule, note: note.trim() || null } });
  await recomputeInternalFlags();
  revalidatePath("/", "layout");
  return { ok: true, message: "Rule saved and internal flags recomputed" };
}

export async function deleteRule(id: number): Promise<ActionResult> {
  await requireUser();
  await db.excludedStore.delete({ where: { id } });
  await recomputeInternalFlags();
  revalidatePath("/", "layout");
  return { ok: true, message: "Rule deleted and internal flags recomputed" };
}

// ---------- Watch scan schedule ----------

export async function updateWatchSchedule(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = WatchSchedule.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a valid frequency" };
  try {
    await saveWatchSchedule(parsed.data, user.email ?? user.name ?? "unknown");
  } catch (err) {
    console.error("Saving the watch schedule failed", err);
    return { ok: false, error: "Could not save. The AppSetting table may not be migrated on this database yet." };
  }
  revalidatePath("/settings");
  revalidatePath("/watch");
  return { ok: true, message: `Saved. ${describeSchedule(parsed.data)}` };
}
