"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addSource, setSourceActive } from "@/app/watch/actions";
import type { WatchMethod } from "@/generated/prisma/client";
import { METHOD_LABELS } from "./badges";
import { btn } from "./item-actions";

const field = "w-full rounded border border-border bg-card px-2.5 py-1.5 text-sm outline-none focus:border-brand";


export function SourceToggle({ id, active }: { id: number; active: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      className="text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await setSourceActive(id, !active);
          router.refresh();
        })
      }
    >
      {active ? "Pause" : "Resume"}
    </button>
  );
}

export function AddSource() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [kind, setKind] = useState<"shopify" | "competitor">("competitor");
  const [form, setForm] = useState({ name: "", competitorName: "", url: "", method: "rss" as WatchMethod, updateFrequency: "" });
  const [result, setResult] = useState<{ ok: boolean; text: string; found?: string[] } | null>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  if (!open)
    return (
      <button className={btn.outline} onClick={() => setOpen(true)}>
        Add source
      </button>
    );

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4" role="dialog" aria-modal="true" aria-label="Add source" onClick={() => setOpen(false)}>
      <div className="flex w-full max-w-lg flex-col gap-3 rounded-[12px] bg-card p-5" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-heading text-lg font-semibold">Add source</h2>
        <p className="text-xs text-muted-foreground">The first check runs straight away so you can see what it finds. The AI step runs on the next scan.</p>
        <div className="flex gap-2">
          {(["competitor", "shopify"] as const).map((k) => (
            <button key={k} className={kind === k ? btn.primary : btn.outline} onClick={() => setKind(k)}>
              {k === "competitor" ? "Competitor" : "Shopify platform"}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Name
          <input className={field} placeholder="e.g. Excelify changelog" value={form.name} onChange={set("name")} />
        </label>
        {kind === "competitor" && (
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Competitor
            <input className={field} placeholder="e.g. Excelify" value={form.competitorName} onChange={set("competitorName")} />
          </label>
        )}
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Address
          <input className={field} placeholder="https://…" value={form.url} onChange={set("url")} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            How to read it
            <select className={field} value={form.method} onChange={set("method")}>
              {(["rss", "page", "appStoreListing"] as WatchMethod[]).map((m) => (
                <option key={m} value={m}>
                  {METHOD_LABELS[m]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Updates (optional)
            <input className={field} placeholder="Weekly" value={form.updateFrequency} onChange={set("updateFrequency")} />
          </label>
        </div>
        {result && (
          <div className={result.ok ? "text-sm text-[#00754e]" : "text-sm text-bad"}>
            {result.text}
            {result.found && result.found.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-xs text-foreground">
                {result.found.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button className={btn.ghost} onClick={() => setOpen(false)}>
            {result?.ok ? "Close" : "Cancel"}
          </button>
          {!result?.ok && (
            <button
              className={btn.primary}
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await addSource({ ...form, kind });
                  setResult(r.ok ? { ok: true, text: r.message ?? "Added", found: r.found } : { ok: false, text: r.error });
                  router.refresh();
                })
              }
            >
              {pending ? "Checking…" : "Add and check"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
