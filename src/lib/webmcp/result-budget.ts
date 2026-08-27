export const WEBMCP_RESULT_BUDGET_BYTES = 1400;

export function serializedByteLength(value: unknown) {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

export function boundToolResult<Full, Fallback>(
  full: Full,
  fallback: (value: Full) => Fallback,
): Full | Fallback {
  if (serializedByteLength(full) <= WEBMCP_RESULT_BUDGET_BYTES) return full;

  const compact = fallback(full);
  if (serializedByteLength(compact) > WEBMCP_RESULT_BUDGET_BYTES) {
    throw new Error("Compact WebMCP result exceeds its hard byte budget");
  }
  return compact;
}
