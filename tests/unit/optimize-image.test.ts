// @vitest-environment node

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import type { ImageSlotPolicy } from "@/lib/assets/image-policy";
import { optimizeImage } from "@/lib/assets/optimize-image";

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

describe("optimizeImage", () => {
  it("decodes, center-crops, re-encodes, and strips source metadata", async () => {
    const source = await sharp({
      create: {
        width: 900,
        height: 1200,
        channels: 3,
        background: "#7357ff",
      },
    })
      .withMetadata({ orientation: 6 })
      .png()
      .toBuffer();

    const result = await optimizeImage(source, policy);

    expect(result.source).toMatchObject({
      width: 1200,
      height: 900,
      mime: "image/png",
    });
    expect(result.renditions.map(({ width, height }) => [width, height])).toEqual([
      [800, 450],
      [1600, 900],
    ]);

    for (const rendition of result.renditions) {
      const metadata = await sharp(rendition.buffer).metadata();
      expect(metadata.format).toBe("webp");
      expect(metadata.width).toBe(rendition.width);
      expect(metadata.height).toBe(rendition.height);
      expect(metadata.exif).toBeUndefined();
      expect(metadata.icc).toBeUndefined();
    }
  });

  it("rejects SVG even when Sharp can decode it", async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>',
    );

    await expect(optimizeImage(svg, policy)).rejects.toThrow(
      "Only JPEG, PNG, and WebP",
    );
  });

  it("rejects compressed images whose decoded pixel count exceeds the limit", async () => {
    const oversizedPixels = await sharp({
      create: {
        width: 4500,
        height: 4500,
        channels: 3,
        background: "#102119",
      },
    })
      .png()
      .toBuffer();

    await expect(optimizeImage(oversizedPixels, policy)).rejects.toThrow(
      "safely decoded",
    );
  });

  it("rejects inputs over the byte limit before decoding", async () => {
    await expect(
      optimizeImage(Buffer.alloc(8 * 1024 * 1024 + 1), policy),
    ).rejects.toThrow("Image must be between");
  });
});
