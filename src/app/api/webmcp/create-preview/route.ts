import { createPreviewInputSchema } from "@/lib/changesets/contracts";
import { createPreview } from "@/lib/changesets/preview";
import { handleAuthorToolRequest } from "@/lib/webmcp/author-request";

export async function POST(request: Request) {
  return handleAuthorToolRequest(
    request,
    createPreviewInputSchema,
    async (author, input) => createPreview(author.id, input),
  );
}
