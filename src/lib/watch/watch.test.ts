import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyRules, type Suggestion } from "./ai";
import { planUpserts, selectEntries } from "./dedupe";
import { listingBlocks, listingChanges } from "./parse-listing";
import { parsePage } from "./parse-page";
import { parseRss } from "./parse-rss";
import { parseProfile } from "./profile";
import { dateFromHeading, textHash } from "./text";
import type { ScannedEntry } from "./types";
import { daysUntil, parseVersionSchedule, versionItems } from "./versions";

const fixture = (name: string) => readFileSync(path.join(__dirname, "__fixtures__", name), "utf8");

describe("parseRss", () => {
  it("reads Shopify's changelog feed: link as key, ISO date, categories including Action Required", () => {
    const items = parseRss(fixture("shopify-changelog-feed.xml"));
    expect(items).toHaveLength(13);
    expect(items[0].entryKey).toBe(items[0].link);
    expect(items[0].link).toMatch(/^https:\/\/shopify\.dev\/changelog\//);
    expect(items[0].publishedAt).toBe("2026-12-11T17:00:00.000Z");
    expect(items[0].categories).toContain("GraphQL Admin API");
    expect(items[0].text).not.toMatch(/<[a-z]/i);
    expect(items.some((i) => i.categories.includes("Action Required"))).toBe(true);
  });

  it("reads Altera's changelog feed", () => {
    const items = parseRss(fixture("altera-changelog-feed.xml"));
    expect(items[0]).toMatchObject({ title: "Add shipments to partially fulfilled Shopify orders", publishedAt: "2026-12-09T08:16:00.000Z" });
  });
});

describe("parsePage", () => {
  it("splits Matrixify's release notes into one entry per bullet, dated by its heading", () => {
    const entries = parsePage(fixture("matrixify-release-notes.html"), "https://matrixify.app/whats-new/release-notes/");
    expect(entries.length).toBeGreaterThan(100);
    expect(entries.every((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.publishedAt ?? ""))).toBe(true);
    const tags = entries.find((e) => /Tags of up to 55 characters/.test(e.text));
    expect(tags?.publishedAt).toBe("2026-10-28");
    // Two bullets under the same date are separate entries with separate keys.
    const nov2 = entries.filter((e) => e.publishedAt === "2026-11-02");
    expect(nov2.length).toBeGreaterThanOrEqual(2);
    expect(new Set(nov2.map((e) => e.entryKey)).size).toBe(nov2.length);
  });

  it("dates Shopify's release notes from the month heading and links each version page", () => {
    const entries = parsePage(fixture("shopify-release-notes.html"), "https://shopify.dev/changelog/release-notes");
    const oct = entries.find((e) => e.title === "2026-10: Release notes");
    expect(oct).toMatchObject({ publishedAt: "2026-10-01", link: "https://shopify.dev/changelog/release-notes/2026-10" });
    expect(entries.some((e) => /Terms of service/.test(e.text))).toBe(false); // footer left out
  });
});

describe("dateFromHeading", () => {
  it.each([
    ["2026-11-04", "2026-11-04"],
    ["November 4, 2026", "2026-11-04"],
    ["4 Nov 2026", "2026-11-04"],
    ["October 2026", "2026-10-01"],
    ["2026, October", "2026-10-01"],
    ["2026-10: Release notes", null],
  ])("%s → %s", (text, expected) => expect(dateFromHeading(text)).toBe(expected));
});

describe("App Store listing check", () => {
  const blocks = listingBlocks(fixture("app-store-listing-migratly.html"));

  it("keeps the listing text and leaves out reviews and prices", () => {
    expect(blocks[0]).toBe("Migrate Go: Import & Export");
    expect(blocks.join("\n")).not.toMatch(/₹|INR/);
    // Review counts and ratings change daily; they must not be in the snapshot.
    expect(blocks.some((b) => /Reviews \(\d+\)|out of 5 stars/.test(b))).toBe(false);
  });

  it("stores a baseline on the first check and reports only changed blocks after", () => {
    expect(listingChanges(blocks, null, "u", "Migrate Go")).toBeNull();
    expect(listingChanges(blocks, blocks, "u", "Migrate Go")).toBeNull();
    const changed = listingChanges([...blocks, "Now imports Etsy reviews"], blocks, "u", "Migrate Go");
    expect(changed?.text).toContain("• Now imports Etsy reviews");
    expect(changed?.title).toBe("Migrate Go App Store listing changed");
  });
});

describe("version schedule", () => {
  const rows = parseVersionSchedule(fixture("shopify-versioning.html"));

  it("parses the release table with UTC cut-off times", () => {
    expect(rows.find((r) => r.version === "2026-01")).toEqual({
      version: "2026-01",
      releasedOn: "2026-01-01",
      accessibleUntil: "2027-01-16T15:00:00.000Z",
      status: "Stable",
    });
    expect(rows.find((r) => r.version === "2027-01")?.status).toBe("Release candidate");
  });

  it("computes the deadline for StoreRobo's version from the table, and the release candidate's stable date", () => {
    const items = versionItems(rows, "2026-01");
    expect(items.find((i) => i.entryKey === "version-end:2026-01")?.deadline).toBe("2027-01-16");
    expect(items.find((i) => i.entryKey === "version-rc:2027-01")).toMatchObject({ deadline: "2027-01-01", deadlineLabel: "Stable on" });
    expect(versionItems(rows, null).some((i) => i.entryKey.startsWith("version-end"))).toBe(false);
  });

  it("counts days left from the IST date", () => {
    expect(daysUntil("2027-01-16", "2026-12-11")).toBe(36);
    expect(daysUntil("2027-01-16T15:00:00.000Z", "2026-12-11")).toBe(36);
    expect(daysUntil("2026-12-10", "2026-12-11")).toBe(-1);
  });
});

describe("dedupe", () => {
  const entry = (key: string, text: string, publishedAt: string | null = "2026-12-01"): ScannedEntry => ({
    entryKey: key, link: `https://x/${key}`, title: key, text, publishedAt, categories: [],
  });

  it("creates new entries, updates changed ones, and skips the same text with different spacing", () => {
    const existing = [
      { id: 1, entryKey: "a", textHash: textHash("a\nSame text") },
      { id: 2, entryKey: "b", textHash: textHash("b\nOld text") },
    ];
    const plan = planUpserts([entry("a", "Same   text"), entry("b", "New text"), entry("c", "Brand new"), entry("c", "Brand new")], existing);
    expect(plan.create.map((e) => e.entryKey)).toEqual(["c"]);
    expect(plan.update.map((u) => u.id)).toEqual([2]);
    expect(plan.unchanged).toBe(1);
  });

  it("keeps dated entries inside the window and undated ones only after a baseline", () => {
    const since = new Date("2026-11-01T00:00:00Z");
    const entries = [entry("old", "x", "2026-10-01"), entry("new", "x", "2026-11-15T10:00:00Z"), entry("undated", "x", null)];
    expect(selectEntries(entries, since, null).map((e) => e.entryKey)).toEqual(["new"]);
    expect(selectEntries(entries, since, new Set()).map((e) => e.entryKey)).toEqual(["new", "undated"]);
    expect(selectEntries(entries, since, new Set(["undated"])).map((e) => e.entryKey)).toEqual(["new"]);
  });
});

describe("profile", () => {
  it("reads the API version and the allowed areas from the real profile", () => {
    const p = parseProfile(readFileSync(path.join(__dirname, "../../../docs/storerobo-profile.md"), "utf8"));
    expect(p.apiVersion).toBe("2026-01");
    expect(p.areas).toContain("Metafields");
    expect(p.areas).toContain("FTP/SFTP");
  });
});

describe("applyRules", () => {
  const base: Suggestion = {
    relevant: true, reportsShopifyChange: false, type: "New feature", impact: "Medium",
    areas: ["products", "Not an area"], title: " T ", whyItMatters: "W", suggestedAction: "A",
    statedDeadline: "2026-12-20", gap: "We have it", relatedItemId: 99,
  };
  const ctx = { kind: "competitor" as const, profileAreas: ["Products", "Metafields"], candidateIds: new Set([5]), scheduleDeadline: null, todayIst: "2026-12-11" };

  it("keeps only profile areas, drops unknown related ids, and never gives competitor items a deadline", () => {
    const r = applyRules(base, ctx);
    expect(r).toMatchObject({ areas: ["Products"], relatedItemId: null, deadline: null, gap: "We have it", title: "T", shownAsShopify: false });
  });

  it("shows a Shopify change spotted in competitor notes as a Shopify item, without a gap", () => {
    const r = applyRules({ ...base, reportsShopifyChange: true, gap: "Unclear" }, ctx);
    expect(r).toMatchObject({ shownAsShopify: true, gap: null, deadline: "2026-12-20", impact: "High" });
  });

  it("uses the schedule's deadline over the AI's and makes it High impact under 60 days", () => {
    const r = applyRules({ ...base, type: "Deprecation", impact: "Low", statedDeadline: "2027-06-01" }, { ...ctx, kind: "shopify", scheduleDeadline: "2027-01-16" });
    expect(r).toMatchObject({ deadline: "2027-01-16", impact: "High", gap: null });
  });

  it("leaves impact alone when the deadline is 60 days or more away", () => {
    const r = applyRules({ ...base, impact: "Low", statedDeadline: "2027-03-01" }, { ...ctx, kind: "shopify" });
    expect(r.impact).toBe("Low");
  });
});
