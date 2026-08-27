import { describe, expect, it } from "vitest";

import {
  cropPercentage,
  evaluateImagePolicy,
  type ImageSlotPolicy,
} from "@/lib/assets/image-policy";

const policy: ImageSlotPolicy = {
  aspectRatio: "16:9",
  renditions: [
    { width: 800, height: 450 },
    { width: 1600, height: 900 },
  ],
  preferredMime: "image/webp",
  maxBytes: 350000,
  quality: 82,
};

describe("image slot policy", () => {
  it("calculates the lossy crop needed for a portrait source", () => {
    expect(cropPercentage(900, 1600, 16 / 9)).toBeCloseTo(0.6836, 3);
  });

  it("returns explicit crop, resolution, format, and budget warnings", () => {
    const result = evaluateImagePolicy({
      source: { width: 900, height: 1600, mime: "image/png" },
      optimizedBytes: 400000,
      policy,
    });

    expect(result.warnings.map((warning) => warning.code)).toEqual([
      "ASPECT_CROP",
      "LOW_RESOLUTION",
      "OVER_BUDGET",
      "FORMAT_CONVERSION",
    ]);
    expect(result.crop_fraction).toBeCloseTo(0.6836, 3);
  });

  it("returns no warning for a compliant WebP candidate", () => {
    const result = evaluateImagePolicy({
      source: { width: 1600, height: 900, mime: "image/webp" },
      optimizedBytes: 120000,
      policy,
    });

    expect(result.warnings).toEqual([]);
  });
});
