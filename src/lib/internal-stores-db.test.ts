import { describe, expect, it, vi } from "vitest";

// shopIsInternal is pure; the database client is never used here.
vi.mock("@/lib/db", () => ({ db: {} }));
const { shopIsInternal } = await import("./internal-stores-db");

describe("shopIsInternal", () => {
  const rules = [{ ruleType: "domain_contains" as const, value: "mozilor" }];

  it("treats a store that made a test charge as internal, whatever its domain", () => {
    expect(shopIsInternal(rules, { shopId: "1", domains: ["akhil-shop.myshopify.com"], emails: [], testCharge: true })).toBe(true);
  });

  it("still applies the rules to other stores", () => {
    expect(shopIsInternal(rules, { shopId: "2", domains: ["mozilor-qa.myshopify.com"], emails: [] })).toBe(true);
    expect(shopIsInternal(rules, { shopId: "3", domains: ["real-merchant.myshopify.com"], emails: [] })).toBe(false);
  });
});
