import { requireAuthor } from "@/lib/auth/viewer";
import { apiErrorResponse } from "@/lib/http/api-response";
import { assertJsonMutationRequest } from "@/lib/http/mutation-guard";

export async function POST(request: Request) {
  try {
    await requireAuthor();
    assertJsonMutationRequest(request);

    return Response.json({
      ok: true,
      role: "author",
      capability: "draft-only",
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
