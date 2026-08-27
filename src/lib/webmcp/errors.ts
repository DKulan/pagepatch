export type WebMcpErrorCode =
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "REVISION_CONFLICT"
  | "INVALID_STATE"
  | "PROTECTED_REGION"
  | "INTERNAL_ERROR";

const STATUS_BY_CODE: Record<WebMcpErrorCode, number> = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  REVISION_CONFLICT: 409,
  INVALID_STATE: 409,
  PROTECTED_REGION: 422,
  INTERNAL_ERROR: 500,
};

export class WebMcpServiceError extends Error {
  readonly status: number;

  constructor(
    readonly code: WebMcpErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "WebMcpServiceError";
    this.status = STATUS_BY_CODE[code];
  }
}
