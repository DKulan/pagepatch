import { editContentInputSchema } from "@/lib/changesets/contracts";
import { editContent } from "@/lib/changesets/service";
import { handleAuthorToolRequest } from "@/lib/webmcp/author-request";

export async function POST(request: Request) {
  return handleAuthorToolRequest(
    request,
    editContentInputSchema,
    async (author, input) => editContent(author.id, input),
  );
}
