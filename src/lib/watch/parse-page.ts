// Page check: split a release-notes page into entries, one per heading, or one per bullet
// under a dated heading (Matrixify lists several changes under each date).
import { parse, type HTMLElement } from "node-html-parser";
import { absoluteUrl, dateFromHeading, htmlToText, sha } from "./text";
import type { ScannedEntry } from "./types";

const HEADING = /^h[1-4]$/i;

function mainElement(root: HTMLElement): HTMLElement {
  return root.querySelector("main") ?? root.querySelector("article") ?? root.querySelector("body") ?? root;
}

/** Headings in document order, each with the nodes that follow it up to the next heading. */
function sections(main: HTMLElement): { heading: HTMLElement; level: number; nodes: HTMLElement[] }[] {
  const flat: HTMLElement[] = [];
  const walk = (el: HTMLElement) => {
    for (const c of el.childNodes) {
      if (c.nodeType !== 1) continue;
      const e = c as HTMLElement;
      if (e.tagName === "FOOTER" || e.tagName === "NAV" || e.tagName === "ASIDE") continue;
      const block = e.tagName === "UL" || e.tagName === "OL" || e.tagName === "P" || e.tagName === "TABLE";
      if (HEADING.test(e.tagName) || (block && !e.querySelector("h1, h2, h3, h4"))) flat.push(e);
      else walk(e);
    }
  };
  walk(main);
  const out: { heading: HTMLElement; level: number; nodes: HTMLElement[] }[] = [];
  for (const el of flat) {
    if (HEADING.test(el.tagName)) out.push({ heading: el, level: Number(el.tagName[1]), nodes: [] });
    else out.at(-1)?.nodes.push(el);
  }
  return out;
}

function closestLink(el: HTMLElement): string | undefined {
  let p: HTMLElement | null = el;
  while (p) {
    if (p.tagName === "A" && p.getAttribute("href")) return p.getAttribute("href");
    p = p.parentNode as HTMLElement | null;
  }
  return el.querySelector("a[href]")?.getAttribute("href");
}

export function parsePage(html: string, pageUrl: string): ScannedEntry[] {
  const root = parse(html, { blockTextElements: { script: false, style: false, noscript: false } });
  const entries: ScannedEntry[] = [];
  const seen = new Set<string>();
  let contextDate: string | null = null; // from a month or year heading above, e.g. "October 2026"

  for (const s of sections(mainElement(root))) {
    const title = htmlToText(s.heading);
    if (!title) continue;
    const headingDate = dateFromHeading(title);
    const exactDay = /\b20\d{2}-\d{2}-\d{2}\b/.test(title) || /\b\d{1,2}\b.*\b20\d{2}\b/.test(title.replace(/20\d{2}-\d{2}/, ""));
    if (headingDate && !exactDay) contextDate = headingDate; // month heading: context only
    const sectionText = s.nodes.map((n) => htmlToText(n)).join("\n").trim();
    const anchor = s.heading.getAttribute("id") ?? s.heading.querySelector("[id]")?.getAttribute("id");
    const link = absoluteUrl(closestLink(s.heading) ?? (anchor ? `#${anchor}` : undefined), pageUrl);

    if (headingDate && exactDay) {
      // A dated heading: each bullet is a separate change.
      const bullets = s.nodes.flatMap((n) => (n.tagName === "UL" || n.tagName === "OL" ? n.querySelectorAll(":scope > li") : []));
      const parts = bullets.length ? bullets.map((b) => htmlToText(b)) : sectionText ? [sectionText] : [];
      for (const part of parts) {
        const text = part.replace(/^•\s*/, "");
        if (!text) continue;
        const entryKey = `${headingDate}:${sha(text.toLowerCase())}`;
        if (seen.has(entryKey)) continue;
        seen.add(entryKey);
        entries.push({ entryKey, link, title: text.split("\n")[0].slice(0, 160), text, publishedAt: headingDate, categories: [] });
      }
      continue;
    }

    // An undated heading with content (or a heading that is itself a link): one entry.
    const inner = s.heading.parentNode ? htmlToText(s.heading.parentNode as HTMLElement) : "";
    const text = sectionText || (closestLink(s.heading) && inner !== title ? inner : "");
    if (!text) continue;
    const entryKey = `${title.toLowerCase()}:${sha(link)}`;
    if (seen.has(entryKey)) continue;
    seen.add(entryKey);
    entries.push({ entryKey, link, title, text, publishedAt: contextDate, categories: [] });
  }
  // On a page with dated entries, undated headings are page furniture (title, intro).
  return entries.some((e) => e.publishedAt && /^\d{4}-\d{2}-\d{2}:/.test(e.entryKey)) ? entries.filter((e) => /^\d{4}-\d{2}-\d{2}:/.test(e.entryKey)) : entries;
}
