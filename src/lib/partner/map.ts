// Maps Partner API app events to PartnerEvent rows. See docs/BUILD_SPEC.md sections 4 and 6.1.
// Schema: https://shopify.dev/docs/api/partner/latest/interfaces/AppEvent
import { createHash } from "node:crypto";

export const EVENT_TYPES = [
  "RELATIONSHIP_INSTALLED",
  "RELATIONSHIP_UNINSTALLED",
  "RELATIONSHIP_REACTIVATED",
  "RELATIONSHIP_DEACTIVATED",
  "SUBSCRIPTION_CHARGE_ACTIVATED",
  // Charge lifecycle, needed to know whether a shop already had an active paid charge.
  "SUBSCRIPTION_CHARGE_CANCELED",
  "SUBSCRIPTION_CHARGE_DECLINED",
  "SUBSCRIPTION_CHARGE_EXPIRED",
  "SUBSCRIPTION_CHARGE_FROZEN",
  "SUBSCRIPTION_CHARGE_UNFROZEN",
  "CREDIT_APPLIED",
] as const;

type Money = { amount: string | number; currencyCode: string };

export type ApiEvent = {
  __typename?: string;
  type: string;
  occurredAt: string;
  shop: { id: string; myshopifyDomain: string; name: string };
  reason?: string | null;
  description?: string | null;
  charge?: { id: string; name: string; test: boolean; amount: Money } | null;
  appCredit?: { id: string; name: string; test: boolean; amount: Money } | null;
};

export type PartnerEventRow = {
  id: string;
  type: string;
  occurredAt: Date;
  shopId: string;
  shopDomain: string | null;
  shopName: string | null;
  reasons: string[];
  description: string | null;
  chargeId: string | null;
  chargeName: string | null;
  chargeAmount: string | null;
  chargeIsTest: boolean | null;
  creditName: string | null;
  creditAmount: string | null;
  currency: string | null;
};

/** Uninstall reasons Shopify offers (changelog, 29 Apr 2026). None contain a comma today. */
export const KNOWN_REASONS = [
  "Testing multiple apps",
  "Store is closing or pausing",
  "Not using app now",
  "Not satisfied with app features",
  "Not satisfied with customer support",
  "Too expensive",
  "Not working properly with store",
  "Other (please specify)",
];

/**
 * Split the comma-separated reason field. Known reasons are matched first, so a known reason that
 * contains a comma is never split. Unknown values are kept as they are.
 */
export function splitReasons(reason: string | null | undefined, known: string[] = KNOWN_REASONS): string[] {
  if (!reason?.trim()) return [];
  const knownLower = new Map(known.map((k) => [k.toLowerCase(), k]));
  const whole = knownLower.get(reason.trim().toLowerCase());
  if (whole) return [whole];

  const parts = reason.split(",").map((p) => p.trim());
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    let matched = false;
    // Try the longest run of parts that joins into a known reason.
    for (let j = parts.length; j > i + 1; j--) {
      const hit = knownLower.get(parts.slice(i, j).join(", ").toLowerCase()) ?? knownLower.get(parts.slice(i, j).join(",").toLowerCase());
      if (hit) {
        out.push(hit);
        i = j - 1;
        matched = true;
        break;
      }
    }
    if (!matched && parts[i]) out.push(knownLower.get(parts[i].toLowerCase()) ?? parts[i]);
  }
  return out;
}

/** ISO 8601 UTC with milliseconds, e.g. 2026-12-07T19:07:05.000Z. */
export function normaliseTimestamp(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw new Error(`Invalid occurredAt: ${value}`);
  return d.toISOString();
}

export function eventKey(type: string, shopId: string, occurredAt: string, chargeOrCreditId: string | null): string {
  return createHash("sha256")
    .update([type, shopId, normaliseTimestamp(occurredAt), chargeOrCreditId ?? ""].join("|"))
    .digest("hex");
}

function domainOf(url: string | null | undefined): string | null {
  if (!url) return null;
  return url.replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase() || null;
}

function money(m: Money | undefined): string | null {
  if (!m || m.amount === null || m.amount === undefined) return null;
  return String(m.amount);
}

export function mapEvent(e: ApiEvent): PartnerEventRow {
  const charge = e.charge ?? null;
  const credit = e.appCredit ?? null;
  return {
    id: eventKey(e.type, e.shop.id, e.occurredAt, charge?.id ?? credit?.id ?? null),
    type: e.type,
    occurredAt: new Date(normaliseTimestamp(e.occurredAt)),
    shopId: e.shop.id,
    shopDomain: domainOf(e.shop.myshopifyDomain),
    shopName: e.shop.name ?? null,
    reasons: e.type === "RELATIONSHIP_UNINSTALLED" ? splitReasons(e.reason) : [],
    description: e.description?.trim() ? e.description.trim() : null,
    chargeId: charge?.id ?? null,
    chargeName: charge?.name ?? null,
    chargeAmount: money(charge?.amount),
    chargeIsTest: charge ? charge.test : credit ? credit.test : null,
    creditName: credit?.name ?? null,
    creditAmount: money(credit?.amount),
    currency: charge?.amount?.currencyCode ?? credit?.amount?.currencyCode ?? null,
  };
}
