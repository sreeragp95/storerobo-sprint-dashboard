import { describe, expect, it } from "vitest";
import { isInternalShop, normaliseDomain, ruleMatches, type ExclusionRule } from "./internal-stores";

const SEED: ExclusionRule[] = [
  { ruleType: "owner_email_contains", value: "mozilor" },
  { ruleType: "owner_email_contains", value: "webtoffee" },
  { ruleType: "domain_contains", value: "mozilor" },
  { ruleType: "domain_contains", value: "webtoffee" },
];

describe("normaliseDomain", () => {
  it("strips scheme, path, port and case", () => {
    expect(normaliseDomain("https://Foo.myshopify.com/admin?x=1")).toBe("foo.myshopify.com");
    expect(normaliseDomain("foo.myshopify.com:443")).toBe("foo.myshopify.com");
  });

  it("strips Slack link wrapping", () => {
    expect(normaliseDomain("<http://x.myshopify.com|x.myshopify.com>")).toBe("x.myshopify.com");
    expect(normaliseDomain("<http://x.myshopify.com>")).toBe("x.myshopify.com");
  });

  it("returns null for empty input", () => {
    expect(normaliseDomain("")).toBeNull();
    expect(normaliseDomain(null)).toBeNull();
  });
});

describe("ruleMatches", () => {
  it("matches exact domains only", () => {
    const rule: ExclusionRule = { ruleType: "domain_exact", value: "qa-store.myshopify.com" };
    expect(ruleMatches(rule, { shopDomain: "QA-store.myshopify.com" })).toBe(true);
    expect(ruleMatches(rule, { shopDomain: "my-qa-store.myshopify.com" })).toBe(false);
  });

  it("matches domain substrings", () => {
    const rule: ExclusionRule = { ruleType: "domain_contains", value: "mozilor" };
    expect(ruleMatches(rule, { shopDomain: "mozilor-test-3.myshopify.com" })).toBe(true);
    expect(ruleMatches(rule, { shopDomain: "angels-boutique.myshopify.com" })).toBe(false);
  });

  it("matches owner email substrings, case-insensitively", () => {
    const rule: ExclusionRule = { ruleType: "owner_email_contains", value: "webtoffee" };
    expect(ruleMatches(rule, { ownerEmail: "Dev@WebToffee.com" })).toBe(true);
    expect(ruleMatches(rule, { ownerEmail: "owner@shop.com" })).toBe(false);
    expect(ruleMatches(rule, { ownerEmail: null })).toBe(false);
  });

  it("never matches a blank rule", () => {
    expect(ruleMatches({ ruleType: "domain_contains", value: " " }, { shopDomain: "a.myshopify.com" })).toBe(false);
  });
});

describe("isInternalShop", () => {
  it("flags a test store whose domain changed but whose owner email is internal", () => {
    expect(isInternalShop(SEED, { shopDomain: "random-name-42.myshopify.com", ownerEmail: "qa@mozilor.com" })).toBe(true);
  });

  it("does not flag a real merchant", () => {
    expect(isInternalShop(SEED, { shopDomain: "angels-boutique.myshopify.com", ownerEmail: "angel@gmail.com" })).toBe(false);
  });
});
