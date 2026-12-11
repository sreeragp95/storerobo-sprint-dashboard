import Link from "next/link";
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

export function TopBar({ status, showSync = true }: { status: SyncStatus[] | null; showSync?: boolean }) {
  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-6 py-3">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-brand font-heading text-sm font-bold text-white">SR</span>
          <span className="font-heading text-base font-semibold">StoreRobo Sprint Metrics</span>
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
          {showSync && <SyncNowButton />}
          <Link
            href="/settings"
            className="flex h-9 items-center rounded-lg border border-border bg-card px-3.5 text-sm font-medium hover:bg-muted"
          >
            Settings
          </Link>
        </div>
      </div>
    </header>
  );
}
