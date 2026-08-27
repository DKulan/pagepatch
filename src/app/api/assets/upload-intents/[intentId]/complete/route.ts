import { z } from "zod";

import { emptyJsonInputSchema } from "@/lib/assets/contracts";
import { completeUpload } from "@/lib/assets/service";
import { handleAuthorToolRequest } from "@/lib/webmcp/author-request";

export const maxDuration = 30;

export async function POST(
  request: Request,
  context: RouteContext<"/api/assets/upload-intents/[intentId]/complete">,
) {
  const { intentId } = await context.params;
  return handleAuthorToolRequest(
    request,
    emptyJsonInputSchema,
    async (author) => completeUpload(author.id, z.uuid().parse(intentId)),
  );
}
