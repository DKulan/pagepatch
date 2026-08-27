export type MutationGuardCode = "INVALID_ORIGIN" | "INVALID_CONTENT_TYPE";

export class MutationGuardError extends Error {
  readonly status = 403;

  constructor(readonly code: MutationGuardCode) {
    super(
      code === "INVALID_ORIGIN"
        ? "Same-origin request required"
        : "JSON content type required",
    );
    this.name = "MutationGuardError";
  }
}

export function assertJsonMutationRequest(request: Request) {
  const requestUrl = new URL(request.url);
  const expectedOrigins = new Set([requestUrl.origin]);
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  // Host is browser-controlled and cannot be set by fetch. Only fall back to
  // a proxy header when the runtime omits it.
  const host = request.headers.get("host") || forwardedHost;
  const forwardedProtocol = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();

  if (host) {
    const protocol = forwardedProtocol || requestUrl.protocol.replace(":", "");
    try {
      expectedOrigins.add(new URL(`${protocol}://${host}`).origin);
    } catch {
      throw new MutationGuardError("INVALID_ORIGIN");
    }
  }

  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";

  if (
    !origin ||
    !expectedOrigins.has(origin) ||
    (fetchSite !== null && fetchSite !== "same-origin")
  ) {
    throw new MutationGuardError("INVALID_ORIGIN");
  }

  if (!contentType.startsWith("application/json")) {
    throw new MutationGuardError("INVALID_CONTENT_TYPE");
  }
}
