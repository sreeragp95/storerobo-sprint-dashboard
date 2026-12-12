// Slack alerts for the watch (docs/WATCH_FEATURE_SPEC.md section 8). Until SLACK_WATCH_CHANNEL_ID
// is set, alerts are written to the log instead of posted.
import { db } from "@/lib/db";
import { postSlackMessage } from "@/lib/slack/post";
import { addDays, todayIST } from "@/lib/sprints";
import { daysUntil } from "./versions";

const appUrl = () => process.env.APP_URL ?? "https://storerobo-sprint-dashboard.vercel.app";

async function send(text: string): Promise<"posted" | "logged"> {
  const channel = process.env.SLACK_WATCH_CHANNEL_ID;
  if (!channel) {
    console.log(`[watch alert, not posted: SLACK_WATCH_CHANNEL_ID is not set]\n${text}`);
    return "logged";
  }
  await postSlackMessage(channel, text);
  return "posted";
}

/** A new High impact Shopify item with a deadline within 60 days: posted once per item. */
export async function sendUrgentAlerts(): Promise<string[]> {
  const today = todayIST();
  const items = await db.watchItem.findMany({
    where: {
      alertedAt: null,
      aiStatus: "done",
      relevant: true,
      impact: "High",
      status: { not: "NotRelevant" },
      OR: [{ kind: "shopify" }, { shownAsShopify: true }],
      deadline: { gte: new Date(`${today}T00:00:00Z`), lte: new Date(`${addDays(today, 60)}T00:00:00Z`) },
      // Only items found in the last week, so setting the channel later does not post old items.
      firstSeenAt: { gte: new Date(Date.now() - 7 * 86_400_000) },
    },
    include: { source: { select: { name: true } } },
  });
  const notes: string[] = [];
  for (const it of items) {
    const days = daysUntil(it.deadline!.toISOString().slice(0, 10), today);
    const text = [
      `:rotating_light: *${it.title ?? it.rawTitle}*`,
      `${it.deadlineLabel ?? "Due"} ${it.deadline!.toISOString().slice(0, 10)} (${days} days left) · ${it.source.name}`,
      it.whyItMatters ?? "",
      it.suggestedAction ? `Suggested action: ${it.suggestedAction}` : "",
      `<${it.link}|Read source> · <${appUrl()}/watch|Open the watch page>`,
    ]
      .filter(Boolean)
      .join("\n");
    const how = await send(text);
    if (how === "posted") await db.watchItem.update({ where: { id: it.id }, data: { alertedAt: new Date() } });
    notes.push(`Urgent alert ${how}: ${it.title ?? it.rawTitle}`);
  }
  return notes;
}

/** Monday digest: counts by kind, High impact items, possible gaps, link to the page. */
export async function sendWeeklyDigest(): Promise<string> {
  const since = new Date(Date.now() - 7 * 86_400_000);
  const items = await db.watchItem.findMany({
    where: { firstSeenAt: { gte: since }, aiStatus: "done", relevant: true, status: { not: "NotRelevant" } },
    include: { source: { select: { name: true, competitorName: true } } },
    orderBy: { firstSeenAt: "desc" },
  });
  const shopify = items.filter((i) => i.kind === "shopify" || i.shownAsShopify);
  const competitor = items.filter((i) => i.kind === "competitor" && !i.shownAsShopify);
  const high = shopify.filter((i) => i.impact === "High");
  const gaps = competitor.filter((i) => i.gap === "Possible gap");
  const notReviewed = await db.watchItem.count({ where: { status: "New", aiStatus: "done", relevant: true } });
  const line = (i: (typeof items)[number]) => `• <${i.link}|${i.title ?? i.rawTitle}>${i.deadline ? ` (due ${i.deadline.toISOString().slice(0, 10)})` : ""}`;
  const text = [
    `*Market and platform watch: last 7 days*`,
    `${shopify.length} Shopify platform change${shopify.length === 1 ? "" : "s"} · ${competitor.length} competitor move${competitor.length === 1 ? "" : "s"} · ${notReviewed} not reviewed yet`,
    high.length ? `\n*High impact*\n${high.map(line).join("\n")}` : "",
    gaps.length ? `\n*Possible gaps*\n${gaps.map((i) => `${line(i)} · ${i.source.competitorName ?? i.source.name}`).join("\n")}` : "",
    `\n<${appUrl()}/watch|Open the watch page>`,
  ]
    .filter(Boolean)
    .join("\n");
  const how = await send(text);
  return `Weekly digest ${how}`;
}
