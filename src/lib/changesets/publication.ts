import "server-only";

import { cleanupOrphanedAssetObjects } from "@/lib/assets/service";
import type {
  ApproveChangesetInput,
  RejectChangesetInput,
} from "@/lib/changesets/decision-contracts";
import { validateChangeset } from "@/lib/changesets/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { WebMcpServiceError } from "@/lib/webmcp/errors";

function internalFailure(message: string, cause: unknown): never {
  throw new WebMcpServiceError("INTERNAL_ERROR", message, { cause });
}

function throwDecisionError(error: { code?: string; message?: string }): never {
  if (error.code === "PT404") {
    throw new WebMcpServiceError("NOT_FOUND", error.message ?? "Changeset not found", {
      cause: error,
    });
  }
  if (error.code === "PT409") {
    throw new WebMcpServiceError(
      "REVISION_CONFLICT",
      error.message ?? "Publication conflict",
      { cause: error },
    );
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
      error.message ?? "Invalid decision",
      { cause: error },
    );
  }
  internalFailure("Could not apply changeset decision", error);
}

export async function publishChangeset(
  authorId: string,
  changesetId: string,
  input: ApproveChangesetInput,
) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .rpc("publish_changeset", {
      p_changeset_id: changesetId,
      p_owner_id: authorId,
      p_expected_draft_version: input.expected_draft_version,
      p_manifest_hash: input.manifest_hash,
    })
    .single();

  if (error) throwDecisionError(error);
  if (!data) internalFailure("Publication transaction returned no result", null);

  try {
    await cleanupOrphanedAssetObjects(authorId);
  } catch (cleanupError) {
    console.error("Superseded image cleanup will be retried later", cleanupError);
  }

  return {
    ok: true,
    changeset_id: changesetId,
    status: data.status,
    published_at: data.published_at,
    revision_count: data.revision_count,
    receipt_url: `/preview/${changesetId}`,
  };
}

export async function rejectChangeset(
  authorId: string,
  changesetId: string,
  input: RejectChangesetInput,
) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .rpc("reject_changeset", {
      p_changeset_id: changesetId,
      p_owner_id: authorId,
      p_expected_draft_version: input.expected_draft_version,
    })
    .single();

  if (error) throwDecisionError(error);
  if (!data) internalFailure("Rejection transaction returned no result", null);

  try {
    await cleanupOrphanedAssetObjects(authorId);
  } catch (cleanupError) {
    console.error("Rejected asset cleanup will be retried later", cleanupError);
  }

  return {
    ok: true,
    changeset_id: changesetId,
    status: data.status,
    rejected_at: data.rejected_at,
    receipt_url: `/preview/${changesetId}`,
  };
}

export async function createRestoreChangeset(
  authorId: string,
  sourceChangesetId: string,
) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .rpc("create_restore_changeset", {
      p_source_changeset_id: sourceChangesetId,
      p_owner_id: authorId,
    })
    .single();

  if (error) throwDecisionError(error);
  if (!data) internalFailure("Restore transaction returned no result", null);

  const validation = await validateChangeset(authorId, {
    changeset_id: data.changeset_id,
  });

  return {
    ok: true,
    source_changeset_id: sourceChangesetId,
    changeset_id: data.changeset_id,
    status: validation.status,
    validation: validation.validation,
    next_url:
      validation.status === "ready"
        ? `/preview/${data.changeset_id}`
        : "/author",
  };
}

export async function listAuthorAuditEvents(authorId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("audit_events")
    .select("id, changeset_id, event_type, metadata, created_at")
    .eq("actor_id", authorId)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) internalFailure("Could not list audit history", error);
  return data ?? [];
}
