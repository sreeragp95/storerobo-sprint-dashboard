# StoreRobo Dashboard: Design Reference

The visual reference for both pages of the dashboard. Build to match the screenshots. The `.dc.html` files in `source/` are the design files the screenshots were taken from: use them for exact spacing, sizes, copy and sample data, not as code to copy. They run inside a design tool, so they will not open as plain web pages.

| File | What it is |
|---|---|
| `screens/sprint-metrics.png` | Sprint metrics page at 1440 px wide |
| `screens/market-and-platform-watch.png` | Market and platform watch page at 1440 px wide |
| `source/sprint-metrics.dc.html` | Design source for the sprint metrics page |
| `source/market-and-platform-watch.dc.html` | Design source for the watch page |

All numbers, stores and comments on the sprint page are sample data. Items on the watch page are real changelog entries; their impact, gap and status labels are examples.

## Look

| Token | Value | Used for |
|---|---|---|
| Page background | `#F4F5FA` | Behind all cards |
| Card | `#FFFFFF`, radius 12 px, 1 px border `#E3E5F1` (drawn as an inset box shadow so it takes no space) | Every panel and KPI card |
| Inner box | `#F4F5FA`, radius 8 px | Custom reasons box, review cards |
| Brand blue | `#136FE8` | Primary buttons, active tab and pill, links, installs bars, plan bars |
| Light blue | `#F5FAFF` | "Suggested action" box |
| Title text | `#14142A` | Headings, big numbers |
| Body text | `#4E4B66` | Normal text |
| Muted text | `#6E7191` | Labels, notes, dates |
| Grey bar | `#A9ABC3` | Uninstalls bars |
| Green | `#00754E` text on `#E5F4EF` | Positive change badges, star bars, "We have it", "Planned" |
| Red | `#B9172B` text on `#FDE8EB` | Negative change badges, "High impact", "Possible gap", deadlines under 60 days |
| Yellow | `#7A4E00` text on `#FFF7EC` | "Medium impact", "Unclear", "New" status |

Fonts: **Poppins** (bold) for the page title, panel headings and big numbers. **Inter** for everything else: 14 px body, 13 px small, 12 px labels.

Spacing: content centred in a 1280 px column with 32 px side padding. 20 px between sections, 16 px between cards in a row, 12 px between KPI cards. Cards have 20 px padding (KPI cards 16 px, item cards 18 px).

Buttons are square-ish (4 px radius). Badges are small pills with tinted backgrounds. No gradients, no shadows beyond the 1 px border, no emoji.

## Mapping to shadcn/ui

| Design element | Build with |
|---|---|
| Cards and panels | `Card` |
| Coloured status, impact, gap and change labels | `Badge` with custom variants for green, red, yellow, blue, grey |
| Preset and filter pills (This sprint, All / Custom reasons / Extra comments) | `ToggleGroup` |
| Underline tabs with counts (All, Shopify platform, Competitors) | `Tabs` |
| Warning banner | `Alert` with a warning variant |
| Tables | `Table` |
| Buttons | `Button`: primary (filled blue), outline, ghost |
| Charts | Recharts bar charts with the colours above |

## Shared layout

- **Top bar** (white, bottom border): app mark and name on the left with a one-line subtitle. On the right: last sync time per source with a green dot (red if the last run failed), then the Sync now or Scan now button and Settings.
- **Page navigation** under the top bar: "Sprint metrics" and "Market and platform watch". The active one is bold blue with a 2 px blue underline.
- At narrow widths, rows of cards wrap and tables scroll sideways inside their card.

## Sprint metrics page

Top to bottom, as in `screens/sprint-metrics.png`:

1. **Sprint title** ("Sprint 25 Nov – 8 Dec 2026"), preset pills, the date range with the comparison period, then Custom dates (outline) and Copy summary for Slack (primary) on the right.
2. **7 KPI cards** in one row: label, big number, change badge, short note. For uninstalls, going up is red.
3. **Installs vs uninstalls by day** (about two thirds wide): paired bars, blue for installs, grey for uninstalls, day numbers underneath, legend top right. **New subscriptions by plan** (about one third): a horizontal bar per plan with its count, then App credits issued below a divider.
4. **Uninstall reasons** (half): label, bar, count per reason. A note that a merchant can pick more than one. Under the bars, a grey box listing the custom reasons merchants typed under "Other (please specify)", with dates and a link to the comments table. Below a divider, "Scheduled cancellation (system)" on its own line, marked as triggered by Shopify. **Feedback widget ratings** (half): the big average, a 5 to 1 star breakdown with green bars, then the latest comments with a rating badge, store and date.
5. **Merchant comments on uninstall** (full width): filter pills All, Custom reasons, Extra comments. Table columns: Date, Store, Type, Selected reason, What the merchant wrote. The last column gets the most room. Show every comment in full, never cut short.
6. **New App Store reviews** (full width): review cards in two columns with store, star badge, text, country and date.
7. Footer note in muted text.

## Market and platform watch page

As in `screens/market-and-platform-watch.png`:

1. **Title and intro line** on the left, period pills on the right.
2. **Warning banner** for the nearest High impact deadline, with the days left.
3. **4 KPI cards**: Needs action, Competitor moves, Possible gaps, Not reviewed yet.
4. **Tabs** with counts: All, Shopify platform, Competitors. All shows both columns side by side; the other two show one column at full width.
5. **Shopify platform changes** column (wider): one card per item. Top row: impact badge, type badge, source and date. Title in bold. "Why it matters for StoreRobo" label and text. A light blue "Suggested action" box. A row of affected area badges with the deadline on the right (red when under 60 days). A bottom row, above a divider: status badge with a dot on the left; Not relevant (ghost), Read source (outline) and Create Jira ticket (primary) on the right.
6. **Competitor moves** column: one card per item. Top row: competitor name, type badge, date, and the gap badge on the right. Bold title, one or two lines of explanation. Bottom row: status badge; Read source and Add to roadmap list (outline, blue).
7. A short line for competitors with nothing new.
8. **Sources being watched** table (full width) with Add source.
9. Footer note.
