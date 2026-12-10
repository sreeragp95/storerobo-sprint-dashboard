// Parser for the Shopify App Store reviews page. See docs/BUILD_SPEC.md section 6.3.
// There is no API, so this depends on the page layout. If it stops finding reviews,
// the sync must fail loudly rather than report zero new reviews.
import { parse, type HTMLElement } from "node-html-parser";

export type ParsedReview = {
  id: string;
  rating: number;
  /** IST calendar date, "YYYY-MM-DD". */
  postedOn: string;
  body: string;
  reviewerName: string | null;
  country: string | null;
  developerReplied: boolean;
};

export type ReviewsPage = { reviews: ParsedReview[]; hasNextPage: boolean; errors: string[] };

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** "November 11, 2026" -> "2026-11-11". Edited reviews may say "Edited November 11, 2026". */
export function parseReviewDate(text: string): string | null {
  const m = text.trim().match(/([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})\s*$/);
  if (!m) return null;
  const month = MONTHS.indexOf(m[1].toLowerCase());
  if (month === -1) return null;
  return `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}`;
}

function text(el: HTMLElement | null | undefined): string {
  return el ? el.textContent.replace(/\s+/g, " ").trim() : "";
}

function parseReview(el: HTMLElement): ParsedReview | string {
  const id = el.getAttribute("data-review-content-id");
  if (!id) return "Review without an ID";

  const stars = el.querySelector('[role="img"][aria-label*="out of 5 stars"]');
  const rating = Number(stars?.getAttribute("aria-label")?.match(/^(\d)/)?.[1]);
  if (!(rating >= 1 && rating <= 5)) return `Review ${id}: rating not found`;

  // The date sits next to the stars.
  const dateEl = stars?.parentNode?.childNodes
    .filter((n): n is HTMLElement => n instanceof Object && "tagName" in n && n !== stars)
    .find((n) => parseReviewDate(text(n)) !== null);
  const postedOn = dateEl ? parseReviewDate(text(dateEl)) : null;
  if (!postedOn) return `Review ${id}: date not found`;

  const bodyEl = el.querySelector("[data-truncate-review] [data-truncate-content-copy]");
  const body = bodyEl
    ? bodyEl
        .querySelectorAll("p")
        .map((p) => p.innerHTML.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""))
        .map((s) => decode(s).replace(/[ \t]+/g, " ").replace(/\n\s+/g, "\n").trim())
        .filter(Boolean)
        .join("\n\n")
    : "";

  const nameEl = el.querySelector("span[title]");
  const reviewerName = nameEl?.getAttribute("title")?.trim() || text(nameEl) || null;
  // The reviewer column: name row, then country, then "N months using the app".
  const country =
    nameEl?.parentNode?.parentNode?.childNodes
      .filter((n): n is HTMLElement => "tagName" in n && (n as HTMLElement).tagName === "DIV")
      .slice(1)
      .map((n) => text(n))
      .find((t) => t && !/using the app/i.test(t)) ?? null;

  const reply = el.querySelector("[data-merchant-review-reply]");
  const developerReplied = !!reply?.querySelector('[id^="review-reply-"]');

  return { id, rating, postedOn, body, reviewerName: reviewerName ? decode(reviewerName) : null, country, developerReplied };
}

function decode(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}

export function parseReviewsPage(html: string): ReviewsPage {
  const root = parse(html);
  const reviews: ParsedReview[] = [];
  const errors: string[] = [];
  for (const el of root.querySelectorAll("[data-review-content-id]")) {
    const r = parseReview(el);
    if (typeof r === "string") errors.push(r);
    else reviews.push(r);
  }
  const hasNextPage = !!root.querySelector('a[rel="next"]');
  return { reviews, hasNextPage, errors };
}
