// Text helpers shared by the watch scanners.
import { createHash } from "node:crypto";
import { parse, type HTMLElement } from "node-html-parser";

/** Collapse whitespace and decode entities, so the same text always hashes the same. */
export function normaliseText(s: string): string {
  return s.replace(/ /g, " ").replace(/[ \t\r\f\v]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}

export function sha(s: string, length = 16): string {
  return createHash("sha256").update(s).digest("hex").slice(0, length);
}

/** Hash used for dedupe: case and whitespace do not count as a change. */
export function textHash(s: string): string {
  return sha(normaliseText(s).toLowerCase().replace(/\s+/g, " "));
}

const BLOCK_TAGS = new Set(["p", "li", "div", "br", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "section", "article", "ul", "ol", "pre", "blockquote"]);

/** Plain text from an HTML fragment, one line per block element. */
export function htmlToText(html: string | HTMLElement): string {
  const root = typeof html === "string" ? parse(html, { blockTextElements: { script: false, style: false, noscript: false } }) : html;
  const out: string[] = [];
  const walk = (node: HTMLElement) => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3) out.push(child.text);
      else if (child.nodeType === 1) {
        const el = child as HTMLElement;
        const tag = el.tagName?.toLowerCase() ?? "";
        if (tag === "script" || tag === "style" || tag === "svg" || tag === "noscript") continue;
        const block = BLOCK_TAGS.has(tag);
        if (block) out.push("\n");
        if (tag === "li") out.push("• ");
        walk(el);
        if (block) out.push("\n");
      }
    }
  };
  walk(root);
  return normaliseText(out.join("").replace(/\n{2,}/g, "\n"));
}

export function absoluteUrl(href: string | undefined, base: string): string {
  if (!href) return base;
  try {
    return new URL(href, base).toString();
  } catch {
    return base;
  }
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/**
 * A date written in a heading: "2026-11-04", "November 4, 2026", "4 Nov 2026", or a month alone
 * ("October 2026", "2026, October"), which gives the first of the month. Returns YYYY-MM-DD or null.
 */
export function dateFromHeading(text: string): string | null {
  const t = text.toLowerCase();
  const iso = t.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const pad = (n: number) => String(n).padStart(2, "0");
  const month = (word: string) => MONTHS.findIndex((m) => m.startsWith(word.slice(0, 3))) + 1;
  const mdy = t.match(/\b([a-z]{3,9})\.? (\d{1,2}),? (20\d{2})\b/);
  if (mdy && month(mdy[1]) > 0) return `${mdy[3]}-${pad(month(mdy[1]))}-${pad(Number(mdy[2]))}`;
  const dmy = t.match(/\b(\d{1,2}) ([a-z]{3,9})\.? (20\d{2})\b/);
  if (dmy && month(dmy[2]) > 0) return `${dmy[3]}-${pad(month(dmy[2]))}-${pad(Number(dmy[1]))}`;
  const my = t.match(/\b([a-z]{3,9}),? (20\d{2})\b/) ?? null;
  if (my && month(my[1]) > 0 && MONTHS.some((m) => m.startsWith(my[1].slice(0, 3)))) return `${my[2]}-${pad(month(my[1]))}-01`;
  const ym = t.match(/\b(20\d{2}),? ([a-z]{3,9})\b/);
  if (ym && month(ym[2]) > 0) return `${ym[1]}-${pad(month(ym[2]))}-01`;
  return null;
}
