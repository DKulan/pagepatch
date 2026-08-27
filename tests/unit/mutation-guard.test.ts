import { describe, expect, it } from "vitest";

import {
  assertJsonMutationRequest,
  MutationGuardError,
} from "@/lib/http/mutation-guard";

function request(headers: Record<string, string>) {
  return new Request("http://localhost:3000/api/webmcp/test", {
    method: "POST",
    headers,
    body: "{}",
  });
}

const invalidOriginHeaders: Record<string, string>[] = [
  {},
  { Origin: "https://evil.example", "Content-Type": "application/json" },
  {
    Origin: "http://localhost:3000",
    "Content-Type": "application/json",
    "Sec-Fetch-Site": "cross-site",
  },
];

describe("assertJsonMutationRequest", () => {
  it("accepts same-origin JSON", () => {
    expect(() =>
      assertJsonMutationRequest(
        request({
          Origin: "http://localhost:3000",
          "Content-Type": "application/json; charset=utf-8",
          "Sec-Fetch-Site": "same-origin",
        }),
      ),
    ).not.toThrow();
  });

  it("uses the browser-facing host when a framework rewrites request.url", () => {
    expect(() =>
      assertJsonMutationRequest(
        request({
          Host: "127.0.0.1:3000",
          Origin: "http://127.0.0.1:3000",
          "Content-Type": "application/json",
          "Sec-Fetch-Site": "same-origin",
        }),
      ),
    ).not.toThrow();
  });

  it.each(invalidOriginHeaders)(
    "rejects missing or cross-site origin metadata",
    (headers) => {
      expect(() => assertJsonMutationRequest(request(headers))).toThrowError(
        expect.objectContaining<Partial<MutationGuardError>>({
          code: "INVALID_ORIGIN",
        }),
      );
    },
  );

  it("rejects a non-JSON content type", () => {
    expect(() =>
      assertJsonMutationRequest(
        request({
          Origin: "http://localhost:3000",
          "Content-Type": "text/plain",
        }),
      ),
    ).toThrowError(
      expect.objectContaining<Partial<MutationGuardError>>({
        code: "INVALID_CONTENT_TYPE",
      }),
    );
  });
});
