"use client";

import { useState, useTransition } from "react";
import { CRON_TIME_IST, FREQUENCIES, WEEKDAYS, describeSchedule, type WatchSchedule } from "@/lib/watch/schedule";
import { updateWatchSchedule, type ActionResult } from "./actions";

export function WatchScheduleEditor({ schedule, lastChange }: { schedule: WatchSchedule; lastChange: string | null }) {
  const [form, setForm] = useState(schedule);
  const [saved, setSaved] = useState(schedule);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const dirty = form.enabled !== saved.enabled || form.frequency !== saved.frequency || (form.frequency === "weekly" && form.weekday !== saved.weekday);

  const save = () =>
    start(async () => {
      const r = await updateWatchSchedule(form);
      setResult(r);
      if (r.ok) setSaved(form);
    });

  return (
    <div className="flex flex-col gap-4 text-sm">
      <p className="text-muted-foreground">
        The market and platform watch checks Shopify and competitor sources and runs the AI step on what is new. Scan now on the watch page always works,
        whatever is set here.
      </p>

      <label className="flex w-fit cursor-pointer items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={form.enabled}
          aria-label="Automatic scan"
          onClick={() => setForm({ ...form, enabled: !form.enabled })}
          className={`relative h-5 w-9 rounded-full transition-colors ${form.enabled ? "bg-brand" : "bg-[#d0d5dd]"}`}
        >
          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${form.enabled ? "left-[18px]" : "left-0.5"}`} />
        </button>
        <span className="font-medium">Automatic scan {form.enabled ? "on" : "off"}</span>
      </label>

      <div className={`flex flex-wrap items-end gap-3 ${form.enabled ? "" : "pointer-events-none opacity-40"}`} aria-disabled={!form.enabled}>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Frequency
          <select
            value={form.frequency}
            disabled={!form.enabled}
            onChange={(e) => setForm({ ...form, frequency: e.target.value as WatchSchedule["frequency"] })}
            className="h-8 rounded-md border border-input bg-card px-2 text-sm text-foreground"
          >
            {FREQUENCIES.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        {form.frequency === "weekly" && (
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Day
            <select
              value={form.weekday}
              disabled={!form.enabled}
              onChange={(e) => setForm({ ...form, weekday: Number(e.target.value) })}
              className="h-8 rounded-md border border-input bg-card px-2 text-sm text-foreground"
            >
              {WEEKDAYS.map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={!dirty || pending} onClick={save} className="h-8 rounded-md bg-brand px-3 text-xs font-medium text-white disabled:opacity-40">
          Save
        </button>
        {result ? (
          <span className={`text-xs ${result.ok ? "text-good" : "text-bad"}`}>{result.ok ? result.message : result.error}</span>
        ) : (
          <span className="text-xs text-muted-foreground">{describeSchedule(saved)}</span>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        Scans run at about {CRON_TIME_IST}. Vercel&rsquo;s Hobby plan allows one scheduled run a day and starts it some time within that hour, so more often
        than daily, or a different time, is not possible here.
        {lastChange && ` Last changed ${lastChange}.`}
      </p>
    </div>
  );
}
