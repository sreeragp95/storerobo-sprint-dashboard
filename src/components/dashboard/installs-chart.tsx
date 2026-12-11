"use client";

import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { SeriesPoint } from "@/lib/metrics/compute";

const INSTALLS = "#136fe8";
const INSTALLS_PARTIAL = "#9cc2f5";
const UNINSTALLS = "#98a2b3";
const UNINSTALLS_PARTIAL = "#d0d5dd";

type TooltipProps = { active?: boolean; payload?: { payload: SeriesPoint }[] };

function ChartTooltip({ active, payload }: TooltipProps) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-md">
      <div className="mb-1 font-semibold">
        {p.label}
        {p.partial && <span className="ml-1 font-normal text-muted-foreground">partial: {p.from} to {p.to}</span>}
      </div>
      <div>Installs: {p.installs}</div>
      <div>Uninstalls: {p.uninstalls}</div>
    </div>
  );
}

export function InstallsChart({ points }: { points: SeriesPoint[] }) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points} margin={{ top: 4, right: 4, bottom: 0, left: -20 }} barGap={2}>
          <CartesianGrid vertical={false} stroke="#eaecf0" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#667085" }} tickLine={false} axisLine={{ stroke: "#e4e7ec" }} interval="preserveStartEnd" minTickGap={8} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#667085" }} tickLine={false} axisLine={false} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: "#f2f4f7" }} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
          <Bar dataKey="installs" name="Installs" fill={INSTALLS} radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false}>
            {points.map((p) => (
              <Cell key={p.from} fill={p.partial ? INSTALLS_PARTIAL : INSTALLS} />
            ))}
          </Bar>
          <Bar dataKey="uninstalls" name="Uninstalls" fill={UNINSTALLS} radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false}>
            {points.map((p) => (
              <Cell key={p.from} fill={p.partial ? UNINSTALLS_PARTIAL : UNINSTALLS} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
