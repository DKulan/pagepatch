export type AuthorToolDefinition = {
  name: string;
  title: string;
  description: string;
  endpoint: string;
  inputSchema: Record<string, unknown>;
  readOnly: boolean;
  untrustedContent: boolean;
  refreshAfter: boolean;
};

export const AUTHOR_TOOL_DEFINITIONS: readonly AuthorToolDefinition[] = [
  {
    name: "get_author_session",
    title: "Check PagePatch author access",
    description:
      "Verify that the current PagePatch browser session has the author role. Reads access state and never changes content.",
    endpoint: "/api/webmcp/author-probe",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    readOnly: true,
    untrustedContent: false,
    refreshAfter: false,
  },
  {
    name: "list_editable_regions",
    title: "List editable PagePatch regions",
    description:
      "List registered structured regions and current revision IDs for one published page. Includes protected audiences and the correct editing workflow.",
    endpoint: "/api/webmcp/list-regions",
    inputSchema: {
      type: "object",
      properties: {
        page: {
          type: "string",
          enum: ["home", "pricing", "faq"],
          description: "Published page whose editable regions should be listed.",
        },
      },
      required: ["page"],
      additionalProperties: false,
    },
    readOnly: true,
    untrustedContent: true,
    refreshAfter: false,
  },
  {
    name: "get_content_constraints",
    title: "Read PagePatch region constraints",
    description:
      "Read one region's current structured value, revision ID, editable fields, character limits, audience, and protection rules.",
    endpoint: "/api/webmcp/content-constraints",
    inputSchema: {
      type: "object",
      properties: {
        region_id: {
          type: "string",
          format: "uuid",
          description: "Stable region ID returned by list_editable_regions.",
        },
      },
      required: ["region_id"],
      additionalProperties: false,
    },
    readOnly: true,
    untrustedContent: true,
    refreshAfter: false,
  },
  {
    name: "create_changeset",
    title: "Create a PagePatch draft",
    description:
      "Create an author-owned draft changeset. This never edits the live site and cannot publish content.",
    endpoint: "/api/webmcp/changesets",
    inputSchema: {
      type: "object",
      properties: {
        title: {
          type: "string",
          minLength: 1,
          maxLength: 80,
          description: "Short author-facing name for the draft.",
        },
        summary: {
          type: "string",
          maxLength: 500,
          description: "What the draft intends to change and preserve.",
        },
      },
      required: ["title"],
      additionalProperties: false,
    },
    readOnly: false,
    untrustedContent: true,
    refreshAfter: true,
  },
  {
    name: "validate_changeset",
    title: "Validate a PagePatch draft",
    description:
      "Check a draft's schemas, current revisions, protected audiences, required claims, copy bindings, and cross-page policy consistency. A valid draft becomes ready.",
    endpoint: "/api/webmcp/validate-changeset",
    inputSchema: {
      type: "object",
      properties: {
        changeset_id: {
          type: "string",
          format: "uuid",
          description: "Owned draft changeset to validate.",
        },
      },
      required: ["changeset_id"],
      additionalProperties: false,
    },
    readOnly: false,
    untrustedContent: true,
    refreshAfter: true,
  },
  {
    name: "create_preview",
    title: "Open an exact PagePatch preview",
    description:
      "Return the private exact-render preview URL and validation manifest for an owned ready changeset. This never publishes content.",
    endpoint: "/api/webmcp/create-preview",
    inputSchema: {
      type: "object",
      properties: {
        changeset_id: {
          type: "string",
          format: "uuid",
          description: "Validated ready changeset to preview.",
        },
      },
      required: ["changeset_id"],
      additionalProperties: false,
    },
    readOnly: true,
    untrustedContent: true,
    refreshAfter: false,
  },
  {
    name: "edit_content",
    title: "Stage a structured PagePatch edit",
    description:
      "Merge a validated top-level patch into one text region in an owned draft. Requires the current revision ID and never changes or publishes live content.",
    endpoint: "/api/webmcp/edit-content",
    inputSchema: {
      type: "object",
      properties: {
        changeset_id: {
          type: "string",
          format: "uuid",
          description: "Draft changeset ID returned by create_changeset.",
        },
        region_id: {
          type: "string",
          format: "uuid",
          description: "Stable region ID to edit.",
        },
        expected_revision_id: {
          type: "string",
          format: "uuid",
          description: "Current immutable revision ID returned by a read tool.",
        },
        expected_item_version: {
          type: "integer",
          minimum: 1,
          description:
            "Draft item version returned by the prior edit; omit for the first edit.",
        },
        patch: {
          type: "object",
          minProperties: 1,
          maxProperties: 20,
          description:
            "Top-level structured fields to merge. Nested objects must be supplied whole.",
          additionalProperties: true,
        },
      },
      required: [
        "changeset_id",
        "region_id",
        "expected_revision_id",
        "patch",
      ],
      additionalProperties: false,
    },
    readOnly: false,
    untrustedContent: true,
    refreshAfter: true,
  },
] as const;
