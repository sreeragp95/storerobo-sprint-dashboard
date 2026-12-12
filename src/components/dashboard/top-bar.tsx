import Link from "next/link";
import type { ReactNode } from "react";
import type { SyncStatus } from "@/lib/metrics/dashboard";
import { cn } from "@/lib/utils";
import { SyncNowButton } from "./sync-now-button";

function ago(iso: string | null): string {
  if (!iso) return "never";
  return new Date(iso).toLocaleString("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

type Page = "metrics" | "watch";

const PAGES: { id: Page; href: string; label: string }[] = [
  { id: "metrics", href: "/", label: "Sprint metrics" },
  { id: "watch", href: "/watch", label: "Market and platform watch" },
];

const SUBTITLES: Record<Page, string> = {
  metrics: "Internal dashboard · data syncs daily at 6:00 AM IST",
  watch: "Internal dashboard · sources scanned daily at 6:15 AM IST",
};

export function TopBar({
  status,
  showSync = true,
  page = "metrics",
  action,
}: {
  status: SyncStatus[] | null;
  showSync?: boolean;
  page?: Page;
  /** Replaces the Sync now button, e.g. Scan now on the watch page. */
  action?: ReactNode;
}) {
  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-6 pt-3">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-brand font-heading text-sm font-bold text-white">SR</span>
          <span className="flex flex-col leading-tight">
            <span className="font-heading text-base font-semibold">StoreRobo Sprint Metrics</span>
            <span className="text-xs text-muted-foreground">{SUBTITLES[page]}</span>
          </span>
        </Link>
        <div className="flex flex-wrap items-center gap-4">
          {status && (
            <ul className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              {status.map((s) => {
                const failed = s.lastStatus === "failed";
                return (
                  <li key={s.source} className="flex items-center gap-1.5" title={failed ? `Last run failed: ${s.lastError ?? ""}` : undefined}>
                    <span className={cn("size-2 rounded-full", failed ? "bg-bad" : s.lastSuccessAt ? "bg-good" : "bg-[#d0d5dd]")} />
                    <span className="font-medium text-foreground">{s.label}</span>
                    <span className={cn(failed && "text-bad")}>{failed ? "failed" : ago(s.lastSuccessAt)}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {showSync && (action ?? <SyncNowButton />)}
          <Link
            href="/settings"
            className="flex h-9 items-center rounded-lg border border-border bg-card px-3.5 text-sm font-medium hover:bg-muted"
          >
            Settings
          </Link>
        </div>
      </div>
      <nav className="mx-auto flex max-w-[1280px] gap-6 px-6 pt-3" aria-label="Pages">
        {PAGES.map((p) => (
          <Link
            key={p.id}
            href={p.href}
            aria-current={p.id === page ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 pb-2.5 text-sm",
              p.id === page ? "border-brand font-semibold text-brand" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {p.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
