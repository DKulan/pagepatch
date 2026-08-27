import "server-only";

import {
  contentConstraintsSchema,
  contentRegionKindSchema,
  pageSlugSchema,
  parseRegionData,
} from "@/lib/content/contracts";
import { applyValidatedRegionPatch } from "@/lib/content/validate-edit";
import type {
  CreateChangesetInput,
  EditContentInput,
  GetChangesetStatusInput,
  GetContentConstraintsInput,
  ListEditableRegionsInput,
} from "@/lib/changesets/contracts";
import { threeWayRebaseTopLevel } from "@/lib/changesets/three-way-rebase";
import { createAdminClient } from "@/lib/supabase/admin";
import { WebMcpServiceError } from "@/lib/webmcp/errors";
import { boundToolResult } from "@/lib/webmcp/result-budget";
import type { Json } from "@/types/database";

function internalFailure(message: string, cause: unknown): never {
  throw new WebMcpServiceError("INTERNAL_ERROR", message, { cause });
}

function summarizeData(data: unknown) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return "";
  const record = data as Record<string, unknown>;
  const candidateKeys = [
    "heading",
    "question",
    "name",
    "label",
    "trialLine",
    "alt",
  ];

  for (const key of candidateKeys) {
    const value = record[key];
    if (typeof value === "string") {
      return value.length > 72 ? `${value.slice(0, 69)}…` : value;
    }
  }

  return "Structured region";
}

export async function listEditableRegions(
  input: ListEditableRegionsInput,
) {
  const page = pageSlugSchema.parse(input.page);
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("published_content")
    .select(
      "region_id, region_key, kind, revision_id, audience_tags, constraints, data, region_sort_order, is_editable",
    )
    .eq("page_slug", page)
    .eq("is_editable", true)
    .order("region_sort_order", { ascending: true });

  if (error) internalFailure("Could not list editable regions", error);

  return {
    ok: true,
    page,
    regions: (data ?? []).map((row) => {
      const kind = contentRegionKindSchema.parse(row.kind);
      const constraints = contentConstraintsSchema.parse(row.constraints);
      const currentData = parseRegionData(kind, row.data);

      return {
        id: row.region_id,
        key: row.region_key,
        kind,
        revision_id: row.revision_id,
        audiences: row.audience_tags ?? [],
        protected: constraints.protectedAudience ?? false,
        edit_with: kind === "image" ? "image_replacement" : "edit_content",
        snippet: summarizeData(currentData),
      };
    }),
  };
}

export async function getContentConstraints(
  input: GetContentConstraintsInput,
) {
  const admin = createAdminClient();
  const { data: row, error } = await admin
    .from("published_content")
    .select(
      "page_slug, region_id, region_key, kind, revision_id, audience_tags, constraints, data, is_editable",
    )
    .eq("region_id", input.region_id)
    .maybeSingle();

  if (error) internalFailure("Could not read content constraints", error);
  if (!row) {
    throw new WebMcpServiceError("NOT_FOUND", "Content region not found");
  }

  const kind = contentRegionKindSchema.parse(row.kind);

  return {
    ok: true,
    page: pageSlugSchema.parse(row.page_slug),
    region: {
      id: row.region_id,
      key: row.region_key,
      kind,
      revision_id: row.revision_id,
      audiences: row.audience_tags ?? [],
      editable: row.is_editable,
      constraints: contentConstraintsSchema.parse(row.constraints),
      current_value: parseRegionData(kind, row.data),
    },
  };
}

export async function createChangeset(
  authorId: string,
  input: CreateChangesetInput,
) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("changesets")
    .insert({
      owner_id: authorId,
      title: input.title,
      summary: input.summary,
      status: "draft",
    })
    .select("id, status, title, summary, created_at")
    .single();

  if (error || !data) internalFailure("Could not create changeset", error);

  return {
    ok: true,
    changeset: {
      id: data.id,
      status: data.status,
      title: data.title,
      summary: data.summary,
      created_at: data.created_at,
    },
  };
}

export async function editContent(
  authorId: string,
  input: EditContentInput,
) {
  const admin = createAdminClient();
  const { data: changeset, error: changesetError } = await admin
    .from("changesets")
    .select("id, status, draft_version")
    .eq("id", input.changeset_id)
    .eq("owner_id", authorId)
    .maybeSingle();

  if (changesetError) internalFailure("Could not read changeset", changesetError);
  if (!changeset) {
    throw new WebMcpServiceError("NOT_FOUND", "Changeset not found");
  }
  if (changeset.status !== "draft") {
    throw new WebMcpServiceError(
      "INVALID_STATE",
      `Changeset is ${changeset.status}, not draft`,
    );
  }

  const { data: region, error: regionError } = await admin
    .from("published_content")
    .select(
      "region_id, region_key, kind, revision_id, constraints, data, is_editable",
    )
    .eq("region_id", input.region_id)
    .maybeSingle();

  if (regionError) internalFailure("Could not read content region", regionError);
  if (!region) {
    throw new WebMcpServiceError("NOT_FOUND", "Content region not found");
  }
  if (!region.is_editable) {
    throw new WebMcpServiceError(
      "INVALID_INPUT",
      "Content region is not registered as editable",
    );
  }
  if (region.revision_id !== input.expected_revision_id) {
    throw new WebMcpServiceError(
      "REVISION_CONFLICT",
      "Published content changed; refresh the region before editing",
    );
  }

  const { data: existingItem, error: itemError } = await admin
    .from("changeset_items")
    .select("id, base_revision_id, proposed_data, item_version")
    .eq("changeset_id", input.changeset_id)
    .eq("region_id", input.region_id)
    .maybeSingle();

  if (itemError) internalFailure("Could not read draft item", itemError);
  if (
    existingItem &&
    input.expected_item_version !== existingItem.item_version
  ) {
    throw new WebMcpServiceError(
      "REVISION_CONFLICT",
      `Draft item changed; retry with expected_item_version ${existingItem.item_version}`,
    );
  }
  if (!existingItem && input.expected_item_version !== undefined) {
    throw new WebMcpServiceError(
      "REVISION_CONFLICT",
      "Draft item does not exist yet; omit expected_item_version",
    );
  }

  const rebased = Boolean(
    existingItem &&
      existingItem.base_revision_id !== input.expected_revision_id,
  );
  const kind = contentRegionKindSchema.parse(region.kind);
  let patchBase = existingItem?.proposed_data ?? region.data;
  let preservedDraftFields: string[] = [];
  let preservedLiveFields: string[] = [];

  if (rebased && existingItem) {
    const { data: oldBase, error: oldBaseError } = await admin
      .from("content_revisions")
      .select("data")
      .eq("id", existingItem.base_revision_id)
      .eq("region_id", input.region_id)
      .maybeSingle();
    if (oldBaseError) internalFailure("Could not read stale base revision", oldBaseError);
    if (!oldBase) {
      throw new WebMcpServiceError(
        "REVISION_CONFLICT",
        "The stale base revision is unavailable for a safe rebase",
      );
    }

    const rebase = threeWayRebaseTopLevel({
      base: parseRegionData(kind, oldBase.data) as Record<string, unknown>,
      proposed: parseRegionData(
        kind,
        existingItem.proposed_data,
      ) as Record<string, unknown>,
      current: parseRegionData(kind, region.data) as Record<string, unknown>,
      explicitlyPatchedFields: new Set(Object.keys(input.patch)),
    });
    if (rebase.conflicts.length > 0) {
      throw new WebMcpServiceError(
        "REVISION_CONFLICT",
        `Live and draft both changed ${rebase.conflicts.join(", ")}; include those fields explicitly to resolve`,
      );
    }
    patchBase = rebase.merged as Json;
    preservedDraftFields = rebase.preservedDraftFields;
    preservedLiveFields = rebase.preservedLiveFields;
  }

  const proposedData = applyValidatedRegionPatch({
    kind,
    currentData: patchBase,
    patch: input.patch,
    constraints: contentConstraintsSchema.parse(region.constraints),
  });

  const { data: staged, error: stageError } = await admin
    .rpc("stage_changeset_item", {
      p_changeset_id: input.changeset_id,
      p_owner_id: authorId,
      p_expected_draft_version: changeset.draft_version,
      p_region_id: input.region_id,
      p_base_revision_id: input.expected_revision_id,
      p_expected_item_version: input.expected_item_version ?? 0,
      p_proposed_data: proposedData as Json,
    })
    .single();

  if (stageError) {
    if (stageError.code === "PT409") {
      throw new WebMcpServiceError(
        "REVISION_CONFLICT",
        "Draft or published content changed during this edit; retry from the latest state",
        { cause: stageError },
      );
    }
    if (stageError.code === "PT404") {
      throw new WebMcpServiceError("NOT_FOUND", "Changeset or region not found", {
        cause: stageError,
      });
    }
    if (stageError.code === "PT412") {
      throw new WebMcpServiceError("INVALID_STATE", "Changeset is no longer draft", {
        cause: stageError,
      });
    }
    if (stageError.code === "PT422") {
      throw new WebMcpServiceError(
        stageError.message.includes("protected")
          ? "PROTECTED_REGION"
          : "INVALID_INPUT",
        stageError.message,
        { cause: stageError },
      );
    }
    internalFailure("Could not persist draft edit", stageError);
  }
  if (!staged) internalFailure("Draft transaction returned no result", null);

  return {
    ok: true,
    changeset_id: input.changeset_id,
    status: "draft" as const,
    changeset_version: staged.draft_version,
    region: {
      id: region.region_id,
      key: region.region_key,
      base_revision_id: input.expected_revision_id,
      item_version: staged.item_version,
      rebased,
      preserved_draft_fields: preservedDraftFields,
      preserved_live_fields: preservedLiveFields,
      changed_fields: Object.keys(input.patch).sort(),
    },
  };
}

export async function getChangesetStatus(
  authorId: string,
  input: GetChangesetStatusInput,
) {
  const admin = createAdminClient();
  const { data: changeset, error } = await admin
    .from("changesets")
    .select(
      "id, title, status, draft_version, validation_result, updated_at, published_at, rejected_at, restores_changeset_id",
    )
    .eq("id", input.changeset_id)
    .eq("owner_id", authorId)
    .maybeSingle();
  if (error) internalFailure("Could not read changeset status", error);
  if (!changeset) {
    throw new WebMcpServiceError("NOT_FOUND", "Changeset not found");
  }

  const { data: items, error: itemError } = await admin
    .from("changeset_items")
    .select("region_id, base_revision_id, item_version")
    .eq("changeset_id", changeset.id)
    .order("updated_at");
  if (itemError) internalFailure("Could not read changeset items", itemError);
  const regionIds = (items ?? []).map((item) => item.region_id);
  const { data: regions, error: regionError } =
    regionIds.length > 0
      ? await admin
          .from("content_regions")
          .select("id, region_key")
          .in("id", regionIds)
      : { data: [], error: null };
  if (regionError) internalFailure("Could not read changed regions", regionError);
  const keyById = new Map((regions ?? []).map((region) => [region.id, region.region_key]));
  const changedRegions = (items ?? [])
    .map((item) => ({
      id: item.region_id,
      key: (keyById.get(item.region_id) ?? item.region_id).slice(0, 64),
      base_revision_id: item.base_revision_id,
      item_version: item.item_version,
    }))
    .sort((left, right) => left.key.localeCompare(right.key));

  const validation =
    changeset.validation_result &&
    typeof changeset.validation_result === "object" &&
    !Array.isArray(changeset.validation_result)
      ? (changeset.validation_result as Record<string, Json | undefined>)
      : null;
  const issues = Array.isArray(validation?.issues)
    ? validation.issues.slice(0, 3)
    : [];
  const reviewUrl =
    changeset.status === "ready" ||
    changeset.status === "published" ||
    changeset.status === "rejected"
      ? `/preview/${changeset.id}`
      : null;

  const response = {
    ok: true,
    changeset: {
      id: changeset.id,
      title: changeset.title,
      status: changeset.status,
      draft_version: changeset.draft_version,
      changed_region_count: changedRegions.length,
      changed_regions: changedRegions.slice(0, 4),
      validation: validation
        ? {
            valid: validation.valid ?? false,
            manifest_hash: validation.manifest_hash ?? null,
            issue_count:
              typeof validation.issue_count === "number"
                ? validation.issue_count
                : issues.length,
            issues,
          }
        : null,
      review_url: reviewUrl,
      restores_changeset_id: changeset.restores_changeset_id,
      updated_at: changeset.updated_at,
      published_at: changeset.published_at,
      rejected_at: changeset.rejected_at,
    },
  };

  return boundToolResult(response, (value) => ({
    ok: true,
    changeset: {
      id: value.changeset.id,
      title: value.changeset.title.slice(0, 60),
      status: value.changeset.status,
      draft_version: value.changeset.draft_version,
      changed_region_count: value.changeset.changed_region_count,
      validation: value.changeset.validation
        ? {
            valid: value.changeset.validation.valid,
            manifest_hash: value.changeset.validation.manifest_hash,
            issue_count: value.changeset.validation.issue_count,
          }
        : null,
      review_url: value.changeset.review_url,
      truncated: true,
    },
  }));
}

export async function listAuthorChangesets(authorId: string) {
  const admin = createAdminClient();
  const { data: changesets, error } = await admin
    .from("changesets")
    .select(
      "id, title, summary, status, draft_version, validation_result, created_at, updated_at, published_at, rejected_at, restores_changeset_id",
    )
    .eq("owner_id", authorId)
    .order("updated_at", { ascending: false });

  if (error) internalFailure("Could not list changesets", error);
  if (!changesets || changesets.length === 0) return [];

  const ids = changesets.map((changeset) => changeset.id);
  const { data: items, error: itemError } = await admin
    .from("changeset_items")
    .select("changeset_id")
    .in("changeset_id", ids);

  if (itemError) internalFailure("Could not count changeset items", itemError);
  const itemCounts = new Map<string, number>();
  for (const item of items ?? []) {
    itemCounts.set(
      item.changeset_id,
      (itemCounts.get(item.changeset_id) ?? 0) + 1,
    );
  }

  return changesets.map((changeset) => ({
    ...changeset,
    itemCount: itemCounts.get(changeset.id) ?? 0,
  }));
}
