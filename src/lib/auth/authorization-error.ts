export type AuthorizationErrorCode = "UNAUTHENTICATED" | "FORBIDDEN";

export class AuthorizationError extends Error {
  readonly status: 401 | 403;

  constructor(readonly code: AuthorizationErrorCode) {
    super(code === "UNAUTHENTICATED" ? "Authentication required" : "Author role required");
    this.name = "AuthorizationError";
    this.status = code === "UNAUTHENTICATED" ? 401 : 403;
  }
}
