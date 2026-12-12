// Shopify App Store listing check: the listing's own text (name, tagline, description, features,
// plan names), compared with the last snapshot. Reviews and "More apps like this" change daily and
// are left out. Prices are left out too: the App Store shows them in the visitor's currency, so the
// same plan reads differently from India and from Vercel's servers.
import { parse } from "node-html-parser";
import { htmlToText, sha } from "./text";
import type { ScannedEntry } from "./types";

const STOP_SECTIONS = /^(reviews|support|more apps like this|want to add an app\?|resources|developer|data access)\b/i;
const CURRENCY_NOTE = /^(INR|USD|EUR|GBP|AUD|CAD)$|prices in [a-z]{3} are estimates|billed in your store's billing currency/i;
const PRICE = /([₹$€£¥]|\b(INR|USD|EUR|GBP|AUD|CAD)\b)\s*[\d.,]+|[\d.,]+\s*(INR|USD|EUR|GBP|AUD|CAD)\b|\/\s*month|\/\s*year/gi;

/** The listing's text blocks, in page order, with prices removed. */
export function listingBlocks(html: string): string[] {
  const root = parse(html, { blockTextElements: { script: false, style: false, noscript: false } });
  const main = root.querySelector("main") ?? root;
  const blocks: string[] = [];
  let stopped = false;
  for (const el of main.querySelectorAll("h1, h2, h3, p, li")) {
    const tag = el.tagName.toLowerCase();
    const text = htmlToText(el).replace(PRICE, "").replace(/\s+/g, " ").trim();
    // Everything from the Reviews heading down is reviews, support and other apps.
    if (tag === "h2" && STOP_SECTIONS.test(text)) stopped = true;
    if (stopped) break;
    if (!text || text.length < 3 || CURRENCY_NOTE.test(text)) continue;
    if (el.querySelector("p, li, h1, h2, h3")) continue; // keep the innermost block only
    if (blocks.at(-1) !== text) blocks.push(text);
  }
  return blocks;
}

/**
 * New or changed blocks since the last snapshot, as one entry. The first check stores a
 * baseline and reports nothing, since every block would otherwise look new.
 */
export function listingChanges(
  blocks: string[],
  previous: string[] | null,
  url: string,
  appName: string,
): ScannedEntry | null {
  if (!previous) return null;
  const before = new Set(previous);
  const added = blocks.filter((b) => !before.has(b));
  const removed = previous.filter((b) => !blocks.includes(b));
  if (added.length === 0 && removed.length === 0) return null;
  const text = [
    added.length ? `Added or changed on the listing:\n${added.map((b) => `• ${b}`).join("\n")}` : "",
    removed.length ? `No longer on the listing:\n${removed.map((b) => `• ${b}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  return {
    entryKey: `listing:${sha(text)}`,
    link: url,
    title: `${appName} App Store listing changed`,
    text,
    publishedAt: null,
    categories: [],
  };
}
