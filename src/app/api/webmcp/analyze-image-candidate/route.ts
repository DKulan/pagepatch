import { imageProposalInputSchema } from "@/lib/assets/contracts";
import { analyzeImageCandidate } from "@/lib/assets/service";
import { handleAuthorToolRequest } from "@/lib/webmcp/author-request";

export async function POST(request: Request) {
  return handleAuthorToolRequest(
    request,
    imageProposalInputSchema,
    async (author, input) => analyzeImageCandidate(author.id, input),
  );
}
