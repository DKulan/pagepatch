import { describe, expect, it } from "vitest";

import { mapPublishedPage } from "@/lib/content/map-published-content";

const row = {
  page_id: "22222222-2222-4222-8222-222222222222",
  page_slug: "pricing",
  page_title: "Pricing",
  nav_label: "Pricing",
  page_sort_order: 20,
  region_id: "22000000-0000-4000-8000-000000000001",
  region_key: "pricing.intro",
  label: "Pricing intro",
  kind: "section_intro",
  schema_version: 1,
  constraints: {
    editableFields: ["eyebrow", "heading", "body"],
  },
  audience_tags: [],
  region_sort_order: 10,
  is_editable: true,
  revision_id: "22900000-0000-4000-8000-000000000001",
  revision_number: 1,
  data: {
    eyebrow: "Simple",
    heading: "Choose a plan",
    body: "Start monthly or roll out annually.",
  },
  change_note: "Initial",
  revision_created_at: "2026-08-27T00:00:00Z",
};

describe("mapPublishedPage", () => {
  it("maps validated view rows into a component-ready page", () => {
    expect(mapPublishedPage([row], [])).toMatchObject({
      slug: "pricing",
      regions: [
        {
          key: "pricing.intro",
          kind: "section_intro",
          data: { heading: "Choose a plan" },
        },
      ],
    });
  });

  it("returns null for a missing page", () => {
    expect(mapPublishedPage([], [])).toBeNull();
  });

  it("rejects duplicate region keys", () => {
    expect(() =>
      mapPublishedPage(
        [row, { ...row, region_id: "22000000-0000-4000-8000-000000000009" }],
        [],
      ),
    ).toThrow("Duplicate published region key");
  });

  it("rejects malformed stored JSON instead of rendering it", () => {
    expect(() =>
      mapPublishedPage([{ ...row, data: { heading: "Missing required fields" } }], []),
    ).toThrow();
  });
});
