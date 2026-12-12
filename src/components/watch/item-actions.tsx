"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addToRoadmap, removeFromRoadmap, setStatus } from "@/app/watch/actions";
import type { WatchStatus } from "@/generated/prisma/client";
import { cn } from "@/lib/utils";
import { statusLabel, statusTone } from "./badges";
import { JiraDialog, type JiraDraftSeed } from "./jira-dialog";

const STATUSES: WatchStatus[] = ["New", "Reviewing", "Planned", "NotRelevant"];
const TONE_CLASS = {
  red: "bg-[#fde8eb] text-[#b9172b]",
  yellow: "bg-[#fff7ec] text-[#7a4e00]",
  green: "bg-[#e5f4ef] text-[#00754e]",
  blue: "bg-[#eef5ff] text-brand",
  grey: "bg-[#eff0f6] text-[#4e4b66]",
};

export const btn = {
  ghost: "h-8 rounded px-3 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50",
  outline: "inline-flex h-8 items-center rounded border border-[#a0a3bd] bg-card px-3 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50",
  outlineBlue: "inline-flex h-8 items-center rounded border border-brand bg-card px-3 text-sm font-medium text-brand hover:bg-[#f5faff] disabled:opacity-50",
  primary: "inline-flex h-8 items-center rounded bg-brand px-3 text-sm font-medium text-white hover:bg-[#0f5fc8] disabled:opacity-50",
};

/** Status shown as a badge; picking another value saves it and logs the decision. */
function StatusPicker({ itemId, status }: { itemId: number; status: WatchStatus }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2">
      <label className={cn("relative inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium", TONE_CLASS[statusTone(status)], pending && "opacity-60")}>
        <span className="size-1.5 rounded-full bg-current" />
        <select
          aria-label="Status"
          value={status}
          disabled={pending}
          onChange={(e) =>
            start(async () => {
              const r = await setStatus(itemId, e.target.value as WatchStatus);
              if (!r.ok) setError(r.error);
              router.refresh();
            })
          }
          className="cursor-pointer appearance-none bg-transparent pr-3 outline-none"
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {statusLabel(s)}
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute right-1 text-[9px]">▾</span>
      </label>
      {error && <span className="text-xs text-bad">{error}</span>}
    </span>
  );
}

export function ShopifyItemActions({ itemId, status, link, jiraKey, draft }: { itemId: number; status: WatchStatus; link: string; jiraKey: string | null; draft: JiraDraftSeed }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
      <StatusPicker itemId={itemId} status={status} />
      <div className="flex flex-wrap items-center gap-2">
        {status !== "NotRelevant" && (
          <button
            className={btn.ghost}
            disabled={pending}
            onClick={() =>
              start(async () => {
                await setStatus(itemId, "NotRelevant");
                router.refresh();
              })
            }
          >
            Not relevant
          </button>
        )}
        <a className={btn.outline} href={link} target="_blank" rel="noreferrer">
          Read source
        </a>
        {jiraKey ? (
          <span className="text-sm font-medium text-[#00754e]">{jiraKey}</span>
        ) : (
          <button className={btn.primary} onClick={() => setOpen(true)}>
            Create Jira ticket
          </button>
        )}
      </div>
      {open && <JiraDialog itemId={itemId} seed={draft} onClose={() => setOpen(false)} />}
    </div>
  );
}

export function CompetitorItemActions({ itemId, status, link, onRoadmap }: { itemId: number; status: WatchStatus; link: string; onRoadmap: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
      <StatusPicker itemId={itemId} status={status} />
      <div className="flex flex-wrap items-center gap-2">
        <a className={btn.outline} href={link} target="_blank" rel="noreferrer">
          Read source
        </a>
        <button
          className={btn.outlineBlue}
          disabled={pending}
          onClick={() =>
            start(async () => {
              await (onRoadmap ? removeFromRoadmap(itemId) : addToRoadmap(itemId));
              router.refresh();
            })
          }
        >
          {onRoadmap ? "On roadmap list ✓" : "Add to roadmap list"}
        </button>
      </div>
    </div>
  );
}

export function RemoveFromRoadmap({ itemId }: { itemId: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      className="text-xs text-muted-foreground hover:text-bad disabled:opacity-50"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await removeFromRoadmap(itemId);
          router.refresh();
        })
      }
    >
      Remove
    </button>
  );
}
