"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { startNavigationLoader } from "@/components/navigation-progress";
import { cn } from "@/lib/utils";

type Props = {
  title: string;
  preset: string;
  presets: { id: string; label: string }[];
  comparisonLabel: string;
  soFar: boolean;
  range: { from: string; to: string };
  summary: string;
};

export function PeriodHeader({ title, preset, presets, comparisonLabel, soFar, range, summary }: Props) {
  const router = useRouter();
  const [customOpen, setCustomOpen] = useState(false);
  const [from, setFrom] = useState(range.from);
  const [to, setTo] = useState(range.to);
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          {title}
          {soFar && <span className="ml-2 align-middle text-sm font-medium text-muted-foreground">so far</span>}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Compared with {comparisonLabel}
          {soFar && " (same number of days)"}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <nav className="flex flex-wrap gap-1 rounded-full border border-border bg-card p-1" aria-label="Period">
          {presets.map((p) => (
            <Link
              key={p.id}
              href={`/?p=${p.id}`}
              className={cn(
                "rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
                preset === p.id ? "bg-brand text-white" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {p.label}
            </Link>
          ))}
        </nav>
        <div className="relative">
          <button
            type="button"
            onClick={() => setCustomOpen((o) => !o)}
            className={cn(
              "h-9 rounded-lg border border-border bg-card px-3.5 text-sm font-medium hover:bg-muted",
              preset === "custom" && "border-brand text-brand",
            )}
          >
            Custom dates
          </button>
          {customOpen && (
            <form
              className="absolute right-0 top-11 z-20 flex w-72 flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-lg"
              onSubmit={(e) => {
                e.preventDefault();
                if (from && to && from <= to) {
                  setCustomOpen(false);
                  if (`/?p=custom&from=${from}&to=${to}` !== location.pathname + location.search) startNavigationLoader();
                  router.push(`/?p=custom&from=${from}&to=${to}`);
                }
              }}
            >
              <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                From
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 rounded-md border border-input px-2 text-sm text-foreground" required />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                To
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 rounded-md border border-input px-2 text-sm text-foreground" required />
              </label>
              {from > to && <p className="text-xs text-bad">From must be on or before To.</p>}
              <button type="submit" className="h-9 rounded-lg bg-brand text-sm font-medium text-white hover:bg-[#0f5ec7]">
                Apply
              </button>
            </form>
          )}
        </div>
        <button type="button" onClick={copy} className="h-9 rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-[#0f5ec7]">
          {copied ? "Copied" : "Copy summary for Slack"}
        </button>
      </div>
    </div>
  );
}
