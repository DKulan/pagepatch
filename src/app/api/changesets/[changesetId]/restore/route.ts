import { z } from "zod";

import { restoreChangesetInputSchema } from "@/lib/changesets/decision-contracts";
import { createRestoreChangeset } from "@/lib/changesets/publication";
import { handleAuthorToolRequest } from "@/lib/webmcp/author-request";

export async function POST(
  request: Request,
  context: RouteContext<"/api/changesets/[changesetId]/restore">,
) {
  const { changesetId: rawId } = await context.params;

  return handleAuthorToolRequest(
    request,
    restoreChangesetInputSchema,
    async (author) =>
      createRestoreChangeset(author.id, z.uuid().parse(rawId)),
  );
}
