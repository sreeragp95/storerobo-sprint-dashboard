// RSS 2.0 feeds: Shopify's developer changelog and Altera's changelog.
import { XMLParser } from "fast-xml-parser";
import { htmlToText, sha } from "./text";
import type { ScannedEntry } from "./types";

type RawItem = { title?: unknown; link?: unknown; guid?: unknown; pubDate?: unknown; description?: unknown; category?: unknown };

const str = (v: unknown): string => {
  if (v === undefined || v === null) return "";
  if (typeof v === "object" && "#text" in (v as Record<string, unknown>)) return String((v as Record<string, unknown>)["#text"]);
  return String(v);
};

export function parseRss(xml: string): ScannedEntry[] {
  const parser = new XMLParser({ ignoreAttributes: true, cdataPropName: false, processEntities: true, htmlEntities: true });
  const doc = parser.parse(xml) as { rss?: { channel?: { item?: RawItem | RawItem[] } } };
  const raw = doc.rss?.channel?.item;
  const items = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];
  return items.map((it) => {
    const link = str(it.link) || str(it.guid);
    const title = htmlToText(str(it.title));
    const categories = (Array.isArray(it.category) ? it.category : it.category === undefined ? [] : [it.category]).map(str).filter(Boolean);
    const date = str(it.pubDate);
    const parsed = date ? new Date(date) : null;
    return {
      // The link identifies an item; Shopify backdates some items, so the date is not part of the key.
      entryKey: link || `title:${sha(title)}`,
      link,
      title,
      text: htmlToText(str(it.description)),
      publishedAt: parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : null,
      categories,
    };
  });
}
