import { createChangesetInputSchema } from "@/lib/changesets/contracts";
import { createChangeset } from "@/lib/changesets/service";
import { handleAuthorToolRequest } from "@/lib/webmcp/author-request";

export async function POST(request: Request) {
  return handleAuthorToolRequest(
    request,
    createChangesetInputSchema,
    async (author, input) => createChangeset(author.id, input),
  );
}
