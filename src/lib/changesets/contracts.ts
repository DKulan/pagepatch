import { z } from "zod";

import { pageSlugSchema } from "@/lib/content/contracts";

export const listEditableRegionsInputSchema = z
  .object({
    page: pageSlugSchema,
  })
  .strict();

export const getContentConstraintsInputSchema = z
  .object({
    region_id: z.uuid(),
  })
  .strict();

export const createChangesetInputSchema = z
  .object({
    title: z.string().trim().min(1).max(80),
    summary: z.string().trim().max(500).default(""),
  })
  .strict();

export const getChangesetStatusInputSchema = z
  .object({
    changeset_id: z.uuid(),
  })
  .strict();

export const validateChangesetInputSchema = z
  .object({
    changeset_id: z.uuid(),
  })
  .strict();

export const createPreviewInputSchema = validateChangesetInputSchema;

export const editContentInputSchema = z
  .object({
    changeset_id: z.uuid(),
    region_id: z.uuid(),
    expected_revision_id: z.uuid(),
    expected_item_version: z.number().int().positive().optional(),
    patch: z.record(z.string(), z.unknown()).refine(
      (value) => Object.keys(value).length > 0 && Object.keys(value).length <= 20,
      "Patch must contain between 1 and 20 fields",
    ),
  })
  .strict();

export type ListEditableRegionsInput = z.infer<
  typeof listEditableRegionsInputSchema
>;
export type GetContentConstraintsInput = z.infer<
  typeof getContentConstraintsInputSchema
>;
export type CreateChangesetInput = z.infer<typeof createChangesetInputSchema>;
export type EditContentInput = z.infer<typeof editContentInputSchema>;
export type GetChangesetStatusInput = z.infer<
  typeof getChangesetStatusInputSchema
>;
export type ValidateChangesetInput = z.infer<
  typeof validateChangesetInputSchema
>;
export type CreatePreviewInput = z.infer<typeof createPreviewInputSchema>;
