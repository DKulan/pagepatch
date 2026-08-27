import { describe, expect, it } from "vitest";

import { threeWayRebaseTopLevel } from "@/lib/changesets/three-way-rebase";

describe("threeWayRebaseTopLevel", () => {
  it("preserves unrelated draft and live fields", () => {
    const result = threeWayRebaseTopLevel({
      base: { heading: "Base", body: "Base body", claims: [{ value: 14 }] },
      proposed: {
        heading: "Draft heading",
        body: "Base body",
        claims: [{ value: 7 }],
      },
      current: {
        heading: "Base",
        body: "Concurrent live body",
        claims: [{ value: 14 }],
      },
      explicitlyPatchedFields: new Set(["heading"]),
    });

    expect(result.conflicts).toEqual([]);
    expect(result.merged).toEqual({
      heading: "Draft heading",
      body: "Concurrent live body",
      claims: [{ value: 7 }],
    });
    expect(result.preservedDraftFields).toEqual(["claims", "heading"]);
    expect(result.preservedLiveFields).toEqual(["body"]);
  });

  it("requires explicit resolution when live and draft changed the same field", () => {
    const unresolved = threeWayRebaseTopLevel({
      base: { heading: "Base" },
      proposed: { heading: "Draft" },
      current: { heading: "Live" },
      explicitlyPatchedFields: new Set(),
    });
    const resolved = threeWayRebaseTopLevel({
      base: { heading: "Base" },
      proposed: { heading: "Draft" },
      current: { heading: "Live" },
      explicitlyPatchedFields: new Set(["heading"]),
    });

    expect(unresolved.conflicts).toEqual(["heading"]);
    expect(resolved.conflicts).toEqual([]);
  });
});
