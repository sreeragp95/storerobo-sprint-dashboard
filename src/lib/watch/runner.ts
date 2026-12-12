// Daily watch scan: each active source runs separately under its own lock ("watch:<name>"),
// logged in SyncRun, so one failing source does not stop the rest.
import { db } from "@/lib/db";
import { runSource, type SourceOutcome } from "@/lib/sync/runner";
import { sendUrgentAlerts } from "./alerts";
import { scanSource, type ScanOptions } from "./scan";

export async function runWatchScan(opts: ScanOptions & { budgetMs?: number } = {}): Promise<{ outcomes: SourceOutcome[]; alerts: string[] }> {
  const started = Date.now();
  const sources = await db.watchSource.findMany({ where: { active: true }, orderBy: { id: "asc" } });
  const outcomes: SourceOutcome[] = [];
  for (const source of sources) {
    // Leave AI time for later sources; items left pending are picked up on the next scan.
    const remaining = opts.budgetMs ? Math.max(0, opts.budgetMs - (Date.now() - started)) : undefined;
    const perSource = remaining !== undefined ? Math.floor(remaining / Math.max(1, sources.length - outcomes.length)) : undefined;
    outcomes.push(await runSource(`watch:${source.name}`, () => scanSource(source, { ...opts, aiBudgetMs: perSource })));
  }
  let alerts: string[] = [];
  try {
    alerts = await sendUrgentAlerts();
  } catch (err) {
    alerts = [`Urgent alerts failed: ${err instanceof Error ? err.message : String(err)}`];
  }
  return { outcomes, alerts };
}
