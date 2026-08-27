import { resolveImageProposalInputSchema } from "@/lib/assets/contracts";
import { resolveImageProposal } from "@/lib/assets/service";
import { handleAuthorToolRequest } from "@/lib/webmcp/author-request";

export async function POST(request: Request) {
  return handleAuthorToolRequest(
    request,
    resolveImageProposalInputSchema,
    async (author, input) => resolveImageProposal(author.id, input),
  );
}
