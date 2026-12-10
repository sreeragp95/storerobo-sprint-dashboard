import { describe, expect, it } from "vitest";
import { blocksToText, parseFeedbackMessage, parsePostedDate } from "./parse-feedback";

const TS = "1796670425.000200";

const SAMPLE = `App: Storerobo

User feedback - modal
I am satisfied
--------------------------------------------------------
Rating: 5
Store URL: http://johnnie-oadmin.myshopify.com
Posted date: 2026-Dec-07 07:07:05 PM UTC
====================================`;

function ok(text: string) {
  const r = parseFeedbackMessage(text, TS);
  if (!r.ok) throw new Error(`Expected ok, got ${r.reason}: ${r.detail}`);
  return r.value;
}

describe("parseFeedbackMessage", () => {
  it("parses the sample message", () => {
    expect(ok(SAMPLE)).toEqual({
      app: "Storerobo",
      feedbackType: "User feedback - modal",
      comment: "I am satisfied",
      rating: 5,
      shopDomain: "johnnie-oadmin.myshopify.com",
      postedAt: new Date("2026-12-07T19:07:05Z"),
    });
  });

  it("handles no comment", () => {
    const v = ok(SAMPLE.replace("I am satisfied\n", ""));
    expect(v.comment).toBeNull();
    expect(v.feedbackType).toBe("User feedback - modal");
  });

  it("keeps a multi-line comment", () => {
    const v = ok(SAMPLE.replace("I am satisfied", "Import failed twice.\nSupport fixed it, thanks"));
    expect(v.comment).toBe("Import failed twice.\nSupport fixed it, thanks");
  });

  it("strips Slack link wrapping from the store URL", () => {
    const v = ok(
      SAMPLE.replace(
        "http://johnnie-oadmin.myshopify.com",
        "<http://johnnie-oadmin.myshopify.com|johnnie-oadmin.myshopify.com>",
      ),
    );
    expect(v.shopDomain).toBe("johnnie-oadmin.myshopify.com");
  });

  it("skips another app", () => {
    const r = parseFeedbackMessage(SAMPLE.replace("App: Storerobo", "App: Other App"), TS);
    expect(r).toMatchObject({ ok: false, reason: "other_app" });
  });

  it("matches the app name case-insensitively", () => {
    expect(ok(SAMPLE.replace("App: Storerobo", "App: STOREROBO")).app).toBe("STOREROBO");
  });

  it("handles bold markers", () => {
    const v = ok(
      SAMPLE.replace("App:", "*App*:")
        .replace("Rating:", "*Rating*:")
        .replace("Store URL:", "*Store URL*:")
        .replace("Posted date:", "*Posted date*:"),
    );
    expect(v.rating).toBe(5);
    expect(v.shopDomain).toBe("johnnie-oadmin.myshopify.com");
    expect(v.postedAt).toEqual(new Date("2026-12-07T19:07:05Z"));
  });

  it("skips a missing or out-of-range rating", () => {
    expect(parseFeedbackMessage(SAMPLE.replace("Rating: 5\n", ""), TS)).toMatchObject({ ok: false, reason: "bad_rating" });
    expect(parseFeedbackMessage(SAMPLE.replace("Rating: 5", "Rating: 7"), TS)).toMatchObject({ ok: false, reason: "bad_rating" });
  });

  it("falls back to the Slack ts when the posted date can't be parsed", () => {
    const v = ok(SAMPLE.replace("2026-Dec-07 07:07:05 PM UTC", "yesterday"));
    expect(v.postedAt).toEqual(new Date(1796670425000));
  });

  it("rejects messages that are not feedback", () => {
    expect(parseFeedbackMessage("hello channel", TS)).toMatchObject({ ok: false, reason: "not_feedback" });
  });
});

describe("parsePostedDate", () => {
  it("handles 12 AM and 12 PM", () => {
    expect(parsePostedDate("2026-Dec-07 12:05:00 AM UTC")).toEqual(new Date("2026-12-07T00:05:00Z"));
    expect(parsePostedDate("2026-Dec-07 12:05:00 PM UTC")).toEqual(new Date("2026-12-07T12:05:00Z"));
  });
});

describe("blocksToText", () => {
  it("flattens section and rich text blocks", () => {
    const text = blocksToText([
      { type: "section", text: { type: "mrkdwn", text: "App: Storerobo" } },
      { type: "rich_text", elements: [{ type: "rich_text_section", elements: [{ type: "text", text: "Rating: 4" }] }] },
    ]);
    expect(text).toBe("App: Storerobo\nRating: 4");
  });
});
