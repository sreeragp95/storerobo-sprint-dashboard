// The starting set of watch sources (docs/WATCH_FEATURE_SPEC.md section 2), checked on 12 Dec 2026.
// Seeded once; after that the PM adds or pauses sources from the page.
export const DEFAULT_SOURCES = [
  { name: "Shopify developer changelog", kind: "shopify", url: "https://shopify.dev/changelog/feed.xml", method: "rss", updateFrequency: "Several a week" },
  { name: "Shopify API release notes", kind: "shopify", url: "https://shopify.dev/changelog/release-notes", method: "page", updateFrequency: "Quarterly" },
  { name: "Shopify API version schedule", kind: "shopify", url: "https://shopify.dev/docs/api/usage/versioning", method: "versionSchedule", updateFrequency: "Quarterly" },
  { name: "Matrixify release notes", kind: "competitor", competitorName: "Matrixify", url: "https://matrixify.app/whats-new/release-notes/", method: "page", updateFrequency: "Weekly" },
  // Altera's App Store listing links to this changelog, which has an RSS feed.
  { name: "Altera changelog", kind: "competitor", competitorName: "Altera", url: "https://www.getaltera.com/changelog/index.xml", method: "rss", updateFrequency: "Several a week" },
  // Listing slug is "migratly"; it links to no changelog, so the listing itself is checked.
  { name: "Migrate Go App Store listing", kind: "competitor", competitorName: "Migrate Go", url: "https://apps.shopify.com/migratly", method: "appStoreListing", updateFrequency: "Irregular" },
] as const;
