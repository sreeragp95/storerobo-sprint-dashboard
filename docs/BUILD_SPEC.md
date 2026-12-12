# StoreRobo Sprint Metrics Dashboard: Claude Code Build Prompts

How to use this file:

1. Create an empty repo and save this file in it as `docs/BUILD_SPEC.md`.
2. Open Claude Code in the repo and paste the **Kickoff prompt** below.
3. Then paste each **Phase prompt** one at a time. Check the result of each phase before moving on.

---

## Kickoff prompt

```
Read docs/BUILD_SPEC.md fully. It is the spec for this project. Do not start building yet.
Summarise the architecture, data model and metric definitions back to me in under 20 lines,
and list anything in the spec that is ambiguous or that you think is wrong.
Before writing any Shopify Partner API or Slack API code in later phases, check the current
official docs for the exact query shapes and fields instead of relying on memory.
```

---

## 1. Goal

An internal web dashboard that shows StoreRobo sprint metrics for any date range, with all data synced automatically once a day. It replaces the manual sprint sheet.

Metrics shown for the chosen range:

- Installs
- Uninstalls, with uninstall reasons and merchant comments
- Net merchant growth
- New paid subscriptions, split by plan
- App credits issued (count and amount)
- In-app feedback widget ratings (count, average, 1 to 5 breakdown, comments)
- New Shopify App Store reviews (count, average, text)

## 2. Stack

| Layer | Choice |
|---|---|
| Framework | Next.js (App Router) + TypeScript |
| Styling and UI | Tailwind CSS + shadcn/ui |
| Charts | Recharts |
| Database | Neon Postgres, using the Neon serverless driver |
| ORM | Prisma with the Neon adapter |
| Auth | Auth.js (NextAuth) with Google sign-in |
| Hosting | Vercel |
| Scheduled sync | Vercel Cron, once a day |
| Tests | Vitest |

## 3. Environment variables

| Name | Value or purpose |
|---|---|
| `DATABASE_URL` | Neon pooled connection string |
| `DATABASE_URL_UNPOOLED` | Neon direct connection string, for migrations |
| `PARTNER_ORG_ID` | `2780363` |
| `PARTNER_APP_ID` | `26876018689` (used as `gid://partners/App/26876018689`) |
| `PARTNER_API_TOKEN` | Partner API client token |
| `PARTNER_API_VERSION` | `2026-07`, or the newest supported version if that is no longer current |
| `SLACK_BOT_TOKEN` | Bot token with channel history access |
| `SLACK_CHANNEL_ID` | ID of the `#storerobo-feedback-ratings` channel |
| `REVIEWS_URL` | `https://apps.shopify.com/storerobo-import-export-app/reviews` |
| `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Auth.js Google sign-in |
| `ALLOWED_EMAIL_DOMAINS` | `mozilor.com` (comma separated list of domains or exact email addresses) |
| `CRON_SECRET` | Protects the sync endpoint |

Provide a `.env.example` with all of these.

## 4. Data model

Store every event once, in UTC, with its original payload. Never store numbers pre-totalled by sprint. Every metric is computed from events for the chosen range.

| Table | Key | Main fields |
|---|---|---|
| `PartnerEvent` | Hash of event type + shop ID + occurred time + charge or credit ID. Normalise `occurredAt` to ISO 8601 UTC with milliseconds (`2026-12-07T19:07:05.000Z`) before hashing | type, occurredAt, shopId, shopDomain, shopName, reasons (text array), description, chargeId, chargeName, chargeAmount, chargeIsTest, creditName, creditAmount, currency, isInternal, raw (JSON) |
| `WidgetRating` | Slack message ts | app, feedbackType, comment, rating, shopDomain, postedAt, isInternal, raw (JSON) |
| `AppReview` | Shopify review ID (from the review link, for example `/reviews/2260549`) | rating, body, reviewerName, country, postedOn, developerReplied, raw (JSON) |
| `Sprint` | ID | name, startDate, endDate. Editable in the app |
| `ExcludedStore` | ID | ruleType (`domain_exact`, `domain_contains` or `owner_email_contains`), value, note. Editable in the app |
| `ShopOwner` | Shop domain | ownerEmail, source, updatedAt. Only needed if owner emails come from a source other than the events (see Open items) |
| `SyncRun` | ID | source, startedAt, finishedAt, status, rowsAdded, error |

Internal (test) stores:

- Test store domains change over time, but the store owner's email always contains `mozilor` or `webtoffee`. The owner email is the main rule.
- Seed `ExcludedStore` with:
  - `owner_email_contains`: `mozilor`, `webtoffee`
  - `domain_contains`: `mozilor`, `webtoffee`
- `domain_exact` rules are added by hand for any other test stores. Never use loose substring rules on names, since they match real merchants.
- A shop is internal if any rule matches it. A `WidgetRating` is internal if its shop domain matches a domain rule or belongs to a shop already marked internal from Partner data.
- `isInternal` is set at sync time and recomputed for all rows when the rules change.

Sprints: 14-day sprints running Thursday to Wednesday, anchored on Thursday 12 Nov 2026. Seed them back to the sprint that contains 2026-01-01 and forward to the sprint that contains today.

## 5. Metric definitions

All Partner and Slack metrics leave out rows where `isInternal` is true. App Store reviews can't be filtered by store. Date ranges are interpreted in IST (Asia/Kolkata), inclusive of both start and end dates. A review's date is treated as an IST date.

| Metric | Definition |
|---|---|
| Installs | Count of `RELATIONSHIP_INSTALLED` events only, matching Shopify's "Install events". Reactivations (`RELATIONSHIP_REACTIVATED`) are counted separately and shown in the card's note |
| Uninstalls | Count of `RELATIONSHIP_UNINSTALLED` events from stores that were still open. An uninstall whose shop's previous relationship event was `RELATIONSHIP_DEACTIVATED` is a **closed-store removal**: Shopify sends it when it deletes a store that had already closed, with no reason. These are flagged (`afterClosure`) at sync time, excluded from uninstalls, the chart and the reasons, and shown in the card's note. Checked on 4–17 Jun 2026: 244 of 337 uninstalls were closed-store removals, 64 of them on 9 Jun |
| Net merchant growth | Installs + reactivations − deactivations − uninstalls (closed-store removals excluded, so a closed store is subtracted once). Matches the Partner Dashboard's "Merchant growth": +15 for 4–17 Jun 2026 |
| Uninstall reasons | The reason field holds the reasons the merchant picked. Split it on commas, trim, and count each reason. Map Shopify's raw values to readable labels, and show any unknown value as it is. Show "Scheduled cancellation (system)" apart from merchant-chosen reasons, since the system triggers it, not the merchant. Never split the description |
| Uninstall comments | The description holds what the merchant typed. If the picked reasons include "Other (please specify)", the description is a **Custom reason**. Otherwise it is an **Extra comment**. List non-empty descriptions newest first, with shop domain, date, type and picked reasons |
| New subscriptions | A `SUBSCRIPTION_CHARGE_ACTIVATED` event that is not a test charge and not $0, for a shop that had no active paid charge just before it. Reactivated paid subscriptions after a cancel count as new. Split by charge name (plan) |
| Plan changes | A non-test, non-$0 `SUBSCRIPTION_CHARGE_ACTIVATED` event while the shop already had another active paid charge. Counted separately from new subscriptions |
| App credits | Count and total amount of `CREDIT_APPLIED` events, totalled per currency (expected to be USD only) |
| Widget ratings | Count, average (one decimal), count per star 1 to 5, list of comments |
| App Store reviews | Count of reviews posted in range, average rating, list with text |
| Comparison | Every KPI also shows the change against a comparison period. Sprint presets compare with the previous sprint. "Last 30 days" and custom ranges compare with the same number of days just before. For a sprint still running, compare the elapsed days with the same number of days at the start of the previous sprint, and label it "so far" |

## 6. Sync sources

### 6.1 Shopify Partner API

- Endpoint: `https://partners.shopify.com/{PARTNER_ORG_ID}/api/{PARTNER_API_VERSION}/graphql.json`, header `X-Shopify-Access-Token`.
- Query `app(id).events` with `types`, `occurredAtMin`, `occurredAtMax`, `first: 100`, and cursor pagination.
- Before writing code, check the current Partner API docs for the exact query shape and fields, and use the newest supported API version.
- Event types: `RELATIONSHIP_INSTALLED`, `RELATIONSHIP_UNINSTALLED`, `RELATIONSHIP_REACTIVATED`, `RELATIONSHIP_DEACTIVATED`, `SUBSCRIPTION_CHARGE_ACTIVATED`, `CREDIT_APPLIED`.
- Use inline fragments for type-specific fields: `... on RelationshipUninstalled { reason description }`, the charge fields on the subscription event, and the credit fields on the credit event.
- Respect the Partner API rate limit. Retry with backoff on throttling.
- Incremental: start from the latest stored `occurredAt` minus 2 days (to catch late events), and upsert so overlaps never double count.
- New subscriptions and plan changes depend on whether a shop had an active paid charge before each activation, so work this out from the stored charge history. Check which charge events the API offers for cancellations and expiry, and add them to the event types if needed.
- In Phase 2, check the real payload and report whether reason values can themselves contain commas.
- Check whether the API exposes the shop owner's email. If it does not, report it (see Open items).

### 6.2 Slack feedback widget

- Before writing code, check the current Slack API docs for `conversations.history`, including its rate limits for this kind of app.
- Channel: `#storerobo-feedback-ratings`. Read with `conversations.history`, paging from the latest stored message ts.
- Messages are posted by a Slack Workflow named "Shopify app uninstall feedback". Sample message text:

```
App: Storerobo

User feedback - modal
I am satisfied
--------------------------------------------------------
Rating: 5
Store URL: http://johnnie-oadmin.myshopify.com
Posted date: 2026-Dec-07 07:07:05 PM UTC
====================================
```

- Parsing rules:

| Field | Rule |
|---|---|
| app | Value after `App:`. Keep only messages where this is `Storerobo` (case-insensitive) |
| feedbackType | The heading line after the App line, for example `User feedback - modal` |
| comment | The line or lines between the heading and the dashed divider. Can be empty |
| rating | Integer after `Rating:`. Skip the message and log it if missing or not 1 to 5 |
| shopDomain | Host from `Store URL:`. Slack wraps links as `<http://x.myshopify.com|x.myshopify.com>`, so strip that wrapping |
| postedAt | Parse `Posted date:` as UTC (format `YYYY-Mon-DD hh:mm:ss AM/PM UTC`). Fall back to the Slack message ts if it can't be parsed |

- Bold markers (`*App*:`) and other Slack formatting may appear in the raw text. Parse from the message `text` and fall back to the blocks if needed. Store the raw message.
- Write unit tests for the parser using the sample above plus variants: no comment, multi-line comment, a link-wrapped URL, a different app name.

### 6.3 Shopify App Store reviews

- No API exists. Fetch `REVIEWS_URL?sort_by=newest&page=N` and parse each review: review ID, star rating, date, body, reviewer name, country, and whether the developer replied.
- Stop paging when a page contains only reviews already stored.
- Send a browser-like User-Agent and keep requests slow (one page at a time).
- If a page loads but zero reviews can be parsed, mark the run as failed with a clear error. This means the page layout changed. Never record it as zero new reviews.

### 6.4 Sync runner

- `GET /api/cron/sync` runs the three syncs one after another. Each source is separate, so one failing does not stop the others. Every run is logged in `SyncRun`.
- Protect it with `Authorization: Bearer {CRON_SECRET}`.
- `POST /api/sync` runs the same sync for the "Sync now" button. It needs sign-in.
- Lock: before syncing a source, if a `SyncRun` for that source has status `running` and started under 15 minutes ago, skip it and return a clear message ("Partner API sync already running, started 3 minutes ago"). Both routes use this lock. A run older than 15 minutes still marked `running` is treated as dead.
- `vercel.json` cron: once a day at `30 0 * * *` (6:00 AM IST). Vercel Hobby allows one cron run a day, which is enough.
- Check the current Vercel docs and set the sync routes' max duration within the plan's limit. Backfill does not run through these routes.
- Backfill: a local script, `npm run backfill -- --from 2026-01-01 [--to YYYY-MM-DD]`, that runs the same sync code over a long range. Data is backfilled from 2026-01-01.

## 7. Dashboard

### Look

- Light grey page background. Content sits in white cards with a 12px corner radius and a 1px light grey border.
- Brand blue `#136FE8` for primary actions and charts.
- Fonts: Inter for body text, Poppins for numbers and headings.
- Content is centred in a 1280px column. Works on a laptop screen without horizontal scrolling.
- Light mode only for v1.

### Layout, top to bottom

1. **Top bar:** app name; "Last synced" time for each source (Partner API, Slack, Reviews) with a green dot, or a red dot if the last run failed; "Sync now" (calls `POST /api/sync`) and "Settings" buttons.
2. **Period header:** sprint title (for example "Sprint 26 Nov – 9 Dec 2026"); preset pills: This sprint, Last sprint, Last 30 days, Last 3 sprints (sprints come from the `Sprint` table); text showing the comparison period; a "Custom dates" button; and a primary "Copy summary for Slack" button that copies the period's numbers as plain text, ready to paste in Slack.
3. **KPI row:** 7 cards: installs, uninstalls, net growth, new subscriptions, app credits, average widget rating, new reviews. Each card shows a label, a big number, a coloured change badge against the previous period, and a small note. Badge colour follows whether the change is good or bad: uninstalls going up is red, not green. The new subscriptions card's note shows the plan changes count. For a sprint still running, badges are labelled "so far".
4. **Charts row:**
   - Installs vs uninstalls daily bar chart (2/3 width). For ranges longer than 31 days, group by sprint instead. A sprint only partly inside the range is drawn with a lighter bar and marked "partial" in its label and tooltip.
   - Subscriptions by plan, with the app credits total per currency (1/3 width).
5. **Reasons and ratings row:**
   - Uninstall reasons horizontal bar chart, with a note that a merchant can pick more than one reason. Underneath it, a box listing the custom reasons merchants typed under "Other (please specify)". "Scheduled cancellation (system)" is shown on its own line, marked as not chosen by the merchant.
   - Next to it, widget ratings: average, 1 to 5 star breakdown, and the latest comments.
6. **Comments and reviews row:**
   - "Merchant comments on uninstall" table with filter pills: All, Custom reasons, Extra comments. Columns: Date, Store, Type, Selected reason, What the merchant wrote. Show every typed response in full: never truncate or group them.
   - Next to it, new App Store reviews as cards with stars, date and text.
7. **Footer note:** "Internal stores excluded from Partner and Slack data. All dates in IST."

### Settings page

- Manage sprints: seeded as in section 4, each one editable since sprint length can vary.
- Manage internal store rules (`ExcludedStore`). Before a rule is saved, preview which stores it matches.
- A "Sync now" button.

## 8. Auth

- Google sign-in only. Allow only emails listed in `ALLOWED_EMAIL_DOMAINS`: an entry with `@` is one exact address, any other entry is a domain.
- Every page and API route needs sign-in, including `POST /api/sync`. The only exception is the cron route, which uses `CRON_SECRET`.

---

## Phase prompts

### Phase 1: Project setup

```
Phase 1 from docs/BUILD_SPEC.md: scaffold the Next.js + TypeScript + Tailwind + shadcn/ui app,
set up Prisma with the Neon adapter, create the schema from section 4 with a first migration,
seed ExcludedStore and Sprint, add .env.example, and set up Vitest. No sync or UI code yet.
Stop and show me the schema.
```

### Phase 2: Partner API sync and backfill

```
Phase 2: build the Shopify Partner API sync from section 6.1 and the backfill script.
First check the current Partner API docs for the app events query and the fields on each
event type. Add unit tests for event mapping, the dedupe key and internal store detection.
Then run the backfill from 2026-04-01 and print totals per sprint (Thursday to Wednesday)
for the last 4 sprints, using the definitions in section 5, so I can compare them with my
manual sheet.
```

### Phase 3: Slack widget ratings sync

```
Phase 3: build the Slack feedback widget sync from section 6.2, parser first with tests.
Then run it against the channel from 2026-04-01 and print: messages read, messages kept,
messages skipped with the reason, and rating count and average per sprint for the
last 4 sprints.
```

### Phase 4: App Store reviews sync

```
Phase 4: build the App Store reviews sync from section 6.3, with a parser test using a
saved copy of the reviews page HTML. Run it and print the total reviews stored and the
5 newest.
```

### Phase 5: Sync runner and cron

```
Phase 5: build the sync runner from section 6.4: the protected cron route, SyncRun logging,
vercel.json cron config, and per-source error isolation. Show me a sample SyncRun log
from a local run.
```

### Phase 6: Dashboard UI

```
Phase 6: build the dashboard from section 7, using the metric definitions in section 5.
Put all metric calculations in a server-side module with unit tests, separate from
the UI. Build the settings page too. Then run it locally and give me the URL.
```

### Phase 7: Auth and deploy

```
Phase 7: add Google sign-in with the domain allowlist from section 8, then give me a
step-by-step checklist for deploying to Vercel: env vars to add, Neon connection strings,
Google OAuth redirect URLs, and how to confirm the cron runs.
```

---

## Before switching off the manual sheet

| Check | Pass when |
|---|---|
| Installs and uninstalls | Match the manual sheet for the last 4 sprints, or every difference is explained |
| Net growth | Within a few merchants of the Partner Dashboard figure for one full month |
| Subscriptions | Match the "Subscription charge activated" count in the Partner export for one sprint |
| Widget ratings | Match a manual count of the Slack channel for one sprint |
| Reviews | Match the App Store listing |
| Cron | Ran on its own for 3 days in a row with no failed source |

## Open items

1. **Shop owner email source:** the internal store rule relies on the owner email. If the Partner API does not expose it, it must come from somewhere else (for example the StoreRobo app's own shop records), imported into `ShopOwner`. Until then, only the domain rules apply.
2. **Partner API client:** create it in the Partner Dashboard (Settings, Partner API clients) with access to apps and financial data.
3. **Slack app:** create a Slack app with a bot token that can read channel history, and add the bot to `#storerobo-feedback-ratings`. If the channel is private, the private channel history scope is needed too.
4. **Feature requests (later):** these live in the WebToffee Feedback Server under StoreRobo. Adding a feature request count to the dashboard needs an API or export from that server. Out of scope for this version.
