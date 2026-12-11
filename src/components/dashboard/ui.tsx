import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Card({ title, aside, children, className }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[12px] border border-border bg-card p-5", className)}>
      {(title || aside) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          {title && <h2 className="text-[15px] font-semibold text-foreground">{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

/** Horizontal bar used for reasons, plans and star breakdowns. */
export function BarRow({ label, value, max, tone = "brand", note }: { label: ReactNode; value: number; max: number; tone?: "brand" | "muted" | "star"; note?: ReactNode }) {
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  const color = tone === "muted" ? "bg-[#98a2b3]" : tone === "star" ? "bg-[#f5b301]" : "bg-brand";
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm">
      <span className="truncate text-foreground" title={typeof label === "string" ? label : undefined}>
        {label}
        {note && <span className="ml-1.5 text-xs text-muted-foreground">{note}</span>}
      </span>
      <span className="font-heading text-sm font-semibold tabular-nums">{value}</span>
      <div className="col-span-2 h-2 rounded-full bg-muted">
        <div className={cn("h-2 rounded-full", color)} style={{ width: `${value > 0 ? pct : 0}%` }} />
      </div>
    </div>
  );
}

export function Stars({ rating, size = "sm" }: { rating: number; size?: "sm" | "xs" }) {
  return (
    <span className={cn("tracking-tight text-[#f5b301]", size === "xs" ? "text-xs" : "text-sm")} aria-label={`${rating} out of 5 stars`}>
      {"★".repeat(rating)}
      <span className="text-[#d0d5dd]">{"★".repeat(5 - rating)}</span>
    </span>
  );
}

export function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
