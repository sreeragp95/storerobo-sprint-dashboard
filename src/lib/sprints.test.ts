import { describe, expect, it } from "vitest";
import { addDays, generateSprints, sprintName, sprintStartFor, todayIST } from "./sprints";

const weekday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay(); // 0 = Sunday

describe("sprintStartFor", () => {
  it("returns the anchor for dates inside the anchor sprint", () => {
    expect(sprintStartFor("2026-11-12")).toBe("2026-11-12");
    expect(sprintStartFor("2026-11-25")).toBe("2026-11-12");
  });

  it("moves to the next sprint on the Thursday after", () => {
    expect(sprintStartFor("2026-11-26")).toBe("2026-11-26");
    expect(sprintStartFor("2026-12-09")).toBe("2026-11-26");
    expect(sprintStartFor("2026-12-10")).toBe("2026-12-10");
  });

  it("works for dates before the anchor", () => {
    expect(sprintStartFor("2026-11-11")).toBe("2026-10-29");
    expect(sprintStartFor("2026-04-01")).toBe("2026-03-19");
  });
});

describe("generateSprints", () => {
  const sprints = generateSprints("2026-04-01", "2026-12-10");

  it("starts with the sprint containing 2026-04-01 and ends with the one containing today", () => {
    expect(sprints[0]).toMatchObject({ startDate: "2026-03-19", endDate: "2026-04-01" });
    expect(sprints.at(-1)).toMatchObject({ startDate: "2026-12-10", endDate: "2026-12-23" });
  });

  it("makes back-to-back 14-day Thursday to Wednesday sprints", () => {
    for (const [i, s] of sprints.entries()) {
      expect(weekday(s.startDate)).toBe(4);
      expect(weekday(s.endDate)).toBe(3);
      expect(addDays(s.startDate, 13)).toBe(s.endDate);
      if (i > 0) expect(addDays(sprints[i - 1].endDate, 1)).toBe(s.startDate);
    }
  });

  it("includes the anchor sprint", () => {
    expect(sprints.map((s) => s.startDate)).toContain("2026-11-12");
  });

  it("rejects a reversed range", () => {
    expect(() => generateSprints("2026-12-10", "2026-04-01")).toThrow();
  });
});

describe("sprintName", () => {
  it("formats a sprint inside one year", () => {
    expect(sprintName("2026-11-26", "2026-12-09")).toBe("Sprint 26 Nov – 9 Dec 2026");
  });

  it("shows both years when a sprint crosses the new year", () => {
    expect(sprintName("2026-12-24", "2027-01-06")).toBe("Sprint 24 Dec 2026 – 6 Jan 2027");
  });
});

describe("todayIST", () => {
  it("uses the IST date, not the UTC date", () => {
    // 20:00 UTC on 9 Dec is 01:30 on 10 Dec in IST.
    expect(todayIST(new Date("2026-12-09T20:00:00Z"))).toBe("2026-12-10");
  });
});
