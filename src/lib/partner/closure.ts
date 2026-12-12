// Flags uninstalls of stores that were already closed. See docs/BUILD_SPEC.md section 5.
// When a closed (deactivated) store is deleted, Shopify sends RELATIONSHIP_UNINSTALLED with no reason.
// That store already left the merchant count when it closed, so it must not count as an uninstall again.
import { db } from "@/lib/db";

const RELATIONSHIP = ["RELATIONSHIP_INSTALLED", "RELATIONSHIP_REACTIVATED", "RELATIONSHIP_DEACTIVATED", "RELATIONSHIP_UNINSTALLED"];

/** Set afterClosure on every uninstall from its shop's previous relationship event. Returns rows changed. */
export async function markClosedStoreUninstalls(): Promise<number> {
  return db.$executeRawUnsafe(
    `UPDATE "PartnerEvent" p SET "afterClosure" = x.after_closure
     FROM (
       SELECT id, type,
              coalesce(lag(type) OVER (PARTITION BY "shopId" ORDER BY "occurredAt", type) = 'RELATIONSHIP_DEACTIVATED', false) AS after_closure
       FROM "PartnerEvent" WHERE type = ANY($1::text[])
     ) x
     WHERE p.id = x.id AND x.type = 'RELATIONSHIP_UNINSTALLED' AND p."afterClosure" IS DISTINCT FROM x.after_closure`,
    RELATIONSHIP,
  );
}
