import { validateChangesetInputSchema } from "@/lib/changesets/contracts";
import { validateChangeset } from "@/lib/changesets/validation";
import { handleAuthorToolRequest } from "@/lib/webmcp/author-request";

export async function POST(request: Request) {
  return handleAuthorToolRequest(
    request,
    validateChangesetInputSchema,
    async (author, input) => validateChangeset(author.id, input),
  );
}
