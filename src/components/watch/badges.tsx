import type { ReactNode } from "react";
import type { WatchMethod } from "@/generated/prisma/client";
import { cn } from "@/lib/utils";

export const METHOD_LABELS: Record<WatchMethod, string> = {
  rss: "RSS feed",
  page: "Page, checked for changes",
  appStoreListing: "App Store listing",
  versionSchedule: "Version table",
};

export type Tone = "red" | "yellow" | "green" | "blue" | "grey";

const TONES: Record<Tone, string> = {
  red: "bg-[#fde8eb] text-[#b9172b]",
  yellow: "bg-[#fff7ec] text-[#7a4e00]",
  green: "bg-[#e5f4ef] text-[#00754e]",
  blue: "bg-[#eef5ff] text-brand",
  grey: "bg-[#eff0f6] text-[#4e4b66]",
};

export function Badge({ tone = "grey", dot, children, className }: { tone?: Tone; dot?: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap", TONES[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export const impactTone = (impact: string | null): Tone => (impact === "High" ? "red" : impact === "Medium" ? "yellow" : "grey");
export const gapTone = (gap: string | null): Tone =>
  gap === "We have it" ? "green" : gap === "Possible gap" ? "red" : gap === "Partly covered" ? "blue" : "yellow";
export const statusTone = (status: string): Tone =>
  status === "Planned" ? "green" : status === "Reviewing" ? "blue" : status === "NotRelevant" ? "grey" : "yellow";
export const statusLabel = (status: string) => (status === "NotRelevant" ? "Not relevant" : status);
