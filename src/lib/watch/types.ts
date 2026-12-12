// One change found by a scanner, before the AI step.
export type ScannedEntry = {
  /** Stable across scans: the link for feeds, heading/date plus a hash for pages. */
  entryKey: string;
  link: string;
  title: string;
  text: string;
  /** YYYY-MM-DD or an ISO instant; null when the source gives no date. */
  publishedAt: string | null;
  categories: string[];
};
