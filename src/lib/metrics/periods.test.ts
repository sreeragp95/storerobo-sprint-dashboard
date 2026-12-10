import { describe, expect, it } from "vitest";
import { generateSprints } from "@/lib/sprints";
import { istDate, istRangeToUtc, previousSameLength, resolvePeriod } from "./periods";

const sprints = generateSprints("2026-04-01", "2026-12-10");
const TODAY = "2026-12-10"; // first day of the sprint 10 Dec – 23 Dec

describe("resolvePeriod", () => {
  it("this sprint, still running: elapsed days vs the same days at the start of the previous sprint", () => {
    const p = resolvePeriod("this_sprint", sprints, "2026-12-14");
    expect(p).toMatchObject({
      title: "Sprint 10 Dec – 23 Dec 2026",
      range: { from: "2026-12-10", to: "2026-12-14" },
      comparison: { from: "2026-11-26", to: "2026-11-30" },
      soFar: true,
    });
  });

  it("this sprint on its first day", () => {
    const p = resolvePeriod("this_sprint", sprints, TODAY);
    expect(p.range).toEqual({ from: "2026-12-10", to: "2026-12-10" });
    expect(p.comparison).toEqual({ from: "2026-11-26", to: "2026-11-26" });
  });

  it("last sprint compares with the sprint before it", () => {
    const p = resolvePeriod("last_sprint", sprints, TODAY);
    expect(p).toMatchObject({
      title: "Sprint 26 Nov – 9 Dec 2026",
      range: { from: "2026-11-26", to: "2026-12-09" },
      comparison: { from: "2026-11-12", to: "2026-11-25" },
      soFar: false,
    });
  });

  it("last 30 days compares with the 30 days before", () => {
    const p = resolvePeriod("last_30_days", sprints, TODAY);
    expect(p.range).toEqual({ from: "2026-11-11", to: "2026-12-10" });
    expect(p.comparison).toEqual({ from: "2026-10-12", to: "2026-11-10" });
  });

  it("last 3 sprints are the three completed sprints, compared with the three before", () => {
    const p = resolvePeriod("last_3_sprints", sprints, TODAY);
    expect(p.range).toEqual({ from: "2026-10-29", to: "2026-12-09" });
    expect(p.comparison).toEqual({ from: "2026-09-17", to: "2026-10-28" });
  });

  it("custom ranges compare with the same number of days before", () => {
    const p = resolvePeriod("custom", sprints, TODAY, { from: "2026-12-01", to: "2026-12-05" });
    expect(p.comparison).toEqual({ from: "2026-11-26", to: "2026-11-30" });
  });

  it("uses an edited, longer previous sprint as it is", () => {
    const edited = sprints.map((s) => (s.startDate === "2026-11-26" ? { ...s, startDate: "2026-11-19" } : s));
    const p = resolvePeriod("last_sprint", edited, TODAY);
    expect(p.range).toEqual({ from: "2026-11-19", to: "2026-12-09" });
  });
});

describe("date helpers", () => {
  it("previousSameLength", () => {
    expect(previousSameLength({ from: "2026-03-01", to: "2026-03-01" })).toEqual({ from: "2026-02-28", to: "2026-02-28" });
  });

  it("converts an IST range to UTC instants", () => {
    const r = istRangeToUtc({ from: "2026-12-01", to: "2026-12-02" });
    expect(r.gte.toISOString()).toBe("2026-11-30T18:30:00.000Z");
    expect(r.lt.toISOString()).toBe("2026-12-02T18:30:00.000Z");
  });

  it("gets the IST date of an instant", () => {
    expect(istDate(new Date("2026-12-09T18:29:59Z"))).toBe("2026-12-09");
    expect(istDate(new Date("2026-12-09T18:30:00Z"))).toBe("2026-12-10");
  });
});
