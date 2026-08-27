import {
  parseRegionData,
  type ContentConstraints,
  type ContentRegionKind,
  type StructuredRegionData,
} from "@/lib/content/contracts";
import { WebMcpServiceError } from "@/lib/webmcp/errors";

function valueAtPath(value: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((current, segment) => {
    if (!current || typeof current !== "object" || Array.isArray(current)) {
      return undefined;
    }
    return (current as Record<string, unknown>)[segment];
  }, value);
}

function validateMaxLengths(
  data: StructuredRegionData,
  maxLengths: Record<string, number> | undefined,
) {
  if (!maxLengths) return;

  for (const [path, maximum] of Object.entries(maxLengths)) {
    if (path.startsWith("item.")) {
      const items = valueAtPath(data, "items");
      if (!Array.isArray(items)) continue;
      const itemPath = path.slice("item.".length);

      for (const item of items) {
        const value = valueAtPath(item, itemPath);
        if (typeof value === "string" && value.length > maximum) {
          throw new WebMcpServiceError(
            "INVALID_INPUT",
            `${path} exceeds ${maximum} characters`,
          );
        }
      }
      continue;
    }

    const value = valueAtPath(data, path);
    if (typeof value === "string" && value.length > maximum) {
      throw new WebMcpServiceError(
        "INVALID_INPUT",
        `${path} exceeds ${maximum} characters`,
      );
    }
  }
}

export function applyValidatedRegionPatch({
  kind,
  currentData,
  patch,
  constraints,
}: {
  kind: ContentRegionKind;
  currentData: unknown;
  patch: Record<string, unknown>;
  constraints: ContentConstraints;
}) {
  if (kind === "image") {
    throw new WebMcpServiceError(
      "INVALID_INPUT",
      "Image regions require the image replacement workflow",
    );
  }

  if (constraints.protectedAudience) {
    throw new WebMcpServiceError(
      "PROTECTED_REGION",
      "This audience is protected from the requested policy edit",
    );
  }

  const editableRoots = new Set(
    constraints.editableFields.map((field) => field.split(".")[0]),
  );

  for (const field of Object.keys(patch)) {
    if (!editableRoots.has(field)) {
      throw new WebMcpServiceError(
        "INVALID_INPUT",
        `Field ${field} is not editable for this region`,
      );
    }
  }

  const base = parseRegionData(kind, currentData);
  const merged = parseRegionData(kind, { ...base, ...patch });
  const items = valueAtPath(merged, "items");
  if (Array.isArray(items)) {
    if (constraints.minItems && items.length < constraints.minItems) {
      throw new WebMcpServiceError(
        "INVALID_INPUT",
        `items requires at least ${constraints.minItems} entries`,
      );
    }
    if (constraints.maxItems && items.length > constraints.maxItems) {
      throw new WebMcpServiceError(
        "INVALID_INPUT",
        `items allows at most ${constraints.maxItems} entries`,
      );
    }
  }
  validateMaxLengths(merged, constraints.maxLengths);

  return merged;
}
