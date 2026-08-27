import { describe, expect, it } from "vitest";

import {
  publishedRegionSchema,
  safeHrefSchema,
} from "@/lib/content/contracts";

const baseRegion = {
  id: "11000000-0000-4000-8000-000000000001",
  key: "faq.monthly-billing",
  label: "Monthly billing FAQ",
  kind: "faq_item" as const,
  schemaVersion: 1,
  constraints: {
    editableFields: ["question", "answer", "claims"],
    requiredClaims: ["trial_days:new_monthly"],
  },
  audienceTags: ["new_monthly"],
  sortOrder: 20,
  editable: true,
  revisionId: "33900000-0000-4000-8000-000000000002",
  revisionNumber: 1,
  data: {
    question: "When does billing begin?",
    answer: "Billing begins after the trial.",
    claims: [{ key: "trial_days", audience: "new_monthly", value: 14 }],
  },
};

describe("content contracts", () => {
  it.each(["/pricing", "#workflow", "https://example.com/docs"])(
    "accepts safe application href %s",
    (href) => {
      expect(safeHrefSchema.parse(href)).toBe(href);
    },
  );

  it.each([
    "javascript:alert(1)",
    "//evil.example",
    "/\\evil",
    "http://example.com",
    "https://user:password@example.com",
  ])("rejects unsafe href %s", (href) => {
    expect(() => safeHrefSchema.parse(href)).toThrow();
  });

  it("parses a typed policy-bearing FAQ region", () => {
    expect(publishedRegionSchema.parse(baseRegion)).toEqual(baseRegion);
  });

  it("rejects unknown renderable fields", () => {
    expect(() =>
      publishedRegionSchema.parse({
        ...baseRegion,
        data: { ...baseRegion.data, arbitraryHtml: "<script />" },
      }),
    ).toThrow();
  });

  it("rejects unknown policy audiences", () => {
    expect(() =>
      publishedRegionSchema.parse({
        ...baseRegion,
        data: {
          ...baseRegion.data,
          claims: [{ key: "trial_days", audience: "everyone", value: 14 }],
        },
      }),
    ).toThrow();
  });

  it("bounds string claim values used in tool-visible validation issues", () => {
    expect(() =>
      publishedRegionSchema.parse({
        ...baseRegion,
        data: {
          ...baseRegion.data,
          claims: [
            {
              key: "trial_days",
              audience: "new_monthly",
              value: "x".repeat(121),
            },
          ],
        },
      }),
    ).toThrow();
  });

  it("requires useful alt text for image regions", () => {
    expect(() =>
      publishedRegionSchema.parse({
        ...baseRegion,
        kind: "image",
        key: "home.hero.image",
        data: {
          assetId: "aa000000-0000-4000-8000-000000000001",
          alt: "",
        },
        asset: {
          id: "aa000000-0000-4000-8000-000000000001",
          src: "/images/example.webp",
          mime: "image/webp",
          width: 1600,
          height: 900,
          bytes: 12000,
          sha256: "a".repeat(64),
          private: false,
          renditions: [
            {
              src: "/images/example.webp",
              width: 1600,
              height: 900,
              bytes: 12000,
              sha256: "a".repeat(64),
            },
          ],
        },
      }),
    ).toThrow();
  });
});
