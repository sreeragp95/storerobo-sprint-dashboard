// Polite fetching for watch sources: one request per source per day, a clear User-Agent, and no
// retry loop. A failure is reported and the source is tried again on the next daily scan.
export const WATCH_USER_AGENT = "StoreRoboWatch/1.0 (internal product dashboard; checks each page once a day)";

export async function politeFetch(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": WATCH_USER_AGENT, Accept: "text/html,application/xhtml+xml,application/rss+xml,application/xml;q=0.9,*/*;q=0.8" },
    redirect: "follow",
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`${url} returned HTTP ${res.status}`);
  return res.text();
}
