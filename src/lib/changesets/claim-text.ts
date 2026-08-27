const TRIAL_REPRESENTATIONS: Record<number, RegExp[]> = {
  7: [
    /(^|\D)7(\D|$)/,
    /\bseven\b/,
    /\bone\s+(?:full\s+)?week\b/,
    /\bday\s*8\b/,
  ],
  14: [
    /(^|\D)14(\D|$)/,
    /\bfourteen\b/,
    /\btwo\s+(?:full\s+)?weeks\b/,
    /\bday\s*15\b/,
  ],
};

export function textReflectsClaim(
  claimKey: string,
  claimValue: string | number | boolean,
  text: string,
) {
  if (claimKey !== "trial_days" || typeof claimValue !== "number") return true;

  const normalized = text.toLowerCase();
  const expectedPatterns = TRIAL_REPRESENTATIONS[claimValue] ?? [
    new RegExp(`(^|\\D)${claimValue}(\\D|$)`),
  ];
  const hasExpected = expectedPatterns.some((pattern) => pattern.test(normalized));
  if (!hasExpected) return false;

  return Object.entries(TRIAL_REPRESENTATIONS).every(([value, patterns]) => {
    if (Number(value) === claimValue) return true;
    return !patterns.some((pattern) => pattern.test(normalized));
  });
}
