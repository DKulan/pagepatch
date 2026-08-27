import { prepareImageUploadInputSchema } from "@/lib/assets/contracts";
import { prepareImageUpload } from "@/lib/assets/service";
import { handleAuthorToolRequest } from "@/lib/webmcp/author-request";

export async function POST(request: Request) {
  return handleAuthorToolRequest(
    request,
    prepareImageUploadInputSchema,
    async (author, input) => prepareImageUpload(author.id, input),
  );
}
