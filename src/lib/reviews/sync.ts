// Shopify App Store reviews sync. See docs/BUILD_SPEC.md section 6.3.
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requireEnv, sleep } from "@/lib/env";
import type { SyncResult } from "@/lib/sync/runner";
import { parseReviewsPage } from "./parse-reviews";

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const PAGE_DELAY_MS = 2000;
const MAX_PAGES = 100;

async function fetchPage(page: number): Promise<string> {
  const url = new URL(requireEnv("REVIEWS_URL"));
  url.searchParams.set("sort_by", "newest");
  url.searchParams.set("page", String(page));
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, "Accept-Language": "en-US,en;q=0.9" } });
  if (!res.ok) throw new Error(`Reviews page ${page}: HTTP ${res.status}`);
  return res.text();
}

/**
 * Pages through reviews newest first. Daily runs stop at the first page with only stored reviews;
 * `full: true` reads every page (backfill).
 */
export async function syncAppReviews(opts: { full?: boolean } = {}): Promise<SyncResult> {
  let rowsAdded = 0;
  let pagesRead = 0;
  for (let page = 1; page <= MAX_PAGES; page++) {
    if (page > 1) await sleep(PAGE_DELAY_MS);
    const { reviews, hasNextPage, errors } = parseReviewsPage(await fetchPage(page));
    pagesRead++;
    if (reviews.length === 0) {
      throw new Error(
        `Reviews page ${page} loaded but no reviews could be parsed. The App Store page layout has probably changed; update src/lib/reviews/parse-reviews.ts.` +
          (errors.length ? ` Errors: ${errors.slice(0, 3).join("; ")}` : ""),
      );
    }
    if (errors.length) console.warn(`[reviews] page ${page}: ${errors.length} reviews skipped: ${errors.join("; ")}`);

    const stored = await db.appReview.findMany({
      where: { id: { in: reviews.map((r) => r.id) } },
      select: { id: true },
    });
    const storedIds = new Set(stored.map((r) => r.id));

    for (const r of reviews) {
      const data = {
        rating: r.rating,
        body: r.body,
        reviewerName: r.reviewerName,
        country: r.country,
        postedOn: new Date(`${r.postedOn}T00:00:00Z`),
        developerReplied: r.developerReplied,
        raw: r as unknown as Prisma.InputJsonValue,
      };
      await db.appReview.upsert({ where: { id: r.id }, create: { id: r.id, ...data }, update: data });
      if (!storedIds.has(r.id)) rowsAdded++;
    }

    const allStored = reviews.every((r) => storedIds.has(r.id));
    if (!hasNextPage || (allStored && !opts.full)) break;
  }
  return { rowsAdded, notes: [`Pages read: ${pagesRead}`] };
}
