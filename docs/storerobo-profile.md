# StoreRobo profile

What StoreRobo does today, read by the AI step with every watch item (`docs/WATCH_FEATURE_SPEC.md` section 3).
Gap labels are only as accurate as this file. **Owner: PM.** Correct every `[CHECK]` before trusting gap labels.

Two lines are read by code, so keep their format:

- `Admin API version:` the version the StoreRobo backend calls. Used for the version deadline.
- The bullet list under `## Areas`: the only values the AI may use for "affected areas".

## Shopify API

- Admin API version: `2026-01` [CHECK: the version the backend sends in its API calls today]
- Uses the GraphQL Admin API, with bulk operations for large exports and imports. [CHECK]
- REST Admin API: [CHECK: is REST used anywhere, for example in an older job type?]
- App listing: published on the Shopify App Store as "StoreRobo". Billing through Shopify app subscriptions.

## Data types

Imports and exports (create, update, delete through a spreadsheet):

- Products and variants, including images, tags, SEO fields and variant barcodes [CHECK: one barcode per variant only?]
- Variant country-specific HS codes and country of origin
- Collections (smart and custom) [CHECK]
- Customers [CHECK]
- Orders [CHECK: import as well as export?]
- Discounts [CHECK]
- Inventory levels by location [CHECK]
- Metafields, and metafield definitions
- Redirects [CHECK]
- Pages and blog posts [CHECK]

Not supported yet:

- Metaobject definitions (metaobject entries: [CHECK])
- Translations per market [CHECK]
- Companies and B2B catalogs [CHECK]
- Files and video links in file reference metafields [CHECK]

## Features

- FTP and SFTP: import from and export to a server, with saved server details [CHECK: can a scheduled job use a saved server without re-entering the password?]
- Scheduled imports and exports [CHECK: frequencies offered]
- Presets: saved export and import settings
- Custom export file name
- AI field mapping: matches spreadsheet columns to Shopify fields
- Matrixify-format files: reads and writes Matrixify-compatible spreadsheets [CHECK: which sheets]
- MCP server, so AI assistants can run StoreRobo jobs [CHECK]
- Shopify Sidekick extension [CHECK]
- Validation before import, with an error report per row [CHECK]

## Plans

From the Partner API subscription charges seen in 2026:

- Free [CHECK: limits]
- Basic, $10 a month [CHECK: limits and what it includes]
- Pro, $20 a month [CHECK: limits and what it includes]

## Competitors being watched

- Matrixify (the market leader; StoreRobo reads its file format)
- Altera (also Matrixify-compatible)
- Migrate Go (store migration from other platforms, plus import and export)

## Areas

The allowed values for "affected areas". Add a line here to allow a new one.

- All data types
- Products
- Variants
- Collections
- Customers
- Orders
- Discounts
- Inventory
- Metafields
- Metaobjects
- Translations
- Markets
- Redirects
- Pages and blogs
- Files
- B2B
- Bulk operations
- FTP/SFTP
- Scheduling
- Presets
- AI field mapping
- Matrixify-format files
- MCP server
- Sidekick extension
- Billing
- App listing
