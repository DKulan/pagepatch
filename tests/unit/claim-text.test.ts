import { describe, expect, it } from "vitest";

import { textReflectsClaim } from "@/lib/changesets/claim-text";

describe("textReflectsClaim", () => {
  it.each([
    "Try PagePatch free for 7 days.",
    "Your seven-day trial starts now.",
    "Explore everything for one full week.",
    "Billing starts on day 8.",
  ])("accepts a consistent seven-day expression: %s", (text) => {
    expect(textReflectsClaim("trial_days", 7, text)).toBe(true);
  });

  it.each([
    "Try 7 days free; billing starts on day 15.",
    "Seven days free, also described as two weeks.",
    "Your 14-day trial is now 7 days.",
    "Billing starts after the trial.",
    "A 17-day unrelated number is not the promised duration.",
  ])("rejects missing or contradictory trial language: %s", (text) => {
    expect(textReflectsClaim("trial_days", 7, text)).toBe(false);
  });

  it("accepts the seeded fourteen-day synonyms without seven-day leakage", () => {
    expect(
      textReflectsClaim(
        "trial_days",
        14,
        "New monthly workspaces explore everything free for two full weeks.",
      ),
    ).toBe(true);
    expect(
      textReflectsClaim(
        "trial_days",
        14,
        "Billing starts on day 15 unless you cancel.",
      ),
    ).toBe(true);
  });
});
