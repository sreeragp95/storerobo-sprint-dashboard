import { formatMoney, percentChange, type Kpis } from "@/lib/metrics/compute";
import { cn } from "@/lib/utils";

type Direction = "up_good" | "up_bad" | "neutral";

type Kpi = { label: string; value: string; current: number | null; previous: number | null; direction: Direction; note: string; absolute?: boolean };

function Badge({ kpi, soFar }: { kpi: Kpi; soFar: boolean }) {
  const { current, previous } = kpi;
  if (current === null || previous === null) return <span className="text-xs text-muted-foreground">No comparison</span>;
  const diff = Math.round((current - previous) * 10) / 10;
  const pc = kpi.absolute ? null : percentChange(current, previous);
  const text =
    diff === 0
      ? "No change"
      : pc !== null
        ? `${pc > 0 ? "+" : ""}${pc}%`
        : `${diff > 0 ? "+" : ""}${diff}`;
  const good = kpi.direction === "neutral" || diff === 0 ? null : (diff > 0) === (kpi.direction === "up_good");
  return (
    <span
      className={cn(
        "inline-flex items-center self-start rounded-full px-2 py-0.5 text-xs font-semibold",
        good === null ? "bg-muted text-muted-foreground" : good ? "bg-good-soft text-good" : "bg-bad-soft text-bad",
      )}
    >
      {diff > 0 ? "▲ " : diff < 0 ? "▼ " : ""}
      {text}
      {soFar && <span className="ml-1 font-normal">so far</span>}
    </span>
  );
}

export function KpiCards({ k, prev, soFar }: { k: Kpis; prev: Kpis; soFar: boolean }) {
  const kpis: Kpi[] = [
    { label: "Installs", value: String(k.installs), current: k.installs, previous: prev.installs, direction: "up_good", note: `Was ${prev.installs}` },
    { label: "Uninstalls", value: String(k.uninstalls), current: k.uninstalls, previous: prev.uninstalls, direction: "up_bad", note: `Was ${prev.uninstalls}${k.closedStoreRemovals ? ` · ${k.closedStoreRemovals} closed stores removed by Shopify, not counted` : ""}` },
    { label: "Net growth", value: `${k.netGrowth > 0 ? "+" : ""}${k.netGrowth}`, current: k.netGrowth, previous: prev.netGrowth, direction: "up_good", note: `Was ${prev.netGrowth} · breakdown below`, absolute: true },
    { label: "New subscriptions", value: String(k.newSubscriptions), current: k.newSubscriptions, previous: prev.newSubscriptions, direction: "up_good", note: `Plan changes: ${k.planChanges}` },
    { label: "App credits", value: String(k.credits.count), current: k.credits.count, previous: prev.credits.count, direction: "neutral", note: formatMoney(k.credits.totals) },
    { label: "Widget rating", value: k.widgetAverage === null ? "–" : k.widgetAverage.toFixed(1), current: k.widgetAverage, previous: prev.widgetAverage, direction: "up_good", note: `${k.widgetCount} rating${k.widgetCount === 1 ? "" : "s"}`, absolute: true },
    { label: "New reviews", value: String(k.newReviews), current: k.newReviews, previous: prev.newReviews, direction: "up_good", note: k.reviewAverage === null ? "No reviews" : `Average ${k.reviewAverage.toFixed(1)} ★` },
  ];
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="flex flex-col gap-2 rounded-[12px] border border-border bg-card p-4">
            <span className="text-xs font-medium text-muted-foreground">{kpi.label}</span>
            <span className="font-heading text-[28px] font-semibold leading-none tracking-tight">{kpi.value}</span>
            <Badge kpi={kpi} soFar={soFar} />
            <span className="text-xs text-muted-foreground">{kpi.note}</span>
          </div>
        ))}
      </div>
      <GrowthBreakdown k={k} prev={prev} />
    </div>
  );
}

/** The parts of net growth, in the same terms as the Partner Dashboard's merchant growth. */
function GrowthBreakdown({ k, prev }: { k: Kpis; prev: Kpis }) {
  const parts = [
    { label: "Installed", value: k.installs, previous: prev.installs, sign: "+" },
    { label: "Reopened", value: k.reactivations, previous: prev.reactivations, sign: "+", hint: "Closed stores that reopened with the app still installed" },
    { label: "Closed", value: k.deactivations, previous: prev.deactivations, sign: "−", hint: "Stores that closed or paused their Shopify store" },
    { label: "Uninstalled", value: k.uninstalls, previous: prev.uninstalls, sign: "−", hint: "Open stores that removed the app" },
  ];
  const net = `${k.netGrowth > 0 ? "+" : k.netGrowth < 0 ? "−" : ""}${Math.abs(k.netGrowth)}`;
  return (
    <section aria-label="Net growth breakdown" className="rounded-[12px] border border-border bg-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <span className="text-xs font-medium text-muted-foreground">Net growth breakdown</span>
        {parts.map((p, i) => (
          <span key={p.label} className="flex items-baseline gap-1.5" title={p.hint}>
            {i > 0 && <span className="mr-1 text-muted-foreground">{p.sign === "+" ? "+" : "−"}</span>}
            <span className="font-heading text-base font-semibold tabular-nums">{p.value}</span>
            <span className="text-muted-foreground">{p.label}</span>
            <span className="text-xs text-muted-foreground">(was {p.previous})</span>
          </span>
        ))}
        <span className="flex items-baseline gap-1.5">
          <span className="mr-1 text-muted-foreground">=</span>
          <span className="font-heading text-base font-semibold tabular-nums">{net}</span>
          <span className="text-muted-foreground">net</span>
        </span>
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        Same calculation as merchant growth in the Shopify Partner Dashboard.
        {k.closedStoreRemovals > 0 &&
          ` ${k.closedStoreRemovals} store${k.closedStoreRemovals === 1 ? " that had" : "s that had"} already closed ${k.closedStoreRemovals === 1 ? "was" : "were"} deleted by Shopify in this period; not counted, because ${k.closedStoreRemovals === 1 ? "it" : "they"} left when ${k.closedStoreRemovals === 1 ? "it" : "they"} closed.`}
      </p>
    </section>
  );
}
