import { getChangesetStatusInputSchema } from "@/lib/changesets/contracts";
import { getChangesetStatus } from "@/lib/changesets/service";
import { handleAuthorToolRequest } from "@/lib/webmcp/author-request";

export async function POST(request: Request) {
  return handleAuthorToolRequest(
    request,
    getChangesetStatusInputSchema,
    async (author, input) => getChangesetStatus(author.id, input),
  );
}
