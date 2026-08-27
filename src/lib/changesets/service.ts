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
  GetContentConstraintsInput,
  ListEditableRegionsInput,
} from "@/lib/changesets/contracts";
import { createAdminClient } from "@/lib/supabase/admin";
import { WebMcpServiceError } from "@/lib/webmcp/errors";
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
    .select("id, status")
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
    existingItem.base_revision_id !== input.expected_revision_id
  ) {
    throw new WebMcpServiceError(
      "REVISION_CONFLICT",
      "Draft is based on a different published revision",
    );
  }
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

  const kind = contentRegionKindSchema.parse(region.kind);
  const proposedData = applyValidatedRegionPatch({
    kind,
    currentData: existingItem?.proposed_data ?? region.data,
    patch: input.patch,
    constraints: contentConstraintsSchema.parse(region.constraints),
  });

  let itemVersion: number;

  if (existingItem) {
    const nextVersion = existingItem.item_version + 1;
    const { data: updatedItem, error: updateError } = await admin
      .from("changeset_items")
      .update({
        proposed_data: proposedData as Json,
        item_version: nextVersion,
      })
      .eq("id", existingItem.id)
      .eq("item_version", existingItem.item_version)
      .select("item_version")
      .maybeSingle();

    if (updateError) internalFailure("Could not persist draft edit", updateError);
    if (!updatedItem) {
      throw new WebMcpServiceError(
        "REVISION_CONFLICT",
        "Draft item changed during this edit; read the latest item version",
      );
    }
    itemVersion = updatedItem.item_version;
  } else {
    const { data: insertedItem, error: insertError } = await admin
      .from("changeset_items")
      .insert({
        changeset_id: input.changeset_id,
        region_id: input.region_id,
        base_revision_id: input.expected_revision_id,
        proposed_data: proposedData as Json,
        item_version: 1,
      })
      .select("item_version")
      .single();

    if (insertError?.code === "23505") {
      throw new WebMcpServiceError(
        "REVISION_CONFLICT",
        "Draft item was created concurrently; retry with its item version",
      );
    }
    if (insertError || !insertedItem) {
      internalFailure("Could not persist draft edit", insertError);
    }
    itemVersion = insertedItem.item_version;
  }

  const { error: touchError } = await admin
    .from("changesets")
    .update({ validation_result: null, validated_at: null })
    .eq("id", input.changeset_id)
    .eq("owner_id", authorId)
    .eq("status", "draft");

  if (touchError) internalFailure("Could not update changeset", touchError);

  return {
    ok: true,
    changeset_id: input.changeset_id,
    status: "draft" as const,
    region: {
      id: region.region_id,
      key: region.region_key,
      base_revision_id: input.expected_revision_id,
      item_version: itemVersion,
      changed_fields: Object.keys(input.patch).sort(),
    },
  };
}

export async function listAuthorChangesets(authorId: string) {
  const admin = createAdminClient();
  const { data: changesets, error } = await admin
    .from("changesets")
    .select("id, title, summary, status, created_at, updated_at")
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
