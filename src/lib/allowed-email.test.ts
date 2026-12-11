import { describe, expect, it } from "vitest";
import { emailAllowed } from "./allowed-email";

describe("emailAllowed", () => {
  it("allows listed domains, case-insensitively", () => {
    expect(emailAllowed("Someone@Mozilor.com", "mozilor.com")).toBe(true);
    expect(emailAllowed("a@webtoffee.com", "mozilor.com, webtoffee.com")).toBe(true);
  });

  it("rejects other and look-alike domains", () => {
    expect(emailAllowed("a@gmail.com", "mozilor.com")).toBe(false);
    expect(emailAllowed("a@evilmozilor.com", "mozilor.com")).toBe(false);
    expect(emailAllowed("a@mozilor.com.evil.io", "mozilor.com")).toBe(false);
  });

  it("rejects everything when the list is empty", () => {
    expect(emailAllowed("a@mozilor.com", "")).toBe(false);
    expect(emailAllowed(null, "mozilor.com")).toBe(false);
  });
});
