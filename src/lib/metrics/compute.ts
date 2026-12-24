// Metric calculations, separate from the database and UI. See docs/BUILD_SPEC.md section 5.
// Inputs are plain rows that already exclude internal stores.
import { addDays } from "@/lib/sprints";
import { istDate, rangeLength, type DateRange, type SprintRow } from "./periods";
import { englishReason } from "@/lib/partner/reason-translations";

export type EventRow = {
  type: string;
  occurredAt: Date;
  shopId: string;
  shopDomain: string | null;
  reasons: string[];
  description: string | null;
  chargeId: string | null;
  chargeName: string | null;
  chargeAmount: number | null;
  chargeIsTest: boolean | null;
  creditName: string | null;
  creditAmount: number | null;
  currency: string | null;
  /** Uninstall of a store that was already closed; see src/lib/partner/closure.ts. */
  afterClosure: boolean;
};

export type RatingRow = {
  ts: string;
  rating: number;
  comment: string | null;
  shopDomain: string | null;
  feedbackType: string | null;
  postedAt: Date;
};

export type ReviewRow = {
  id: string;
  rating: number;
  body: string;
  reviewerName: string | null;
  country: string | null;
  postedOn: string;
  developerReplied: boolean;
};

const inRange = (d: string, r: DateRange) => r.from <= d && d <= r.to;
const eventsIn = (events: EventRow[], r: DateRange) => events.filter((e) => inRange(istDate(e.occurredAt), r));

/** An uninstall by a store that was still open: a merchant leaving the app. */
export const isMerchantUninstall = (e: EventRow) => e.type === "RELATIONSHIP_UNINSTALLED" && !e.afterClosure;
/** An uninstall Shopify sent when it deleted a store that had already closed. */
export const isClosedStoreRemoval = (e: EventRow) => e.type === "RELATIONSHIP_UNINSTALLED" && e.afterClosure;

// ---------- Subscriptions ----------

export type SubscriptionClass = "new" | "plan_change";
export type ClassifiedActivation = { event: EventRow; kind: SubscriptionClass };

const ENDS_CHARGE = new Set([
  "SUBSCRIPTION_CHARGE_CANCELED",
  "SUBSCRIPTION_CHARGE_DECLINED",
  "SUBSCRIPTION_CHARGE_EXPIRED",
  "SUBSCRIPTION_CHARGE_FROZEN",
]);
/** A paid charge cancelled this soon before another activation is a plan change, not a lapse. */
export const PLAN_CHANGE_GRACE_MS = 10 * 60_000;

const isPaid = (e: EventRow) => !e.chargeIsTest && (e.chargeAmount ?? 0) > 0;

/**
 * Walks each shop's charge history in time order and classifies every paid, non-test activation:
 * "new" if the shop had no active paid charge just before it, otherwise "plan_change".
 * Needs the full history (not just the range) to know what was active.
 */
export function classifyActivations(history: EventRow[]): ClassifiedActivation[] {
  const byShop = new Map<string, EventRow[]>();
  for (const e of history) {
    if (!e.type.startsWith("SUBSCRIPTION_CHARGE_") && e.type !== "RELATIONSHIP_UNINSTALLED") continue;
    byShop.set(e.shopId, [...(byShop.get(e.shopId) ?? []), e]);
  }

  // At the same instant, handle activations before endings, so a swap reads as a plan change.
  const order = (e: EventRow) => (e.type === "SUBSCRIPTION_CHARGE_ACTIVATED" ? 0 : 1);
  const out: ClassifiedActivation[] = [];

  for (const events of byShop.values()) {
    events.sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime() || order(a) - order(b));
    const active = new Set<string>(); // active paid charge IDs
    let lastPaidEnd: number | null = null; // when the last paid charge was cancelled

    for (const e of events) {
      if (e.chargeIsTest) continue;
      const t = e.occurredAt.getTime();
      if (e.type === "RELATIONSHIP_UNINSTALLED") {
        active.clear();
        lastPaidEnd = null; // an uninstall is a real lapse
      } else if (e.type === "SUBSCRIPTION_CHARGE_ACTIVATED") {
        if (isPaid(e)) {
          const hadPaid = [...active].some((id) => id !== e.chargeId);
          const justSwapped = lastPaidEnd !== null && t - lastPaidEnd <= PLAN_CHANGE_GRACE_MS;
          out.push({ event: e, kind: hadPaid || justSwapped ? "plan_change" : "new" });
        }
        // Activating any charge (paid or $0) replaces the shop's current plan.
        active.clear();
        if (isPaid(e) && e.chargeId) active.add(e.chargeId);
        lastPaidEnd = null;
      } else if (ENDS_CHARGE.has(e.type)) {
        if (e.chargeId && active.delete(e.chargeId)) lastPaidEnd = t;
      } else if (e.type === "SUBSCRIPTION_CHARGE_UNFROZEN") {
        if (isPaid(e) && e.chargeId) active.add(e.chargeId);
      }
    }
  }
  return out;
}

// ---------- Uninstall reasons ----------

export const SYSTEM_REASON_LABEL = "Scheduled cancellation (system)";
export const OTHER_REASON = "Other (please specify)";

/** The label a reason is counted under: the system label, or Shopify's English wording for a translated reason. */
export function reasonLabel(raw: string): string {
  if (/scheduled[\s_-]*cancel/i.test(raw)) return SYSTEM_REASON_LABEL;
  return englishReason(raw);
}

export type CommentType = "custom" | "extra";

export function commentType(reasons: string[]): CommentType {
  return reasons.some((r) => reasonLabel(r) === OTHER_REASON) ? "custom" : "extra";
}

// ---------- Main ----------

export type Kpis = {
  /** New installs only (RELATIONSHIP_INSTALLED), matching Shopify's install events. */
  installs: number;
  reactivations: number;
  /** Uninstalls by stores that were still open. */
  uninstalls: number;
  /** Uninstalls of already-closed stores, shown in a note but not counted. */
  closedStoreRemovals: number;
  deactivations: number;
  netGrowth: number;
  newSubscriptions: number;
  planChanges: number;
  credits: { count: number; totals: { currency: string; amount: number }[] };
  widgetCount: number;
  widgetAverage: number | null;
  newReviews: number;
  reviewAverage: number | null;
};

export type SeriesPoint = { label: string; installs: number; uninstalls: number; partial: boolean; from: string; to: string };

export type Metrics = {
  kpis: Kpis;
  series: { grouping: "day" | "sprint"; points: SeriesPoint[] };
  subscriptionsByPlan: { plan: string; count: number }[];
  reasons: { merchant: { reason: string; count: number }[]; system: number; uninstallsWithReason: number };
  customReasons: { date: string; shopDomain: string | null; text: string }[];
  comments: {
    date: string;
    shopDomain: string | null;
    type: CommentType;
    reasons: string[];
    text: string;
  }[];
  ratings: {
    count: number;
    average: number | null;
    byStar: { star: number; count: number }[];
    latestComments: { date: string; rating: number; shopDomain: string | null; comment: string }[];
  };
  reviews: ReviewRow[];
};

const round1 = (n: number) => Math.round(n * 10) / 10;
const avg = (xs: number[]) => (xs.length ? round1(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

export function computeKpis(
  range: DateRange,
  events: EventRow[],
  activations: ClassifiedActivation[],
  ratings: RatingRow[],
  reviews: ReviewRow[],
): Kpis {
  const ev = eventsIn(events, range);
  const count = (t: string) => ev.filter((e) => e.type === t).length;
  const installs = count("RELATIONSHIP_INSTALLED");
  const reactivations = count("RELATIONSHIP_REACTIVATED");
  const uninstalls = ev.filter(isMerchantUninstall).length;
  const closedStoreRemovals = ev.filter(isClosedStoreRemoval).length;
  const deactivations = count("RELATIONSHIP_DEACTIVATED");

  const acts = activations.filter((a) => inRange(istDate(a.event.occurredAt), range));
  const credits = ev.filter((e) => e.type === "CREDIT_APPLIED" && !e.chargeIsTest);
  const totals = new Map<string, number>();
  for (const c of credits) totals.set(c.currency ?? "USD", (totals.get(c.currency ?? "USD") ?? 0) + (c.creditAmount ?? 0));

  const rs = ratings.filter((r) => inRange(istDate(r.postedAt), range));
  const rv = reviews.filter((r) => inRange(r.postedOn, range));

  return {
    installs,
    reactivations,
    uninstalls,
    closedStoreRemovals,
    deactivations,
    // Matches the Partner Dashboard's merchant growth: stores joining minus stores leaving.
    netGrowth: installs + reactivations - deactivations - uninstalls,
    newSubscriptions: acts.filter((a) => a.kind === "new").length,
    planChanges: acts.filter((a) => a.kind === "plan_change").length,
    credits: {
      count: credits.length,
      totals: [...totals].map(([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 })),
    },
    widgetCount: rs.length,
    widgetAverage: avg(rs.map((r) => r.rating)),
    newReviews: rv.length,
    reviewAverage: avg(rv.map((r) => r.rating)),
  };
}

export function buildSeries(range: DateRange, events: EventRow[], sprints: SprintRow[]): Metrics["series"] {
  const ev = eventsIn(events, range);
  const bucket = (from: string, to: string) => {
    const inB = ev.filter((e) => inRange(istDate(e.occurredAt), { from, to }));
    return {
      installs: inB.filter((e) => e.type === "RELATIONSHIP_INSTALLED").length,
      uninstalls: inB.filter(isMerchantUninstall).length,
    };
  };

  if (rangeLength(range) <= 31) {
    const points: SeriesPoint[] = [];
    for (let d = range.from; d <= range.to; d = addDays(d, 1)) {
      const [, m, day] = d.split("-").map(Number);
      const label = `${day} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]}`;
      points.push({ label, partial: false, from: d, to: d, ...bucket(d, d) });
    }
    return { grouping: "day", points };
  }

  const overlapping = [...sprints]
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .filter((s) => s.startDate <= range.to && s.endDate >= range.from);
  const points = overlapping.map((s) => {
    const from = s.startDate < range.from ? range.from : s.startDate;
    const to = s.endDate > range.to ? range.to : s.endDate;
    const partial = from !== s.startDate || to !== s.endDate;
    const short = s.name.replace(/^Sprint /, "");
    return { label: partial ? `${short} (partial)` : short, partial, from, to, ...bucket(from, to) };
  });
  return { grouping: "sprint", points };
}

export function computeMetrics(input: {
  range: DateRange;
  events: EventRow[];
  activations: ClassifiedActivation[];
  ratings: RatingRow[];
  reviews: ReviewRow[];
  sprints: SprintRow[];
}): Metrics {
  const { range, events, activations, ratings, reviews, sprints } = input;
  const ev = eventsIn(events, range);

  const plans = new Map<string, number>();
  for (const a of activations) {
    if (a.kind !== "new" || !inRange(istDate(a.event.occurredAt), range)) continue;
    const plan = a.event.chargeName ?? "Unknown plan";
    plans.set(plan, (plans.get(plan) ?? 0) + 1);
  }

  const uninstalls = ev
    .filter(isMerchantUninstall)
    .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());
  const merchantReasons = new Map<string, number>();
  let system = 0;
  for (const u of uninstalls) {
    // A reason counts once per uninstall, even if it arrived in two languages.
    for (const label of new Set(u.reasons.map(reasonLabel))) {
      if (label === SYSTEM_REASON_LABEL) system++;
      else merchantReasons.set(label, (merchantReasons.get(label) ?? 0) + 1);
    }
  }
  const comments = uninstalls
    .filter((u) => u.description)
    .map((u) => ({
      date: istDate(u.occurredAt),
      shopDomain: u.shopDomain,
      type: commentType(u.reasons),
      reasons: [...new Set(u.reasons.map(reasonLabel))],
      text: u.description!,
    }));

  const rs = ratings
    .filter((r) => inRange(istDate(r.postedAt), range))
    .sort((a, b) => b.postedAt.getTime() - a.postedAt.getTime());

  return {
    kpis: computeKpis(range, events, activations, ratings, reviews),
    series: buildSeries(range, events, sprints),
    subscriptionsByPlan: [...plans].map(([plan, count]) => ({ plan, count })).sort((a, b) => b.count - a.count),
    reasons: {
      merchant: [...merchantReasons].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
      system,
      uninstallsWithReason: uninstalls.filter((u) => u.reasons.length > 0).length,
    },
    customReasons: comments.filter((c) => c.type === "custom").map(({ date, shopDomain, text }) => ({ date, shopDomain, text })),
    comments,
    ratings: {
      count: rs.length,
      average: avg(rs.map((r) => r.rating)),
      byStar: [5, 4, 3, 2, 1].map((star) => ({ star, count: rs.filter((r) => r.rating === star).length })),
      latestComments: rs
        .filter((r) => r.comment)
        .slice(0, 8)
        .map((r) => ({ date: istDate(r.postedAt), rating: r.rating, shopDomain: r.shopDomain, comment: r.comment! })),
    },
    reviews: reviews.filter((r) => inRange(r.postedOn, range)).sort((a, b) => b.postedOn.localeCompare(a.postedOn)),
  };
}

// ---------- Changes and summary ----------

/** Percentage change, or null when there's no base to compare with. */
export function percentChange(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null || previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

export function formatMoney(totals: { currency: string; amount: number }[]): string {
  if (totals.length === 0) return "$0";
  return totals
    .map((t) =>
      new Intl.NumberFormat("en-US", { style: "currency", currency: t.currency, maximumFractionDigits: 2 }).format(t.amount),
    )
    .join(" + ");
}

export function slackSummary(title: string, comparisonLabel: string, k: Kpis, prev: Kpis, soFar: boolean): string {
  const change = (c: number | null, p: number | null) => {
    const pc = percentChange(c, p);
    return pc === null ? "" : ` (${pc > 0 ? "+" : ""}${pc}%)`;
  };
  return [
    `*StoreRobo: ${title}${soFar ? " (so far)" : ""}*`,
    `Compared with ${comparisonLabel}`,
    `• Installs: ${k.installs}${change(k.installs, prev.installs)}${k.reactivations ? ` (+${k.reactivations} reactivations)` : ""}`,
    `• Uninstalls: ${k.uninstalls}${change(k.uninstalls, prev.uninstalls)}${k.closedStoreRemovals ? ` (plus ${k.closedStoreRemovals} closed stores removed by Shopify, not counted)` : ""}`,
    `• Net merchant growth: ${k.netGrowth} (${k.installs} installed + ${k.reactivations} reopened − ${k.deactivations} closed − ${k.uninstalls} uninstalled)`,
    `• New subscriptions: ${k.newSubscriptions}${change(k.newSubscriptions, prev.newSubscriptions)} (plan changes: ${k.planChanges})`,
    `• App credits: ${k.credits.count} (${formatMoney(k.credits.totals)})`,
    `• Widget rating: ${k.widgetAverage ?? "–"} avg from ${k.widgetCount} ratings`,
    `• New App Store reviews: ${k.newReviews}${k.reviewAverage !== null ? ` (avg ${k.reviewAverage})` : ""}`,
  ].join("\n");
}
