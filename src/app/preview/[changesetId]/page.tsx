import { notFound, redirect } from "next/navigation";

import { AuthorizationError } from "@/lib/auth/authorization-error";
import { requireAuthor } from "@/lib/auth/viewer";

export const dynamic = "force-dynamic";

export default async function PreviewPlaceholder(
  props: PageProps<"/preview/[changesetId]">,
) {
  const { changesetId } = await props.params;

  try {
    await requireAuthor();
  } catch (error) {
    if (
      error instanceof AuthorizationError &&
      error.code === "UNAUTHENTICATED"
    ) {
      redirect(`/login?next=/preview/${encodeURIComponent(changesetId)}`);
    }

    if (error instanceof AuthorizationError) notFound();
    throw error;
  }

  notFound();
}
