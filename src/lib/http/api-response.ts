import { z } from "zod";

import { AuthorizationError } from "@/lib/auth/authorization-error";
import { MutationGuardError } from "@/lib/http/mutation-guard";
import { WebMcpServiceError } from "@/lib/webmcp/errors";

export function apiErrorResponse(error: unknown) {
  if (error instanceof AuthorizationError) {
    return Response.json(
      { ok: false, error: { code: error.code, message: error.message } },
      { status: error.status },
    );
  }

  if (error instanceof MutationGuardError) {
    return Response.json(
      { ok: false, error: { code: error.code, message: error.message } },
      { status: error.status },
    );
  }

  if (error instanceof WebMcpServiceError) {
    return Response.json(
      { ok: false, error: { code: error.code, message: error.message } },
      { status: error.status },
    );
  }

  if (error instanceof z.ZodError) {
    return Response.json(
      {
        ok: false,
        error: {
          code: "INVALID_INPUT",
          message: error.issues[0]?.message ?? "Invalid input",
        },
      },
      { status: 400 },
    );
  }

  console.error("Unhandled PagePatch API error", error);
  return Response.json(
    {
      ok: false,
      error: { code: "INTERNAL_ERROR", message: "Unexpected server error" },
    },
    { status: 500 },
  );
}
