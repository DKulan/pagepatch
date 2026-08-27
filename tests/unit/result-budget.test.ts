import { describe, expect, it } from "vitest";

import {
  boundToolResult,
  serializedByteLength,
  WEBMCP_RESULT_BUDGET_BYTES,
} from "@/lib/webmcp/result-budget";

describe("WebMCP result budget", () => {
  it("returns a bounded fallback when full structured output is too large", () => {
    const result = boundToolResult(
      { issues: Array.from({ length: 20 }, () => "x".repeat(200)) },
      () => ({ issue_count: 20, issues: [], truncated: true }),
    );

    expect(result).toEqual({ issue_count: 20, issues: [], truncated: true });
    expect(serializedByteLength(result)).toBeLessThanOrEqual(
      WEBMCP_RESULT_BUDGET_BYTES,
    );
  });

  it("fails development verification if even the fallback is oversized", () => {
    expect(() =>
      boundToolResult(
        { value: "x".repeat(2000) },
        () => ({ value: "x".repeat(2000) }),
      ),
    ).toThrow("hard byte budget");
  });
});
