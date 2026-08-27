import "server-only";

import type {
  ContentRegionKind,
  PageSlug,
  PublishedRegion,
  ResolvedPage,
} from "@/lib/content/contracts";
import { getPublishedPage } from "@/lib/content/repository";

export type ContentSource = { mode: "published" };

export async function resolveContentPage(
  slug: PageSlug,
  source: ContentSource = { mode: "published" },
): Promise<ResolvedPage | null> {
  // The explicit source parameter is the seam where authenticated preview
  // overlays are added in Step 5. Step 2 intentionally supports published only.
  void source;

  const page = await getPublishedPage(slug);
  if (!page) return null;

  return {
    ...page,
    source: "published",
    regionsByKey: new Map(page.regions.map((region) => [region.key, region])),
  };
}

export function requireRegion<Kind extends ContentRegionKind>(
  page: ResolvedPage,
  key: string,
  kind: Kind,
): Extract<PublishedRegion, { kind: Kind }> {
  const region = page.regionsByKey.get(key);

  if (!region) {
    throw new Error(`Required content region ${key} is missing from ${page.slug}`);
  }

  if (region.kind !== kind) {
    throw new Error(
      `Content region ${key} expected kind ${kind}, received ${region.kind}`,
    );
  }

  return region as Extract<PublishedRegion, { kind: Kind }>;
}
