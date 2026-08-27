import "server-only";

import { createHash } from "node:crypto";

import {
  contentClaimSchema,
  contentConstraintsSchema,
  contentRegionKindSchema,
  parseRegionData,
  type StructuredRegionData,
} from "@/lib/content/contracts";
import { textReflectsClaim } from "@/lib/changesets/claim-text";
import type { ValidateChangesetInput } from "@/lib/changesets/contracts";
import { createAdminClient } from "@/lib/supabase/admin";
import { WebMcpServiceError } from "@/lib/webmcp/errors";
import { boundToolResult } from "@/lib/webmcp/result-budget";
import type { Json } from "@/types/database";

type ValidationIssue = {
  code:
    | "EMPTY_CHANGESET"
    | "REVISION_CONFLICT"
    | "PROTECTED_REGION"
    | "MISSING_CLAIM"
    | "CLAIM_TEXT_MISMATCH"
    | "CLAIM_MISMATCH";
  message: string;
  regions: string[];
  item_version?: number;
};

type RegionSnapshot = {
  id: string;
  key: string;
  revisionId: string;
  kind: ReturnType<typeof contentRegionKindSchema.parse>;
  constraints: ReturnType<typeof contentConstraintsSchema.parse>;
  data: StructuredRegionData;
};

function internalFailure(message: string, cause: unknown): never {
  throw new WebMcpServiceError("INTERNAL_ERROR", message, { cause });
}

function throwTransitionError(error: { code?: string; message?: string }): never {
  if (error.code === "PT409") {
    throw new WebMcpServiceError(
      "REVISION_CONFLICT",
      "Changeset changed during validation; retry from the latest draft",
      { cause: error },
    );
  }
  if (error.code === "PT404") {
    throw new WebMcpServiceError("NOT_FOUND", "Changeset not found", {
      cause: error,
    });
  }
  if (error.code === "PT412") {
    throw new WebMcpServiceError(
      "INVALID_STATE",
      error.message ?? "Changeset state changed",
      { cause: error },
    );
  }
  if (error.code === "PT422") {
    throw new WebMcpServiceError(
      "INVALID_INPUT",
      error.message ?? "Invalid validation transition",
      { cause: error },
    );
  }
  internalFailure("Could not store validation result", error);
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableStringify(entry)).join(",")}]`;
  }
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function claimsFromData(data: StructuredRegionData) {
  if (!("claims" in data) || !data.claims) return [];
  return data.claims.map((claim) => contentClaimSchema.parse(claim));
}

function valueAtPath(value: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((current, segment) => {
    if (!current || typeof current !== "object" || Array.isArray(current)) {
      return undefined;
    }
    return (current as Record<string, unknown>)[segment];
  }, value);
}

function compactValidationIssues(issues: ValidationIssue[]) {
  return issues.slice(0, 3).map((issue) => ({
    ...issue,
    message:
      issue.message.length > 120
        ? `${issue.message.slice(0, 117)}…`
        : issue.message,
    regions: issue.regions
      .slice(0, 3)
      .map((region) =>
        region.length > 64 ? `${region.slice(0, 61)}…` : region,
      ),
    region_count: issue.regions.length,
  }));
}

function validateRegionClaims(
  regions: RegionSnapshot[],
  issues: ValidationIssue[],
) {
  const groups = new Map<
    string,
    Array<{ region: string; value: string | number | boolean }>
  >();

  for (const region of regions) {
    const claims = claimsFromData(region.data);

    for (const required of region.constraints.requiredClaims ?? []) {
      const [key, audience] = required.split(":");
      if (!claims.some((claim) => claim.key === key && claim.audience === audience)) {
        issues.push({
          code: "MISSING_CLAIM",
          message: `${region.key} is missing required claim ${required}`,
          regions: [region.key],
        });
      }
    }

    for (const binding of region.constraints.claimTextBindings ?? []) {
      const [key, audience] = binding.claim.split(":");
      const claim = claims.find(
        (candidate) =>
          candidate.key === key && candidate.audience === audience,
      );
      if (!claim) continue;

      for (const field of binding.fields) {
        const text = valueAtPath(region.data, field);
        if (
          typeof text !== "string" ||
          !textReflectsClaim(claim.key, claim.value, text)
        ) {
          issues.push({
            code: "CLAIM_TEXT_MISMATCH",
            message: `${region.key}.${field} does not reflect ${binding.claim}=${String(claim.value)}`,
            regions: [region.key],
          });
        }
      }
    }

    for (const claim of claims) {
      const reference = `${claim.key}:${claim.audience}`;
      const group = groups.get(reference) ?? [];
      group.push({ region: region.key, value: claim.value });
      groups.set(reference, group);
    }
  }

  for (const [reference, entries] of groups) {
    const values = new Set(entries.map((entry) => stableStringify(entry.value)));
    if (values.size <= 1) continue;

    issues.push({
      code: "CLAIM_MISMATCH",
      message: `${reference} disagrees across ${entries
        .map((entry) => `${entry.region}=${String(entry.value)}`)
        .join(", ")}`,
      regions: entries.map((entry) => entry.region),
    });
  }
}

export async function validateChangeset(
  authorId: string,
  input: ValidateChangesetInput,
) {
  const admin = createAdminClient();
  const { data: changeset, error: changesetError } = await admin
    .from("changesets")
    .select("id, status, draft_version, validation_result")
    .eq("id", input.changeset_id)
    .eq("owner_id", authorId)
    .maybeSingle();

  if (changesetError) internalFailure("Could not read changeset", changesetError);
  if (!changeset) {
    throw new WebMcpServiceError("NOT_FOUND", "Changeset not found");
  }
  if (changeset.status !== "draft" && changeset.status !== "ready") {
    throw new WebMcpServiceError(
      "INVALID_STATE",
      `Changeset is ${changeset.status}, not draft or ready`,
    );
  }

  const [{ data: items, error: itemsError }, { data: rows, error: rowsError }] =
    await Promise.all([
      admin
        .from("changeset_items")
        .select(
          "id, region_id, base_revision_id, proposed_data, item_version",
        )
        .eq("changeset_id", changeset.id),
      admin
        .from("published_content")
        .select(
          "region_id, region_key, revision_id, kind, constraints, data",
        ),
    ]);

  if (itemsError) internalFailure("Could not read changeset items", itemsError);
  if (rowsError) internalFailure("Could not read published content", rowsError);

  const issues: ValidationIssue[] = [];
  if (!items || items.length === 0) {
    issues.push({
      code: "EMPTY_CHANGESET",
      message: "Changeset must contain at least one edited region",
      regions: [],
    });
  }

  const itemByRegion = new Map((items ?? []).map((item) => [item.region_id, item]));
  const seenItemRegions = new Set<string>();
  const snapshots: RegionSnapshot[] = [];

  for (const row of rows ?? []) {
    if (
      !row.region_id ||
      !row.region_key ||
      !row.revision_id ||
      !row.kind
    ) {
      internalFailure("Published content view returned an incomplete row", row);
    }

    const kind = contentRegionKindSchema.parse(row.kind);
    const constraints = contentConstraintsSchema.parse(row.constraints);
    const item = itemByRegion.get(row.region_id);
    let data = parseRegionData(kind, row.data);

    if (item) {
      seenItemRegions.add(row.region_id);
      if (item.base_revision_id !== row.revision_id) {
        issues.push({
          code: "REVISION_CONFLICT",
          message: `${row.region_key} changed after this draft was created`,
          regions: [row.region_key],
          item_version: item.item_version,
        });
      }
      if (constraints.protectedAudience) {
        issues.push({
          code: "PROTECTED_REGION",
          message: `${row.region_key} belongs to a protected audience`,
          regions: [row.region_key],
        });
      }
      data = parseRegionData(kind, item.proposed_data);
    }

    snapshots.push({
      id: row.region_id,
      key: row.region_key,
      revisionId: row.revision_id,
      kind,
      constraints,
      data,
    });
  }

  for (const item of items ?? []) {
    if (!seenItemRegions.has(item.region_id)) {
      issues.push({
        code: "REVISION_CONFLICT",
        message: `Region ${item.region_id} is no longer published`,
        regions: [item.region_id],
        item_version: item.item_version,
      });
    }
  }

  validateRegionClaims(snapshots, issues);

  const baseConflicts = issues.filter(
    (issue) => issue.code === "REVISION_CONFLICT",
  );
  if (
    changeset.status === "ready" &&
    baseConflicts.length === 0 &&
    changeset.validation_result
  ) {
    const cached = {
      ok: true,
      changeset_id: changeset.id,
      status: changeset.status,
      changeset_version: changeset.draft_version,
      validation: changeset.validation_result,
    };
    return boundToolResult(cached, () => ({
      ok: true,
      changeset_id: changeset.id,
      status: changeset.status,
      changeset_version: changeset.draft_version,
      validation: {
        valid: true,
        issue_count: 0,
        manifest_hash:
          changeset.validation_result &&
          typeof changeset.validation_result === "object" &&
          !Array.isArray(changeset.validation_result)
            ? changeset.validation_result.manifest_hash ?? null
            : null,
        issues: [],
        truncated: true,
      },
    }));
  }

  const valid = changeset.status === "draft" && issues.length === 0;
  const manifest = {
    changesetId: changeset.id,
    draftVersion: changeset.draft_version + (valid ? 1 : 0),
    items: (items ?? [])
      .map((item) => ({
        regionId: item.region_id,
        baseRevisionId: item.base_revision_id,
        itemVersion: item.item_version,
        proposedData: item.proposed_data,
      }))
      .sort((left, right) => left.regionId.localeCompare(right.regionId)),
  };
  const manifestHash = createHash("sha256")
    .update(stableStringify(manifest))
    .digest("hex");
  const checkedAt = new Date().toISOString();
  const validationResult = {
    valid,
    checked_at: checkedAt,
    changed_region_count: items?.length ?? 0,
    manifest_hash: valid ? manifestHash : null,
    issue_count: issues.length,
    issues: compactValidationIssues(issues),
  };

  let transitioned: {
    status: "draft" | "ready" | "published" | "rejected";
    draft_version: number;
  } | null = null;

  if (changeset.status === "ready") {
    const { data, error } = await admin
      .rpc("reopen_stale_changeset", {
        p_changeset_id: changeset.id,
        p_owner_id: authorId,
        p_expected_draft_version: changeset.draft_version,
        p_validation_result: validationResult as Json,
      })
      .single();
    if (error) throwTransitionError(error);
    transitioned = data;
  } else {
    const { data, error } = await admin
      .rpc("store_changeset_validation", {
        p_changeset_id: changeset.id,
        p_owner_id: authorId,
        p_expected_draft_version: changeset.draft_version,
        p_valid: valid,
        p_validation_result: validationResult as Json,
      })
      .single();
    if (error) throwTransitionError(error);
    transitioned = data;
  }

  if (!transitioned) {
    internalFailure("Validation transaction returned no result", null);
  }

  const response = {
    ok: true,
    changeset_id: changeset.id,
    status: transitioned.status,
    changeset_version: transitioned.draft_version,
    validation: validationResult,
  };
  return boundToolResult(response, () => ({
    ok: true,
    changeset_id: changeset.id,
    status: transitioned.status,
    changeset_version: transitioned.draft_version,
    validation: {
      valid: validationResult.valid,
      issue_count: validationResult.issue_count,
      manifest_hash: validationResult.manifest_hash,
      issues: [],
      truncated: true,
    },
  }));
}
