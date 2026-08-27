function equalJson(left: unknown, right: unknown) {
  return JSON.stringify(left) === JSON.stringify(right);
}

export type ThreeWayRebaseResult = {
  merged: Record<string, unknown>;
  conflicts: string[];
  preservedDraftFields: string[];
  preservedLiveFields: string[];
};

export function threeWayRebaseTopLevel({
  base,
  proposed,
  current,
  explicitlyPatchedFields,
}: {
  base: Record<string, unknown>;
  proposed: Record<string, unknown>;
  current: Record<string, unknown>;
  explicitlyPatchedFields: ReadonlySet<string>;
}): ThreeWayRebaseResult {
  const merged = { ...current };
  const conflicts: string[] = [];
  const preservedDraftFields: string[] = [];
  const preservedLiveFields: string[] = [];
  const fields = new Set([
    ...Object.keys(base),
    ...Object.keys(proposed),
    ...Object.keys(current),
  ]);

  for (const field of fields) {
    const draftChanged = !equalJson(base[field], proposed[field]);
    const liveChanged = !equalJson(base[field], current[field]);

    if (draftChanged && liveChanged && !equalJson(proposed[field], current[field])) {
      if (!explicitlyPatchedFields.has(field)) conflicts.push(field);
      continue;
    }

    if (draftChanged) {
      merged[field] = proposed[field];
      preservedDraftFields.push(field);
    } else if (liveChanged) {
      preservedLiveFields.push(field);
    }
  }

  return {
    merged,
    conflicts: conflicts.sort(),
    preservedDraftFields: preservedDraftFields.sort(),
    preservedLiveFields: preservedLiveFields.sort(),
  };
}
