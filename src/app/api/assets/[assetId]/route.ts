import { z } from "zod";

import { requireAuthor } from "@/lib/auth/viewer";
import { apiErrorResponse } from "@/lib/http/api-response";
import { createAdminClient } from "@/lib/supabase/admin";
import { WebMcpServiceError } from "@/lib/webmcp/errors";

type StoredRendition = {
  width: number;
  height: number;
  bytes: number;
  sha256: string;
};

export async function GET(
  request: Request,
  context: RouteContext<"/api/assets/[assetId]">,
) {
  try {
    const { assetId: rawId } = await context.params;
    const assetId = z.uuid().parse(rawId);
    const admin = createAdminClient();
    const { data: asset, error } = await admin
      .from("assets")
      .select("*")
      .eq("id", assetId)
      .maybeSingle();

    if (error) throw new WebMcpServiceError("INTERNAL_ERROR", "Could not read asset");
    if (!asset || asset.lifecycle === "orphaned") {
      throw new WebMcpServiceError("NOT_FOUND", "Asset not found");
    }
    if (asset.lifecycle === "draft") {
      const author = await requireAuthor();
      if (asset.owner_id !== author.id) {
        throw new WebMcpServiceError("NOT_FOUND", "Asset not found");
      }
    }

    const requestedWidth = z.coerce
      .number()
      .int()
      .positive()
      .optional()
      .parse(new URL(request.url).searchParams.get("width") ?? undefined);
    const renditions = asset.renditions as unknown as StoredRendition[];
    const rendition = requestedWidth
      ? renditions.find((candidate) => candidate.width === requestedWidth)
      : undefined;
    if (requestedWidth && !rendition) {
      throw new WebMcpServiceError("NOT_FOUND", "Asset rendition not found");
    }

    const objectPath = rendition
      ? `${asset.storage_path.slice(0, asset.storage_path.lastIndexOf("/") + 1)}${rendition.width}x${rendition.height}.webp`
      : asset.storage_path;
    const { data: blob, error: downloadError } = await admin.storage
      .from("pagepatch-assets")
      .download(objectPath);
    if (downloadError || !blob) {
      throw new WebMcpServiceError("NOT_FOUND", "Asset bytes not found");
    }

    return new Response(await blob.arrayBuffer(), {
      headers: {
        "Cache-Control":
          asset.lifecycle === "published"
            ? "public, max-age=31536000, immutable"
            : "private, no-store",
        "Content-Type": asset.mime,
        ETag: `"${rendition?.sha256 ?? asset.sha256}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
