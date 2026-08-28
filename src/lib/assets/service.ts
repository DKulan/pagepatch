import "server-only";

import { randomUUID } from "node:crypto";

import {
  contentConstraintsSchema,
  parseRegionData,
} from "@/lib/content/contracts";
import type {
  AuthorizeUploadInput,
  ImageProposalInput,
  InspectImageSlotInput,
  PrepareImageUploadInput,
  ResolveImageProposalInput,
} from "@/lib/assets/contracts";
import {
  evaluateImagePolicy,
  imageSlotPolicySchema,
} from "@/lib/assets/image-policy";
import { optimizeImage } from "@/lib/assets/optimize-image";
import { createAdminClient } from "@/lib/supabase/admin";
import { WebMcpServiceError } from "@/lib/webmcp/errors";
import type { Json } from "@/types/database";

const INTENT_LIFETIME_MS = 15 * 60 * 1000;
const SIGNED_UPLOAD_LIFETIME_MS = 2 * 60 * 60 * 1000;
const ASSET_BUCKET = "pagepatch-assets";

function internalFailure(message: string, cause: unknown): never {
  throw new WebMcpServiceError("INTERNAL_ERROR", message, { cause });
}

function storagePathsForAsset(asset: {
  storage_path: string;
  renditions: Json;
}) {
  const directory = asset.storage_path.slice(
    0,
    asset.storage_path.lastIndexOf("/") + 1,
  );
  const renditions = Array.isArray(asset.renditions)
    ? asset.renditions
    : [];
  const paths = renditions.flatMap((rendition) => {
    if (
      !rendition ||
      typeof rendition !== "object" ||
      Array.isArray(rendition) ||
      typeof rendition.width !== "number" ||
      typeof rendition.height !== "number"
    ) {
      return [];
    }
    return [`${directory}${rendition.width}x${rendition.height}.webp`];
  });
  return [...new Set([asset.storage_path, ...paths])];
}

export async function cleanupExpiredUploadIntents(authorId: string) {
  const admin = createAdminClient();
  const now = Date.now();
  const { data: intents, error } = await admin
    .from("upload_intents")
    .select("id, object_path, status, expires_at, upload_token_expires_at")
    .eq("owner_id", authorId)
    .in("status", ["pending", "authorized", "processed", "failed", "expired"])
    .limit(200);
  if (error) internalFailure("Could not find expired upload intents", error);

  for (const intent of intents ?? []) {
    const pageIntentExpired = new Date(intent.expires_at).getTime() <= now;
    const tokenExpired =
      intent.upload_token_expires_at !== null &&
      new Date(intent.upload_token_expires_at).getTime() <= now;
    const shouldExpire =
      (intent.status === "pending" || intent.status === "authorized") &&
      pageIntentExpired;
    const shouldRemove =
      shouldExpire ||
      intent.status === "expired" ||
      ((intent.status === "processed" || intent.status === "failed") &&
        tokenExpired);

    if (shouldExpire) {
      await admin
        .from("upload_intents")
        .update({ status: "expired", error_code: "INTENT_EXPIRED" })
        .eq("id", intent.id)
        .in("status", ["pending", "authorized"]);
    }
    if (shouldRemove) {
      // Remove on repeated cleanup passes because signed tokens outlive the
      // shorter PagePatch intent and could recreate the immutable raw path.
      await admin.storage.from(ASSET_BUCKET).remove([intent.object_path]);
    }
  }
}

export async function cleanupOrphanedAssetObjects(authorId: string) {
  const admin = createAdminClient();
  const { data: assets, error } = await admin
    .from("assets")
    .select("id, storage_path, renditions")
    .eq("owner_id", authorId)
    .eq("lifecycle", "orphaned")
    .is("objects_deleted_at", null)
    .limit(100);
  if (error) internalFailure("Could not find orphaned assets", error);

  for (const asset of assets ?? []) {
    const { error: removeError } = await admin.storage
      .from(ASSET_BUCKET)
      .remove(storagePathsForAsset(asset));
    if (removeError) continue;
    await admin
      .from("assets")
      .update({ objects_deleted_at: new Date().toISOString() })
      .eq("id", asset.id)
      .eq("lifecycle", "orphaned");
  }
}

function throwImageRpcError(error: { code?: string; message?: string }): never {
  if (error.code === "PT404") {
    throw new WebMcpServiceError("NOT_FOUND", error.message ?? "Image proposal not found", {
      cause: error,
    });
  }
  if (error.code === "PT409") {
    throw new WebMcpServiceError(
      "REVISION_CONFLICT",
      error.message ?? "Image proposal conflict",
      { cause: error },
    );
  }
  if (error.code === "PT412") {
    throw new WebMcpServiceError(
      "INVALID_STATE",
      error.message ?? "Image proposal state changed",
      { cause: error },
    );
  }
  internalFailure("Could not resolve image proposal", error);
}

export async function inspectImageSlot(
  _authorId: string,
  input: InspectImageSlotInput,
) {
  const admin = createAdminClient();
  const { data: region, error } = await admin
    .from("published_content")
    .select("region_id, region_key, kind, revision_id, constraints, data")
    .eq("region_id", input.region_id)
    .maybeSingle();

  if (error) internalFailure("Could not inspect image slot", error);
  if (!region) throw new WebMcpServiceError("NOT_FOUND", "Image slot not found");
  if (region.kind !== "image") {
    throw new WebMcpServiceError("INVALID_INPUT", "Region is not an image slot");
  }

  const constraints = contentConstraintsSchema.parse(region.constraints);
  const policy = imageSlotPolicySchema.parse(constraints.slot);
  const imageData = parseRegionData("image", region.data);
  const { data: asset, error: assetError } = await admin
    .from("assets")
    .select("id, mime, width, height, bytes, delivery_path")
    .eq("id", imageData.assetId)
    .maybeSingle();

  if (assetError) internalFailure("Could not inspect current image", assetError);
  if (!asset) throw new WebMcpServiceError("NOT_FOUND", "Current image asset not found");

  return {
    ok: true,
    slot: {
      region_id: region.region_id,
      key: region.region_key,
      revision_id: region.revision_id,
      current: {
        asset_id: asset.id,
        mime: asset.mime,
        width: asset.width,
        height: asset.height,
        bytes: asset.bytes,
        alt: imageData.alt,
      },
      recommendation: policy,
    },
  };
}

export async function prepareImageUpload(
  authorId: string,
  input: PrepareImageUploadInput,
) {
  await Promise.all([
    cleanupExpiredUploadIntents(authorId),
    cleanupOrphanedAssetObjects(authorId),
  ]);
  const admin = createAdminClient();
  const { data: changeset, error: changesetError } = await admin
    .from("changesets")
    .select("id, status")
    .eq("id", input.changeset_id)
    .eq("owner_id", authorId)
    .maybeSingle();
  if (changesetError) internalFailure("Could not read changeset", changesetError);
  if (!changeset) throw new WebMcpServiceError("NOT_FOUND", "Changeset not found");
  if (changeset.status !== "draft") {
    throw new WebMcpServiceError("INVALID_STATE", "Changeset is not draft");
  }

  const slot = await inspectImageSlot(authorId, { region_id: input.region_id });
  const intentId = randomUUID();
  const objectPath = `${authorId}/raw/${intentId}/source`;
  const expiresAt = new Date(Date.now() + INTENT_LIFETIME_MS).toISOString();
  const { error } = await admin.from("upload_intents").insert({
    id: intentId,
    owner_id: authorId,
    changeset_id: input.changeset_id,
    region_id: input.region_id,
    alt_text: input.alt_text,
    object_path: objectPath,
    expires_at: expiresAt,
  });

  if (error) internalFailure("Could not create upload intent", error);

  return {
    ok: true,
    upload_intent_id: intentId,
    upload_url: `/author/upload/${intentId}`,
    expires_at: expiresAt,
    slot: slot.slot.recommendation,
    next: "Open upload_url, paste or drop the image, then ask the agent to analyze the resulting proposal.",
  };
}

async function requireOwnedIntent(authorId: string, intentId: string) {
  const admin = createAdminClient();
  const { data: intent, error } = await admin
    .from("upload_intents")
    .select("*")
    .eq("id", intentId)
    .eq("owner_id", authorId)
    .maybeSingle();

  if (error) internalFailure("Could not read upload intent", error);
  if (!intent) throw new WebMcpServiceError("NOT_FOUND", "Upload intent not found");
  return { admin, intent };
}

export async function getUploadIntent(authorId: string, intentId: string) {
  const { admin, intent } = await requireOwnedIntent(authorId, intentId);
  const [slot, proposalResult, changesetResult] = await Promise.all([
    inspectImageSlot(authorId, { region_id: intent.region_id }),
    admin
      .from("image_proposals")
      .select("id, status, warnings")
      .eq("upload_intent_id", intent.id)
      .eq("owner_id", authorId)
      .maybeSingle(),
    admin
      .from("changesets")
      .select("id, status")
      .eq("id", intent.changeset_id)
      .eq("owner_id", authorId)
      .maybeSingle(),
  ]);
  if (proposalResult.error) {
    internalFailure("Could not read the image proposal receipt", proposalResult.error);
  }
  if (changesetResult.error) {
    internalFailure("Could not read the image changeset receipt", changesetResult.error);
  }
  if (!changesetResult.data) {
    throw new WebMcpServiceError("NOT_FOUND", "Changeset not found");
  }

  return {
    intent,
    slot: slot.slot,
    proposal: proposalResult.data,
    changeset: changesetResult.data,
  };
}

export async function authorizeUpload(
  authorId: string,
  intentId: string,
  input: AuthorizeUploadInput,
) {
  const { admin, intent } = await requireOwnedIntent(authorId, intentId);
  if (intent.status !== "pending") {
    throw new WebMcpServiceError("INVALID_STATE", "Upload intent is not pending");
  }
  const { data: changeset, error: changesetError } = await admin
    .from("changesets")
    .select("status")
    .eq("id", intent.changeset_id)
    .eq("owner_id", authorId)
    .maybeSingle();
  if (changesetError) internalFailure("Could not verify upload changeset", changesetError);
  if (!changeset) throw new WebMcpServiceError("NOT_FOUND", "Changeset not found");
  if (changeset.status !== "draft") {
    throw new WebMcpServiceError("INVALID_STATE", "Changeset is not draft");
  }

  if (new Date(intent.expires_at).getTime() <= Date.now()) {
    await admin
      .from("upload_intents")
      .update({ status: "expired", error_code: "INTENT_EXPIRED" })
      .eq("id", intent.id);
    await admin.storage.from(ASSET_BUCKET).remove([intent.object_path]);
    throw new WebMcpServiceError("INVALID_STATE", "Upload intent expired");
  }

  const tokenExpiresAt = new Date(
    Date.now() + SIGNED_UPLOAD_LIFETIME_MS,
  ).toISOString();
  const { data: authorized, error: declarationError } = await admin
    .from("upload_intents")
    .update({
      status: "authorized",
      declared_filename: input.filename,
      declared_mime: input.mime,
      declared_bytes: input.bytes,
      upload_token_expires_at: tokenExpiresAt,
    })
    .eq("id", intent.id)
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .select("object_path")
    .maybeSingle();
  if (declarationError) internalFailure("Could not store upload metadata", declarationError);
  if (!authorized) {
    throw new WebMcpServiceError(
      "REVISION_CONFLICT",
      "Upload intent was authorized or claimed concurrently",
    );
  }

  const { data, error } = await admin.storage
    .from(ASSET_BUCKET)
    .createSignedUploadUrl(authorized.object_path, { upsert: false });
  if (error || !data) {
    await admin
      .from("upload_intents")
      .update({ status: "failed", error_code: "AUTHORIZATION_FAILED" })
      .eq("id", intent.id)
      .eq("status", "authorized");
    internalFailure("Could not authorize private upload", error);
  }

  const { data: stillAuthorized } = await admin
    .from("upload_intents")
    .select("status")
    .eq("id", intent.id)
    .single();
  if (stillAuthorized?.status !== "authorized") {
    throw new WebMcpServiceError(
      "REVISION_CONFLICT",
      "Upload intent changed while authorization was created",
    );
  }

  return {
    ok: true,
    path: data.path,
    token: data.token,
    signed_url: data.signedUrl,
    declared_mime: input.mime,
    declared_bytes: input.bytes,
  };
}

export async function completeUpload(authorId: string, intentId: string) {
  const { admin, intent: knownIntent } = await requireOwnedIntent(
    authorId,
    intentId,
  );
  if (new Date(knownIntent.expires_at).getTime() <= Date.now()) {
    await admin
      .from("upload_intents")
      .update({ status: "expired", error_code: "INTENT_EXPIRED" })
      .eq("id", knownIntent.id)
      .in("status", ["pending", "authorized"]);
    await admin.storage
      .from(ASSET_BUCKET)
      .remove([knownIntent.object_path]);
    throw new WebMcpServiceError("INVALID_STATE", "Upload intent expired");
  }
  if (knownIntent.status !== "authorized") {
    throw new WebMcpServiceError(
      "INVALID_STATE",
      "Upload intent is not authorized for completion",
    );
  }

  const { data: intent, error: reserveError } = await admin
    .from("upload_intents")
    .update({ status: "processing", error_code: null })
    .eq("id", intentId)
    .eq("owner_id", authorId)
    .eq("status", "authorized")
    .select("*")
    .maybeSingle();

  if (reserveError) internalFailure("Could not reserve uploaded image", reserveError);
  if (!intent) {
    throw new WebMcpServiceError(
      "REVISION_CONFLICT",
      "Upload intent was claimed by another request",
    );
  }

  const uploadedPaths: string[] = [];
  let assetId: string | undefined;

  try {
    const { data: changeset, error: changesetError } = await admin
      .from("changesets")
      .select("status")
      .eq("id", intent.changeset_id)
      .eq("owner_id", authorId)
      .maybeSingle();
    if (changesetError) internalFailure("Could not verify image changeset", changesetError);
    if (!changeset) throw new WebMcpServiceError("NOT_FOUND", "Changeset not found");
    if (changeset.status !== "draft") {
      throw new WebMcpServiceError("INVALID_STATE", "Changeset is not draft");
    }

    const { data: rawBlob, error: downloadError } = await admin.storage
      .from(ASSET_BUCKET)
      .download(intent.object_path);
    if (downloadError || !rawBlob) {
      throw new WebMcpServiceError(
        "INVALID_INPUT",
        "Uploaded image bytes were not found",
        { cause: downloadError },
      );
    }
    const raw = Buffer.from(await rawBlob.arrayBuffer());
    if (!intent.declared_mime || !intent.declared_bytes) {
      throw new WebMcpServiceError(
        "INVALID_STATE",
        "Upload metadata was not authorized",
      );
    }
    if (raw.byteLength !== intent.declared_bytes) {
      throw new WebMcpServiceError(
        "INVALID_INPUT",
        `Uploaded bytes ${raw.byteLength} do not match declared ${intent.declared_bytes}`,
      );
    }

    const { data: region, error: regionError } = await admin
      .from("published_content")
      .select("revision_id, kind, constraints")
      .eq("region_id", intent.region_id)
      .maybeSingle();
    if (regionError) internalFailure("Could not read image slot", regionError);
    if (!region || region.kind !== "image") {
      throw new WebMcpServiceError("NOT_FOUND", "Image slot no longer exists");
    }
    const constraints = contentConstraintsSchema.parse(region.constraints);
    const policy = imageSlotPolicySchema.parse(constraints.slot);
    const optimized = await optimizeImage(raw, policy);
    if (optimized.source.mime !== intent.declared_mime) {
      throw new WebMcpServiceError(
        "INVALID_INPUT",
        `Image bytes are ${optimized.source.mime}, not declared ${intent.declared_mime}`,
      );
    }

    assetId = randomUUID();
    const renditionRows = [];
    for (const rendition of optimized.renditions) {
      const path = `${authorId}/assets/${assetId}/${rendition.width}x${rendition.height}.webp`;
      const { error: uploadError } = await admin.storage
        .from(ASSET_BUCKET)
        .upload(path, rendition.buffer, {
          cacheControl: "31536000",
          contentType: "image/webp",
          upsert: false,
        });
      if (uploadError) internalFailure("Could not store optimized rendition", uploadError);
      uploadedPaths.push(path);
      renditionRows.push({
        src: `/api/assets/${assetId}?width=${rendition.width}`,
        width: rendition.width,
        height: rendition.height,
        bytes: rendition.bytes,
        sha256: rendition.sha256,
      });
    }

    const masterPath = uploadedPaths[uploadedPaths.length - 1];
    const { error: assetError } = await admin.from("assets").insert({
      id: assetId,
      owner_id: authorId,
      storage_path: masterPath,
      delivery_path: `/api/assets/${assetId}`,
      mime: "image/webp",
      width: optimized.master.width,
      height: optimized.master.height,
      bytes: optimized.master.bytes,
      sha256: optimized.master.sha256,
      renditions: renditionRows as Json,
      lifecycle: "draft",
    });
    if (assetError) internalFailure("Could not persist optimized asset", assetError);

    const evaluation = evaluateImagePolicy({
      source: optimized.source,
      optimizedBytes: optimized.master.bytes,
      policy,
    });
    const { data: proposal, error: proposalError } = await admin
      .from("image_proposals")
      .insert({
        upload_intent_id: intent.id,
        owner_id: authorId,
        changeset_id: intent.changeset_id,
        region_id: intent.region_id,
        base_revision_id: region.revision_id!,
        candidate_asset_id: assetId,
        alt_text: intent.alt_text,
        source_metadata: optimized.source as Json,
        transform: {
          crop_fraction: evaluation.crop_fraction,
          target_aspect_ratio: evaluation.target_aspect_ratio,
          renditions: evaluation.recommended_renditions,
          mime: evaluation.preferred_mime,
          quality: evaluation.quality,
        } as Json,
        warnings: evaluation.warnings as unknown as Json,
      })
      .select("id, status, warnings")
      .single();
    if (proposalError || !proposal) {
      internalFailure("Could not create image proposal", proposalError);
    }

    await admin
      .from("upload_intents")
      .update({ status: "processed", completed_at: new Date().toISOString() })
      .eq("id", intent.id);

    return {
      ok: true,
      proposal_id: proposal.id,
      status: proposal.status,
      warnings: proposal.warnings,
      requires_confirmation: true,
      next: "Tell the agent the upload is complete so it can analyze the proposal and ask proceed or cancel.",
    };
  } catch (error) {
    if (assetId) await admin.from("assets").delete().eq("id", assetId);
    if (uploadedPaths.length > 0) {
      await admin.storage.from(ASSET_BUCKET).remove(uploadedPaths);
    }
    await admin
      .from("upload_intents")
      .update({
        status: "failed",
        error_code:
          error instanceof WebMcpServiceError ? error.code : "PROCESSING_FAILED",
        completed_at: new Date().toISOString(),
      })
      .eq("id", intent.id);
    throw error;
  } finally {
    await admin.storage.from(ASSET_BUCKET).remove([intent.object_path]);
  }
}

export async function analyzeImageCandidate(
  authorId: string,
  input: ImageProposalInput,
) {
  const admin = createAdminClient();
  const { data: proposal, error } = await admin
    .from("image_proposals")
    .select(
      "id, status, changeset_id, region_id, base_revision_id, candidate_asset_id, alt_text, source_metadata, transform, warnings",
    )
    .eq("id", input.proposal_id)
    .eq("owner_id", authorId)
    .maybeSingle();
  if (error) internalFailure("Could not analyze image proposal", error);
  if (!proposal) {
    throw new WebMcpServiceError("NOT_FOUND", "Image proposal not found");
  }

  const { data: region, error: regionError } = await admin
    .from("published_content")
    .select("data")
    .eq("region_id", proposal.region_id)
    .maybeSingle();
  if (regionError) internalFailure("Could not read current image region", regionError);
  if (!region) throw new WebMcpServiceError("NOT_FOUND", "Current image region not found");
  const currentImage = parseRegionData("image", region.data);
  const { data: assets, error: assetError } = await admin
    .from("assets")
    .select("id, mime, width, height, bytes")
    .in("id", [proposal.candidate_asset_id, currentImage.assetId]);
  if (assetError) internalFailure("Could not read image comparison", assetError);
  const assetById = new Map((assets ?? []).map((asset) => [asset.id, asset]));
  const candidate = assetById.get(proposal.candidate_asset_id);
  const current = assetById.get(currentImage.assetId);
  if (!candidate || !current) {
    throw new WebMcpServiceError("NOT_FOUND", "Image comparison asset not found");
  }

  return {
    ok: true,
    proposal: {
      id: proposal.id,
      status: proposal.status,
      changeset_id: proposal.changeset_id,
      region_id: proposal.region_id,
      base_revision_id: proposal.base_revision_id,
      current: { ...current, alt_text: currentImage.alt },
      candidate,
      alt_text: proposal.alt_text,
      source: proposal.source_metadata,
      recommended_transform: proposal.transform,
      warnings: proposal.warnings,
      requires_confirmation: proposal.status === "pending",
      decisions: proposal.status === "pending" ? ["proceed", "cancel"] : [],
    },
  };
}

export async function resolveImageProposal(
  authorId: string,
  input: ResolveImageProposalInput,
) {
  const admin = createAdminClient();

  if (input.decision === "cancel") {
    const { data, error } = await admin.rpc("cancel_image_proposal", {
      p_proposal_id: input.proposal_id,
      p_owner_id: authorId,
    });
    if (error) throwImageRpcError(error);
    await cleanupOrphanedAssetObjects(authorId);
    return { ok: true, proposal_id: input.proposal_id, status: data };
  }

  const { data: proposal, error: proposalError } = await admin
    .from("image_proposals")
    .select("changeset_id, region_id")
    .eq("id", input.proposal_id)
    .eq("owner_id", authorId)
    .maybeSingle();
  if (proposalError) internalFailure("Could not read image proposal", proposalError);
  if (!proposal) throw new WebMcpServiceError("NOT_FOUND", "Image proposal not found");

  const [{ data: changeset, error: changesetError }, { data: existingItem }] =
    await Promise.all([
      admin
        .from("changesets")
        .select("draft_version, status")
        .eq("id", proposal.changeset_id)
        .eq("owner_id", authorId)
        .maybeSingle(),
      admin
        .from("changeset_items")
        .select("item_version")
        .eq("changeset_id", proposal.changeset_id)
        .eq("region_id", proposal.region_id)
        .maybeSingle(),
    ]);
  if (changesetError) internalFailure("Could not read changeset", changesetError);
  if (!changeset) throw new WebMcpServiceError("NOT_FOUND", "Changeset not found");
  if (changeset.status !== "draft") {
    throw new WebMcpServiceError("INVALID_STATE", "Changeset is not draft");
  }

  const { data, error } = await admin
    .rpc("accept_image_proposal", {
      p_proposal_id: input.proposal_id,
      p_owner_id: authorId,
      p_expected_draft_version: changeset.draft_version,
      p_expected_item_version: existingItem?.item_version ?? 0,
    })
    .single();
  if (error) throwImageRpcError(error);
  if (!data) internalFailure("Image proposal transaction returned no result", null);

  try {
    await cleanupOrphanedAssetObjects(authorId);
  } catch (cleanupError) {
    console.error("Superseded image cleanup will be retried later", cleanupError);
  }

  return {
    ok: true,
    proposal_id: input.proposal_id,
    status: data.proposal_status,
    changeset_id: proposal.changeset_id,
    changeset_version: data.draft_version,
    item_version: data.item_version,
    staged: true,
  };
}
