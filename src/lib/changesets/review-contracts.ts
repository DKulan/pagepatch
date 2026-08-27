import type { PageSlug } from "@/lib/content/contracts";

export type FieldDiff = {
  field: string;
  before: unknown;
  after: unknown;
};

export type RegionDiff = {
  page: PageSlug;
  region_id: string;
  region_key: string;
  kind: string | null;
  base_revision_id: string;
  item_version: number;
  fields: FieldDiff[];
};

export type ChangesetReview = {
  id: string;
  title: string;
  summary: string;
  status: "ready" | "published" | "rejected";
  draftVersion: number;
  validatedAt: string | null;
  updatedAt: string;
  publishedAt: string | null;
  rejectedAt: string | null;
  restoresChangesetId: string | null;
  validation: {
    valid: true;
    checked_at: string;
    changed_region_count: number;
    manifest_hash: string;
    issues: unknown[];
    [key: string]: unknown;
  } | null;
  pages: PageSlug[];
  diffs: RegionDiff[];
};
