# Market and Platform Watch: Feature Spec and Build Prompts

An addition to the StoreRobo sprint metrics dashboard described in `docs/BUILD_SPEC.md`. Build it after the metrics dashboard phases are done. It reuses the same stack, database, auth, sync runner and design.

How to use this file:

1. Save it in the repo as `docs/WATCH_FEATURE_SPEC.md`. Unzip the design pack so `docs/design/` sits next to it.
2. Paste the **Kickoff prompt** below into Claude Code.
3. Then paste each **Phase prompt** one at a time, checking each result before moving on.

---

## Kickoff prompt

```
Read docs/WATCH_FEATURE_SPEC.md and docs/design/DESIGN.md fully, and look at both screenshots
in docs/design/screens/. This feature adds a second page to the existing dashboard. Do not
start building yet. Summarise the sources, data model, AI step and page in under 20 lines,
list anything ambiguous or wrong, and say which parts of the existing code (sync runner,
SyncRun, auth, layout, components) you will reuse. Check current official docs for anything
external (Shopify changelog feed, Anthropic API, Jira API) instead of relying on memory.
```

---

## 1. Goal

A page that watches Shopify's platform changes and competitor release notes every day, and shows only what matters for StoreRobo, with a clear reason and a suggested action. The PM marks a decision on each item, so the team can see what was looked at and what was decided.

Two kinds of items:

| Kind | Examples | Question it answers |
|---|---|---|
| Shopify platform change | API version deadlines, breaking changes, new API capabilities, limit changes, App Store or billing rule changes | Will this break StoreRobo, or does it open something new? |
| Competitor move | New features, improvements, pricing changes in Matrixify, Altera, Migrate Go | Do we have this? Should we? |

## 2. Sources

| Source | Kind | How it is read | Notes |
|---|---|---|---|
| Shopify developer changelog | Shopify | RSS feed, `https://shopify.dev/changelog/feed.xml` | The feed does not carry the "Action Required" tag shown on the web page, so the AI must judge urgency from the text. Some items are backdated in the feed: dedupe by link, not by date |
| Shopify API release notes | Shopify | Page check, `https://shopify.dev/changelog/release-notes` and the page for each version | New version every quarter |
| Shopify API version schedule | Shopify | Page check, `https://shopify.dev/docs/api/usage/versioning` | Used to compute the deadline for the API version StoreRobo calls |
| Matrixify release notes | Competitor | Page check, `https://matrixify.app/whats-new/release-notes/` | Updated weekly, dated entries |
| Altera | Competitor | Changelog linked from its Shopify App Store listing, `https://apps.shopify.com/altera-import-export-excel` | Find the changelog link on the listing; verify its address in Phase 8 |
| Migrate Go | Competitor | Shopify App Store listing; its changelog link if it has one | Verify the listing address in Phase 8 |

Sources live in the database, not in code, so the PM can add or pause one from the page.

**Page check** means: fetch the page once a day, extract the main text, compare with the last stored snapshot, and send only the new or changed part to the AI step to be split into items. Fetch politely: once a day per source, a clear User-Agent naming the tool, and stop on errors instead of retrying in a loop.

## 3. The StoreRobo profile

A plain markdown file in the repo, `docs/storerobo-profile.md`, owned by the PM. The AI reads it with every item. Gap labels are only as accurate as this file, so it must be kept current.

It lists:

- Data types StoreRobo imports and exports, and any it does not support yet
- Main features (FTP/SFTP, scheduling, presets, custom export file name, AI field mapping, MCP server, Shopify Sidekick extension, Matrixify-format files, and so on)
- The Shopify Admin API version the backend calls, and whether it uses REST anywhere
- Plans and what each includes
- Competitors being watched

Phase 8 creates a first draft of this file from what the spec says. The PM corrects it before Phase 9 runs on real data.

## 4. AI step

Each new item is sent to the AI provider (Gemini on its free tier when `GEMINI_API_KEY` is set, model `GEMINI_MODEL`, default `gemini-flash-latest`; otherwise the Anthropic API with `claude-sonnet-5-5`), structured JSON output, with the StoreRobo profile and the item text. To fit the free tier, Gemini gets several items per request (`GEMINI_BATCH_SIZE`, default 8, each item text cut to 4,000 characters), low thinking, one request at a time spaced by `GEMINI_MIN_INTERVAL_MS`. Each model has its own daily quota, so when a model is busy or out of quota the request moves along `GEMINI_FALLBACK_MODEL`; when all are, the AI step stops and the rest wait for the next scan. Each item stores the model that answered. The response is stored with the prompt version used.

| Field | Values | Rule |
|---|---|---|
| relevant | true or false | False items are stored but hidden by default, with a "Show filtered" toggle |
| kind | Shopify platform change, Competitor move | From the source, not the AI |
| type | Breaking change, Deprecation, API release, New capability, Limit change, App Store or billing rule, New feature, Improvement, Pricing change | |
| impact | High, Medium, Low | High = can break StoreRobo jobs, or a deadline under 60 days, or a competitor feature in a core data type |
| areas | List from the profile's data types and features, for example Products, Collections, Metafields, Bulk operations, FTP/SFTP | Only values that exist in the profile |
| title | One plain sentence | |
| whyItMatters | 1 to 2 sentences, about StoreRobo specifically | |
| suggestedAction | 1 sentence | |
| deadline | Date or empty | For API versions, compute from the version schedule, not from the AI |
| gap | We have it, Partly covered, Possible gap, Unclear | Competitor items only. Use "Unclear" when the profile does not say. Never guess "We have it" |
| relatedItemId | Existing item or empty | Links duplicates, for example a Shopify limit first spotted in Matrixify's notes |

The AI suggests; the PM decides. Every AI field shown on the page is labelled as a suggestion until the PM changes the status.

## 5. Data model (added to the existing schema)

| Table | Key | Main fields |
|---|---|---|
| `WatchSource` | ID | name, kind (shopify or competitor), competitorName, url, method (rss, page, appStoreListing), active, lastCheckedAt, lastSnapshotHash, lastSnapshotText |
| `WatchItem` | ID, unique on source + link + a hash of normalised text | sourceId, kind, link, publishedAt, rawText, the AI fields from section 4, promptVersion, status, statusChangedBy, statusChangedAt, note, jiraKey, relatedItemId |
| `WatchDecision` | ID | itemId, fromStatus, toStatus, by, at, note. A log, never edited |

Item statuses: New, Reviewing, Planned, Not relevant. "Planned" items keep their Jira key when one is created.

A "Not relevant" item stays hidden. If a later item links to it through relatedItemId, the new item shows a note: "An earlier related item was marked Not relevant on [date]".

## 6. Page

Follow `docs/design/DESIGN.md` and the screenshot `docs/design/screens/market-and-platform-watch.png`. In short:

- A top navigation shared with the metrics page: Sprint metrics, Market and platform watch
- Period pills: This sprint, Last 30 days, Last quarter (sprint dates come from the existing `Sprint` table)
- A warning banner when any High impact Shopify item has a deadline within 60 days. It names the deadline and the days left
- 4 KPI cards: Needs action (High impact Shopify items with a deadline, not Planned), Competitor moves (competitor items in the period), Possible gaps (gap = Possible gap, not Not relevant), Not reviewed yet (status New)
- Tabs: All, Shopify platform, Competitors, each with a count
- Shopify item cards: impact badge, type badge, source and date, title, why it matters, suggested action, affected areas, deadline (red under 60 days), status, and the buttons Not relevant, Read source, Create Jira ticket
- Competitor item cards: competitor name, type badge, date, gap badge, title, why it matters, status, and the buttons Read source, Add to roadmap list
- A line for competitors with nothing new in the period
- A table of sources: name, how it is read, update frequency, last checked, new this period, with "Add source"

## 7. Actions

| Action | What happens |
|---|---|
| Change status | Saves the status, logs a `WatchDecision` |
| Not relevant | Status Not relevant, item hidden from the default view |
| Create Jira ticket | Opens a draft (summary and a short, non-technical description with a link to the source) that the PM edits. Only "Create in Jira" posts it, to project IS by default, using the Jira Cloud REST API. Saves the key on the item and sets status to Planned |
| Add to roadmap list | Adds the item to a "Roadmap candidates" list on the page, exportable as CSV for the quarter planning sheet. Sets status to Reviewing |
| Add source | Form: name, kind, competitor name, URL, method. The first check runs straight away and shows what was found |

## 8. Alerts

| Alert | When | Where |
|---|---|---|
| Urgent | A new High impact Shopify item with a deadline within 60 days | Slack, posted once per item |
| Weekly digest | Monday 9 AM IST | Slack: counts by kind, the High impact items, possible gaps, and a link to the page |

Both go to `SLACK_WATCH_CHANNEL_ID`. The bot from the metrics dashboard is reused; it needs the `chat:write` scope and must be added to that channel.

## 9. Environment variables (added)

| Name | Purpose |
|---|---|
| `GEMINI_API_KEY` | AI step (free tier; used when set) |
| `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `GEMINI_BATCH_SIZE`, `GEMINI_MIN_INTERVAL_MS`, `GEMINI_THINKING_LEVEL` | Optional Gemini tuning (see `.env.example`) |
| `ANTHROPIC_API_KEY` | AI step with Claude (paid); `WATCH_AI_PROVIDER=anthropic` forces it |
| `SLACK_WATCH_CHANNEL_ID` | Urgent alerts and weekly digest |
| `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN` | Creating Jira tickets from drafts |
| `JIRA_DEFAULT_PROJECT` | `IS` |

## 10. Fits with the existing dashboard

- The daily cron route runs the watch scan after the metrics syncs. Each source is isolated, so one failing does not stop the rest. Every run is logged in `SyncRun` with source `watch:<name>`
- "Scan now" uses the same signed-in route and lock rules as "Sync now"
- Same Google sign-in and email domain allowlist
- Same sprint table and IST date handling
- Same design tokens and components as the metrics page

---

## Phase prompts

### Phase 8: Sources, scanning and AI step

```
Phase 8 from docs/WATCH_FEATURE_SPEC.md: add the WatchSource, WatchItem and WatchDecision
tables with a migration, seed the sources from section 2 (verify each address, including
Altera's changelog link and the Migrate Go listing, and tell me any that are wrong), and
build the scanners: RSS, page check with snapshots, and App Store listing. Write a first
draft of docs/storerobo-profile.md from what the specs say and mark anything you are unsure
of with [CHECK]. Build the AI step from section 4 with a versioned prompt and structured
output, and unit tests for parsing, dedupe and the deadline calculation. Run it once on real
sources for the last 60 days and print each item's title, kind, impact, gap and deadline.
Do not build any UI yet.
```

### Phase 9: Page, actions and alerts

```
Phase 9: build the Market and platform watch page from section 6, matching
docs/design/screens/market-and-platform-watch.png and docs/design/DESIGN.md, plus the shared
top navigation on both pages. Then the actions in section 7 (Jira drafts are created only
after I confirm), the alerts in section 8, and the cron and Scan now wiring in section 10.
Run it locally and give me the URL.
```

---

## Open items

1. **Competitors:** starting with Matrixify, Altera and Migrate Go. Others can be added from the page.
2. **Slack channel** for alerts and the digest: to be decided. Until then, alerts are logged but not posted.
3. **The StoreRobo profile** must be reviewed by the PM after Phase 8, before gap labels can be trusted.
4. **Jira:** default project IS; ask for work type, component, assignee and priority in the draft each time.

## Decisions made while building (12 Dec 2026)

- **Sources checked.** Altera's changelog has an RSS feed (`getaltera.com/changelog/index.xml`), so it is read as RSS, not as a listing. Migrate Go's listing is `apps.shopify.com/migratly`; it links to no changelog, so the listing text is compared day to day (prices, reviews and ratings left out). Matrixify's own feed lists pages only, so its release notes page is read, one item per bullet under each date heading. Per-version Shopify release note pages are not fetched separately; the developer changelog feed already carries each change.
- **Shopify signals.** The changelog feed's tags ("Action Required", "Breaking API Change", "Deprecation announcement", version numbers) are passed to the AI step.
- **Item identity.** One item per feed link, dated bullet, page section, or listing change. If its text changes later, the AI step runs again; the PM's status is kept.
- **Deadlines** come only from Shopify's version table or a date stated in the source text; the AI is never trusted for dates. A Shopify item due in under 60 days is always High impact. Competitor items never have deadlines.
- **First check** of a source stores the last 60 days of dated entries; undated pages and listings are stored as a baseline only.
- **Competitor notes that report a Shopify change** (for example "product tags can now be 55 characters") are shown in the Shopify column as "Spotted in …".
- **Periods:** This sprint, Last 30 days, and Last quarter (the last 90 days). Items with a deadline still ahead always show.
- **Needs action** counts High impact Shopify items with a deadline that are not Planned or Not relevant. **Not reviewed yet** counts items still New.
- **Roadmap list** is stored on the item (`onRoadmapAt`) and exported as CSV from the page.
- **Alerts** are posted once per item (`alertedAt`), only for items first seen in the last 7 days. Until `SLACK_WATCH_CHANNEL_ID` is set they are written to the log.
- **Schedule:** watch scan daily at 00:45 UTC (6:15 AM IST), after the metrics sync; digest Mondays 03:30 UTC (9:00 AM IST). Each source runs under its own `watch:<name>` lock and SyncRun row; `SyncRun.source` became text for this.
- **AI:** `claude-sonnet-5-5`, structured output, low effort, server-side fallback on refusal, prompt version stored per item. The profile is cached between calls.
- **Jira:** created only from the draft dialog after the PM clicks Create. Work types, priorities, components and assignees are loaded from the project. Not yet tried against the real Jira site.
