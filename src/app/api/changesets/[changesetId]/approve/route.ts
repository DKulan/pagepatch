import { z } from "zod";

import { approveChangesetInputSchema } from "@/lib/changesets/decision-contracts";
import { publishChangeset } from "@/lib/changesets/publication";
import { handleAuthorToolRequest } from "@/lib/webmcp/author-request";

export async function POST(
  request: Request,
  context: RouteContext<"/api/changesets/[changesetId]/approve">,
) {
  const { changesetId: rawId } = await context.params;

  return handleAuthorToolRequest(
    request,
    approveChangesetInputSchema,
    async (author, input) =>
      publishChangeset(author.id, z.uuid().parse(rawId), input),
  );
}
