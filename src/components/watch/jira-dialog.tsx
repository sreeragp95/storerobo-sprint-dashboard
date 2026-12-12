"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { createJiraTicket, loadJiraSetup, type JiraSetup } from "@/app/watch/actions";
import { btn } from "./item-actions";

export type JiraDraftSeed = { summary: string; description: string; link: string; suggestedPriority: string };

const field = "w-full rounded border border-border bg-card px-2.5 py-1.5 text-sm outline-none focus:border-brand";

/**
 * The PM reads and edits the draft here. Nothing is sent to Jira until they click Create.
 */
export function JiraDialog({ itemId, seed, onClose }: { itemId: number; seed: JiraDraftSeed; onClose: () => void }) {
  const router = useRouter();
  const [setup, setSetup] = useState<JiraSetup | null>(null);
  const [summary, setSummary] = useState(seed.summary);
  const [description, setDescription] = useState(seed.description);
  const [workTypeId, setWorkTypeId] = useState("");
  const [priorityId, setPriorityId] = useState("");
  const [componentId, setComponentId] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [result, setResult] = useState<{ ok: boolean; text: string; url?: string } | null>(null);
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    loadJiraSetup().then((s) => {
      setSetup(s);
      if (s.configured && "options" in s) {
        const task = s.options.workTypes.find((t) => /task/i.test(t.name)) ?? s.options.workTypes[0];
        if (task) setWorkTypeId(task.id);
        const pr = s.options.priorities.find((p) => p.name.toLowerCase() === seed.suggestedPriority.toLowerCase());
        if (pr) setPriorityId(pr.id);
      }
    });
  }, [seed.suggestedPriority]);

  const options = setup && setup.configured && "options" in setup ? setup.options : null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4" role="dialog" aria-modal="true" aria-label="Jira ticket draft" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col gap-3 overflow-y-auto rounded-[12px] bg-card p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <h2 className="font-heading text-lg font-semibold">Jira ticket draft</h2>
          <button className="text-muted-foreground hover:text-foreground" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          Edit anything below. The ticket is created in project <strong>{setup?.project ?? "…"}</strong> only when you click Create.
        </p>

        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Summary
          <input className={field} value={summary} onChange={(e) => setSummary(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Description (the source link is added at the end)
          <textarea className={`${field} min-h-40`} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>

        {!setup && <p className="text-sm text-muted-foreground">Loading Jira options…</p>}
        {setup && !setup.configured && (
          <div className="rounded-lg bg-[#fff7ec] p-3 text-sm text-[#7a4e00]">
            Jira is not connected yet. Add <code>JIRA_BASE_URL</code>, <code>JIRA_EMAIL</code> and <code>JIRA_API_TOKEN</code> to the environment. Until then,
            copy the draft and paste it into Jira.
          </div>
        )}
        {setup && setup.configured && "error" in setup && <div className="rounded-lg bg-[#fde8eb] p-3 text-sm text-[#b9172b]">Could not load Jira options: {setup.error}</div>}
        {options && (
          <div className="grid grid-cols-2 gap-3">
            <Select label="Work type" value={workTypeId} onChange={setWorkTypeId} options={options.workTypes} />
            <Select label="Priority" value={priorityId} onChange={setPriorityId} options={options.priorities} empty="Project default" />
            <Select label="Component" value={componentId} onChange={setComponentId} options={options.components} empty="None" />
            <Select label="Assignee" value={assigneeId} onChange={setAssigneeId} options={options.assignees} empty="Unassigned" />
          </div>
        )}

        {result && (
          <p className={result.ok ? "text-sm text-[#00754e]" : "text-sm text-bad"}>
            {result.text}{" "}
            {result.url && (
              <a className="underline" href={result.url} target="_blank" rel="noreferrer">
                Open in Jira
              </a>
            )}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            className={btn.outline}
            onClick={async () => {
              await navigator.clipboard.writeText(`${summary}\n\n${description}\n\nSource: ${seed.link}`);
              setCopied(true);
            }}
          >
            {copied ? "Copied" : "Copy draft"}
          </button>
          {options && !result?.ok && (
            <button
              className={btn.primary}
              disabled={pending || !workTypeId || !summary.trim()}
              onClick={() =>
                start(async () => {
                  const r = await createJiraTicket(itemId, {
                    summary,
                    description,
                    workTypeId,
                    priorityId: priorityId || undefined,
                    componentId: componentId || undefined,
                    assigneeId: assigneeId || undefined,
                  });
                  setResult(r.ok ? { ok: true, text: r.message ?? "Created", url: r.url } : { ok: false, text: r.error });
                  if (r.ok) router.refresh();
                })
              }
            >
              {pending ? "Creating…" : "Create in Jira"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Select({ label, value, onChange, options, empty }: { label: string; value: string; onChange: (v: string) => void; options: { id: string; name: string }[]; empty?: string }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
      {label}
      <select className={field} value={value} onChange={(e) => onChange(e.target.value)}>
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
}
