"use client";

import { useState } from "react";
import type { Metrics } from "@/lib/metrics/compute";
import { cn } from "@/lib/utils";
import { formatDate } from "./ui";

type Filter = "all" | "custom" | "extra";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "custom", label: "Custom reasons" },
  { id: "extra", label: "Extra comments" },
];

/** Every typed response is shown in full: never truncated or grouped. */
export function CommentsTable({ comments }: { comments: Metrics["comments"] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const rows = filter === "all" ? comments : comments.filter((c) => c.type === filter);
  const count = (f: Filter) => (f === "all" ? comments.length : comments.filter((c) => c.type === f).length);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium",
              filter === f.id ? "border-brand bg-brand-soft text-brand" : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {f.label} <span className="ml-0.5 opacity-70">{count(f.id)}</span>
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No merchant comments in this period.</p>
      ) : (
        <div className="max-h-[560px] overflow-y-auto">
          <table className="w-full table-fixed border-collapse text-left text-sm">
            <colgroup>
              <col className="w-[88px]" />
              <col className="w-[150px]" />
              <col className="w-[92px]" />
              <col className="w-[160px]" />
              <col />
            </colgroup>
            <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th className="py-2 pr-3 font-medium">Date</th>
                <th className="py-2 pr-3 font-medium">Store</th>
                <th className="py-2 pr-3 font-medium">Type</th>
                <th className="py-2 pr-3 font-medium">Selected reason</th>
                <th className="py-2 font-medium">What the merchant wrote</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c, i) => (
                <tr key={`${c.date}-${c.shopDomain}-${i}`} className="border-b border-border align-top last:border-0">
                  <td className="py-2.5 pr-3 text-xs text-muted-foreground">{formatDate(c.date)}</td>
                  <td className="break-words py-2.5 pr-3 text-xs">{c.shopDomain?.replace(/\.myshopify\.com$/, "") ?? "–"}</td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={cn(
                        "inline-block rounded-full px-2 py-0.5 text-[11px] font-medium",
                        c.type === "custom" ? "bg-brand-soft text-brand" : "bg-muted text-muted-foreground",
                      )}
                    >
                      {c.type === "custom" ? "Custom reason" : "Extra comment"}
                    </span>
                  </td>
                  <td className="break-words py-2.5 pr-3 text-xs text-muted-foreground">{c.reasons.join(", ") || "–"}</td>
                  <td className="whitespace-pre-wrap break-words py-2.5">{c.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
