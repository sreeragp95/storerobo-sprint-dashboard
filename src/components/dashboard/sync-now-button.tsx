"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

type Outcome = { label: string; status: "success" | "failed" | "skipped"; rowsAdded: number; message?: string };

export function SyncNowButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  async function run() {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const body = (await res.json()) as { outcomes?: Outcome[]; error?: string };
      if (!res.ok || !body.outcomes) setResult(body.error ?? `Sync failed (HTTP ${res.status})`);
      else
        setResult(
          body.outcomes
            .map((o) => (o.status === "success" ? `${o.label}: +${o.rowsAdded}` : `${o.label}: ${o.message ?? o.status}`))
            .join(" · "),
        );
      startTransition(() => router.refresh());
    } catch (err) {
      setResult(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={run}
        disabled={busy}
        className="h-9 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-60"
      >
        {busy ? "Syncing…" : "Sync now"}
      </button>
      {result && (
        <div role="status" className="absolute right-0 top-11 z-20 w-80 rounded-lg border border-border bg-card p-3 text-xs text-muted-foreground shadow-lg">
          {result}
          <button type="button" className="ml-2 text-brand" onClick={() => setResult(null)}>
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
