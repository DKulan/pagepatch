import { z } from "zod";

import { rejectChangesetInputSchema } from "@/lib/changesets/decision-contracts";
import { rejectChangeset } from "@/lib/changesets/publication";
import { handleAuthorToolRequest } from "@/lib/webmcp/author-request";

export async function POST(
  request: Request,
  context: RouteContext<"/api/changesets/[changesetId]/reject">,
) {
  const { changesetId: rawId } = await context.params;

  return handleAuthorToolRequest(
    request,
    rejectChangesetInputSchema,
    async (author, input) =>
      rejectChangeset(author.id, z.uuid().parse(rawId), input),
  );
}
