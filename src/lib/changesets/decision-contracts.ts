import { z } from "zod";

export const approveChangesetInputSchema = z
  .object({
    expected_draft_version: z.number().int().nonnegative(),
    manifest_hash: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();

export const rejectChangesetInputSchema = z
  .object({
    expected_draft_version: z.number().int().nonnegative(),
  })
  .strict();

export const restoreChangesetInputSchema = z.object({}).strict();

export type ApproveChangesetInput = z.infer<
  typeof approveChangesetInputSchema
>;
export type RejectChangesetInput = z.infer<typeof rejectChangesetInputSchema>;
