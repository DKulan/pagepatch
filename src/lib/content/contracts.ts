import { z } from "zod";

export const pageSlugSchema = z.enum(["home", "pricing", "faq"]);
export type PageSlug = z.infer<typeof pageSlugSchema>;

export const contentRegionKindSchema = z.enum([
  "hero",
  "image",
  "metrics",
  "feature_grid",
  "section_intro",
  "pricing_plan",
  "policy_note",
  "faq_item",
  "cta",
]);
export type ContentRegionKind = z.infer<typeof contentRegionKindSchema>;

export const audienceSchema = z.enum([
  "new_monthly",
  "annual",
  "existing_customer",
]);
export type ContentAudience = z.infer<typeof audienceSchema>;

const nonEmptyText = (max: number) =>
  z.string().trim().min(1).max(max);

export const safeHrefSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine((value) => {
    if (value.startsWith("#")) return /^#[A-Za-z][\w:-]*$/.test(value);
    if (value.startsWith("/") && !value.startsWith("//")) {
      return !/[\\\s\0]/u.test(value);
    }

    try {
      const url = new URL(value);
      return (
        url.protocol === "https:" && url.username === "" && url.password === ""
      );
    } catch {
      return false;
    }
  }, "Link must be an internal path, page anchor, or HTTPS URL");

export const ctaSchema = z
  .object({
    label: nonEmptyText(40),
    href: safeHrefSchema,
  })
  .strict();

export const contentClaimSchema = z
  .object({
    key: z.string().regex(/^[a-z][a-z0-9_]*$/),
    audience: audienceSchema,
    value: z.union([z.number().finite(), z.string().max(120), z.boolean()]),
  })
  .strict();

const heroDataSchema = z
  .object({
    eyebrow: nonEmptyText(80),
    heading: nonEmptyText(120),
    body: nonEmptyText(320),
    trialLine: nonEmptyText(180),
    primaryCta: ctaSchema,
    secondaryCta: ctaSchema,
    claims: z.array(contentClaimSchema).min(1).max(8),
  })
  .strict();

const imageDataSchema = z
  .object({
    assetId: z.uuid(),
    alt: nonEmptyText(240),
  })
  .strict();

const metricsDataSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            value: nonEmptyText(16),
            label: nonEmptyText(80),
          })
          .strict(),
      )
      .min(1)
      .max(4),
  })
  .strict();

const featureGridDataSchema = z
  .object({
    eyebrow: nonEmptyText(80),
    heading: nonEmptyText(120),
    body: nonEmptyText(260),
    items: z
      .array(
        z
          .object({
            number: z.string().regex(/^\d{2}$/),
            title: nonEmptyText(80),
            body: nonEmptyText(240),
          })
          .strict(),
      )
      .min(1)
      .max(6),
  })
  .strict();

const sectionIntroDataSchema = z
  .object({
    eyebrow: nonEmptyText(80),
    heading: nonEmptyText(120),
    body: nonEmptyText(280),
  })
  .strict();

const pricingPlanDataSchema = z
  .object({
    name: nonEmptyText(60),
    badge: nonEmptyText(60),
    price: nonEmptyText(24),
    cadence: nonEmptyText(80),
    description: nonEmptyText(220),
    trialLine: nonEmptyText(180),
    features: z.array(nonEmptyText(120)).min(1).max(12),
    cta: ctaSchema,
    claims: z.array(contentClaimSchema).min(1).max(8),
  })
  .strict();

const policyNoteDataSchema = z
  .object({
    label: nonEmptyText(80),
    heading: nonEmptyText(120),
    body: nonEmptyText(320),
    claims: z.array(contentClaimSchema).min(1).max(8),
  })
  .strict();

const faqItemDataSchema = z
  .object({
    question: nonEmptyText(140),
    answer: nonEmptyText(600),
    claims: z.array(contentClaimSchema).max(8).optional(),
  })
  .strict();

const ctaDataSchema = z
  .object({
    eyebrow: nonEmptyText(80),
    heading: nonEmptyText(120),
    body: nonEmptyText(280),
    cta: ctaSchema,
  })
  .strict();

const imageSlotSchema = z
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

export const contentConstraintsSchema = z
  .object({
    editableFields: z.array(z.string().min(1)).min(1),
    maxLengths: z.record(z.string(), z.number().int().positive()).optional(),
    requiredClaims: z
      .array(z.string().regex(/^[a-z][a-z0-9_]*:[a-z][a-z0-9_]*$/))
      .optional(),
    claimTextBindings: z
      .array(
        z
          .object({
            claim: z.string().regex(/^[a-z][a-z0-9_]*:[a-z][a-z0-9_]*$/),
            fields: z.array(z.string().min(1)).min(1),
          })
          .strict(),
      )
      .optional(),
    protectedAudience: z.boolean().optional(),
    minItems: z.number().int().positive().optional(),
    maxItems: z.number().int().positive().optional(),
    slot: imageSlotSchema.optional(),
  })
  .strict();
export type ContentConstraints = z.infer<typeof contentConstraintsSchema>;

const assetRenditionSchema = z
  .object({
    src: safeHrefSchema,
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    bytes: z.number().int().positive(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();

export const publishedAssetSchema = z
  .object({
    id: z.uuid(),
    src: safeHrefSchema,
    mime: z.enum(["image/jpeg", "image/png", "image/webp"]),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    bytes: z.number().int().positive(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    renditions: z.array(assetRenditionSchema).min(1),
    private: z.boolean(),
  })
  .strict();
export type PublishedAsset = z.infer<typeof publishedAssetSchema>;

export type StructuredRegionData =
  | z.infer<typeof heroDataSchema>
  | z.infer<typeof imageDataSchema>
  | z.infer<typeof metricsDataSchema>
  | z.infer<typeof featureGridDataSchema>
  | z.infer<typeof sectionIntroDataSchema>
  | z.infer<typeof pricingPlanDataSchema>
  | z.infer<typeof policyNoteDataSchema>
  | z.infer<typeof faqItemDataSchema>
  | z.infer<typeof ctaDataSchema>;

export function parseRegionData(
  kind: "image",
  input: unknown,
): z.infer<typeof imageDataSchema>;
export function parseRegionData(
  kind: ContentRegionKind,
  input: unknown,
): StructuredRegionData;
export function parseRegionData(
  kind: ContentRegionKind,
  input: unknown,
): StructuredRegionData {
  switch (kind) {
    case "hero":
      return heroDataSchema.parse(input);
    case "image":
      return imageDataSchema.parse(input);
    case "metrics":
      return metricsDataSchema.parse(input);
    case "feature_grid":
      return featureGridDataSchema.parse(input);
    case "section_intro":
      return sectionIntroDataSchema.parse(input);
    case "pricing_plan":
      return pricingPlanDataSchema.parse(input);
    case "policy_note":
      return policyNoteDataSchema.parse(input);
    case "faq_item":
      return faqItemDataSchema.parse(input);
    case "cta":
      return ctaDataSchema.parse(input);
    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}

const regionBase = {
  id: z.uuid(),
  key: z.string().regex(/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/),
  label: nonEmptyText(120),
  schemaVersion: z.number().int().positive(),
  constraints: contentConstraintsSchema,
  audienceTags: z.array(z.string()),
  sortOrder: z.number().int(),
  editable: z.boolean(),
  revisionId: z.uuid(),
  revisionNumber: z.number().int().positive(),
};

export const publishedRegionSchema = z.discriminatedUnion("kind", [
  z.object({ ...regionBase, kind: z.literal("hero"), data: heroDataSchema }).strict(),
  z
    .object({
      ...regionBase,
      kind: z.literal("image"),
      data: imageDataSchema,
      asset: publishedAssetSchema,
    })
    .strict(),
  z
    .object({ ...regionBase, kind: z.literal("metrics"), data: metricsDataSchema })
    .strict(),
  z
    .object({
      ...regionBase,
      kind: z.literal("feature_grid"),
      data: featureGridDataSchema,
    })
    .strict(),
  z
    .object({
      ...regionBase,
      kind: z.literal("section_intro"),
      data: sectionIntroDataSchema,
    })
    .strict(),
  z
    .object({
      ...regionBase,
      kind: z.literal("pricing_plan"),
      data: pricingPlanDataSchema,
    })
    .strict(),
  z
    .object({
      ...regionBase,
      kind: z.literal("policy_note"),
      data: policyNoteDataSchema,
    })
    .strict(),
  z
    .object({ ...regionBase, kind: z.literal("faq_item"), data: faqItemDataSchema })
    .strict(),
  z.object({ ...regionBase, kind: z.literal("cta"), data: ctaDataSchema }).strict(),
]);

export type PublishedRegion = z.infer<typeof publishedRegionSchema>;

export const publishedPageSchema = z
  .object({
    id: z.uuid(),
    slug: pageSlugSchema,
    title: nonEmptyText(120),
    navLabel: nonEmptyText(40),
    sortOrder: z.number().int(),
    regions: z.array(publishedRegionSchema),
  })
  .strict();

export type PublishedPage = z.infer<typeof publishedPageSchema>;

export type ResolvedPage = PublishedPage & {
  source: "published" | "changeset";
  changesetId?: string;
  regionsByKey: ReadonlyMap<string, PublishedRegion>;
};
