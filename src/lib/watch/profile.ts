// docs/storerobo-profile.md: the PM-owned description of StoreRobo that the AI step reads.
// next.config.ts includes the file in the server bundle (outputFileTracingIncludes).
import { readFileSync } from "node:fs";
import path from "node:path";

export type Profile = { markdown: string; apiVersion: string | null; areas: string[] };

export function parseProfile(markdown: string): Profile {
  const apiVersion = markdown.match(/Admin API version:\s*`?(\d{4}-\d{2})`?/i)?.[1] ?? null;
  const section = markdown.split(/^## Areas\s*$/m)[1] ?? "";
  const areas = section
    .split(/^## /m)[0]
    .split("\n")
    .map((l) => l.match(/^\s*[-*]\s+(.+?)\s*$/)?.[1])
    .filter((x): x is string => Boolean(x));
  return { markdown, apiVersion, areas };
}

export function loadProfile(): Profile {
  return parseProfile(readFileSync(path.join(process.cwd(), "docs", "storerobo-profile.md"), "utf8"));
}
