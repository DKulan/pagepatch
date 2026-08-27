import { getContentConstraintsInputSchema } from "@/lib/changesets/contracts";
import { getContentConstraints } from "@/lib/changesets/service";
import { handleAuthorToolRequest } from "@/lib/webmcp/author-request";

export async function POST(request: Request) {
  return handleAuthorToolRequest(
    request,
    getContentConstraintsInputSchema,
    async (_author, input) => getContentConstraints(input),
  );
}
