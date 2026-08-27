import { z } from "zod";

import {
  contentRegionKindSchema,
  pageSlugSchema,
  publishedAssetSchema,
  publishedPageSchema,
  publishedRegionSchema,
  type PublishedAsset,
  type PublishedPage,
} from "@/lib/content/contracts";

const publishedContentRowSchema = z
  .object({
    page_id: z.uuid(),
    page_slug: pageSlugSchema,
    page_title: z.string().min(1),
    nav_label: z.string().min(1),
    page_sort_order: z.number().int(),
    region_id: z.uuid(),
    region_key: z.string().min(1),
    label: z.string().min(1),
    kind: contentRegionKindSchema,
    schema_version: z.number().int().positive(),
    constraints: z.unknown(),
    audience_tags: z.array(z.string()),
    region_sort_order: z.number().int(),
    is_editable: z.boolean(),
    revision_id: z.uuid(),
    revision_number: z.number().int().positive(),
    data: z.unknown(),
    change_note: z.string(),
    revision_created_at: z.string(),
  })
  .strict();

const assetRowSchema = z
  .object({
    id: z.uuid(),
    owner_id: z.uuid().nullable(),
    objects_deleted_at: z.string().nullable(),
    storage_path: z.string().min(1),
    delivery_path: z.string().min(1),
    mime: z.enum(["image/jpeg", "image/png", "image/webp"]),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    bytes: z.number().int().positive(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    renditions: z.unknown(),
    lifecycle: z.enum(["draft", "published"]),
    created_at: z.string(),
  })
  .strict();

const imageReferenceSchema = z
  .object({
    assetId: z.uuid(),
  })
  .passthrough();

export function collectPublishedAssetIds(rows: readonly unknown[]) {
  const assetIds = new Set<string>();

  for (const rawRow of rows) {
    const row = publishedContentRowSchema.parse(rawRow);
    if (row.kind === "image") {
      assetIds.add(imageReferenceSchema.parse(row.data).assetId);
    }
  }

  return [...assetIds];
}

export function mapPublishedAsset(rawAsset: unknown): PublishedAsset {
  const asset = assetRowSchema.parse(rawAsset);

  return publishedAssetSchema.parse({
    id: asset.id,
    src: asset.delivery_path,
    mime: asset.mime,
    width: asset.width,
    height: asset.height,
    bytes: asset.bytes,
    sha256: asset.sha256,
    renditions: asset.renditions,
    private: asset.lifecycle === "draft",
  });
}

export function mapPublishedPage(
  rawRows: readonly unknown[],
  rawAssets: readonly unknown[],
): PublishedPage | null {
  if (rawRows.length === 0) return null;

  const rows = rawRows.map((row) => publishedContentRowSchema.parse(row));
  const assets = new Map(
    rawAssets.map((rawAsset) => {
      const asset = mapPublishedAsset(rawAsset);
      return [asset.id, asset] as const;
    }),
  );
  const first = rows[0];
  const keys = new Set<string>();

  const regions = rows
    .map((row) => {
      if (
        row.page_id !== first.page_id ||
        row.page_slug !== first.page_slug ||
        row.page_title !== first.page_title ||
        row.nav_label !== first.nav_label ||
        row.page_sort_order !== first.page_sort_order
      ) {
        throw new Error("Published content rows contain mixed page metadata");
      }

      if (keys.has(row.region_key)) {
        throw new Error(`Duplicate published region key: ${row.region_key}`);
      }
      keys.add(row.region_key);

      const base = {
        id: row.region_id,
        key: row.region_key,
        label: row.label,
        kind: row.kind,
        schemaVersion: row.schema_version,
        constraints: row.constraints,
        audienceTags: row.audience_tags,
        sortOrder: row.region_sort_order,
        editable: row.is_editable,
        revisionId: row.revision_id,
        revisionNumber: row.revision_number,
        data: row.data,
      };

      if (row.kind !== "image") {
        return publishedRegionSchema.parse(base);
      }

      const { assetId } = imageReferenceSchema.parse(row.data);
      const asset = assets.get(assetId);
      if (!asset) {
        throw new Error(
          `Published image region ${row.region_key} references unavailable asset ${assetId}`,
        );
      }

      return publishedRegionSchema.parse({ ...base, asset });
    })
    .sort((left, right) => left.sortOrder - right.sortOrder);

  return publishedPageSchema.parse({
    id: first.page_id,
    slug: first.page_slug,
    title: first.page_title,
    navLabel: first.nav_label,
    sortOrder: first.page_sort_order,
    regions,
  });
}
