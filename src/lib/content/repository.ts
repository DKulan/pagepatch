import "server-only";

import { z } from "zod";

import { pageSlugSchema, type PageSlug, type PublishedPage } from "@/lib/content/contracts";
import {
  collectPublishedAssetIds,
  mapPublishedPage,
} from "@/lib/content/map-published-content";
import { createPublicClient } from "@/lib/supabase/public";

const navigationItemSchema = z
  .object({
    slug: pageSlugSchema,
    label: z.string().min(1).max(40),
    sortOrder: z.number().int(),
  })
  .strict();

export type PublishedNavigationItem = z.infer<typeof navigationItemSchema>;

export class ContentRepositoryError extends Error {
  constructor(
    readonly code: "READ_FAILED" | "INVALID_CONTENT",
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "ContentRepositoryError";
  }
}

export async function listPublishedNavigation(): Promise<
  PublishedNavigationItem[]
> {
  const client = createPublicClient();
  const { data, error } = await client
    .from("pages")
    .select("slug, nav_label, sort_order")
    .eq("is_published", true)
    .order("sort_order", { ascending: true });

  if (error) {
    throw new ContentRepositoryError(
      "READ_FAILED",
      "Could not load published navigation",
      { cause: error },
    );
  }

  try {
    return (data ?? []).map((row) =>
      navigationItemSchema.parse({
        slug: row.slug,
        label: row.nav_label,
        sortOrder: row.sort_order,
      }),
    );
  } catch (error) {
    throw new ContentRepositoryError(
      "INVALID_CONTENT",
      "Published navigation failed validation",
      { cause: error },
    );
  }
}

export async function getPublishedPage(
  requestedSlug: PageSlug,
): Promise<PublishedPage | null> {
  const slug = pageSlugSchema.parse(requestedSlug);
  const client = createPublicClient();
  const { data: contentRows, error: contentError } = await client
    .from("published_content")
    .select("*")
    .eq("page_slug", slug)
    .order("region_sort_order", { ascending: true });

  if (contentError) {
    throw new ContentRepositoryError(
      "READ_FAILED",
      `Could not load published content for ${slug}`,
      { cause: contentError },
    );
  }

  if (!contentRows || contentRows.length === 0) return null;

  try {
    const assetIds = collectPublishedAssetIds(contentRows);
    let assetRows: unknown[] = [];

    if (assetIds.length > 0) {
      const { data, error } = await client
        .from("assets")
        .select("*")
        .in("id", assetIds)
        .eq("lifecycle", "published");

      if (error) {
        throw new ContentRepositoryError(
          "READ_FAILED",
          `Could not load published assets for ${slug}`,
          { cause: error },
        );
      }

      assetRows = data ?? [];
    }

    return mapPublishedPage(contentRows, assetRows);
  } catch (error) {
    if (error instanceof ContentRepositoryError) throw error;

    throw new ContentRepositoryError(
      "INVALID_CONTENT",
      `Published content for ${slug} failed validation`,
      { cause: error },
    );
  }
}
