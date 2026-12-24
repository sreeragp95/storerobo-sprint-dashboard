import Link from "next/link";
import { Suspense } from "react";
import { getUser } from "@/auth";
import { SyncNowButton } from "@/components/dashboard/sync-now-button";
import { PageLoader } from "@/components/ui/loader";
import { TopBar } from "@/components/dashboard/top-bar";
import { formatDate } from "@/components/dashboard/ui";
import { Badge, METHOD_LABELS, gapTone, impactTone, statusLabel, statusTone } from "@/components/watch/badges";
import { CompetitorItemActions, RemoveFromRoadmap, ShopifyItemActions } from "@/components/watch/item-actions";
import { AddSource, SourceToggle } from "@/components/watch/sources";
import { cn } from "@/lib/utils";
import { WATCH_PRESETS, loadWatchPage, loadWatchStatus, type WatchItemRow, type WatchPreset, type WatchTab } from "@/lib/watch/page-data";
import { daysUntil } from "@/lib/watch/versions";
import { todayIST } from "@/lib/sprints";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function WatchPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Shell />}>
      <Watch searchParams={searchParams} />
    </Suspense>
  );
}

function Shell() {
  return (
    <>
      <TopBar status={null} showSync={false} page="watch" />
      <main className="mx-auto flex max-w-[1280px] flex-col gap-5 px-6 py-6">
        <PageLoader label="Loading watch…" className="py-2" />
        <div className="h-20 animate-pulse rounded-[12px] bg-card" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-[12px] border border-border bg-card" />
          ))}
        </div>
        <div className="h-96 animate-pulse rounded-[12px] border border-border bg-card" />
      </main>
    </>
  );
}

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

function href(params: { p: WatchPreset; tab: WatchTab; filtered: boolean }, change: Partial<{ p: WatchPreset; tab: WatchTab; filtered: boolean }>) {
  const next = { ...params, ...change };
  const q = new URLSearchParams();
  if (next.p !== "this_sprint") q.set("p", next.p);
  if (next.tab !== "all") q.set("tab", next.tab);
  if (next.filtered) q.set("filtered", "1");
  const s = q.toString();
  return s ? `/watch?${s}` : "/watch";
}

function itemDate(i: WatchItemRow): string {
  const d = i.publishedAt ?? i.firstSeenAt;
  return formatDate(new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10));
}

async function Watch({ searchParams }: { searchParams: SearchParams }) {
  const user = await getUser();
  if (!user) {
    return (
      <main className="mx-auto max-w-md px-6 py-24 text-center">
        <h1 className="font-heading text-xl font-semibold">Sign in required</h1>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/api/auth/signin" className="mt-4 inline-block rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white">
          Sign in with Google
        </a>
      </main>
    );
  }

  const sp = await searchParams;
  const p = (WATCH_PRESETS.some((x) => x.id === str(sp.p)) ? str(sp.p) : "this_sprint") as WatchPreset;
  const tab = (["all", "shopify", "competitors"].includes(str(sp.tab) ?? "") ? str(sp.tab) : "all") as WatchTab;
  const filtered = str(sp.filtered) === "1";
  const params = { p, tab, filtered };

  const [d, watchStatus] = await Promise.all([loadWatchPage(p, filtered), loadWatchStatus()]);
  const today = todayIST();

  const tabs: { id: WatchTab; label: string; count: number }[] = [
    { id: "all", label: "All", count: d.shopify.length + d.competitor.length },
    { id: "shopify", label: "Shopify platform", count: d.shopify.length },
    { id: "competitors", label: "Competitors", count: d.competitor.length },
  ];
  const competitorNames = [...new Set(d.sources.filter((s) => s.kind === "competitor").map((s) => s.competitorName ?? s.name))];

  return (
    <>
      <TopBar status={watchStatus} page="watch" action={<SyncNowButton endpoint="/api/watch/scan" label="Scan now" busyLabel="Scanning…" />} />
      <main className="mx-auto flex max-w-[1280px] flex-col gap-5 px-6 py-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <h1 className="font-heading text-[28px] font-bold tracking-tight text-[#14142a]">Market and platform watch</h1>
            <p className="mt-1 text-sm text-[#4e4b66]">
              Changes from Shopify and from competitor apps, read and sorted for what they mean for StoreRobo. Mark each one so the team knows what was decided.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{d.period.title}</p>
          </div>
          <nav className="flex gap-1" aria-label="Period">
            {WATCH_PRESETS.map((x) => (
              <Link
                key={x.id}
                href={href(params, { p: x.id })}
                className={cn("rounded-lg px-3.5 py-1.5 text-sm", x.id === p ? "bg-[#e7f0fd] font-semibold text-brand" : "text-muted-foreground hover:text-foreground")}
              >
                {x.label}
              </Link>
            ))}
          </nav>
        </div>

        {d.banner && (
          <div role="alert" className="rounded-[12px] border border-[#f5c2c8] bg-card px-6 py-4">
            <p className="text-sm font-semibold text-[#14142a]">{d.banner.title}</p>
            <p className="mt-1 text-sm text-[#4e4b66]">
              {d.banner.text} <strong className="text-[#b9172b]">{d.banner.daysLeft} days left</strong> (due {formatDate(d.banner.deadline)}).
            </p>
          </div>
        )}

        {d.pendingAiCount > 0 && (
          <div className="rounded-[12px] border border-[#f5d37a] bg-[#fff7ec] px-4 py-2.5 text-sm text-[#7a4e00]">
            {d.pendingAiCount} item{d.pendingAiCount === 1 ? " is" : "s are"} waiting for the AI step and not shown yet.
            {d.pendingAiError ? ` Last error: ${d.pendingAiError}.` : " They are read on the next scan."}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi label="Needs action" value={d.kpis.needsAction} note="High impact Shopify changes with a deadline" />
          <Kpi label="Competitor moves" value={d.kpis.competitorMoves} note="New features shipped this period" />
          <Kpi label="Possible gaps" value={d.kpis.possibleGaps} note="Competitor has it, StoreRobo may not" />
          <Kpi label="Not reviewed yet" value={d.kpis.notReviewed} note="Waiting for a PM decision" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-border bg-card px-5">
          <nav className="flex gap-6" aria-label="Item tabs">
            {tabs.map((t) => (
              <Link
                key={t.id}
                href={href(params, { tab: t.id })}
                aria-current={t.id === tab ? "page" : undefined}
                className={cn("-mb-px flex items-center gap-1.5 border-b-2 py-3 text-sm", t.id === tab ? "border-brand font-semibold text-brand" : "border-transparent text-[#4e4b66] hover:text-foreground")}
              >
                {t.label}
                <span className="rounded bg-[#eff0f6] px-1.5 text-xs text-[#4e4b66]">{t.count}</span>
              </Link>
            ))}
          </nav>
          <Link href={href(params, { filtered: !filtered })} className="text-xs text-muted-foreground hover:text-foreground">
            {filtered ? "Hide items marked not relevant" : `Show items marked not relevant (${d.hiddenCount})`}
          </Link>
        </div>

        <div className={cn("grid gap-5", tab === "all" && "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]")}>
          {tab !== "competitors" && (
            <section className="flex flex-col gap-3">
              <ColumnHeading title="Shopify platform changes" note="Filtered to what touches import, export, billing and app listing" />
              {d.shopify.length === 0 && <Note>No Shopify changes that affect StoreRobo in this period.</Note>}
              {d.shopify.map((i) => (
                <ShopifyCard key={i.id} item={i} today={today} relatedNote={d.relatedNotes.get(i.id)} />
              ))}
            </section>
          )}
          {tab !== "shopify" && (
            <section className="flex flex-col gap-3">
              <ColumnHeading title="Competitor moves" note={competitorNames.join(", ")} />
              {d.competitor.map((i) => (
                <CompetitorCard key={i.id} item={i} relatedNote={d.relatedNotes.get(i.id)} />
              ))}
              {d.competitorsQuiet.length > 0 && (
                <Note>
                  {d.competitorsQuiet.length > 1 ? `${d.competitorsQuiet.slice(0, -1).join(", ")} and ${d.competitorsQuiet.at(-1)}` : d.competitorsQuiet[0]}: no new changelog entries in this period.
                </Note>
              )}
            </section>
          )}
        </div>

        <section className="rounded-[12px] border border-border bg-card p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-heading text-lg font-semibold text-[#14142a]">Roadmap candidates</h2>
            {d.roadmap.length > 0 && (
              <a href="/api/watch/roadmap" className="inline-flex h-8 items-center rounded border border-[#a0a3bd] px-3 text-sm font-medium hover:bg-muted">
                Export CSV
              </a>
            )}
          </div>
          {d.roadmap.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing yet. Use “Add to roadmap list” on a competitor move to collect candidates for quarter planning.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="bg-[#f4f5fa] text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-3 py-2 font-medium">Added</th>
                    <th className="px-3 py-2 font-medium">Competitor</th>
                    <th className="px-3 py-2 font-medium">Title</th>
                    <th className="px-3 py-2 font-medium">Gap</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {d.roadmap.map((i) => (
                    <tr key={i.id} className="border-b border-border last:border-0">
                      <td className="px-3 py-2.5 whitespace-nowrap text-muted-foreground">{formatDate(i.onRoadmapAt!.toISOString().slice(0, 10))}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{i.source.competitorName ?? i.source.name}</td>
                      <td className="px-3 py-2.5">
                        <a href={i.link} target="_blank" rel="noreferrer" className="hover:underline">
                          {i.title ?? i.rawTitle}
                        </a>
                      </td>
                      <td className="px-3 py-2.5">{i.gap && <Badge tone={gapTone(i.gap)}>{i.gap}</Badge>}</td>
                      <td className="px-3 py-2.5">
                        <Badge tone={statusTone(i.status)} dot>
                          {statusLabel(i.status)}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <RemoveFromRoadmap itemId={i.id} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-[12px] border border-border bg-card p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-heading text-lg font-semibold text-[#14142a]">Sources being watched</h2>
            <AddSource />
          </div>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="bg-[#f4f5fa] text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">Source</th>
                  <th className="px-4 py-2.5 font-medium">How it is read</th>
                  <th className="px-4 py-2.5 font-medium">Updates</th>
                  <th className="px-4 py-2.5 font-medium">Last checked</th>
                  <th className="px-4 py-2.5 text-right font-medium">New this period</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {d.sources.map((s) => (
                  <tr key={s.id} className={cn("border-t border-border", !s.active && "text-muted-foreground")}>
                    <td className="px-4 py-3">
                      <a href={s.url} target="_blank" rel="noreferrer" className="hover:underline">
                        {s.name}
                      </a>
                      {!s.active && <span className="ml-2 text-xs">(paused)</span>}
                      {s.lastError && <div className="mt-0.5 text-xs text-bad">Last check failed: {s.lastError}</div>}
                    </td>
                    <td className="px-4 py-3">{METHOD_LABELS[s.method]}</td>
                    <td className="px-4 py-3">{s.updateFrequency ?? "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {s.lastCheckedAt
                        ? s.lastCheckedAt.toLocaleString("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true })
                        : "Not yet"}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{s.newThisPeriod}</td>
                    <td className="px-4 py-3 text-right">
                      <SourceToggle id={s.id} active={s.active} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <footer className="pb-4 pt-2 text-center text-xs text-muted-foreground">
          Impact, type, gap and suggested action are AI suggestions from {d.shopify[0]?.model ?? "Claude"} using the StoreRobo profile; a PM confirms each one.
          Deadlines come from the source text or Shopify&apos;s version table, never from the AI. All dates in IST.
        </footer>
      </main>
    </>
  );
}

function Kpi({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <div className="rounded-[12px] border border-border bg-card p-4">
      <p className="text-xs text-[#4e4b66]">{label}</p>
      <p className="mt-1 font-heading text-[26px] font-bold text-[#14142a]">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

function ColumnHeading({ title, note }: { title: string; note: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="font-heading text-lg font-semibold text-[#14142a]">{title}</h2>
      <span className="text-xs text-muted-foreground">{note}</span>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <div className="rounded-[12px] border border-border bg-card px-4 py-3 text-sm text-[#4e4b66]">{children}</div>;
}

function ShopifyCard({ item: i, today, relatedNote }: { item: WatchItemRow; today: string; relatedNote?: string }) {
  const deadline = i.deadline?.toISOString().slice(0, 10) ?? null;
  const days = deadline ? daysUntil(deadline, today) : null;
  const sourceLine = i.shownAsShopify ? `Spotted in ${i.source.name}` : i.source.name;
  const title = i.title ?? i.rawTitle;
  return (
    <article className={cn("flex flex-col gap-3 rounded-[12px] border border-border bg-card p-[18px]", i.status === "NotRelevant" && "opacity-60")}>
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        {i.impact && <Badge tone={impactTone(i.impact)}>{i.impact} impact</Badge>}
        {i.type && <Badge>{i.type}</Badge>}
        <span>
          {sourceLine} · {itemDate(i)}
        </span>
        {i.relevant === false && <Badge>AI: not relevant</Badge>}
      </div>
      <h3 className="text-[16px] leading-snug font-semibold text-[#14142a]">{title}</h3>
      {i.whyItMatters && (
        <div>
          <p className="text-xs text-muted-foreground">Why it matters for StoreRobo</p>
          <p className="mt-0.5 text-sm text-[#4e4b66]">{i.whyItMatters}</p>
        </div>
      )}
      {i.suggestedAction && (
        <div className="rounded-lg bg-[#f5faff] px-3 py-2.5">
          <p className="text-xs text-brand">Suggested action</p>
          <p className="mt-0.5 text-sm text-[#14142a]">{i.suggestedAction}</p>
        </div>
      )}
      {relatedNote && <p className="text-xs text-muted-foreground">{relatedNote}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-muted-foreground">Affects</span>
          {i.areas.length ? i.areas.map((a) => <Badge key={a} tone="blue">{a}</Badge>) : <span className="text-muted-foreground">—</span>}
        </div>
        {deadline && days !== null ? (
          <span className={cn(days < 60 ? "text-[#b9172b]" : "text-[#4e4b66]")}>
            {i.deadlineLabel === "Stable on" ? `Stable on ${formatDate(deadline)}` : days >= 0 ? `Due in ${days} days` : `Was due ${formatDate(deadline)}`}
          </span>
        ) : (
          <span className="text-muted-foreground">No deadline</span>
        )}
      </div>
      <ShopifyItemActions
        itemId={i.id}
        status={i.status}
        link={i.link}
        jiraKey={i.jiraKey}
        draft={{
          summary: title,
          description: [
            i.whyItMatters ? `Why it matters: ${i.whyItMatters}` : "",
            i.suggestedAction ? `Suggested action: ${i.suggestedAction}` : "",
            deadline ? `Deadline: ${formatDate(deadline)}` : "",
            i.areas.length ? `Affects: ${i.areas.join(", ")}` : "",
          ]
            .filter(Boolean)
            .join("\n\n"),
          link: i.link,
          suggestedPriority: i.impact === "High" ? "High" : i.impact === "Low" ? "Low" : "Medium",
        }}
      />
    </article>
  );
}

function CompetitorCard({ item: i, relatedNote }: { item: WatchItemRow; relatedNote?: string }) {
  return (
    <article className={cn("flex flex-col gap-2.5 rounded-[12px] border border-border bg-card p-[18px]", i.status === "NotRelevant" && "opacity-60")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span className="text-sm font-medium text-[#14142a]">{i.source.competitorName ?? i.source.name}</span>
          {i.type && <Badge>{i.type}</Badge>}
          <span>{itemDate(i)}</span>
          {i.relevant === false && <Badge>AI: not relevant</Badge>}
        </div>
        {i.gap && <Badge tone={gapTone(i.gap)}>{i.gap}</Badge>}
      </div>
      <h3 className="text-[15px] leading-snug font-semibold text-[#14142a]">{i.title ?? i.rawTitle}</h3>
      {i.whyItMatters && <p className="text-sm text-[#4e4b66]">{i.whyItMatters}</p>}
      {relatedNote && <p className="text-xs text-muted-foreground">{relatedNote}</p>}
      <CompetitorItemActions itemId={i.id} status={i.status} link={i.link} onRoadmap={Boolean(i.onRoadmapAt)} />
    </article>
  );
}
