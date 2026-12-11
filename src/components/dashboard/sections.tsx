import { formatMoney, OTHER_REASON, SYSTEM_REASON_LABEL, type Metrics } from "@/lib/metrics/compute";
import { BarRow, Card, Empty, Stars, formatDate } from "./ui";

export function PlansCard({ plans, credits }: { plans: Metrics["subscriptionsByPlan"]; credits: Metrics["kpis"]["credits"] }) {
  const max = Math.max(0, ...plans.map((p) => p.count));
  return (
    <Card title="New subscriptions by plan">
      <div className="flex flex-col gap-3">
        {plans.length === 0 ? <Empty>No new paid subscriptions.</Empty> : plans.map((p) => <BarRow key={p.plan} label={p.plan} value={p.count} max={max} />)}
      </div>
      <div className="mt-5 flex items-center justify-between rounded-lg bg-muted px-3 py-2.5 text-sm">
        <span className="text-muted-foreground">
          App credits ({credits.count})
        </span>
        <span className="font-heading font-semibold">{formatMoney(credits.totals)}</span>
      </div>
    </Card>
  );
}

export function ReasonsCard({ reasons, customReasons }: { reasons: Metrics["reasons"]; customReasons: Metrics["customReasons"] }) {
  const max = Math.max(0, ...reasons.merchant.map((r) => r.count));
  return (
    <Card
      title="Uninstall reasons"
      aside={<span className="text-xs text-muted-foreground">A merchant can pick more than one reason</span>}
    >
      <div className="flex flex-col gap-3">
        {reasons.merchant.length === 0 && reasons.system === 0 ? (
          <Empty>No uninstall reasons in this period.</Empty>
        ) : (
          reasons.merchant.map((r) => <BarRow key={r.reason} label={r.reason} value={r.count} max={max} />)
        )}
      </div>
      {reasons.system > 0 && (
        <div className="mt-4 border-t border-dashed border-border pt-3">
          <BarRow label={SYSTEM_REASON_LABEL} note="not chosen by the merchant" value={reasons.system} max={Math.max(max, reasons.system)} tone="muted" />
        </div>
      )}
      <div className="mt-5 rounded-lg border border-border bg-muted/50 p-3">
        <h3 className="mb-2 font-sans text-xs font-semibold text-foreground">
          Typed under &ldquo;{OTHER_REASON}&rdquo; ({customReasons.length})
        </h3>
        {customReasons.length === 0 ? (
          <p className="text-xs text-muted-foreground">None in this period.</p>
        ) : (
          <ul className="flex max-h-64 flex-col gap-2 overflow-y-auto">
            {customReasons.map((c, i) => (
              <li key={i} className="text-sm">
                <p className="whitespace-pre-wrap break-words">{c.text}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {formatDate(c.date)} · {c.shopDomain?.replace(/\.myshopify\.com$/, "") ?? "unknown store"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

export function RatingsCard({ ratings }: { ratings: Metrics["ratings"] }) {
  const max = Math.max(0, ...ratings.byStar.map((s) => s.count));
  return (
    <Card title="Feedback widget ratings">
      <div className="flex items-end gap-3">
        <span className="font-heading text-4xl font-semibold leading-none">{ratings.average === null ? "–" : ratings.average.toFixed(1)}</span>
        <div className="pb-0.5">
          {ratings.average !== null && <Stars rating={Math.round(ratings.average)} />}
          <p className="text-xs text-muted-foreground">
            {ratings.count} rating{ratings.count === 1 ? "" : "s"}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-2.5">
        {ratings.byStar.map((s) => (
          <BarRow key={s.star} label={`${s.star} star`} value={s.count} max={max} tone="star" />
        ))}
      </div>
      <h3 className="mb-2 mt-5 font-sans text-xs font-semibold">Latest comments</h3>
      {ratings.latestComments.length === 0 ? (
        <p className="text-xs text-muted-foreground">No comments in this period.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {ratings.latestComments.map((c, i) => (
            <li key={i} className="py-2 first:pt-0">
              <div className="flex items-center justify-between gap-2">
                <Stars rating={c.rating} size="xs" />
                <span className="text-[11px] text-muted-foreground">{formatDate(c.date)}</span>
              </div>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{c.comment}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function ReviewsCard({ reviews }: { reviews: Metrics["reviews"] }) {
  return (
    <Card title={`New App Store reviews (${reviews.length})`}>
      {reviews.length === 0 ? (
        <Empty>No new reviews in this period.</Empty>
      ) : (
        <ul className="flex max-h-[560px] flex-col gap-3 overflow-y-auto">
          {reviews.map((r) => (
            <li key={r.id} className="rounded-lg border border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <Stars rating={r.rating} />
                <span className="text-[11px] text-muted-foreground">{formatDate(r.postedOn)}</span>
              </div>
              {r.body ? (
                <p className="mt-1.5 whitespace-pre-wrap break-words text-sm">{r.body}</p>
              ) : (
                <p className="mt-1.5 text-sm italic text-muted-foreground">Rating only, no text</p>
              )}
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                {r.reviewerName ?? "Anonymous"}
                {r.country && ` · ${r.country}`}
                {r.developerReplied && " · replied"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
