// Loads internal store rules and recomputes isInternal flags. See docs/BUILD_SPEC.md section 4.
import { db } from "@/lib/db";
import { isInternalShop, normaliseDomain, type ExclusionRule } from "@/lib/internal-stores";

export async function loadRules(): Promise<ExclusionRule[]> {
  return db.excludedStore.findMany({ select: { ruleType: true, value: true } });
}

/** testCharge: the shop made a test charge. Only development stores can, so it is always internal. */
export type ShopRecord = { shopId: string | null; domains: string[]; emails: string[]; testCharge?: boolean };

/** Every known shop: Partner shops grouped by ID (domains change), plus Slack-only domains. */
export async function loadShops(): Promise<ShopRecord[]> {
  const [partner, owners, ratings, testShops] = await Promise.all([
    db.partnerEvent.findMany({ distinct: ["shopId", "shopDomain"], select: { shopId: true, shopDomain: true } }),
    db.shopOwner.findMany({ select: { shopDomain: true, ownerEmail: true } }),
    db.widgetRating.findMany({ distinct: ["shopDomain"], select: { shopDomain: true } }),
    db.partnerEvent.findMany({ where: { chargeIsTest: true }, distinct: ["shopId"], select: { shopId: true } }),
  ]);
  const testShopIds = new Set(testShops.map((t) => t.shopId));
  const emailsByDomain = new Map<string, string[]>();
  for (const o of owners) {
    const d = normaliseDomain(o.shopDomain);
    if (d) emailsByDomain.set(d, [...(emailsByDomain.get(d) ?? []), o.ownerEmail]);
  }

  const byShop = new Map<string, ShopRecord>();
  const partnerDomains = new Set<string>();
  for (const e of partner) {
    const rec = byShop.get(e.shopId) ?? { shopId: e.shopId, domains: [], emails: [], testCharge: testShopIds.has(e.shopId) };
    const d = normaliseDomain(e.shopDomain);
    if (d && !rec.domains.includes(d)) {
      rec.domains.push(d);
      rec.emails.push(...(emailsByDomain.get(d) ?? []));
      partnerDomains.add(d);
    }
    byShop.set(e.shopId, rec);
  }
  const shops = [...byShop.values()];
  for (const r of ratings) {
    const d = normaliseDomain(r.shopDomain);
    if (d && !partnerDomains.has(d)) shops.push({ shopId: null, domains: [d], emails: emailsByDomain.get(d) ?? [] });
  }
  return shops;
}

export function shopIsInternal(rules: ExclusionRule[], shop: ShopRecord): boolean {
  if (shop.testCharge) return true;
  const ids = [
    ...shop.domains.map((d) => ({ shopDomain: d })),
    ...shop.emails.map((e) => ({ ownerEmail: e })),
  ];
  return ids.some((id) => isInternalShop(rules, id));
}

/** Internal shop IDs and domains under the given rules. */
export async function internalShops(rules?: ExclusionRule[]) {
  const r = rules ?? (await loadRules());
  const shops = await loadShops();
  const internal = shops.filter((s) => shopIsInternal(r, s));
  return {
    shops,
    internal,
    shopIds: internal.flatMap((s) => (s.shopId ? [s.shopId] : [])),
    domains: [...new Set(internal.flatMap((s) => s.domains))],
  };
}

/** Recompute isInternal on every PartnerEvent and WidgetRating. */
export async function recomputeInternalFlags() {
  const { shopIds, domains } = await internalShops();
  await db.$transaction([
    db.partnerEvent.updateMany({ where: { isInternal: true, shopId: { notIn: shopIds } }, data: { isInternal: false } }),
    db.partnerEvent.updateMany({ where: { isInternal: false, shopId: { in: shopIds } }, data: { isInternal: true } }),
    db.widgetRating.updateMany({
      where: { isInternal: true, OR: [{ shopDomain: null }, { shopDomain: { notIn: domains } }] },
      data: { isInternal: false },
    }),
    db.widgetRating.updateMany({ where: { isInternal: false, shopDomain: { in: domains } }, data: { isInternal: true } }),
  ]);
}
