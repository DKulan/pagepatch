import { AuthorizationError } from "@/lib/auth/authorization-error";
import { MutationGuardError } from "@/lib/http/mutation-guard";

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

  console.error("Unhandled PagePatch API error", error);
  return Response.json(
    {
      ok: false,
      error: { code: "INTERNAL_ERROR", message: "Unexpected server error" },
    },
    { status: 500 },
  );
}
