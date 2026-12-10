import { describe, expect, it } from "vitest";
import { eventKey, mapEvent, normaliseTimestamp, splitReasons, type ApiEvent } from "./map";

const shop = { id: "gid://partners/Shop/111", myshopifyDomain: "https://acme.myshopify.com", name: "Acme" };

describe("splitReasons", () => {
  it("splits on commas and trims", () => {
    expect(splitReasons("Too expensive, Not using app now")).toEqual(["Too expensive", "Not using app now"]);
  });

  it("keeps a known reason containing a comma together", () => {
    const known = ["Too expensive", "Missing features, or bugs"];
    expect(splitReasons("Missing features, or bugs,Too expensive", known)).toEqual(["Missing features, or bugs", "Too expensive"]);
    expect(splitReasons("Missing features, or bugs", known)).toEqual(["Missing features, or bugs"]);
  });

  it("keeps unknown values as they are and normalises known casing", () => {
    expect(splitReasons("too expensive, Something new")).toEqual(["Too expensive", "Something new"]);
  });

  it("returns nothing for empty input", () => {
    expect(splitReasons(null)).toEqual([]);
    expect(splitReasons("  ")).toEqual([]);
  });
});

describe("eventKey", () => {
  it("is the same for equivalent timestamps in different formats", () => {
    const a = eventKey("RELATIONSHIP_INSTALLED", shop.id, "2026-12-07T19:07:05Z", null);
    const b = eventKey("RELATIONSHIP_INSTALLED", shop.id, "2026-12-07T19:07:05.000Z", null);
    const c = eventKey("RELATIONSHIP_INSTALLED", shop.id, "2026-12-08T00:37:05+05:30", null);
    expect(a).toBe(b);
    expect(a).toBe(c);
  });

  it("differs by charge ID", () => {
    const t = "2026-12-07T19:07:05Z";
    expect(eventKey("SUBSCRIPTION_CHARGE_ACTIVATED", shop.id, t, "1")).not.toBe(
      eventKey("SUBSCRIPTION_CHARGE_ACTIVATED", shop.id, t, "2"),
    );
  });

  it("normalises timestamps to ISO UTC with milliseconds", () => {
    expect(normaliseTimestamp("2026-12-07T19:07:05Z")).toBe("2026-12-07T19:07:05.000Z");
  });
});

describe("mapEvent", () => {
  it("maps an uninstall with reasons and description", () => {
    const e: ApiEvent = {
      type: "RELATIONSHIP_UNINSTALLED",
      occurredAt: "2026-12-07T19:07:05Z",
      shop,
      reason: "Other (please specify), Too expensive",
      description: "  Moving to a cheaper app, sorry  ",
    };
    expect(mapEvent(e)).toMatchObject({
      type: "RELATIONSHIP_UNINSTALLED",
      shopDomain: "acme.myshopify.com",
      shopName: "Acme",
      reasons: ["Other (please specify)", "Too expensive"],
      description: "Moving to a cheaper app, sorry",
      chargeId: null,
    });
  });

  it("maps a subscription charge", () => {
    const row = mapEvent({
      type: "SUBSCRIPTION_CHARGE_ACTIVATED",
      occurredAt: "2026-12-07T19:07:05Z",
      shop,
      charge: { id: "gid://shopify/AppSubscription/9", name: "Pro", test: false, amount: { amount: "19.99", currencyCode: "USD" } },
    });
    expect(row).toMatchObject({ chargeId: "gid://shopify/AppSubscription/9", chargeName: "Pro", chargeAmount: "19.99", chargeIsTest: false, currency: "USD" });
    expect(row.occurredAt.toISOString()).toBe("2026-12-07T19:07:05.000Z");
  });

  it("maps an app credit", () => {
    expect(
      mapEvent({
        type: "CREDIT_APPLIED",
        occurredAt: "2026-12-07T19:07:05Z",
        shop,
        appCredit: { id: "c1", name: "Refund for outage", test: false, amount: { amount: 5, currencyCode: "USD" } },
      }),
    ).toMatchObject({ creditName: "Refund for outage", creditAmount: "5", currency: "USD", reasons: [] });
  });
});
