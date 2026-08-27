import "server-only";

import { z } from "zod";

import {
  pageSlugSchema,
  parseRegionData,
  publishedRegionSchema,
  type PageSlug,
  type ResolvedPage,
} from "@/lib/content/contracts";
import { mapPublishedAsset } from "@/lib/content/map-published-content";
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

async function getOwnedChangeset(authorId: string, changesetId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("changesets")
    .select(
      "id, owner_id, title, summary, status, draft_version, validation_result, validated_at, updated_at, published_at, rejected_at, restores_changeset_id",
    )
    .eq("id", changesetId)
    .eq("owner_id", authorId)
    .maybeSingle();

  if (error) internalFailure("Could not read changeset", error);
  if (!data) throw new WebMcpServiceError("NOT_FOUND", "Changeset not found");
  return { admin, changeset: data };
}

async function assertReadyBasesCurrent(
  admin: ReturnType<typeof createAdminClient>,
  changesetId: string,
) {
  const { data: items, error: itemError } = await admin
    .from("changeset_items")
    .select("region_id, base_revision_id")
    .eq("changeset_id", changesetId);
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
}

async function requireOwnedReadyChangeset(authorId: string, changesetId: string) {
  const { admin, changeset } = await getOwnedChangeset(authorId, changesetId);
  if (changeset.status !== "ready") {
    throw new WebMcpServiceError(
      "INVALID_STATE",
      "Only a validated ready changeset has an exact preview",
    );
  }
  await assertReadyBasesCurrent(admin, changeset.id);

  return {
    admin,
    changeset: { ...changeset, status: "ready" as const },
  };
}

export async function getChangesetReview(
  authorId: string,
  changesetId: string,
) {
  const { admin, changeset } = await getOwnedChangeset(authorId, changesetId);
  if (
    changeset.status !== "ready" &&
    changeset.status !== "published" &&
    changeset.status !== "rejected"
  ) {
    throw new WebMcpServiceError(
      "INVALID_STATE",
      "Changeset does not have a review or decision receipt",
    );
  }
  if (changeset.status === "ready") {
    await assertReadyBasesCurrent(admin, changeset.id);
  }
  const { data: items, error: itemsError } = await admin
    .from("changeset_items")
    .select("region_id, base_revision_id, proposed_data, item_version")
    .eq("changeset_id", changeset.id)
    .order("updated_at", { ascending: true });

  if (itemsError) internalFailure("Could not read preview items", itemsError);
  const regionIds = (items ?? []).map((item) => item.region_id);
  const { data: regions, error: regionsError } = await admin
    .from("content_regions")
    .select("id, page_id, region_key, kind, sort_order")
    .in("id", regionIds)
    .order("sort_order");

  if (regionsError) internalFailure("Could not read preview regions", regionsError);
  const pageIds = [...new Set((regions ?? []).map((region) => region.page_id))];
  const { data: pages, error: pagesError } = await admin
    .from("pages")
    .select("id, slug")
    .in("id", pageIds);
  if (pagesError) internalFailure("Could not read preview pages", pagesError);
  const pageSlugById = new Map((pages ?? []).map((page) => [page.id, page.slug]));
  const baseRevisionIds = (items ?? []).map((item) => item.base_revision_id);
  const { data: baseRevisions, error: baseError } = await admin
    .from("content_revisions")
    .select("id, data")
    .in("id", baseRevisionIds);
  if (baseError) internalFailure("Could not read base revisions", baseError);

  const baseDataById = new Map(
    (baseRevisions ?? []).map((revision) => [revision.id, revision.data]),
  );
  const itemByRegion = new Map((items ?? []).map((item) => [item.region_id, item]));
  const pageOrder = { home: 0, pricing: 1, faq: 2 } as const;
  const diffs = (regions ?? []).map((region) => {
    const pageSlug = pageSlugById.get(region.page_id);
    if (!pageSlug) internalFailure("Preview page metadata is missing", region);
    const item = itemByRegion.get(region.id);
    if (!item) internalFailure("Preview item is missing", region);
    const baseData = baseDataById.get(item.base_revision_id);
    if (!baseData) internalFailure("Preview base revision is missing", item);
    const before = baseData as Record<string, unknown>;
    const after = item.proposed_data as Record<string, unknown>;
    const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])]
      .filter((field) => !equalJson(before[field], after[field]))
      .sort()
      .map((field) => ({ field, before: before[field], after: after[field] }));

    return {
      page: pageSlugSchema.parse(pageSlug),
      region_id: region.id,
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

  // Recheck actionable previews after assembling the diff so a concurrent
  // publication cannot return a review built across two base-revision states.
  if (changeset.status === "ready") {
    await assertReadyBasesCurrent(admin, changesetId);
  }

  const parsedValidation = readyValidationSchema.safeParse(
    changeset.validation_result,
  );

  return {
    id: changeset.id,
    title: changeset.title,
    summary: changeset.summary,
    status: changeset.status,
    draftVersion: changeset.draft_version,
    validatedAt: changeset.validated_at,
    updatedAt: changeset.updated_at,
    publishedAt: changeset.published_at,
    rejectedAt: changeset.rejected_at,
    restoresChangesetId: changeset.restores_changeset_id,
    validation: parsedValidation.success ? parsedValidation.data : null,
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
  const draftAssetIds = published.regions.flatMap((region) => {
    const proposed = overlay.get(region.id);
    if (!proposed || region.kind !== "image") return [];
    return [parseRegionData("image", proposed).assetId];
  });
  const { data: draftAssets, error: assetError } =
    draftAssetIds.length > 0
      ? await admin.from("assets").select("*").in("id", draftAssetIds)
      : { data: [], error: null };
  if (assetError) internalFailure("Could not read preview image assets", assetError);
  const draftAssetById = new Map(
    (draftAssets ?? []).map((asset) => {
      const mapped = mapPublishedAsset(asset);
      return [mapped.id, mapped] as const;
    }),
  );

  const regions = published.regions.map((region) => {
    const proposed = overlay.get(region.id);
    if (!proposed) return region;
    const proposedData = parseRegionData(region.kind, proposed);

    if (region.kind === "image") {
      const imageData = parseRegionData("image", proposedData);
      const asset = draftAssetById.get(imageData.assetId);
      if (!asset) {
        throw new WebMcpServiceError(
          "NOT_FOUND",
          "Draft image asset is unavailable",
        );
      }
      return publishedRegionSchema.parse({
        ...region,
        data: imageData,
        asset,
      });
    }

    return publishedRegionSchema.parse({
      ...region,
      data: proposedData,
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
