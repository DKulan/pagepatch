import { describe, expect, it } from "vitest";

import { AUTHOR_TOOL_DEFINITIONS } from "@/lib/webmcp/tool-definitions";

describe("author tool definitions", () => {
  it("exposes the exact implemented draft-only catalog", () => {
    expect(AUTHOR_TOOL_DEFINITIONS.map((tool) => tool.name).sort()).toEqual([
      "analyze_image_candidate",
      "create_changeset",
      "create_preview",
      "edit_content",
      "get_author_session",
      "get_changeset_status",
      "get_content_constraints",
      "inspect_image_slot",
      "list_editable_regions",
      "prepare_image_upload",
      "resolve_image_proposal",
      "validate_changeset",
    ]);
    expect(AUTHOR_TOOL_DEFINITIONS.some((tool) => tool.name.includes("publish"))).toBe(
      false,
    );
  });

  it("stays inside current WebMCP metadata budgets", () => {
    for (const tool of AUTHOR_TOOL_DEFINITIONS) {
      expect(tool.name.length).toBeLessThanOrEqual(30);
      expect(tool.description.length).toBeLessThanOrEqual(500);
    }
  });

  it("marks only read operations as read-only", () => {
    expect(
      AUTHOR_TOOL_DEFINITIONS.filter((tool) => tool.readOnly).map(
        (tool) => tool.name,
      ),
    ).toEqual([
      "get_author_session",
      "list_editable_regions",
      "get_content_constraints",
      "inspect_image_slot",
      "analyze_image_candidate",
      "get_changeset_status",
      "create_preview",
    ]);
  });
});
