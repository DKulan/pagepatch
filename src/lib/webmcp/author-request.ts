import "server-only";

import type { z } from "zod";

import { requireAuthor, type Viewer } from "@/lib/auth/viewer";
import { apiErrorResponse } from "@/lib/http/api-response";
import { assertJsonMutationRequest } from "@/lib/http/mutation-guard";
import { WebMcpServiceError } from "@/lib/webmcp/errors";

const MAX_TOOL_BODY_BYTES = 32 * 1024;

export async function handleAuthorToolRequest<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
  operation: (
    author: Viewer & { role: "author" },
    input: z.infer<Schema>,
  ) => Promise<unknown>,
) {
  try {
    const author = await requireAuthor();
    assertJsonMutationRequest(request);

    const declaredLength = Number(request.headers.get("content-length") ?? 0);
    if (declaredLength > MAX_TOOL_BODY_BYTES) {
      throw new WebMcpServiceError("INVALID_INPUT", "Tool input is too large");
    }

    let body: unknown;
    try {
      const rawBody = await request.text();
      if (new TextEncoder().encode(rawBody).byteLength > MAX_TOOL_BODY_BYTES) {
        throw new WebMcpServiceError("INVALID_INPUT", "Tool input is too large");
      }
      body = JSON.parse(rawBody) as unknown;
    } catch (error) {
      if (error instanceof WebMcpServiceError) throw error;
      throw new WebMcpServiceError("INVALID_INPUT", "Malformed JSON input", {
        cause: error,
      });
    }

    const input = schema.parse(body);
    return Response.json(await operation(author, input));
  } catch (error) {
    return apiErrorResponse(error);
  }
}
