import { Suspense } from "react";
import { getUser } from "@/auth";
import { CommentsTable } from "@/components/dashboard/comments-table";
import { InstallsChart } from "@/components/dashboard/installs-chart";
import { KpiCards } from "@/components/dashboard/kpi-cards";
import { PeriodHeader } from "@/components/dashboard/period-header";
import { PlansCard, RatingsCard, ReasonsCard, ReviewsCard } from "@/components/dashboard/sections";
import { PageLoader } from "@/components/ui/loader";
import { TopBar } from "@/components/dashboard/top-bar";
import { Card } from "@/components/dashboard/ui";
import { loadDashboard, loadSyncStatus } from "@/lib/metrics/dashboard";
import { PRESETS, type DateRange, type Preset } from "@/lib/metrics/periods";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function parsePeriod(sp: Record<string, string | string[] | undefined>): { preset: Preset; custom?: DateRange } {
  const p = typeof sp.p === "string" ? sp.p : "this_sprint";
  if (p === "custom") {
    const from = typeof sp.from === "string" ? sp.from : "";
    const to = typeof sp.to === "string" ? sp.to : "";
    if (DATE.test(from) && DATE.test(to) && from <= to) return { preset: "custom", custom: { from, to } };
    return { preset: "this_sprint" };
  }
  return { preset: PRESETS.some((x) => x.id === p) ? (p as Preset) : "this_sprint" };
}

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Shell />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

function Shell() {
  return (
    <>
      <TopBar status={null} showSync={false} />
      <main className="mx-auto flex max-w-[1280px] flex-col gap-5 px-6 py-6">
        <PageLoader label="Loading dashboard…" className="py-2" />
        <div className="h-16 animate-pulse rounded-[12px] bg-card" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-[12px] border border-border bg-card" />
          ))}
        </div>
        <div className="h-80 animate-pulse rounded-[12px] border border-border bg-card" />
      </main>
    </>
  );
}

async function Dashboard({ searchParams }: { searchParams: SearchParams }) {
  const user = await getUser();
  if (!user) {
    return (
      <main className="mx-auto max-w-md px-6 py-24 text-center">
        <h1 className="font-heading text-xl font-semibold">Sign in required</h1>
        {/* Route handlers need a plain <a>, not <Link> (Next.js route handler docs). */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/api/auth/signin" className="mt-4 inline-block rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white">
          Sign in with Google
        </a>
      </main>
    );
  }

  const { preset, custom } = parsePeriod(await searchParams);
  const [d, status] = await Promise.all([loadDashboard(preset, custom), loadSyncStatus()]);
  const m = d.metrics;

  return (
    <>
      <TopBar status={status} />
      <main className="mx-auto flex max-w-[1280px] flex-col gap-5 px-6 py-6">
        {d.hasDemoData && (
          <div className="rounded-[12px] border border-[#f5d37a] bg-[#fffaeb] px-4 py-2.5 text-sm text-[#93370d]">
            <strong>Demo data.</strong> These numbers are fake sample data for reviewing the layout. Run{" "}
            <code className="rounded bg-white/70 px-1">npm run demo:clear</code> before using real data.
          </div>
        )}
        {!d.hasAnyData && (
          <div className="rounded-[12px] border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            No data yet. Add API tokens to <code>.env</code> and run <code>npm run backfill -- --from 2026-04-01</code>, or{" "}
            <code>npm run demo:seed</code> for sample data.
          </div>
        )}

        <PeriodHeader
          title={d.period.title}
          preset={d.period.preset}
          presets={PRESETS}
          comparisonLabel={d.comparisonLabel}
          soFar={d.period.soFar}
          range={d.period.range}
          summary={d.summary}
        />

        <KpiCards k={m.kpis} prev={d.previous} soFar={d.period.soFar} />

        <div className="grid gap-5 lg:grid-cols-3">
          <Card
            className="lg:col-span-2"
            title="Installs vs uninstalls"
            aside={<span className="text-xs text-muted-foreground">{m.series.grouping === "day" ? "By day" : "By sprint · lighter bars are partial sprints"}</span>}
          >
            <InstallsChart points={m.series.points} />
          </Card>
          <PlansCard plans={m.subscriptionsByPlan} credits={m.kpis.credits} />
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <ReasonsCard reasons={m.reasons} customReasons={m.customReasons} />
          </div>
          <RatingsCard ratings={m.ratings} />
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2" title="Merchant comments on uninstall">
            <CommentsTable comments={m.comments} />
          </Card>
          <ReviewsCard reviews={m.reviews} />
        </div>

        <footer className="pb-4 pt-2 text-center text-xs text-muted-foreground">
          Internal stores excluded from Partner and Slack data. All dates in IST.
        </footer>
      </main>
    </>
  );
}
