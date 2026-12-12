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
    { label: "Installs", value: String(k.installs), current: k.installs, previous: prev.installs, direction: "up_good", note: `Was ${prev.installs} · +${k.reactivations} reactivated` },
    { label: "Uninstalls", value: String(k.uninstalls), current: k.uninstalls, previous: prev.uninstalls, direction: "up_bad", note: `Was ${prev.uninstalls}${k.closedStoreRemovals ? ` · ${k.closedStoreRemovals} closed stores removed by Shopify, not counted` : ""}` },
    { label: "Net growth", value: `${k.netGrowth > 0 ? "+" : ""}${k.netGrowth}`, current: k.netGrowth, previous: prev.netGrowth, direction: "up_good", note: `Was ${prev.netGrowth} · +${k.reactivations} reactivated, −${k.deactivations} closed`, absolute: true },
    { label: "New subscriptions", value: String(k.newSubscriptions), current: k.newSubscriptions, previous: prev.newSubscriptions, direction: "up_good", note: `Plan changes: ${k.planChanges}` },
    { label: "App credits", value: String(k.credits.count), current: k.credits.count, previous: prev.credits.count, direction: "neutral", note: formatMoney(k.credits.totals) },
    { label: "Widget rating", value: k.widgetAverage === null ? "–" : k.widgetAverage.toFixed(1), current: k.widgetAverage, previous: prev.widgetAverage, direction: "up_good", note: `${k.widgetCount} rating${k.widgetCount === 1 ? "" : "s"}`, absolute: true },
    { label: "New reviews", value: String(k.newReviews), current: k.newReviews, previous: prev.newReviews, direction: "up_good", note: k.reviewAverage === null ? "No reviews" : `Average ${k.reviewAverage.toFixed(1)} ★` },
  ];
  return (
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
  );
}
