import { describe, expect, it } from "vitest";

import { applyValidatedRegionPatch } from "@/lib/content/validate-edit";

const hero = {
  eyebrow: "Product operations",
  heading: "Ship with context",
  body: "A calm workspace for decisions.",
  trialLine: "Try it for two weeks.",
  primaryCta: { label: "Start", href: "/pricing" },
  secondaryCta: { label: "Learn", href: "#workflow" },
  claims: [{ key: "trial_days", audience: "new_monthly", value: 14 }],
};

const constraints = {
  editableFields: [
    "eyebrow",
    "heading",
    "body",
    "trialLine",
    "primaryCta.label",
    "primaryCta.href",
    "secondaryCta.label",
    "secondaryCta.href",
    "claims",
  ],
  maxLengths: { heading: 76, trialLine: 120 },
};

describe("applyValidatedRegionPatch", () => {
  it("merges and validates a structured top-level patch", () => {
    expect(
      applyValidatedRegionPatch({
        kind: "hero",
        currentData: hero,
        constraints,
        patch: {
          trialLine: "New monthly workspaces try PagePatch free for 7 days.",
          claims: [
            { key: "trial_days", audience: "new_monthly", value: 7 },
          ],
        },
      }),
    ).toMatchObject({
      heading: "Ship with context",
      claims: [{ value: 7 }],
    });
  });

  it("rejects fields outside the registered editing boundary", () => {
    expect(() =>
      applyValidatedRegionPatch({
        kind: "hero",
        currentData: hero,
        constraints,
        patch: { arbitraryHtml: "<script>alert(1)</script>" },
      }),
    ).toThrow("not editable");
  });

  it("enforces region-specific character budgets", () => {
    expect(() =>
      applyValidatedRegionPatch({
        kind: "hero",
        currentData: hero,
        constraints,
        patch: { heading: "x".repeat(77) },
      }),
    ).toThrow("heading exceeds 76 characters");
  });

  it("enforces region-specific item counts", () => {
    expect(() =>
      applyValidatedRegionPatch({
        kind: "metrics",
        currentData: {
          items: [
            { value: "1", label: "One" },
            { value: "2", label: "Two" },
            { value: "3", label: "Three" },
          ],
        },
        constraints: {
          editableFields: ["items"],
          maxItems: 3,
        },
        patch: {
          items: [
            { value: "1", label: "One" },
            { value: "2", label: "Two" },
            { value: "3", label: "Three" },
            { value: "4", label: "Four" },
          ],
        },
      }),
    ).toThrow("items allows at most 3 entries");
  });

  it("blocks protected annual/existing-customer regions", () => {
    expect(() =>
      applyValidatedRegionPatch({
        kind: "hero",
        currentData: hero,
        constraints: { ...constraints, protectedAudience: true },
        patch: { heading: "Do not change" },
      }),
    ).toThrow("protected");
  });

  it("routes image regions to the dedicated image workflow", () => {
    expect(() =>
      applyValidatedRegionPatch({
        kind: "image",
        currentData: {
          assetId: "aa000000-0000-4000-8000-000000000001",
          alt: "Current image",
        },
        constraints: { editableFields: ["asset", "alt"] },
        patch: { alt: "Replacement" },
      }),
    ).toThrow("image replacement workflow");
  });
});
