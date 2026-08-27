import { describe, expect, it } from "vitest";

import { getSafePostLoginPath } from "@/lib/auth/login-state";

describe("getSafePostLoginPath", () => {
  it("allows the author workspace and UUID preview routes", () => {
    expect(getSafePostLoginPath("/author")).toBe("/author");
    expect(
      getSafePostLoginPath(
        "/preview/00000000-0000-4000-8000-000000000001",
      ),
    ).toBe("/preview/00000000-0000-4000-8000-000000000001");
  });

  it.each([
    "//evil.example",
    "/\\evil.example",
    "/preview/not-a-uuid",
    "/pricing",
    "https://evil.example",
    undefined,
  ])("rejects unapproved post-login target %s", (value) => {
    expect(getSafePostLoginPath(value)).toBeUndefined();
  });
});
