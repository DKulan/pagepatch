import { z } from "zod";

import { authorizeUploadInputSchema } from "@/lib/assets/contracts";
import { authorizeUpload } from "@/lib/assets/service";
import { handleAuthorToolRequest } from "@/lib/webmcp/author-request";

export async function POST(
  request: Request,
  context: RouteContext<"/api/assets/upload-intents/[intentId]/authorize">,
) {
  const { intentId } = await context.params;
  return handleAuthorToolRequest(
    request,
    authorizeUploadInputSchema,
    async (author, input) =>
      authorizeUpload(author.id, z.uuid().parse(intentId), input),
  );
}
