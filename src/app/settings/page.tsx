import { Suspense } from "react";
import { getUser } from "@/auth";
import { PageLoader } from "@/components/ui/loader";
import { TopBar } from "@/components/dashboard/top-bar";
import { Card } from "@/components/dashboard/ui";
import { db } from "@/lib/db";
import { loadSyncStatus } from "@/lib/metrics/dashboard";
import { todayIST } from "@/lib/sprints";
import { loadWatchSchedule } from "@/lib/watch/schedule-db";
import { RulesEditor } from "./rules-editor";
import { SprintsEditor } from "./sprints-editor";
import { WatchScheduleEditor } from "./watch-schedule-editor";

export default function SettingsPage() {
  return (
    <Suspense fallback={<Shell />}>
      <Settings />
    </Suspense>
  );
}

function Shell() {
  return (
    <>
      <TopBar status={null} showSync={false} />
      <main className="mx-auto flex max-w-[1280px] flex-col gap-5 px-6 py-6">
        <PageLoader label="Loading settings…" className="py-2" />
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="h-40 animate-pulse rounded-[12px] border border-border bg-card" />
        ))}
      </main>
    </>
  );
}

async function Settings() {
  const user = await getUser();
  if (!user) {
    return (
      <main className="mx-auto max-w-md px-6 py-24 text-center">
        {/* Route handlers need a plain <a>, not <Link> (Next.js route handler docs). */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/api/auth/signin" className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white">
          Sign in with Google
        </a>
      </main>
    );
  }

  const [sprints, rules, ownerEmailCount, status, watchSchedule, testStoreRows] = await Promise.all([
    db.sprint.findMany({ orderBy: { startDate: "asc" } }),
    db.excludedStore.findMany({ orderBy: [{ ruleType: "asc" }, { value: "asc" }] }),
    db.shopOwner.count(),
    loadSyncStatus(),
    loadWatchSchedule(),
    db.partnerEvent.findMany({ where: { chargeIsTest: true, shopDomain: { not: null } }, distinct: ["shopDomain"], select: { shopDomain: true } }),
  ]);
  const testStores = testStoreRows.map((r) => r.shopDomain!).sort();
  const { updatedBy, updatedAt, enabled, frequency, weekday } = watchSchedule;
  const lastChange = updatedAt
    ? `${updatedAt.toLocaleString("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })} IST${updatedBy ? ` by ${updatedBy}` : ""}`
    : null;
  const day = (d: Date) => d.toISOString().slice(0, 10);

  return (
    <>
      <TopBar status={status} />
      <main className="mx-auto flex max-w-[1280px] flex-col gap-5 px-6 py-6">
        <h1 className="font-heading text-2xl font-semibold">Settings</h1>
        <div className="flex flex-col gap-5">
          <Card title="Sprints">
            <SprintsEditor sprints={sprints.map((s) => ({ id: s.id, name: s.name, startDate: day(s.startDate), endDate: day(s.endDate) }))} today={todayIST()} />
          </Card>
          <Card title="Internal store rules">
            <RulesEditor rules={rules} ownerEmailCount={ownerEmailCount} testStores={testStores} />
          </Card>
          <Card title="Market and platform watch: automatic scan">
            <WatchScheduleEditor schedule={{ enabled, frequency, weekday }} lastChange={lastChange} />
          </Card>
        </div>
        <Card title="Sync history">
          <ul className="grid gap-3 text-sm sm:grid-cols-3">
            {status.map((s) => (
              <li key={s.source} className="rounded-lg border border-border p-3">
                <p className="font-medium">{s.label}</p>
                <p className="text-xs text-muted-foreground">
                  Last success: {s.lastSuccessAt ? new Date(s.lastSuccessAt).toLocaleString("en-GB", { timeZone: "Asia/Kolkata" }) + " IST" : "never"}
                </p>
                {s.lastStatus === "failed" && <p className="mt-1 break-words text-xs text-bad">Last run failed: {s.lastError}</p>}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">Signed in as {user.name ?? user.email}. Use &ldquo;Sync now&rdquo; at the top to run all syncs.</p>
        </Card>
      </main>
    </>
  );
}
