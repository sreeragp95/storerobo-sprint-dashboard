// Internal (test) store detection. See docs/BUILD_SPEC.md section 4.
// A shop is internal if any rule matches it.

export type RuleType = "domain_exact" | "domain_contains" | "owner_email_contains";
export type ExclusionRule = { ruleType: RuleType; value: string };
export type ShopIdentity = { shopDomain?: string | null; ownerEmail?: string | null };

/** "https://Foo.myshopify.com/admin" -> "foo.myshopify.com". Strips Slack link wrapping too. */
export function normaliseDomain(input: string | null | undefined): string | null {
  if (!input) return null;
  let s = input.trim();
  // Slack wraps links as <http://x.myshopify.com|x.myshopify.com>
  const slack = s.match(/^<([^|>]+)(?:\|[^>]*)?>$/);
  if (slack) s = slack[1];
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  s = s.split(/[/?#]/)[0];
  s = s.replace(/:\d+$/, "").toLowerCase();
  return s || null;
}

export function ruleMatches(rule: ExclusionRule, shop: ShopIdentity): boolean {
  const value = rule.value.trim().toLowerCase();
  if (!value) return false;
  const domain = normaliseDomain(shop.shopDomain);
  const email = shop.ownerEmail?.trim().toLowerCase() ?? null;
  switch (rule.ruleType) {
    case "domain_exact":
      return domain !== null && domain === normaliseDomain(value);
    case "domain_contains":
      return domain !== null && domain.includes(value);
    case "owner_email_contains":
      return email !== null && email.includes(value);
  }
}

export function isInternalShop(rules: ExclusionRule[], shop: ShopIdentity): boolean {
  return rules.some((rule) => ruleMatches(rule, shop));
}
