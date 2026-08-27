import { z } from "zod";

export const imageSlotPolicySchema = z
  .object({
    aspectRatio: z.string().regex(/^\d+:\d+$/),
    renditions: z
      .array(
        z
          .object({
            width: z.number().int().positive(),
            height: z.number().int().positive(),
          })
          .strict(),
      )
      .min(1),
    preferredMime: z.literal("image/webp"),
    maxBytes: z.number().int().positive(),
    quality: z.number().int().min(1).max(100),
  })
  .strict();

export type ImageSlotPolicy = z.infer<typeof imageSlotPolicySchema>;

export type ImagePolicyWarning = {
  code:
    | "ASPECT_CROP"
    | "LOW_RESOLUTION"
    | "OVER_BUDGET"
    | "FORMAT_CONVERSION";
  severity: "warning" | "info";
  message: string;
};

function ratioFromPolicy(policy: ImageSlotPolicy) {
  const [width, height] = policy.aspectRatio.split(":").map(Number);
  return width / height;
}

export function cropPercentage(
  sourceWidth: number,
  sourceHeight: number,
  targetRatio: number,
) {
  const sourceRatio = sourceWidth / sourceHeight;
  const retainedFraction =
    sourceRatio > targetRatio
      ? targetRatio / sourceRatio
      : sourceRatio / targetRatio;
  return Math.max(0, Math.min(1, 1 - retainedFraction));
}

export function evaluateImagePolicy({
  source,
  optimizedBytes,
  policy,
}: {
  source: { width: number; height: number; mime: string };
  optimizedBytes: number;
  policy: ImageSlotPolicy;
}) {
  const warnings: ImagePolicyWarning[] = [];
  const targetRatio = ratioFromPolicy(policy);
  const sourceRatio = source.width / source.height;
  const crop = cropPercentage(source.width, source.height, targetRatio);
  const largest = [...policy.renditions].sort(
    (left, right) => right.width * right.height - left.width * left.height,
  )[0];

  if (Math.abs(sourceRatio - targetRatio) / targetRatio > 0.02) {
    warnings.push({
      code: "ASPECT_CROP",
      severity: "warning",
      message: `Center crop removes approximately ${Math.round(crop * 100)}% of the source to match ${policy.aspectRatio}.`,
    });
  }
  if (source.width < largest.width || source.height < largest.height) {
    warnings.push({
      code: "LOW_RESOLUTION",
      severity: "warning",
      message: `Source ${source.width}×${source.height} is below the recommended ${largest.width}×${largest.height} rendition.`,
    });
  }
  if (optimizedBytes > policy.maxBytes) {
    warnings.push({
      code: "OVER_BUDGET",
      severity: "warning",
      message: `Optimized master is ${optimizedBytes} bytes; slot budget is ${policy.maxBytes} bytes.`,
    });
  }
  if (source.mime !== policy.preferredMime) {
    warnings.push({
      code: "FORMAT_CONVERSION",
      severity: "info",
      message: `Source ${source.mime} will be normalized to ${policy.preferredMime} with metadata stripped.`,
    });
  }

  return {
    warnings,
    crop_fraction: Number(crop.toFixed(4)),
    target_aspect_ratio: policy.aspectRatio,
    recommended_renditions: policy.renditions,
    preferred_mime: policy.preferredMime,
    max_bytes: policy.maxBytes,
    quality: policy.quality,
  };
}
