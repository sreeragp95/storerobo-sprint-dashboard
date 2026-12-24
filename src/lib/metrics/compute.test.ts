import { describe, expect, it } from "vitest";
import { generateSprints } from "@/lib/sprints";
import {
  buildSeries,
  classifyActivations,
  commentType,
  computeKpis,
  computeMetrics,
  percentChange,
  reasonLabel,
  type EventRow,
} from "./compute";

function ev(type: string, at: string, extra: Partial<EventRow> = {}): EventRow {
  return {
    type,
    occurredAt: new Date(at),
    shopId: extra.shopId ?? "shop-1",
    shopDomain: "a.myshopify.com",
    reasons: [],
    description: null,
    chargeId: null,
    chargeName: null,
    chargeAmount: null,
    chargeIsTest: null,
    creditName: null,
    creditAmount: null,
    currency: null,
    afterClosure: false,
    ...extra,
  };
}
const act = (at: string, id: string, amount = 10, extra: Partial<EventRow> = {}) =>
  ev("SUBSCRIPTION_CHARGE_ACTIVATED", at, { chargeId: id, chargeName: amount ? "Pro" : "Free", chargeAmount: amount, chargeIsTest: false, currency: "USD", ...extra });
const cancel = (at: string, id: string, extra: Partial<EventRow> = {}) =>
  ev("SUBSCRIPTION_CHARGE_CANCELED", at, { chargeId: id, chargeAmount: 10, chargeIsTest: false, ...extra });

const kinds = (events: EventRow[]) => classifyActivations(events).map((a) => `${a.event.chargeId}:${a.kind}`);

describe("classifyActivations", () => {
  it("first paid activation is new", () => {
    expect(kinds([act("2026-12-01T10:00:00Z", "c1")])).toEqual(["c1:new"]);
  });

  it("activation while another paid charge is active is a plan change", () => {
    expect(kinds([act("2026-12-01T10:00:00Z", "c1"), act("2026-12-03T10:00:00Z", "c2", 20)])).toEqual(["c1:new", "c2:plan_change"]);
  });

  it("a swap where the old charge is cancelled at the same instant is a plan change", () => {
    expect(kinds([act("2026-12-01T10:00:00Z", "c1"), cancel("2026-12-03T10:00:00Z", "c1"), act("2026-12-03T10:00:00Z", "c2")])).toEqual([
      "c1:new",
      "c2:plan_change",
    ]);
  });

  it("a swap where the cancel lands a few seconds first is still a plan change", () => {
    expect(kinds([act("2026-12-01T10:00:00Z", "c1"), cancel("2026-12-03T10:00:00Z", "c1"), act("2026-12-03T10:00:30Z", "c2")])).toEqual([
      "c1:new",
      "c2:plan_change",
    ]);
  });

  it("re-subscribing after a cancel counts as new", () => {
    expect(kinds([act("2026-12-01T10:00:00Z", "c1"), cancel("2026-12-02T10:00:00Z", "c1"), act("2026-12-05T10:00:00Z", "c2")])).toEqual([
      "c1:new",
      "c2:new",
    ]);
  });

  it("re-subscribing after an uninstall and reinstall counts as new", () => {
    expect(
      kinds([
        act("2026-12-01T10:00:00Z", "c1"),
        ev("RELATIONSHIP_UNINSTALLED", "2026-12-02T10:00:00Z"),
        act("2026-12-02T10:05:00Z", "c2"),
      ]),
    ).toEqual(["c1:new", "c2:new"]);
  });

  it("ignores test and $0 charges, and a downgrade to free ends the paid plan", () => {
    expect(
      kinds([
        act("2026-12-01T10:00:00Z", "t1", 10, { chargeIsTest: true }),
        act("2026-12-02T10:00:00Z", "c1"),
        act("2026-12-03T10:00:00Z", "free", 0),
        act("2026-12-20T10:00:00Z", "c2"),
      ]),
    ).toEqual(["c1:new", "c2:new"]);
  });

  it("keeps shops separate", () => {
    expect(kinds([act("2026-12-01T10:00:00Z", "c1"), act("2026-12-02T10:00:00Z", "c2", 10, { shopId: "shop-2" })])).toEqual([
      "c1:new",
      "c2:new",
    ]);
  });
});

describe("computeKpis", () => {
  const range = { from: "2026-12-01", to: "2026-12-07" };

  it("counts new installs only, and net growth adds reactivations and subtracts deactivations and uninstalls", () => {
    const events = [
      ev("RELATIONSHIP_INSTALLED", "2026-12-01T10:00:00Z"),
      ev("RELATIONSHIP_INSTALLED", "2026-12-02T10:00:00Z"),
      ev("RELATIONSHIP_REACTIVATED", "2026-12-03T10:00:00Z"),
      ev("RELATIONSHIP_UNINSTALLED", "2026-12-04T10:00:00Z"),
      ev("RELATIONSHIP_DEACTIVATED", "2026-12-05T10:00:00Z"),
      ev("RELATIONSHIP_INSTALLED", "2026-12-09T10:00:00Z"), // outside range
    ];
    const k = computeKpis(range, events, [], [], []);
    expect(k).toMatchObject({ installs: 2, reactivations: 1, uninstalls: 1, deactivations: 1, netGrowth: 1 });
  });

  it("does not count uninstalls of already-closed stores, so a closed store is only subtracted once", () => {
    const events = [
      ev("RELATIONSHIP_INSTALLED", "2026-12-01T10:00:00Z"),
      ev("RELATIONSHIP_DEACTIVATED", "2026-12-02T10:00:00Z", { shopId: "closed" }),
      ev("RELATIONSHIP_UNINSTALLED", "2026-12-03T10:00:00Z", { shopId: "closed", afterClosure: true }),
      ev("RELATIONSHIP_UNINSTALLED", "2026-12-04T10:00:00Z", { shopId: "old-closed", afterClosure: true }),
    ];
    const k = computeKpis(range, events, [], [], []);
    expect(k).toMatchObject({ installs: 1, uninstalls: 0, closedStoreRemovals: 2, deactivations: 1, netGrowth: 0 });
  });

  it("uses IST dates for the range boundary", () => {
    // 30 Nov 19:00 UTC is 1 Dec 00:30 IST: inside. 7 Dec 18:30 UTC is 8 Dec 00:00 IST: outside.
    const events = [ev("RELATIONSHIP_INSTALLED", "2026-11-30T19:00:00Z"), ev("RELATIONSHIP_INSTALLED", "2026-12-07T18:30:00Z")];
    expect(computeKpis(range, events, [], [], []).installs).toBe(1);
  });

  it("totals credits per currency and averages ratings to one decimal", () => {
    const events = [
      ev("CREDIT_APPLIED", "2026-12-02T10:00:00Z", { creditAmount: 5, currency: "USD", chargeIsTest: false }),
      ev("CREDIT_APPLIED", "2026-12-03T10:00:00Z", { creditAmount: 2.5, currency: "USD", chargeIsTest: false }),
    ];
    const ratings = [5, 4, 4].map((rating, i) => ({
      ts: String(i), rating, comment: null, shopDomain: null, feedbackType: null, postedAt: new Date("2026-12-02T10:00:00Z"),
    }));
    const k = computeKpis(range, events, [], ratings, []);
    expect(k.credits).toEqual({ count: 2, totals: [{ currency: "USD", amount: 7.5 }] });
    expect(k.widgetAverage).toBe(4.3);
  });
});

describe("uninstall reasons and comments", () => {
  it("labels the system reason and separates it from merchant reasons", () => {
    expect(reasonLabel("Scheduled cancellation")).toBe("Scheduled cancellation (system)");
    expect(reasonLabel("Too expensive")).toBe("Too expensive");
  });

  it("counts translated Shopify reasons under the English reason", () => {
    expect(reasonLabel("Probando varias apps")).toBe("Testing multiple apps");
    expect(reasonLabel("Tester flere apps")).toBe("Testing multiple apps");
    expect(reasonLabel("现在不使用此应用")).toBe("Not using app now");
    expect(reasonLabel("Não estou usando o app no momento")).toBe("Not using app now");
    // Curly apostrophe and trailing full stop don't matter.
    expect(reasonLabel("N’utilise pas l’application pour le moment")).toBe("Not using app now");
    expect(reasonLabel("No uso la aplicación actualmente.")).toBe("Not using app now");
    expect(reasonLabel("Overig (specificeer)")).toBe("Other (please specify)");
    // Unknown text is kept as it is.
    expect(reasonLabel("Does not support the Locations feature")).toBe("Does not support the Locations feature");
    expect(commentType(["Altro (specifica)"])).toBe("custom");

    const m = computeMetrics({
      range: { from: "2026-12-01", to: "2026-12-07" },
      events: [
        ev("RELATIONSHIP_UNINSTALLED", "2026-12-02T10:00:00Z", { reasons: ["Testing multiple apps"] }),
        ev("RELATIONSHIP_UNINSTALLED", "2026-12-03T10:00:00Z", { reasons: ["Probando varias apps", "测试多个应用"] }),
      ],
      activations: [],
      ratings: [],
      reviews: [],
      sprints: [],
    });
    expect(m.reasons.merchant).toEqual([{ reason: "Testing multiple apps", count: 2 }]);
  });

  it("treats the description as a custom reason only when Other was picked", () => {
    expect(commentType(["Other (please specify)"])).toBe("custom");
    expect(commentType(["Too expensive"])).toBe("extra");
  });

  it("counts each picked reason and lists every comment in full", () => {
    const long = "A".repeat(600);
    const m = computeMetrics({
      range: { from: "2026-12-01", to: "2026-12-07" },
      events: [
        ev("RELATIONSHIP_UNINSTALLED", "2026-12-02T10:00:00Z", { reasons: ["Too expensive", "Other (please specify)"], description: long }),
        ev("RELATIONSHIP_UNINSTALLED", "2026-12-03T10:00:00Z", { reasons: ["Too expensive"], description: "Fine app, too pricey" }),
        ev("RELATIONSHIP_UNINSTALLED", "2026-12-04T10:00:00Z", { reasons: ["Scheduled cancellation"] }),
      ],
      activations: [],
      ratings: [],
      reviews: [],
      sprints: [],
    });
    expect(m.reasons.merchant).toEqual([
      { reason: "Too expensive", count: 2 },
      { reason: "Other (please specify)", count: 1 },
    ]);
    expect(m.reasons.system).toBe(1);
    expect(m.customReasons).toEqual([{ date: "2026-12-02", shopDomain: "a.myshopify.com", text: long }]);
    expect(m.comments.map((c) => c.type)).toEqual(["extra", "custom"]);
  });
});

describe("buildSeries", () => {
  const sprints = generateSprints("2026-04-01", "2026-12-10");

  it("groups by day for ranges up to 31 days", () => {
    const s = buildSeries({ from: "2026-12-01", to: "2026-12-03" }, [ev("RELATIONSHIP_INSTALLED", "2026-12-02T10:00:00Z")], sprints);
    expect(s.grouping).toBe("day");
    expect(s.points.map((p) => [p.label, p.installs])).toEqual([["1 Dec", 0], ["2 Dec", 1], ["3 Dec", 0]]);
  });

  it("groups by sprint for longer ranges and marks partial sprints at either end", () => {
    const s = buildSeries({ from: "2026-10-05", to: "2026-12-05" }, [], sprints);
    expect(s.grouping).toBe("sprint");
    expect(s.points[0]).toMatchObject({ partial: true, from: "2026-10-05", to: "2026-10-14" });
    expect(s.points.at(-1)).toMatchObject({ partial: true, from: "2026-11-26", to: "2026-12-05" });
    expect(s.points.at(-1)!.label).toContain("(partial)");
    expect(s.points.slice(1, -1).every((p) => !p.partial)).toBe(true);
  });
});

describe("percentChange", () => {
  it("handles zero and missing bases", () => {
    expect(percentChange(12, 10)).toBe(20);
    expect(percentChange(5, 0)).toBeNull();
    expect(percentChange(null, 3)).toBeNull();
  });
});

