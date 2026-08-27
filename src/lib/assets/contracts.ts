import { z } from "zod";

export const supportedImageMimeSchema = z.enum([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const inspectImageSlotInputSchema = z
  .object({ region_id: z.uuid() })
  .strict();

export const prepareImageUploadInputSchema = z
  .object({
    changeset_id: z.uuid(),
    region_id: z.uuid(),
    alt_text: z.string().trim().min(1).max(240),
  })
  .strict();

export const imageProposalInputSchema = z
  .object({ proposal_id: z.uuid() })
  .strict();

export const resolveImageProposalInputSchema = z
  .object({
    proposal_id: z.uuid(),
    decision: z.enum(["proceed", "cancel"]),
  })
  .strict();

export const authorizeUploadInputSchema = z
  .object({
    filename: z
      .string()
      .trim()
      .min(1)
      .max(180)
      .refine((value) => !/[\\/\0]/u.test(value), "Filename must not contain a path"),
    mime: supportedImageMimeSchema,
    bytes: z.number().int().positive().max(8 * 1024 * 1024),
  })
  .strict();

export const emptyJsonInputSchema = z.object({}).strict();

export type InspectImageSlotInput = z.infer<
  typeof inspectImageSlotInputSchema
>;
export type PrepareImageUploadInput = z.infer<
  typeof prepareImageUploadInputSchema
>;
export type AuthorizeUploadInput = z.infer<
  typeof authorizeUploadInputSchema
>;
export type ImageProposalInput = z.infer<typeof imageProposalInputSchema>;
export type ResolveImageProposalInput = z.infer<
  typeof resolveImageProposalInputSchema
>;
