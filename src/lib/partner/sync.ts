// Shopify Partner API sync. See docs/BUILD_SPEC.md section 6.1.
// Docs: https://shopify.dev/docs/api/partner (4 requests/second per client; 429 when throttled).
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requireEnv, sleep } from "@/lib/env";
import { internalShops } from "@/lib/internal-stores-db";
import type { SyncResult } from "@/lib/sync/runner";
import { EVENT_TYPES, mapEvent, type ApiEvent } from "./map";

const QUERY = /* GraphQL */ `
  query AppEvents($appId: ID!, $first: Int!, $after: String, $types: [AppEventTypes!], $occurredAtMin: DateTime, $occurredAtMax: DateTime) {
    app(id: $appId) {
      events(first: $first, after: $after, types: $types, occurredAtMin: $occurredAtMin, occurredAtMax: $occurredAtMax) {
        pageInfo { hasNextPage }
        edges {
          cursor
          node {
            __typename
            type
            occurredAt
            shop { id myshopifyDomain name }
            ... on RelationshipUninstalled { reason description }
            ... on SubscriptionChargeActivated { charge { ...Sub } }
            ... on SubscriptionChargeCanceled { charge { ...Sub } }
            ... on SubscriptionChargeDeclined { charge { ...Sub } }
            ... on SubscriptionChargeExpired { charge { ...Sub } }
            ... on SubscriptionChargeFrozen { charge { ...Sub } }
            ... on SubscriptionChargeUnfrozen { charge { ...Sub } }
            ... on CreditApplied { appCredit { id name test amount { amount currencyCode } } }
          }
        }
      }
    }
  }
  fragment Sub on AppSubscription { id name test amount { amount currencyCode } }
`;

type EventsResponse = {
  data?: { app: { events: { pageInfo: { hasNextPage: boolean }; edges: { cursor: string; node: ApiEvent }[] } } | null };
  errors?: { message: string; extensions?: { code?: string } }[];
};

const PAGE_SIZE = 100;
const MIN_REQUEST_GAP_MS = 300; // stays under 4 requests/second
const OVERLAP_DAYS = 2;

async function request(variables: Record<string, unknown>, attempt = 0): Promise<EventsResponse> {
  const url = `https://partners.shopify.com/${requireEnv("PARTNER_ORG_ID")}/api/${requireEnv("PARTNER_API_VERSION")}/graphql.json`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": requireEnv("PARTNER_API_TOKEN") },
    body: JSON.stringify({ query: QUERY, variables }),
  });
  const throttled = res.status === 429;
  const body = (await res.json().catch(() => ({}))) as EventsResponse;
  const throttledInBody = body.errors?.some((e) => e.extensions?.code === "429" || /too many requests/i.test(e.message));
  if ((throttled || throttledInBody) && attempt < 6) {
    await sleep(1000 * 2 ** attempt);
    return request(variables, attempt + 1);
  }
  if (!res.ok) throw new Error(`Partner API HTTP ${res.status}: ${body.errors?.map((e) => e.message).join("; ") ?? ""}`);
  // GraphQL can return 200 with errors.
  if (body.errors?.length) throw new Error(`Partner API error: ${body.errors.map((e) => e.message).join("; ")}`);
  if (!body.data?.app) throw new Error("Partner API returned no app. Check PARTNER_APP_ID and the client's Manage apps permission.");
  return body;
}

export type PartnerSyncStats = { fetched: number; added: number; byType: Record<string, number> };

/**
 * Daily: from the latest stored event minus 2 days. Backfill: pass `from` (and optionally `to`).
 * Upserts by event key, so overlaps never double count.
 */
export async function syncPartnerEvents(opts: { from?: Date; to?: Date } = {}): Promise<SyncResult & { stats: PartnerSyncStats }> {
  let from = opts.from;
  if (!from) {
    const latest = await db.partnerEvent.findFirst({ orderBy: { occurredAt: "desc" }, select: { occurredAt: true } });
    from = latest ? new Date(latest.occurredAt.getTime() - OVERLAP_DAYS * 86_400_000) : new Date("2026-04-01T00:00:00+05:30");
  }

  const { shopIds } = await internalShops();
  const internalIds = new Set(shopIds);
  const { loadRules } = await import("@/lib/internal-stores-db");
  const { isInternalShop } = await import("@/lib/internal-stores");
  const rules = await loadRules();

  const stats: PartnerSyncStats = { fetched: 0, added: 0, byType: {} };
  let after: string | null = null;
  let hasNext = true;

  while (hasNext) {
    const started = Date.now();
    const body: EventsResponse = await request({
      appId: `gid://partners/App/${requireEnv("PARTNER_APP_ID")}`,
      first: PAGE_SIZE,
      after,
      types: EVENT_TYPES,
      occurredAtMin: from.toISOString(),
      occurredAtMax: opts.to?.toISOString() ?? null,
    });
    const { edges, pageInfo } = body.data!.app!.events;

    const rows = edges.map((e) => ({ row: mapEvent(e.node), raw: e.node }));
    const existing = new Set(
      (await db.partnerEvent.findMany({ where: { id: { in: rows.map((r) => r.row.id) } }, select: { id: true } })).map((r) => r.id),
    );
    // New events go in one batch; events seen before (the 2-day overlap) are updated in place.
    const toCreate: Prisma.PartnerEventCreateManyInput[] = [];
    const toUpdate: Prisma.PartnerEventCreateManyInput[] = [];
    for (const { row, raw } of rows) {
      const isInternal = internalIds.has(row.shopId) || isInternalShop(rules, { shopDomain: row.shopDomain });
      const data = { ...row, isInternal, raw: raw as unknown as Prisma.InputJsonValue };
      (existing.has(row.id) ? toUpdate : toCreate).push(data);
      stats.fetched++;
      stats.byType[row.type] = (stats.byType[row.type] ?? 0) + 1;
    }
    if (toCreate.length) stats.added += (await db.partnerEvent.createMany({ data: toCreate, skipDuplicates: true })).count;
    if (toUpdate.length) {
      // Small parallel groups rather than one transaction, which can exceed the 5 s transaction limit.
      for (let i = 0; i < toUpdate.length; i += 10) {
        await Promise.all(toUpdate.slice(i, i + 10).map(({ id, ...data }) => db.partnerEvent.update({ where: { id }, data })));
      }
    }

    hasNext = pageInfo.hasNextPage && edges.length > 0;
    after = edges.at(-1)?.cursor ?? null;
    const elapsed = Date.now() - started;
    if (hasNext && elapsed < MIN_REQUEST_GAP_MS) await sleep(MIN_REQUEST_GAP_MS - elapsed);
  }

  return {
    rowsAdded: stats.added,
    notes: [`Events fetched: ${stats.fetched}, new: ${stats.added}`, ...Object.entries(stats.byType).map(([t, n]) => `${t}: ${n}`)],
    stats,
  };
}
