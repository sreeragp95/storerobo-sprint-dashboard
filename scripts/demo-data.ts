// Fake sample data for reviewing the dashboard before real API tokens are set.
// Every demo row is marked: shop IDs, Slack ts and review IDs start with "demo-".
// Usage: npm run demo:seed   |   npm run demo:clear
import "dotenv/config";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { KNOWN_REASONS, eventKey } from "@/lib/partner/map";
import { addDays, todayIST } from "@/lib/sprints";

// Deterministic random numbers (mulberry32) so every run gives the same data.
let seed = 42;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
};
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
/** Poisson sample (Knuth), capped so it always ends. */
const poisson = (mean: number) => {
  const limit = Math.exp(-mean);
  let k = 0;
  let p = rand();
  while (p > limit && k < 50) {
    k++;
    p *= rand();
  }
  return k;
};

const PLANS = [
  { name: "Basic", amount: 9.99, weight: 5 },
  { name: "Pro", amount: 19.99, weight: 3 },
  { name: "Advanced", amount: 49.99, weight: 1 },
];
const CUSTOM_REASONS = [
  "We only needed it for a one-time migration from WooCommerce, which is now done. Great tool for that.",
  "Our agency handles imports for us now using their own scripts.",
  "Needed to import metafields for product variants with a custom namespace and couldn't work out the mapping. Support offered to help but we were short on time.",
  "Moving the store to a different platform next quarter.",
  "Bought a bundle app that includes import/export.",
];
const EXTRA_COMMENTS = [
  "Price went up for our plan, can't justify it for a small store.",
  "Scheduled exports stopped running for a couple of days last week, and we can't risk that during sale season.",
  "Works fine, just don't need it anymore.",
  "Would come back if there was a cheaper plan for under 500 products.",
  "Export to Google Sheets would have kept us here.",
];
const WIDGET_COMMENTS = [
  "Import of 3,000 products went smoothly, thank you!",
  "Took me a while to find the column mapping screen.",
  "Support helped me fix my CSV within an hour.",
  "Exports are fast. Would love scheduled exports to FTP.",
  "",
  "",
  "",
];
const REVIEW_TEXTS = [
  "Saved us days of manual work moving our catalogue. Highly recommend.",
  "Good app, the support team is quick to respond.",
  "Does what it says. Mapping could be a bit clearer.",
  "",
  "",
];
const COUNTRIES = ["United States", "United Kingdom", "Australia", "Canada", "India", "Germany", "Netherlands"];

const istNoon = (date: string, hourOffset = 0) =>
  new Date(new Date(`${date}T12:00:00+05:30`).getTime() + hourOffset * 3_600_000 + Math.floor(rand() * 4 * 3_600_000));

async function clear() {
  const [e, r, v, s] = await db.$transaction([
    db.partnerEvent.deleteMany({ where: { shopId: { startsWith: "demo-" } } }),
    db.widgetRating.deleteMany({ where: { ts: { startsWith: "demo-" } } }),
    db.appReview.deleteMany({ where: { id: { startsWith: "demo-" } } }),
    db.syncRun.deleteMany({ where: { error: "demo" } }),
  ]);
  console.log(`Removed demo data: ${e.count} events, ${r.count} ratings, ${v.count} reviews, ${s.count} sync runs`);
}

async function seedDemo() {
  await clear();
  const from = "2026-04-01";
  const today = todayIST();
  const events: Prisma.PartnerEventCreateManyInput[] = [];
  const ratings: Prisma.WidgetRatingCreateManyInput[] = [];
  const reviews: Prisma.AppReviewCreateManyInput[] = [];
  let shopN = 0;
  let chargeN = 0;
  const activeShops: { id: string; domain: string; plan: (typeof PLANS)[number] | null; chargeId: string | null }[] = [];

  const add = (type: string, at: Date, shop: { id: string; domain: string }, extra: Record<string, unknown> = {}) => {
    const chargeOrCredit = (extra.chargeId as string | undefined) ?? (extra.creditId as string | undefined) ?? null;
    delete extra.creditId;
    events.push({
      id: eventKey(type, shop.id, at.toISOString(), chargeOrCredit),
      type,
      occurredAt: at,
      shopId: shop.id,
      shopDomain: shop.domain,
      shopName: shop.domain.replace(".myshopify.com", ""),
      reasons: [],
      isInternal: false,
      raw: { demo: true },
      ...extra,
    });
  };

  for (let d = from; d <= today; d = addDays(d, 1)) {
    const weekend = [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());
    const installs = poisson(weekend ? 4 : 6);
    for (let i = 0; i < installs; i++) {
      const shop = { id: `demo-shop-${++shopN}`, domain: `demo-store-${shopN}.myshopify.com` };
      const reactivated = rand() < 0.08;
      add(reactivated ? "RELATIONSHIP_REACTIVATED" : "RELATIONSHIP_INSTALLED", istNoon(d), shop);
      const s = { ...shop, plan: null as (typeof PLANS)[number] | null, chargeId: null as string | null };
      if (rand() < 0.22) {
        const plan = PLANS.flatMap((p) => Array(p.weight).fill(p))[Math.floor(rand() * 9)] as (typeof PLANS)[number];
        s.plan = plan;
        s.chargeId = `gid://shopify/AppSubscription/demo-${++chargeN}`;
        add("SUBSCRIPTION_CHARGE_ACTIVATED", istNoon(d, 1), shop, {
          chargeId: s.chargeId, chargeName: plan.name, chargeAmount: plan.amount, chargeIsTest: false, currency: "USD",
        });
      }
      activeShops.push(s);
    }

    // Plan changes on existing paid shops.
    if (rand() < 0.12) {
      const s = pick(activeShops.filter((x) => x.plan));
      if (s) {
        const next = pick(PLANS.filter((p) => p.name !== s.plan!.name));
        const newId = `gid://shopify/AppSubscription/demo-${++chargeN}`;
        const at = istNoon(d, 2);
        add("SUBSCRIPTION_CHARGE_ACTIVATED", at, s, { chargeId: newId, chargeName: next.name, chargeAmount: next.amount, chargeIsTest: false, currency: "USD" });
        add("SUBSCRIPTION_CHARGE_CANCELED", new Date(at.getTime() + 5_000), s, { chargeId: s.chargeId, chargeName: s.plan!.name, chargeAmount: s.plan!.amount, chargeIsTest: false, currency: "USD" });
        s.plan = next;
        s.chargeId = newId;
      }
    }

    const uninstalls = Math.min(activeShops.length, poisson(weekend ? 2.5 : 3.5));
    for (let i = 0; i < uninstalls; i++) {
      const idx = Math.floor(rand() * activeShops.length);
      const [s] = activeShops.splice(idx, 1);
      const roll = rand();
      let reasons: string[];
      let description: string | null = null;
      if (roll < 0.06) reasons = ["Scheduled cancellation"];
      else {
        reasons = [pick(KNOWN_REASONS)];
        if (rand() < 0.25) reasons.push(pick(KNOWN_REASONS.filter((r) => !reasons.includes(r))));
        if (reasons.includes("Other (please specify)")) description = pick(CUSTOM_REASONS);
        else if (rand() < 0.3) description = pick(EXTRA_COMMENTS);
      }
      add("RELATIONSHIP_UNINSTALLED", istNoon(d, 3), s, { reasons, description });
    }
    if (rand() < 0.15 && activeShops.length) {
      add("RELATIONSHIP_DEACTIVATED", istNoon(d, 4), activeShops.splice(Math.floor(rand() * activeShops.length), 1)[0]);
    }
    if (rand() < 0.07 && activeShops.length) {
      add("CREDIT_APPLIED", istNoon(d, 5), pick(activeShops), {
        creditId: `demo-credit-${d}`, creditName: "Goodwill credit", creditAmount: pick([5, 10, 19.99]), chargeIsTest: false, currency: "USD",
      });
    }

    for (let i = 0, n = poisson(1.6); i < n; i++) {
      const at = istNoon(d, -2);
      const rating = rand() < 0.62 ? 5 : rand() < 0.6 ? 4 : pick([1, 2, 3]);
      const comment = pick(WIDGET_COMMENTS) || null;
      const shop = activeShops.length ? pick(activeShops).domain : `demo-store-${shopN}.myshopify.com`;
      ratings.push({
        ts: `demo-${Math.floor(at.getTime() / 1000)}.${String(i).padStart(6, "0")}`,
        app: "Storerobo", feedbackType: "User feedback - modal", comment, rating, shopDomain: shop, postedAt: at, isInternal: false, raw: { demo: true },
      });
    }

    if (rand() < 0.09) {
      const body = pick(REVIEW_TEXTS);
      reviews.push({
        id: `demo-${d.replaceAll("-", "")}`,
        rating: rand() < 0.85 ? 5 : 4,
        body,
        reviewerName: `Demo Store ${Math.floor(rand() * 900 + 100)}`,
        country: pick(COUNTRIES),
        postedOn: new Date(`${d}T00:00:00Z`),
        developerReplied: rand() < 0.6,
        raw: { demo: true },
      });
    }
  }

  // Insert in batches: Postgres allows at most 65,535 parameters per query.
  const BATCH = 500;
  for (let i = 0; i < events.length; i += BATCH) {
    await db.partnerEvent.createMany({ data: events.slice(i, i + BATCH), skipDuplicates: true });
    console.log(`  events ${Math.min(i + BATCH, events.length)}/${events.length}`);
  }
  for (let i = 0; i < ratings.length; i += BATCH) {
    await db.widgetRating.createMany({ data: ratings.slice(i, i + BATCH), skipDuplicates: true });
  }
  await db.appReview.createMany({ data: reviews, skipDuplicates: true });
  const now = new Date();
  await db.syncRun.createMany({
    data: (["PARTNER_API", "SLACK", "REVIEWS"] as const).map((source) => ({
      source, status: "success" as const, startedAt: now, finishedAt: now, rowsAdded: 0, error: "demo",
    })),
  });
  console.log(`Demo data added: ${events.length} events, ${ratings.length} ratings, ${reviews.length} reviews (${from} to ${today})`);
}

const command = process.argv[2];
(command === "clear" ? clear() : seedDemo())
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
