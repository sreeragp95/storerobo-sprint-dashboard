import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseReviewDate, parseReviewsPage } from "./parse-reviews";

// Saved copy of https://apps.shopify.com/storerobo-import-export-app/reviews?sort_by=newest&page=1
const html = readFileSync(join(__dirname, "__fixtures__", "reviews-page-1.html"), "utf8");

describe("parseReviewsPage", () => {
  const page = parseReviewsPage(html);

  it("finds all 10 reviews with no errors, and a next page", () => {
    expect(page.errors).toEqual([]);
    expect(page.reviews).toHaveLength(10);
    expect(page.hasNextPage).toBe(true);
  });

  it("parses the newest review", () => {
    expect(page.reviews[0]).toEqual({
      id: "2426116",
      rating: 5,
      postedOn: "2026-11-11",
      body: "Amazing",
      reviewerName: "SBS",
      country: "United States",
      developerReplied: false,
    });
  });

  it("detects developer replies", () => {
    const r = page.reviews.find((x) => x.id === "2384895");
    expect(r).toMatchObject({ body: "Very useful!", reviewerName: "Acento Casa", developerReplied: true });
  });

  it("keeps rating-only reviews with an empty body", () => {
    expect(page.reviews.find((x) => x.id === "2422002")).toMatchObject({ body: "", rating: 5 });
  });

  it("keeps reviews newest first", () => {
    const dates = page.reviews.map((r) => r.postedOn);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it("returns zero reviews (not an error) for a page with a different layout", () => {
    // The sync treats zero reviews on a loaded page as a failure.
    expect(parseReviewsPage("<html><body><div class='review'>x</div></body></html>").reviews).toEqual([]);
  });
});

describe("parseReviewDate", () => {
  it("parses plain and edited dates", () => {
    expect(parseReviewDate("November 11, 2026")).toBe("2026-11-11");
    expect(parseReviewDate("Edited March 3, 2026")).toBe("2026-03-03");
    expect(parseReviewDate("yesterday")).toBeNull();
  });
});
