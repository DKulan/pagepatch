import { createHash } from "node:crypto";

import sharp, { type Metadata } from "sharp";

import type { ImageSlotPolicy } from "@/lib/assets/image-policy";
import { WebMcpServiceError } from "@/lib/webmcp/errors";

const MAX_INPUT_BYTES = 8 * 1024 * 1024;
const MAX_INPUT_PIXELS = 20_000_000;

const MIME_BY_FORMAT = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
} as const;

function sha256(value: Buffer) {
  return createHash("sha256").update(value).digest("hex");
}

export async function optimizeImage(
  input: Buffer,
  policy: ImageSlotPolicy,
) {
  if (input.byteLength === 0 || input.byteLength > MAX_INPUT_BYTES) {
    throw new WebMcpServiceError(
      "INVALID_INPUT",
      `Image must be between 1 byte and ${MAX_INPUT_BYTES} bytes`,
    );
  }

  let metadata: Metadata;
  try {
    metadata = await sharp(input, {
      animated: true,
      failOn: "warning",
      limitInputPixels: MAX_INPUT_PIXELS,
    }).metadata();
  } catch (error) {
    throw new WebMcpServiceError(
      "INVALID_INPUT",
      "Image could not be safely decoded",
      { cause: error },
    );
  }

  if (!metadata.format || !(metadata.format in MIME_BY_FORMAT)) {
    throw new WebMcpServiceError(
      "INVALID_INPUT",
      "Only JPEG, PNG, and WebP raster images are supported",
    );
  }
  if (!metadata.width || !metadata.height) {
    throw new WebMcpServiceError("INVALID_INPUT", "Image dimensions are missing");
  }
  if (metadata.width * metadata.height > MAX_INPUT_PIXELS) {
    throw new WebMcpServiceError(
      "INVALID_INPUT",
      `Decoded image exceeds ${MAX_INPUT_PIXELS} pixels`,
    );
  }
  if ((metadata.pages ?? 1) > 1) {
    throw new WebMcpServiceError(
      "INVALID_INPUT",
      "Animated or multi-page images are not supported",
    );
  }

  const swapsOrientation =
    metadata.orientation !== undefined && metadata.orientation >= 5;
  const sourceWidth = swapsOrientation ? metadata.height : metadata.width;
  const sourceHeight = swapsOrientation ? metadata.width : metadata.height;
  const renditions = [];

  for (const target of [...policy.renditions].sort(
    (left, right) => left.width - right.width,
  )) {
    const buffer = await sharp(input, {
      animated: false,
      failOn: "warning",
      limitInputPixels: MAX_INPUT_PIXELS,
    })
      .rotate()
      .resize(target.width, target.height, {
        fit: "cover",
        position: "centre",
        withoutEnlargement: false,
      })
      .webp({ quality: policy.quality, smartSubsample: true })
      .toBuffer();

    renditions.push({
      width: target.width,
      height: target.height,
      bytes: buffer.byteLength,
      sha256: sha256(buffer),
      buffer,
    });
  }

  const master = renditions[renditions.length - 1];

  return {
    source: {
      width: sourceWidth,
      height: sourceHeight,
      bytes: input.byteLength,
      format: metadata.format,
      mime: MIME_BY_FORMAT[metadata.format as keyof typeof MIME_BY_FORMAT],
      orientation: metadata.orientation ?? 1,
    },
    master,
    renditions,
  };
}
