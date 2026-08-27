import { listEditableRegionsInputSchema } from "@/lib/changesets/contracts";
import { listEditableRegions } from "@/lib/changesets/service";
import { handleAuthorToolRequest } from "@/lib/webmcp/author-request";

export async function POST(request: Request) {
  return handleAuthorToolRequest(
    request,
    listEditableRegionsInputSchema,
    async (_author, input) => listEditableRegions(input),
  );
}
