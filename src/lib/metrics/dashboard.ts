// Loads rows from the database and computes everything the dashboard shows for one period.
import { db } from "@/lib/db";
import { SOURCE_LABELS, type Source } from "@/lib/sync/lock";
import { todayIST } from "@/lib/sprints";
import {
  classifyActivations,
  computeKpis,
  computeMetrics,
  slackSummary,
  type EventRow,
  type Kpis,
  type Metrics,
  type RatingRow,
  type ReviewRow,
} from "./compute";
import { formatRange, istRangeToUtc, resolvePeriod, type DateRange, type Period, type Preset, type SprintRow } from "./periods";

const dateOnly = (d: Date) => d.toISOString().slice(0, 10);

export async function loadSprints(): Promise<SprintRow[]> {
  const rows = await db.sprint.findMany({ orderBy: { startDate: "asc" } });
  return rows.map((s) => ({ name: s.name, startDate: dateOnly(s.startDate), endDate: dateOnly(s.endDate) }));
}

export type SyncStatus = {
  source: string;
  label: string;
  lastSuccessAt: string | null;
  lastStatus: "running" | "success" | "failed" | null;
  lastError: string | null;
};

export async function loadSyncStatus(): Promise<SyncStatus[]> {
  return Promise.all(
    (Object.keys(SOURCE_LABELS) as Source[]).map(async (source) => {
      const [last, lastSuccess] = await Promise.all([
        db.syncRun.findFirst({ where: { source }, orderBy: { startedAt: "desc" } }),
        db.syncRun.findFirst({ where: { source, status: "success" }, orderBy: { finishedAt: "desc" } }),
      ]);
      return {
        source,
        label: SOURCE_LABELS[source],
        lastSuccessAt: lastSuccess?.finishedAt?.toISOString() ?? null,
        lastStatus: last?.status ?? null,
        lastError: last?.status === "failed" ? last.error : null,
      };
    }),
  );
}

export type Dashboard = {
  period: Period;
  comparisonLabel: string;
  metrics: Metrics;
  previous: Kpis;
  summary: string;
  hasDemoData: boolean;
  hasAnyData: boolean;
};

export async function loadDashboard(preset: Preset, custom?: DateRange): Promise<Dashboard> {
  const sprints = await loadSprints();
  const period = resolvePeriod(preset, sprints, todayIST(), custom);
  const span: DateRange = {
    from: period.comparison.from < period.range.from ? period.comparison.from : period.range.from,
    to: period.comparison.to > period.range.to ? period.comparison.to : period.range.to,
  };
  const { gte, lt } = istRangeToUtc(span);

  const [eventRows, ratingRows, reviewRows, demoCount, anyCount] = await Promise.all([
    db.partnerEvent.findMany({
      where: {
        isInternal: false,
        occurredAt: { lt },
        // Charge history and uninstalls from before the span are needed to classify subscriptions.
        OR: [{ occurredAt: { gte } }, { type: { startsWith: "SUBSCRIPTION_CHARGE_" } }, { type: "RELATIONSHIP_UNINSTALLED" }],
      },
      select: {
        type: true, occurredAt: true, shopId: true, shopDomain: true, reasons: true, description: true,
        chargeId: true, chargeName: true, chargeAmount: true, chargeIsTest: true,
        creditName: true, creditAmount: true, currency: true, afterClosure: true,
      },
    }),
    db.widgetRating.findMany({
      where: { isInternal: false, postedAt: { gte, lt } },
      select: { ts: true, rating: true, comment: true, shopDomain: true, feedbackType: true, postedAt: true },
    }),
    db.appReview.findMany({
      where: { postedOn: { gte: new Date(`${span.from}T00:00:00Z`), lte: new Date(`${span.to}T00:00:00Z`) } },
      select: { id: true, rating: true, body: true, reviewerName: true, country: true, postedOn: true, developerReplied: true },
    }),
    db.partnerEvent.count({ where: { shopId: { startsWith: "demo-" } } }),
    db.partnerEvent.count(),
  ]);

  const events: EventRow[] = eventRows.map((e) => ({
    ...e,
    chargeAmount: e.chargeAmount === null ? null : Number(e.chargeAmount),
    creditAmount: e.creditAmount === null ? null : Number(e.creditAmount),
  }));
  const ratings: RatingRow[] = ratingRows;
  const reviews: ReviewRow[] = reviewRows.map((r) => ({ ...r, postedOn: dateOnly(r.postedOn) }));
  const activations = classifyActivations(events);

  const metrics = computeMetrics({ range: period.range, events, activations, ratings, reviews, sprints });
  const previous = computeKpis(period.comparison, events, activations, ratings, reviews);
  const comparisonLabel = formatRange(period.comparison);

  return {
    period,
    comparisonLabel,
    metrics,
    previous,
    summary: slackSummary(period.title, comparisonLabel, metrics.kpis, previous, period.soFar),
    hasDemoData: demoCount > 0,
    hasAnyData: anyCount > 0,
  };
}
