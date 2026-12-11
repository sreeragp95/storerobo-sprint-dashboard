"use client";

import { useState, useTransition } from "react";
import { addNextSprint, deleteSprint, updateSprint, type ActionResult } from "./actions";

type Sprint = { id: number; name: string; startDate: string; endDate: string };

function Row({ sprint, isCurrent }: { sprint: Sprint; isCurrent: boolean }) {
  const [form, setForm] = useState(sprint);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const dirty = form.name !== sprint.name || form.startDate !== sprint.startDate || form.endDate !== sprint.endDate;
  const days = Math.round((Date.parse(form.endDate) - Date.parse(form.startDate)) / 86_400_000) + 1;

  return (
    <tr className="border-b border-border align-middle last:border-0">
      <td className="py-2 pr-2">
        <input
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="h-8 w-full rounded-md border border-input px-2 text-sm"
          aria-label="Sprint name"
        />
      </td>
      <td className="py-2 pr-2">
        <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="h-8 rounded-md border border-input px-2 text-sm" aria-label="Start date" />
      </td>
      <td className="py-2 pr-2">
        <input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className="h-8 rounded-md border border-input px-2 text-sm" aria-label="End date" />
      </td>
      <td className="py-2 pr-2 text-xs text-muted-foreground">
        {Number.isFinite(days) ? `${days} days` : ""}
        {isCurrent && <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 font-medium text-brand">current</span>}
      </td>
      <td className="py-2 text-right text-xs">
        {result && <span className={result.ok ? "mr-2 text-good" : "mr-2 text-bad"}>{result.ok ? result.message : result.error}</span>}
        <button
          type="button"
          disabled={!dirty || pending}
          onClick={() => start(async () => setResult(await updateSprint(sprint.id, form)))}
          className="h-8 rounded-md bg-brand px-3 font-medium text-white disabled:opacity-40"
        >
          Save
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (confirm(`Delete ${sprint.name}?`)) start(async () => setResult(await deleteSprint(sprint.id)));
          }}
          className="ml-1 h-8 rounded-md px-2 text-muted-foreground hover:text-bad"
        >
          Delete
        </button>
      </td>
    </tr>
  );
}

export function SprintsEditor({ sprints, today }: { sprints: Sprint[]; today: string }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const newestFirst = [...sprints].sort((a, b) => b.startDate.localeCompare(a.startDate));
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Seeded as 14-day Thursday to Wednesday sprints from 12 Nov 2026. Edit any sprint whose length differed.
        </p>
        <div className="flex items-center gap-2 text-xs">
          {message && <span className="text-good">{message}</span>}
          <button
            type="button"
            disabled={pending}
            onClick={() => start(async () => {
              const r = await addNextSprint();
              setMessage(r.ok ? (r.message ?? null) : r.error);
            })}
            className="h-8 whitespace-nowrap rounded-md border border-border px-3 font-medium hover:bg-muted"
          >
            Add next sprint
          </button>
        </div>
      </div>
      <div className="max-h-[480px] overflow-y-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
            <tr className="border-b border-border">
              <th className="py-2 font-medium">Name</th>
              <th className="py-2 font-medium">Start</th>
              <th className="py-2 font-medium">End</th>
              <th className="py-2 font-medium">Length</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {newestFirst.map((s) => (
              <Row key={`${s.id}-${s.name}-${s.startDate}-${s.endDate}`} sprint={s} isCurrent={s.startDate <= today && today <= s.endDate} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
