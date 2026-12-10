import { describe, expect, it } from "vitest";
import { lockDecision } from "./lock";

const now = new Date("2026-12-10T01:00:00Z");
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000);

describe("lockDecision", () => {
  it("runs when nothing is running", () => {
    expect(lockDecision("SLACK", null, now)).toEqual({ action: "run" });
  });

  it("refuses while a run started under 15 minutes ago", () => {
    expect(lockDecision("PARTNER_API", minutesAgo(3), now)).toEqual({
      action: "refuse",
      message: "Partner API sync already running, started 3 minutes ago",
    });
    expect(lockDecision("REVIEWS", minutesAgo(0.2), now)).toMatchObject({
      message: "Reviews sync already running, started less than a minute ago",
    });
    expect(lockDecision("SLACK", minutesAgo(1), now)).toMatchObject({ message: expect.stringContaining("1 minute ago") });
  });

  it("treats a run older than 15 minutes as dead", () => {
    expect(lockDecision("SLACK", minutesAgo(15), now)).toEqual({ action: "run" });
    expect(lockDecision("SLACK", minutesAgo(90), now)).toEqual({ action: "run" });
  });
});
