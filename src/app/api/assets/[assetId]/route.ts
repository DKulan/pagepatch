import { requireAuthor } from "@/lib/auth/viewer";
import { apiErrorResponse } from "@/lib/http/api-response";

export async function GET(
  _request: Request,
  context: RouteContext<"/api/assets/[assetId]">,
) {
  try {
    await requireAuthor();
    await context.params;

    return Response.json(
      { ok: false, error: { code: "NOT_FOUND", message: "Asset not found" } },
      { status: 404 },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
