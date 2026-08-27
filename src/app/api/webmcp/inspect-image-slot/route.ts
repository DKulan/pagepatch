import { inspectImageSlotInputSchema } from "@/lib/assets/contracts";
import { inspectImageSlot } from "@/lib/assets/service";
import { handleAuthorToolRequest } from "@/lib/webmcp/author-request";

export async function POST(request: Request) {
  return handleAuthorToolRequest(
    request,
    inspectImageSlotInputSchema,
    async (author, input) => inspectImageSlot(author.id, input),
  );
}
