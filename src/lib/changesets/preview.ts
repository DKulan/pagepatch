import "server-only";

import { z } from "zod";

import {
  pageSlugSchema,
  parseRegionData,
  publishedRegionSchema,
  type PageSlug,
  type ResolvedPage,
} from "@/lib/content/contracts";
import { getPublishedPage } from "@/lib/content/repository";
import type { CreatePreviewInput } from "@/lib/changesets/contracts";
import { createAdminClient } from "@/lib/supabase/admin";
import { WebMcpServiceError } from "@/lib/webmcp/errors";

const readyValidationSchema = z
  .object({
    valid: z.literal(true),
    checked_at: z.string(),
    changed_region_count: z.number().int().positive(),
    manifest_hash: z.string().regex(/^[a-f0-9]{64}$/),
    issues: z.array(z.unknown()),
  })
  .passthrough();

function internalFailure(message: string, cause: unknown): never {
  throw new WebMcpServiceError("INTERNAL_ERROR", message, { cause });
}

function equalJson(left: unknown, right: unknown) {
  return JSON.stringify(left) === JSON.stringify(right);
}

export async function createPreview(
  authorId: string,
  input: CreatePreviewInput,
) {
  const { changeset } = await requireOwnedReadyChangeset(
    authorId,
    input.changeset_id,
  );
  const readyValidation = readyValidationSchema.parse(changeset.validation_result);

  return {
    ok: true,
    changeset_id: changeset.id,
    status: changeset.status,
    changed_region_count: readyValidation.changed_region_count,
    manifest_hash: readyValidation.manifest_hash,
    preview_url: `/preview/${changeset.id}`,
  };
}

async function requireOwnedReadyChangeset(authorId: string, changesetId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("changesets")
    .select(
      "id, owner_id, title, summary, status, validation_result, validated_at, updated_at",
    )
    .eq("id", changesetId)
    .eq("owner_id", authorId)
    .maybeSingle();

  if (error) internalFailure("Could not read changeset", error);
  if (!data) throw new WebMcpServiceError("NOT_FOUND", "Changeset not found");
  if (data.status !== "ready") {
    throw new WebMcpServiceError(
      "INVALID_STATE",
      "Only a validated ready changeset has an exact preview",
    );
  }

  const { data: items, error: itemError } = await admin
    .from("changeset_items")
    .select("region_id, base_revision_id")
    .eq("changeset_id", data.id);
  if (itemError) internalFailure("Could not verify preview revisions", itemError);

  const regionIds = (items ?? []).map((item) => item.region_id);
  const { data: currentRows, error: currentError } = await admin
    .from("published_content")
    .select("region_id, revision_id")
    .in("region_id", regionIds);
  if (currentError) internalFailure("Could not verify published revisions", currentError);

  const currentByRegion = new Map(
    (currentRows ?? []).map((row) => [row.region_id, row.revision_id]),
  );
  for (const item of items ?? []) {
    if (currentByRegion.get(item.region_id) !== item.base_revision_id) {
      throw new WebMcpServiceError(
        "REVISION_CONFLICT",
        "Published content changed after validation; preview must be rebuilt",
      );
    }
  }

  return {
    admin,
    changeset: { ...data, status: "ready" as const },
  };
}

export async function getChangesetReview(
  authorId: string,
  changesetId: string,
) {
  const { admin, changeset } = await requireOwnedReadyChangeset(
    authorId,
    changesetId,
  );
  const { data: items, error: itemsError } = await admin
    .from("changeset_items")
    .select("region_id, base_revision_id, proposed_data, item_version")
    .eq("changeset_id", changeset.id)
    .order("updated_at", { ascending: true });

  if (itemsError) internalFailure("Could not read preview items", itemsError);
  const regionIds = (items ?? []).map((item) => item.region_id);
  const { data: regions, error: regionsError } = await admin
    .from("published_content")
    .select(
      "page_slug, region_id, region_key, kind, revision_id, data, region_sort_order",
    )
    .in("region_id", regionIds)
    .order("page_slug")
    .order("region_sort_order");

  if (regionsError) internalFailure("Could not read preview regions", regionsError);
  const itemByRegion = new Map((items ?? []).map((item) => [item.region_id, item]));
  const pageOrder = { home: 0, pricing: 1, faq: 2 } as const;
  const diffs = (regions ?? []).map((region) => {
    if (!region.region_id || !region.region_key || !region.page_slug) {
      internalFailure("Preview region is incomplete", region);
    }
    const item = itemByRegion.get(region.region_id);
    if (!item) internalFailure("Preview item is missing", region);
    const before = region.data as Record<string, unknown>;
    const after = item.proposed_data as Record<string, unknown>;
    const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])]
      .filter((field) => !equalJson(before[field], after[field]))
      .sort()
      .map((field) => ({ field, before: before[field], after: after[field] }));

    return {
      page: pageSlugSchema.parse(region.page_slug),
      region_id: region.region_id,
      region_key: region.region_key,
      kind: region.kind,
      base_revision_id: item.base_revision_id,
      item_version: item.item_version,
      fields,
    };
  });
  diffs.sort(
    (left, right) =>
      pageOrder[left.page] - pageOrder[right.page] ||
      left.region_key.localeCompare(right.region_key),
  );

  // Recheck after assembling the diff so a concurrent publication cannot
  // return a review built across two base-revision states.
  await requireOwnedReadyChangeset(authorId, changesetId);

  return {
    id: changeset.id,
    title: changeset.title,
    summary: changeset.summary,
    status: changeset.status,
    validatedAt: changeset.validated_at,
    updatedAt: changeset.updated_at,
    validation: readyValidationSchema.parse(changeset.validation_result),
    pages: [...new Set(diffs.map((diff) => diff.page))],
    diffs,
  };
}

export async function resolveChangesetPage(
  authorId: string,
  changesetId: string,
  requestedSlug: PageSlug,
): Promise<ResolvedPage | null> {
  const slug = pageSlugSchema.parse(requestedSlug);
  const { admin } = await requireOwnedReadyChangeset(authorId, changesetId);
  const published = await getPublishedPage(slug);
  if (!published) return null;

  const regionIds = published.regions.map((region) => region.id);
  const { data: items, error } = await admin
    .from("changeset_items")
    .select("region_id, proposed_data")
    .eq("changeset_id", changesetId)
    .in("region_id", regionIds);

  if (error) internalFailure("Could not read preview overlay", error);
  const overlay = new Map((items ?? []).map((item) => [item.region_id, item.proposed_data]));
  const regions = published.regions.map((region) => {
    const proposed = overlay.get(region.id);
    if (!proposed) return region;

    return publishedRegionSchema.parse({
      ...region,
      data: parseRegionData(region.kind, proposed),
    });
  });

  // Recheck after resolving published content and before returning the frame.
  await requireOwnedReadyChangeset(authorId, changesetId);

  return {
    ...published,
    regions,
    source: "changeset",
    changesetId,
    regionsByKey: new Map(regions.map((region) => [region.key, region])),
  };
}
